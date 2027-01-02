import { useMemo, useState } from "react";
import { LevelPicker, levels } from "./LevelPicker";
import { MoveFeedback, compareMoves, type Comparison } from "./MoveFeedback";
import { browserEngine } from "./engine";
import {
  Link,
  useParams,
  useSearchParams,
  useNavigate,
} from "react-router-dom";
import {
  Lightbulb,
  ArrowRight,
  CheckCircle,
  ChevronLeft,
  RotateCcw,
  Eye,
} from "lucide-react";
import { Chess, type Move } from "chess.js";
import { GameExplorer } from "./Explore";
import { Board, playSound } from "./Board";
import { db, schedule, useGames, usePuzzles, useJobs, usePrefs } from "./store";
import {
  themes,
  phases,
  position,
  opponent,
  moveNumber,
  type Game,
  type Puzzle,
} from "./model";
function state(p: Puzzle) {
  return p.streak >= 5 ? "Mastered" : "Needs Review";
}
function Solve({
  level,
  game: g,
  puzzle: p,
  next,
}: {
  level: number;
  game: Game;
  puzzle: Puzzle;
  next?: Puzzle;
}) {
  const [hint, showHint] = useState(false);
  const [result, set] = useState<"correct" | "revealed" | "wrong" | "">("");
  const [solved, finish] = useState("");
  const [error, notify] = useState("");
  const [attempt, reset] = useState(0);
  const [busy, lock] = useState(false);
  const [step, advance] = useState(0);
  const [assisted, markAssisted] = useState(false);
  const [alternative, compare] = useState<Move>();
  const [comparison, setComparison] = useState<Comparison>();
  const [explore, open] = useState(false);
  const { index } = p;
  const r = g.reviews![index];
  const complete = !!solved || result === "revealed";
  const line = useMemo(() => {
    const board = new Chess(position(g, index));
    return r.line.slice(0, 2 * level + 1).map((san) => board.move(san));
  }, [g, index, level, r]);
  const target = line[step];
  const previous = line[step - 1];
  const fen = target.before;
  const navigate = useNavigate();
  if (explore)
    return (
      <GameExplorer
        game={g}
        index={index}
        close={() => open(false)}
        prediction={
          alternative ? [...r.line.slice(0, step), alternative.san] : []
        }
      />
    );
  async function answer(m?: Move) {
    if (busy || complete) return;
    notify("");
    compare(undefined);
    setComparison(undefined);
    const correct = m?.lan === target.lan;
    if (correct && line[step + 1]) {
      playSound(!!m.captured);
      set("");
      showHint(false);
      advance(step + 2);
      return;
    }
    lock(true);
    try {
      if (m && !correct) {
        const engine = browserEngine();
        try {
          const assessment = await compareMoves(engine, m, target);
          setComparison(assessment);
          if (assessment.close) {
            compare(m);
            notify(
              "No streak penalty. This drill still asks for the saved move.",
            );
            return;
          }
        } catch {
          notify("Could not compare moves. Your streak is unchanged.");
          return;
        } finally {
          engine.close();
        }
      }
      await db.transaction("rw", db.puzzles, async () => {
        const current = await db.puzzles.get(p.id);
        if (!current) throw Error();
        const independent =
          !assisted &&
          !attempt &&
          (!current.attempts || current.due <= Date.now());
        const update = schedule(current, correct && independent);
        if (correct && !independent) {
          update.solves++;
          if (
            current.due > Date.now() &&
            current.streak > 0 &&
            !assisted &&
            !attempt
          ) {
            update.due = current.due;
            update.streak = current.streak;
          } else update.due = Date.now() + 86400000;
        }
        await db.puzzles.put(update);
      });
      if (m) playSound(!!m.captured);
      set(!m ? "revealed" : correct ? "correct" : "wrong");
      if (!correct) compare(m);
      if (correct) finish(m!.after);
      else reset((a) => a + 1);
    } catch {
      notify("Could not record this attempt. Try again.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="stack">
      <Link className="row accent" to="/puzzles">
        <ChevronLeft />
        All puzzles
      </Link>
      <div className="studyGrid">
        <Board
          key={attempt}
          fen={solved || fen}
          orientation={g.side}
          onMove={!complete && !busy ? answer : undefined}
          arrow={result === "revealed" ? target.lan : undefined}
          focus={hint && !complete ? target.from : undefined}
          last={solved ? target : previous}
        />
        <section className="stack card pad fit">
          <div className="row">
            <h2>Replay your mistake</h2>
            <small className="chip push">{state(p)}</small>
          </div>
          <p>
            vs {opponent(g)} · {g.date.slice(0, 10)} · {r.phase}
            {r.verified && " · Rechecked"}
          </p>
          {!complete ? (
            <>
              <h2>{g.side === "w" ? "White" : "Black"} to move</h2>
              <p>
                {levels[level]} · Move {step / 2 + 1} of {level + 1}
              </p>
              <p>
                {previous
                  ? "One possible reply is " +
                    previous.san +
                    ". Find the continuation."
                  : "Find the move saved in the game analysis."}
              </p>
              {alternative && (
                <MoveFeedback
                  key={alternative.lan}
                  move={alternative}
                  expected={target}
                  comparison={comparison}
                />
              )}
              {busy && <small role="status">Checking your move…</small>}
              <button
                disabled={hint || busy}
                onClick={() => {
                  showHint(true);
                  markAssisted(true);
                }}
              >
                <Lightbulb />
                {hint ? "Move from " + target.from : "Hint"}
              </button>
              <button onClick={() => answer()} disabled={busy}>
                <Eye />
                Show solution
              </button>
            </>
          ) : (
            <>
              <h2 className="row accent">
                {solved && <CheckCircle />}
                {solved ? "Correct" : "Solution"} · {target.san}
              </h2>
              <p>
                You played {moveNumber(g, index)} {g.moves[index].san}.{" "}
                {r.reason}
              </p>
              <div className="row wrap">
                {r.themes.map((t) => (
                  <span className="chip" key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <p>One possible line · {r.line.join(" ")}</p>
              {!!r.reply?.length && (
                <p>After your move · {r.reply.join(" ")}</p>
              )}
              <small>Next review · {new Date(p.due).toLocaleString()}</small>
              {solved ? (
                <button
                  className="primary"
                  onClick={() =>
                    navigate(
                      next
                        ? "/puzzles/" + next.id + "?level=" + level
                        : "/puzzles",
                    )
                  }
                >
                  {next ? "Next puzzle" : "Finish session"}
                  <ArrowRight />
                </button>
              ) : (
                <button
                  className="primary"
                  onClick={() => {
                    showHint(true);
                    markAssisted(true);
                    set("");
                  }}
                >
                  <RotateCcw />
                  Play the solution
                </button>
              )}
              <Link
                className="button"
                to={"/analyze/" + g.id + "?ply=" + (index + 1)}
              >
                Review game
              </Link>
            </>
          )}
          <button
            disabled={busy}
            onClick={() => {
              if (!complete) markAssisted(true);
              open(true);
            }}
          >
            Explore both sides
          </button>
          {!complete && (
            <small>Exploring counts as a hint for this attempt.</small>
          )}
          {error && <p>{error}</p>}
        </section>
      </div>
    </div>
  );
}
export default function Trainer() {
  const games = useGames();
  const puzzles = usePuzzles(games);
  const loading = useJobs((s) => s.loading);
  const { id } = useParams();
  const [params] = useSearchParams();
  const { puzzleLevel, change } = usePrefs();
  const level = id ? Number(params.get("level")) || 0 : puzzleLevel;
  const [mode, setMode] = useState("All");
  const [theme, setTheme] = useState(params.get("theme") || "");
  const [phase, setPhase] = useState("");
  const [color, setColor] = useState("");
  const [grade, setGrade] = useState("");
  const [limit, more] = useState(20);
  const byId = new Map(games.map((g) => [g.id, g]));
  const due = (p: Puzzle) => p.due <= Date.now();
  const filtered = puzzles.filter((p) => {
    const g = byId.get(p.game);
    const r = g?.reviews?.[p.index];
    return (
      g &&
      r &&
      r.line.length >= 2 * level + 1 &&
      (!theme || r.themes.some((t) => t === theme)) &&
      (!color || color === g.side) &&
      (!phase || phase === r.phase) &&
      (!grade || grade === r.grade) &&
      (mode === "All" || (mode === "Due today" && due(p)) || state(p) === mode)
    );
  });
  const current = puzzles.find((p) => p.id === id);
  const game = current && byId.get(current.game);
  const daily = filtered
    .filter(due)
    .sort((a, b) => Number(!!b.attempts) - Number(!!a.attempts));
  const today = new Date().toDateString();
  const done = puzzles.filter(
    (p) => p.seen && p.solves && new Date(p.seen).toDateString() === today,
  ).length;
  if (current && game)
    return (
      <Solve
        key={id + "-" + level}
        level={
          levels[level] &&
          game.reviews![current.index].line.length >= level * 2 + 1
            ? level
            : 0
        }
        game={game}
        puzzle={current}
        next={done < 5 ? daily.find((p) => p.id !== id) : undefined}
      />
    );
  if (!puzzles.length)
    return (
      <div className="stack">
        {loading ? (
          "Loading puzzles…"
        ) : (
          <Link to="/analyze" className="button">
            Analyze your games to generate puzzles
            <ArrowRight />
          </Link>
        )}
      </div>
    );
  return (
    <div className="stack">
      <LevelPicker
        level={level}
        select={(puzzleLevel) => change({ puzzleLevel })}
        description={
          [
            "Find one move. All positions are available.",
            "Find two moves with a Stockfish reply in between.",
            "Calculate three moves through two Stockfish replies.",
          ][level] + " Each position shares its review schedule across levels."
        }
      />
      <section className="card pad focus row wrap">
        <div className="grow">
          <h2>Daily practice · {Math.min(done, 5)} of 5</h2>
          <p>
            {daily.length} due · {filtered.filter((p) => p.streak >= 5).length}{" "}
            mastered
          </p>
        </div>
        {daily.length > 0 && (
          <Link
            className="button primary"
            to={"/puzzles/" + daily[0].id + "?level=" + level}
          >
            {done >= 5 ? "Keep practicing" : "Start practice"}
            <ArrowRight />
          </Link>
        )}
      </section>
      <div className="row wrap">
        {(
          [
            [
              "Status",
              mode,
              setMode,
              ["All", "Due today", "Needs Review", "Mastered"],
            ],
            ["All themes", theme, setTheme, themes],
            ["All phases", phase, setPhase, phases],
            ["Both colors", color, setColor, ["w", "b"]],
            ["All errors", grade, setGrade, ["Mistake", "Blunder"]],
          ] as const
        ).map(([name, value, set, options]) => (
          <select
            key={name}
            aria-label={name}
            value={value}
            onChange={(e) => set(e.target.value)}
          >
            {name !== "Status" && <option value="">{name}</option>}
            {options.map((o) => (
              <option key={o} value={o}>
                {o === "w" ? "White" : o === "b" ? "Black" : o}
              </option>
            ))}
          </select>
        ))}
      </div>
      <h2>
        {filtered.length} {filtered.length === 1 ? "puzzle" : "puzzles"}
      </h2>
      {!filtered.length && (
        <p>
          No matching lines. Change the difficulty or filters to see more
          puzzles.
        </p>
      )}
      <section className="card library">
        {filtered.slice(0, limit).map((p) => {
          const g = byId.get(p.game)!,
            r = g.reviews![p.index];
          return (
            <Link
              key={p.id}
              className="gameRow"
              to={"/puzzles/" + p.id + "?level=" + level}
            >
              <i className={"disc " + g.side} />
              <div>
                <strong>{r.themes.join(" · ") || r.phase}</strong>
                <small>
                  vs {opponent(g)} · Move {parseInt(moveNumber(g, p.index))}
                </small>
              </div>
              <span className={"gameDate " + r.grade}>{r.grade}</span>
              <small>{state(p)}</small>
              <small>
                {due(p) ? "Due now" : new Date(p.due).toLocaleDateString()}
              </small>
              <ArrowRight />
            </Link>
          );
        })}
      </section>
      {filtered.length > limit && (
        <button onClick={() => more(limit + 20)}>Show more</button>
      )}
    </div>
  );
}
