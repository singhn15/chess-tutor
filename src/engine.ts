import { Chess } from "chess.js";
import type { Search, Score } from "./model.ts";

export const difficulties = ["Beginner", "Intermediate", "Club", "Advanced"];
export const analysisNodes = 18000;
export type Transport = {
  send: (message: string) => void;
  listen: (cb: (message: string) => void) => void;
  close: () => void;
};

export function parseScore(message: string, white: boolean): Score {
  const [, type, value] = message.match(/score (cp|mate) (-?\d+)/)!;
  const sign = white ? 1 : -1;
  const score = Number(value) * sign;
  if (type === "mate")
    return { mate: score, cp: Math.sign(score) * (100000 - Math.abs(score)) };
  return { cp: score };
}
export class Engine {
  transport: Transport;
  pending?: (line: string) => void;
  reject?: (reason: Error) => void;
  ready: Promise<void>;
  constructor(transport: Transport) {
    this.transport = transport;
    transport.listen((message) => {
      for (const line of message.split("\n")) this.pending?.(line.trim());
    });
    this.ready = this.command("uci", "uciok").then(() =>
      this.command("isready", "readyok"),
    );
  }
  command(command: string, expected: string, onLine?: (line: string) => void) {
    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => this.close(), 30000);
      this.reject = (reason) => {
        clearTimeout(timeout);
        reject(reason);
      };
      this.pending = (line) => {
        onLine?.(line);
        if (line.startsWith(expected)) {
          clearTimeout(timeout);
          this.pending = undefined;
          this.reject = undefined;
          resolve();
        }
      };
      this.transport.send(command);
    });
  }
  async search(
    fen: string,
    nodes = analysisNodes,
    level = 3,
    history?: string,
  ): Promise<Search> {
    await this.ready;
    const white = fen.split(" ")[1] === "w";
    const send = this.transport.send;
    send("setoption name Skill Level value " + [0, 4, 10, 20][level]);
    send("setoption name MultiPV value " + [5, 3, 1, 1][level]);
    send("position fen " + (history ?? fen));
    let best = "";
    let score: Score | undefined;
    let pv: string[] = [];
    const options: string[] = [];
    await this.command("go nodes " + nodes, "bestmove", (line) => {
      if (line.startsWith("bestmove")) best = line.split(" ")[1];
      if (!line.includes(" pv ") || !line.includes(" score ")) return;
      const rank = Number(line.match(/multipv (\d+)/)?.[1] ?? 1);
      const moves = line.split(" pv ")[1].split(" ");
      options[rank - 1] = moves[0];
      if (rank === 1) {
        score = parseScore(line, white);
        pv = moves.slice(0, 12);
      }
    });
    if (!score || !best || best === "(none)")
      throw Error("Stockfish returned no move.");
    if (level < 2 && Math.random() < (level === 0 ? 0.62 : 0.24)) {
      const choices = options.filter(Boolean);
      best = choices[Math.floor(Math.random() * choices.length)] ?? best;
    }
    return { ...score, best, pv };
  }
  close() {
    this.reject?.(Error("Stockfish stopped. Retry the search."));
    this.transport.close();
  }
}
export function browserEngine() {
  const worker = new Worker("/engine/stockfish.js");
  const engine = new Engine({
    send: (m) => worker.postMessage(m),
    listen: (f) => (worker.onmessage = (e) => f(e.data)),
    close: () => worker.terminate(),
  });
  worker.onerror = () => engine.close();
  return engine;
}
export function terminal(chess: Chess): Search | undefined {
  if (chess.isCheckmate())
    return {
      cp: chess.turn() === "w" ? -100000 : 100000,
      mate: 0,
      best: "",
      pv: [],
    };
  if (chess.isDraw()) return { cp: 0, best: "", pv: [] };
}
