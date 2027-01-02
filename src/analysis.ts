import {
  Chess,
  type Color,
  type Square,
  type PieceSymbol,
  type Move,
} from "chess.js";
import { terminal, type Engine } from "./engine.ts";
import type { Game, Grade, Phase, Review, Search, Theme } from "./model.ts";
import { major, position, other } from "./model.ts";

export const pieceNames = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function phaseOf(chess: Chess, ply: number): Phase {
  const material = chess
    .board()
    .flat()
    .reduce(
      (sum, piece) =>
        sum +
        (piece && piece.type !== "k" && piece.type !== "p"
          ? values[piece.type]
          : 0),
      0,
    );
  return material <= 14 ? "Endgame" : ply < 20 ? "Opening" : "Middlegame";
}
export function classify(loss: number, exact: boolean): Grade {
  if (exact) return "Best";
  if (loss < 50) return "Good";
  if (loss < 100) return "Inaccuracy";
  return loss < 200 ? "Mistake" : "Blunder";
}
function pins(board: Chess, from: Square, piece: PieceSymbol, side: Color) {
  if (!"brq".includes(piece)) return false;
  for (const dx of [-1, 0, 1])
    for (const dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      if ((piece === "r" && dx && dy) || (piece === "b" && (!dx || !dy)))
        continue;
      let first = false;
      for (let n = 1; n <= 7; n++) {
        const x = from.charCodeAt(0) + dx * n,
          y = Number(from[1]) + dy * n;
        if (x < 97 || x > 104 || y < 1 || y > 8) break;
        const target = board.get((String.fromCharCode(x) + y) as Square);
        if (!target) continue;
        if (target.color === side || (target.type === "k" && !first)) break;
        if (first) {
          if (target.type === "k") return true;
          break;
        }
        first = true;
      }
    }
  return false;
}
function continuation(fen: string, search: Search) {
  const board = new Chess(fen);
  const result: string[] = [];
  for (const uci of search.pv) {
    try {
      result.push(board.move(uci).san);
    } catch {
      break;
    }
  }
  return result;
}
// Describe only features that can be verified on the board.
function bestIdea(board: Chess, move: Move, phase: Phase) {
  const piece = pieceNames[move.piece];
  if (move.san.endsWith("#")) return "delivers checkmate";
  if (move.promotion)
    return "promotes the pawn to a " + pieceNames[move.promotion];
  if (move.isKingsideCastle() || move.isQueensideCastle())
    return "moves the king off the central files and brings the rook into play";
  if (move.isEnPassant())
    return (
      "takes the pawn on " +
      move.to[0] +
      move.from[1] +
      " en passant" +
      (board.isCheck() ? " with check" : "")
    );
  if (move.captured)
    return (
      "takes the " +
      pieceNames[move.captured] +
      " on " +
      move.to +
      (move.san.endsWith("+") ? " with check" : "")
    );
  if (move.san.endsWith("+"))
    return "gives check, forcing an immediate response";
  const previous = new Chess(move.before);
  if (previous.isCheck()) return "gets the king out of check";
  if (
    previous.isAttacked(move.from, board.turn()) &&
    !board.isAttacked(move.to, board.turn())
  )
    return "moves the " + piece + " out of danger";
  const occupied = board
    .board()
    .flat()
    .filter((p) => p !== null && p.type !== "p" && p.type !== "k");
  for (const target of occupied) {
    if (
      !target ||
      !board.attackers(target.square, move.color).includes(move.to)
    )
      continue;
    if (target.color !== move.color)
      return "attacks the " + pieceNames[target.type] + " on " + target.square;
    if (
      board.isAttacked(target.square, board.turn()) &&
      !previous.isAttacked(target.square, move.color)
    )
      return "defends the " + pieceNames[target.type] + " on " + target.square;
  }
  if (
    phase === "Opening" &&
    "nb".includes(move.piece) &&
    move.from[1] === (move.color === "w" ? "1" : "8")
  )
    return "develops the " + piece + " from its starting square";
  const centers: Square[] = ["e4", "e5", "d4", "d5"];
  const controlled = centers.filter((square) =>
    board.attackers(square, move.color).includes(move.to),
  );
  if (controlled.length)
    return "brings pressure to " + controlled.join(" and ") + " in the center";
  return "places the " + piece + " on " + move.to;
}
export function review(
  game: Game,
  i: number,
  before: Search,
  after: Search,
): Review {
  const move = game.moves[i];
  const side = move.color,
    enemy = other(side);
  const fen = position(game, i);
  const board = new Chess(fen);
  const phase = phaseOf(board, i);
  const line = continuation(fen, before);
  const best = board.move(before.best);
  const exact = move.san === best.san;
  const sign = side === "w" ? 1 : -1;
  const bothMate =
    before.mate !== undefined &&
    after.mate !== undefined &&
    Math.sign(before.cp) === Math.sign(after.cp);
  const loss =
    exact || bothMate
      ? 0
      : Math.max(0, Math.min(2000, (before.cp - after.cp) * sign));
  const grade = classify(loss, exact);
  const themes: Theme[] = [];
  const notes: string[] = [];
  const add = (t: Theme, s: string) => {
    themes.push(t);
    notes.push(s);
  };
  const played = new Chess(move.fen);
  const reply = after.best ? played.move(after.best) : null;
  if (reply) played.undo();
  if (loss >= 100) {
    if (
      reply?.captured &&
      reply.captured !== "p" &&
      !played.isAttacked(reply.to, side)
    ) {
      add(
        "Hanging pieces",
        reply.san +
          " can take the undefended " +
          pieceNames[reply.captured] +
          " on " +
          reply.to +
          ".",
      );
    }
    if (
      before.mate !== undefined &&
      before.cp * sign > 0 &&
      after.mate === undefined
    )
      add(
        "Missed mate",
        best.san + " starts a forced mate in " + Math.abs(before.mate) + ".",
      );
    if (
      (after.mate !== undefined && after.cp * sign < 0) ||
      (reply?.san.endsWith("+") && after.cp * sign < 0)
    ) {
      add(
        "King safety",
        reply?.san +
          " gives " +
          (after.mate !== undefined
            ? "a forced mating attack."
            : "check. Look for forcing replies before moving."),
      );
    }
    const targets = board
      .board()
      .flat()
      .filter(
        (p) =>
          p &&
          p.color === enemy &&
          p.type !== "p" &&
          board.attackers(p.square, side).includes(best.to),
      );
    if (targets.length >= 2)
      add(
        "Missed forks",
        best.san +
          " attacks " +
          targets.map((t) => t!.square).join(" and ") +
          " at once.",
      );
    if (pins(board, best.to, best.promotion ?? best.piece, side))
      add("Missed pins", best.san + " pins a piece against the king.");
    const previous = game.moves[i - 2]?.clock;
    if (previous !== undefined && previous <= 30 && grade === "Blunder")
      add(
        "Time trouble",
        "You started the move with " + Math.ceil(previous) + " seconds left.",
      );
    if (phase === "Opening" && i >= 8) {
      const home = side === "w" ? "1" : "8";
      const left = ["b", "c", "f", "g"].filter((f) => {
        const p = played.get((f + home) as Square);
        return p?.color === side && p.type === ("bg".includes(f) ? "n" : "b");
      }).length;
      if (left >= 3 && move.from[1] !== home)
        add(
          "Slow development",
          "At least three minor pieces are still on their starting squares.",
        );
    }
    if (
      reply?.captured &&
      move.san.includes("x") &&
      move.to === reply.to &&
      !move.san.includes("=")
    ) {
      const taken = new Chess(fen).get(reply.to);
      if (taken && values[taken.type] < values[reply.captured])
        add(
          "Losing trades",
          "After " +
            reply.san +
            " the immediate exchange costs you a " +
            pieceNames[reply.captured] +
            " for a " +
            pieceNames[taken.type] +
            ". Check for another recapture.",
        );
    }
  }
  if (!notes.length || loss >= 100) {
    const idea = bestIdea(board, best, phase);
    if (!notes.some((note) => note.startsWith(best.san + " ")))
      notes.unshift(best.san + " " + idea + ".");
    if (
      reply &&
      !exact &&
      !notes.some((note) => note.includes(reply.san + " "))
    ) {
      played.move(reply);
      notes.push(
        "After " +
          move.san +
          ", " +
          reply.san +
          " " +
          bestIdea(played, reply, phase) +
          ".",
      );
    }
  }
  return {
    reply: loss >= 50 ? continuation(move.fen, after) : undefined,
    before: { cp: before.cp, mate: before.mate },
    after: { cp: after.cp, mate: after.mate },
    loss,
    grade,
    phase,
    solution: best.lan,
    line,
    themes,
    reason: notes.join(" "),
  };
}
export const puzzleNodes = 220000;

