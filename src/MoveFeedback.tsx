import { useEffect, useState } from "react";
import { Chess, type Move } from "chess.js";
import { browserEngine, terminal } from "./engine";
import { displayScore } from "./model";

export function MoveFeedback({ move }: { move: Move }) {
  const [feedback, setFeedback] = useState("Checking the reply…");
  useEffect(() => {
    const board = new Chess(move.after);
    if (terminal(board)) {
      setFeedback(
        board.isCheckmate()
          ? "This move also gives checkmate."
          : "This move draws the game.",
      );
      return;
    }
    let active = true;
    const engine = browserEngine();
    engine
      .search(move.after, 30000)
      .then((result) => {
        if (!active) return;
        const line = result.pv.slice(0, 3).map((uci) => board.move(uci).san);
        setFeedback(
          "Stockfish continuation · " +
            line.join(" ") +
            " (" +
            displayScore(result) +
            " for White)",
        );
      })
      .catch(() => {
        if (active) setFeedback("Check your opponent’s forcing replies.");
      })
      .finally(() => engine.close());
    return () => {
      active = false;
      engine.close();
    };
  }, [move]);
  return (
    <div role="status">
      <p className="Mistake">
        {move.san} differs from the saved line. Try again.
      </p>
      <p>{feedback}</p>
    </div>
  );
}
