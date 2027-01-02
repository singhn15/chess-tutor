import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { major, type Game, type Puzzle, type Review } from "./model";
import { browserEngine } from "./engine";
import { analyze } from "./analysis";
const db = new Dexie("ChessTutor") as Dexie & {
  games: EntityTable<Game, "id">;
  puzzles: EntityTable<Puzzle, "id">;
  lessons: EntityTable<{ id: number; completed: number }, "id">;
};
db.version(1).stores({
  games: "id,date",
  puzzles: "id,game,due",
  lessons: "id",
});
export { db };
export const useGames = () =>
  useLiveQuery(() => db.games.orderBy("date").reverse().toArray(), [], []);
// A deeper search can retire a puzzle. Keep its schedule in backups.
export function usePuzzles(games: Game[]) {
  const puzzles = useLiveQuery(
    () => db.puzzles.orderBy("due").toArray(),
    [],
    [],
  );
  const byId = new Map(games.map((g) => [g.id, g]));
  return puzzles.filter((p) => {
    const game = byId.get(p.game);
    const row = game?.reviews?.[p.index];
    return (
      game &&
      row &&
      game.moves[p.index]?.color === game.side &&
      major(row) &&
      row.line.length
    );
  });
}
export const useLessons = () =>
  useLiveQuery(() => db.lessons.toArray(), [], []);
const defaults = {
  studyAnswers: {} as Record<string, boolean>,
  trainingStart: "",
  trainingBaseline: [] as string[],
  trainingCue: "",
  trainingFocus: 0,
  lessonLevel: 0,
  puzzleLevel: 0,
  name: "",
  rating: 656,
  target: 1000,
  sound: true,
  coach: true,
  warnings: false,
  threats: false,
  evalBar: true,
  coords: true,
  minutes: 20,
};
type Preferences = typeof defaults;
export const usePrefs = create<
  Preferences & { change: (patch: Partial<Preferences>) => void }
