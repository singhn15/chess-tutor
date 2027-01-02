import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { Engine } from "../src/engine.ts";
export function localEngine() {
  const child = spawn(
    process.execPath,
    ["node_modules/stockfish/bin/stockfish-19-lite-single.js"],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  return new Engine({
    send: (m) => child.stdin.write(m + "\n"),
    listen: (f) => createInterface({ input: child.stdout }).on("line", f),
    close: () => child.kill(),
  });
}
