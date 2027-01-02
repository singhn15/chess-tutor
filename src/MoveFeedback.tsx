import { useEffect, useState } from "react";
import { Chess, type Move } from "chess.js";
import { browserEngine, terminal, type Engine } from "./engine";
import { displayScore, type Search } from "./model";

export type Comparison = { close: boolean; text: string; reply: string };

export function assess(
  move: Move,
  candidate: Search,
  reference: Search,
): Comparison {
  const side = move.color === "w" ? 1 : -1;
  const cost = (reference.cp - candidate.cp) * side;
  const winningMate = candidate.mate !== undefined && candidate.cp * side > 0;
  const close = winningMate || cost <= 50;
  const board = new Chess(move.after);
  const line = candidate.pv.map((uci) => board.move(uci).san);
  const text =
    candidate.mate === 0
      ? "This move also gives checkmate."
      : !candidate.best
        ? "This move draws the game."
        : winningMate
          ? "Stockfish finds a forced mate for your side."
          : cost < -50
            ? "This looks stronger than the saved line."
            : close
              ? "This looks comparable to the saved line."
              : "The saved move looks stronger. Check the opponent’s reply.";
  const reply =
    (line.length ? "One reply sequence · " + line.join(" ") + " · " : "") +
    "White’s evaluation after your move " +
    displayScore(candidate) +
    " · after the saved move " +
    displayScore(reference);
  return { close, text, reply };
}

export async function compareMoves(engine: Engine, move: Move, expected: Move) {
  async function evaluate(m: Move) {
    const end = terminal(new Chess(m.after));
    if (end) return end;
    await engine.ready;
    engine.transport.send("ucinewgame");
    return engine.search(m.after, 110000);
  }
  const candidate = await evaluate(move);
  const reference = await evaluate(expected);
  return assess(move, candidate, reference);
}

export function MoveFeedback({
  move,
  expected,
  comparison,
}: {
  move: Move;
  expected: Move;
  comparison?: Comparison;
}) {
  const [result, set] = useState<Comparison>();
  const [error, fail] = useState(false);
  useEffect(() => {
    if (comparison) return;
    let active = true;
    const engine = browserEngine();
    compareMoves(engine, move, expected)
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => {
        if (active) fail(true);
      })
      .finally(() => engine.close());
    return () => {
      active = false;
      engine.close();
    };
  }, [move, expected, comparison]);
  const feedback = comparison ?? result;
  return (
    <div role="status">
      <strong>
        {move.san} ·{" "}
        {feedback?.text ??
          (error ? "Could not check this move." : "Comparing both moves…")}
      </strong>
      {feedback && <p>{feedback.reply}</p>}
      <small>
        Explore either line or return to the exercise’s specific goal.
      </small>
    </div>
  );
}