>()(
  persist((set) => ({ ...defaults, change: (patch) => set(patch) }), {
    name: "tutor-preferences",
  }),
);
export function schedule(
  p: Puzzle,
  correct: boolean,
  now = Date.now(),
): Puzzle {
  const streak = correct ? p.streak + 1 : 0;
  const delay = correct
    ? [1, 3, 7, 14, 30][Math.min(4, streak - 1)] * 86400000
    : 600000;
  return {
    ...p,
    streak,
    due: now + delay,
    attempts: p.attempts + 1,
    solves: p.solves + Number(correct),
    seen: now,
  };
}
function generate(game: Game) {
  const puzzles: Puzzle[] = [];
  game.reviews?.forEach((r, i) => {
    if (major(r) && game.moves[i].color === game.side)
      puzzles.push({
        id: game.id + "-" + i,
        game: game.id,
        index: i,
        due: Date.now(),
        streak: 0,
        attempts: 0,
        solves: 0,
      });
  });
  return puzzles;
}
// A second source may have clock annotations missing from the original PGN.
function withClocks(saved: Game, incoming: Game) {
  const moves = saved.moves.map((m, i) => ({
    ...m,
    clock: m.clock ?? incoming.moves[i]?.clock,
  }));
  const reviews = saved.reviews?.map((r, i) => {
    const previous = moves[i - 2]?.clock;
    if (
      previous === undefined ||
      previous > 30 ||
      r.grade !== "Blunder" ||
      r.themes.includes("Time trouble")
    )
      return r;
    return {
      ...r,
      themes: [...r.themes, "Time trouble" as const],
      reason:
        r.reason +
        " You started the move with " +
        Math.ceil(previous) +
        " seconds left.",
    };
  });
  return { ...saved, moves, reviews };
}
export function mergeVerified(saved: Game, incoming: Game) {
  if (
    !saved.reviews ||
    saved.side !== incoming.side ||
    saved.id !== incoming.id
  )
    return saved;
  let updated = false;
  const reviews = saved.reviews.map((row, i) => {
    const replacement = incoming.reviews?.[i];
    if (
      row.verified ||
      !major(row) ||
      !replacement?.verified ||
      saved.moves[i].color !== saved.side
    )
      return row;
    updated = true;
    return replacement;
  });
  return updated ? { ...saved, reviews } : saved;
}
export async function saveGames(games: Game[], existingOnly = false) {
  const unique = [...new Map(games.map((game) => [game.id, game])).values()];
  return db.transaction("rw", db.games, db.puzzles, async () => {
    const existing = await db.games.bulkGet(unique.map((g) => g.id));
    const fresh = existingOnly ? [] : unique.filter((_, i) => !existing[i]);
    const enriched: Game[] = [];
    unique.forEach((game, i) => {
      const original = existing[i];
      if (!original) return;
      const previous = mergeVerified(original, game);
      if (
        game.moves.some(
          (m, j) =>
            m.clock !== undefined && previous.moves[j]?.clock === undefined,
        )
      ) {
        enriched.push(withClocks(previous, game));
      } else if (previous.result === "*" && game.result !== "*")
        enriched.push({ ...previous, result: game.result });
      else if (previous !== original) enriched.push(withClocks(previous, game));
    });
    await db.games.bulkPut(enriched);
    await db.games.bulkAdd(fresh);
    await db.puzzles.bulkAdd(fresh.flatMap(generate));
    return fresh;
  });
}
async function finish(game: Game, reviews: Review[]) {
  await db.transaction("rw", db.games, db.puzzles, async () => {
    const current = await db.games.get(game.id);
    if (!current || current.reviews) return;
    await db.games.update(game.id, {
      reviews: withClocks({ ...current, reviews }, current).reviews,
    });
    await db.puzzles.bulkAdd(generate({ ...game, reviews }));
  });
}
type Jobs = {
  id?: string;
  done: number;
  total: number;
  left: number;
  error: string;
  loading: boolean;
};
export const useJobs = create<Jobs>(() => ({
  done: 0,
  total: 0,
  left: 0,
  error: "",
  loading: true,
}));
const jobs = useJobs.setState;
let running = false;
let paused = false;
export async function processQueue() {
  if (running) return;
  running = true;
  paused = false;
  jobs({ error: "" });
  let engine: ReturnType<typeof browserEngine> | undefined;
  try {
    while (!paused) {
      const pending = (
        await db.games.orderBy("date").reverse().toArray()
      ).filter((g) => !g.reviews);
      if (!pending.length) break;
      const game = pending[0];
      jobs({
        id: game.id,
        left: pending.length,
        total: game.moves.length,
        done: 0,
      });
      engine ??= browserEngine();
      try {
        const reviews = await analyze(game, engine, (n) => jobs({ done: n }));
        await finish(game, reviews);
      } catch (error) {
        jobs({ error: String(error) });
        break;
      }
    }
  } finally {
    engine?.close();
    running = false;
    jobs({ id: undefined, left: 0 });
  }
}
export function pauseQueue() {
  paused = true;
}
export async function seed() {
  try {
    const loaded = !!localStorage.getItem("folder-loaded");
    if (!loaded || !localStorage.getItem("folder-puzzles-v2")) {
      const response = await fetch("/api/folder");
      if (
        response.ok &&
        response.headers.get("content-type")?.includes("json")
      ) {
        const games: Game[] = await response.json();
        await saveGames(games, loaded);
        if (
          games.length &&
          games.every(
            (g) =>
              g.reviews &&
              g.reviews.every(
                (r, i) =>
                  g.moves[i].color !== g.side || !major(r) || r.verified,
              ),
          )
        )
          localStorage.setItem("folder-puzzles-v2", "yes");
        if (games.length) {
          const first = games[0];
          if (!usePrefs.getState().name)
            usePrefs
              .getState()
              .change({ name: first.side === "w" ? first.white : first.black });
          localStorage.setItem("folder-loaded", "yes");
        }
      }
    }
    jobs({ loading: false });
    await processQueue();
  } catch (e) {
    jobs({ loading: false, error: "Could not load local games. " + String(e) });
  }
}
export async function backup() {
  const { change, ...prefs } = usePrefs.getState();
  const payload = await db.transaction(
    "r",
    db.games,
    db.puzzles,
    db.lessons,
    async () => ({
      version: 1,
      prefs,
      games: await db.games.toArray(),
      puzzles: await db.puzzles.toArray(),
      lessons: await db.lessons.toArray(),
    }),
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(payload)], { type: "application/json" }),
  );
  link.download = "chess-tutor.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export async function restore(file: File) {
  const data = JSON.parse(await file.text());
  if (
    data.version !== 1 ||
    !Array.isArray(data.games) ||
    !Array.isArray(data.lessons) ||
    !Array.isArray(data.puzzles) ||
    !data.prefs
  )
    throw Error("Invalid Chess Tutor backup.");
  await db.transaction("rw", db.games, db.puzzles, db.lessons, async () => {
    await db.games.bulkPut(data.games);
    await db.puzzles.bulkPut(data.puzzles);
    await db.lessons.bulkPut(data.lessons);
  });
  const prefs = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Preferences)[]) {
    if (typeof data.prefs[key] === typeof defaults[key])
      Object.assign(prefs, { [key]: data.prefs[key] });
  }
  usePrefs.getState().change(prefs);
  processQueue();
}
