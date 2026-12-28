import type { Connect } from "vite";
import { readdir, readFile } from "node:fs/promises";
import { detectPlayer, parseGame, splitPgn } from "../src/imports";
import type { Game } from "../src/model";

async function folderGames() {
  const dir = "chess_com_games_pgn";
  const files = await readdir(dir).catch(() => [] as string[]);
  const pgn = (
    await Promise.all(
      files
        .filter((f) => /\.pgn$/i.test(f))
        .map((f) => readFile(dir + "/" + f, "utf8")),
    )
  ).join("\n\n");
  const player = detectPlayer(pgn);
  if (!player) return [];
  const games: Game[] = [];
  for (const text of splitPgn(pgn)) {
    try {
      const game = parseGame(text, player, "Chess.com");
      const cached = await readFile(
        ".local/" + game.id + ".json",
        "utf8",
      ).catch(() => "");
      if (cached) game.reviews = JSON.parse(cached).reviews;
      games.push(game);
    } catch {
      continue;
    }
  }
  return games.reverse();
}
const cooldown = new Map<string, number>();
async function get(url: string) {
  const host = new URL(url).hostname;
  if ((cooldown.get(host) ?? 0) > Date.now())
    throw Error("Rate limited. Please wait a minute before retrying.");
  const response = await fetch(url, {
    headers: {
      "User-Agent": "LocalChessTutor/1.0",
      Accept:
        host === "lichess.org" ? "application/x-chess-pgn" : "application/json",
    },
    signal: AbortSignal.timeout(25000),
  });
  if (response.status === 429) {
    cooldown.set(host, Date.now() + 60000);
    throw Error("Rate limited. Please retry in one minute.");
  }
  if (!response.ok)
    throw Error(
      response.status === 404
        ? "Player not found."
        : "Could not fetch games (" + response.status + ").",
    );
  return response;
}
async function recent(url: URL) {
  const user = url.searchParams.get("player")?.trim();
  if (!user || !/^[a-z0-9_-]{1,50}$/i.test(user))
    throw Error("Enter a valid username.");
  const count = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("count")) || 10),
  );
  const rapid = url.searchParams.get("rapid") === "true";
  if (url.pathname === "/api/lichess") {
    const response = await get(
      "https://lichess.org/api/games/user/" +
        user +
        "?clocks=true&max=" +
        count +
        "&perfType=" +
        (rapid ? "rapid" : "bullet,blitz,rapid,classical,correspondence"),
    );
    return response.text();
  }
  const base =
    "https://api.chess.com/pub/player/" + user.toLowerCase() + "/games/";
  const { archives } = (await (await get(base + "archives")).json()) as {
    archives: string[];
  };
  const games: string[] = [];
  for (const archive of archives.reverse()) {
    const month = archive.match(/\d{4}\/\d{2}$/)?.[0];
    if (!month) continue;
    const { games: entries } = (await (await get(base + month)).json()) as {
      games: { rules: string; time_class: string; pgn: string }[];
    };
    for (const g of entries.reverse())
      if (g.rules === "chess" && (!rapid || g.time_class === "rapid"))
        games.push(g.pgn);
    if (games.length >= count) break;
  }
  return games.slice(0, count).join("\n\n");
}
let fetching = false;
export const localApi: Connect.NextHandleFunction = async (req, res, next) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!["/api/folder", "/api/lichess", "/api/chesscom"].includes(url.pathname))
    return next();
  if (
    req.method !== "GET" ||
    !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress ?? "",
    ) ||
    req.headers["sec-fetch-site"] === "cross-site"
  ) {
    res.statusCode = 403;
    res.end();
    return;
  }
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (url.pathname === "/api/folder") {
      res.end(JSON.stringify(await folderGames()));
      return;
    }
    if (fetching) throw Error("An import is already running.");
    fetching = true;
    try {
      res.end(JSON.stringify({ pgn: await recent(url) }));
    } finally {
      fetching = false;
    }
  } catch (e) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: (e as Error).message }));
  }
};
