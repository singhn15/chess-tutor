import { mkdir, readdir, readFile, writeFile, rename } from "node:fs/promises";
import { localEngine } from "./localEngine.ts";
import { analyze, verifyPuzzles } from "../src/analysis.ts";
import { detectPlayer, parseGame, splitPgn } from "../src/imports.ts";
const dir = "chess_com_games_pgn";
const input = (
  await Promise.all(
    (await readdir(dir))
      .filter((f) => /\.pgn$/i.test(f))
      .map((f) => readFile(dir + "/" + f, "utf8")),
  )
).join("\n\n");
const player = detectPlayer(input);
if (!player) throw Error("Expected a shared player in the local games");
const games = splitPgn(input)
  .map((pgn) => parseGame(pgn, player, "Chess.com"))
  .sort((a, b) => b.date.localeCompare(a.date));
console.log(player, games.length, games[0].opening, games[0].moves.length);
await mkdir(".local", { recursive: true });
const done = new Set(await readdir(".local"));
async function run() {
  const engine = localEngine();
  try {
    await engine.ready;
    while (games.length) {
      const game = games.shift()!;
      const file = game.id + ".json";
      const cached = done.has(file) && !process.argv.includes("--refresh");
      if (cached && !process.argv.includes("--verify")) continue;
      const results = cached
        ? await verifyPuzzles(
            game,
            JSON.parse(await readFile(".local/" + file, "utf8")).reviews,
            engine,
          )
        : await analyze(game, engine);
      await writeFile(
        ".local/" + file + ".tmp",
        JSON.stringify({ side: game.side, reviews: results }),
      );
      await rename(".local/" + file + ".tmp", ".local/" + file);
      console.log(game.id, game.opening, games.length + " remaining");
    }
  } finally {
    engine.close();
  }
}
await Promise.all(
  Array.from({ length: process.argv.includes("--verify") ? 5 : 2 }, run),
);
