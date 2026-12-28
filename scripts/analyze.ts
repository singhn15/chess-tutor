import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdir, readdir, readFile, writeFile, rename } from "node:fs/promises";
import { Engine } from "../src/engine.ts";
import { analyze } from "../src/analysis.ts";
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
  const child = spawn(
    process.execPath,
    ["node_modules/stockfish/bin/stockfish-19-lite-single.js"],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const engine = new Engine({
    send: (m) => child.stdin.write(m + "\n"),
    listen: (f) => createInterface({ input: child.stdout }).on("line", f),
    close: () => child.kill(),
  });
  try {
    await engine.ready;
    while (games.length) {
      const game = games.shift()!;
      const file = game.id + ".json";
      if (done.has(file) && !process.argv.includes("--refresh")) continue;
      const results = await analyze(game, engine);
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
await Promise.all([run(), run()]);