// Recheck both positions at the same depth budget, keeping repetition history.
export async function verifyPuzzles(
  game: Game,
  results: Review[],
  engine: Engine,
) {
  const board = new Chess(game.start);
  const history: string[] = [];
  async function evaluate() {
    const fen = board.fen();
    engine.transport.send("ucinewgame");
    return engine.search(
      fen,
      puzzleNodes,
      3,
      history.length ? game.start + " moves " + history.join(" ") : game.start,
    );
  }
  for (const [i, m] of game.moves.entries()) {
    const row = results[i];
    const before =
      m.color === game.side && major(row) && !row.verified
        ? await evaluate()
        : undefined;
    history.push(board.move(m.san).lan);
    if (!before) continue;
    const after =
      (i === game.moves.length - 1 ? terminal(board) : undefined) ??
      (await evaluate());
    results[i] = { ...review(game, i, before, after), verified: true };
  }
  return results;
}
export async function analyze(
  game: Game,
  engine: Engine,
  progress?: (n: number) => void,
) {
  const board = new Chess(game.start);
  const history: string[] = [];
  const results: Review[] = [];
  engine.transport.send("ucinewgame");
  let before = await engine.search(game.start);
  for (const [i, m] of game.moves.entries()) {
    history.push(board.move(m.san).lan);
    // Imported games may continue past a claimable draw by repetition.
    const after =
      (i === game.moves.length - 1 ? terminal(board) : undefined) ??
      (await engine.search(
        m.fen,
        undefined,
        3,
        game.start + " moves " + history.join(" "),
      ));
    results.push(review(game, i, before, after));
    before = after;
    progress?.(i + 1);
  }
  return verifyPuzzles(game, results, engine);
}
