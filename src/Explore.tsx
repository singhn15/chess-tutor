import { useEffect, useMemo, useState } from "react";
import { Chess, type Color, type Move } from "chess.js";
import { Undo2, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Board } from "./Board";
import { browserEngine, terminal } from "./engine";
import { pieceNames } from "./analysis";
import { displayScore, type Search, position, type Game } from "./model";

export type Branch = { title: string; moves: string[]; note?: string };
const points = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function material(board: Chess) {
  return board
    .board()
    .flat()
    .reduce(
      (sum, p) => (p ? sum + (p.color === "w" ? 1 : -1) * points[p.type] : sum),
      0,
    );
}
function describe(move: Move, board: Chess) {
  if (board.isCheckmate()) return move.san + " ends the game in checkmate.";
  if (board.isStalemate())
    return "The king has no legal move and is out of check. Stalemate.";
  if (board.isInsufficientMaterial())
    return move.san + " leaves insufficient material to mate. Draw.";
  const previous = new Chess(move.before);
  const facts: string[] = [];
  if (move.captured)
    facts.push(
      move.isEnPassant()
        ? "takes the pawn on " + move.to[0] + move.from[1] + " en passant"
        : "takes the " + pieceNames[move.captured] + " on " + move.to,
    );
  if (move.promotion) facts.push("promotes to a " + pieceNames[move.promotion]);
  if (board.isCheck()) facts.push("gives check");
  if (move.isKingsideCastle() || move.isQueensideCastle())
    facts.push(
      "moves the king off the center files and brings the rook into play",
    );
  for (const p of board.board().flat()) {
    if (!p || p.type === "k" || p.square === move.to) continue;
    const newlyAttacked =
      board.attackers(p.square, move.color).includes(move.to) &&
      !previous.attackers(p.square, move.color).includes(move.from);
    if (!newlyAttacked) continue;
    if (p.color !== move.color && p.type !== "p")
      facts.push("attacks the " + pieceNames[p.type] + " on " + p.square);
    if (p.color === move.color && board.isAttacked(p.square, board.turn()))
      facts.push(
        "guards the attacked " + pieceNames[p.type] + " on " + p.square,
      );
  }
  if (move.captured || move.piece !== "p") {
    for (const p of board.board().flat()) {
      if (!p || p.type === "k" || p.square === move.to) continue;
      const defender =
        p.color === move.color
          ? move.from
          : move.captured
            ? move.to
            : undefined;
      if (
        !defender ||
        !previous.attackers(p.square, p.color).includes(defender)
      )
        continue;
      if (
        board.isAttacked(p.square, p.color === "w" ? "b" : "w") &&
        !board.isAttacked(p.square, p.color)
      )
        facts.push(
          "leaves the " +
            pieceNames[p.type] +
            " on " +
            p.square +
            " undefended",
        );
    }
  }
  if (
    !facts.length &&
    previous.isAttacked(move.from, board.turn()) &&
    !board.isAttacked(move.to, board.turn())
  )
    facts.push("moves the " + pieceNames[move.piece] + " out of attack");
  if (!facts.length && previous.isCheck()) facts.push("gets out of check");
  const first = facts.length
    ? move.san + " " + facts.slice(0, 3).join(" and ") + "."
    : move.san +
      " moves the " +
      pieceNames[move.piece] +
      " from " +
      move.from +
      " to " +
      move.to +
      ".";
  const replies = board.moves({ verbose: true });
  const capture = replies.find((m) => m.to === move.to && m.captured);
  const follow =
    replies.length === 1
      ? " The only legal reply is " + replies[0].san + "."
      : capture
        ? " Check the possible capture " + capture.san + "."
        : "";
  return first + follow;
}
function Recommendation({
  fen,
  onPlay,
}: {
  fen: string;
  onPlay: (m: Move) => void;
}) {
  const [result, set] = useState<Search>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const board = new Chess(fen);
    const end = terminal(board);
    if (end) {
      set(end);
      return;
    }
    let active = true;
    const engine = browserEngine();
    engine
      .search(fen, 160000)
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
  }, [fen]);
  if (failed) return <p>Engine unavailable. You can still play both sides.</p>;
  if (!result) return <small>Checking the position…</small>;
  if (!result.best) return <p>{result.mate === 0 ? "Checkmate" : "Draw"}</p>;
  const board = new Chess(fen);
  const move = board.move(result.best);
  return (
    <div className="stack suggestion">
      <small>Stockfish · {displayScore(result)} from White’s side</small>
      <p>{describe(move, board)}</p>
      <button onClick={() => onPlay(move)}>
        Play {move.san}
        <ChevronRight />
      </button>
    </div>
  );
}
export function Explore({
  startAt = 0,
  fen,
  orientation,
  branches,
  close,
  initial = 0,
}: {
  fen: string;
  orientation: Color;
  branches: Branch[];
  close: () => void;
  initial?: number;
  startAt?: number;
}) {
  const [branchIndex, choose] = useState(initial);
  const [suggest, ask] = useState(startAt > 0);
  const branch = branches[branchIndex];
  const moves = useMemo(() => {
    const board = new Chess(fen);
    return branch.moves.map((san) => board.move(san));
  }, [branch, fen]);
  const [played, update] = useState<Move[]>(() => moves.slice(0, startAt));
  const last = played.at(-1);
  const current = last?.after ?? fen;
  const board = new Chess(current);
  const balance = material(board);
  const difference = balance - material(new Chess(fen));
  const aligned = played.every((m, i) => m.lan === moves[i]?.lan);
  function jump(n: number) {
    update(moves.slice(0, n));
    ask(false);
  }
  function play(m: Move) {
    update([...played, m]);
    ask(true);
  }
  return (
    <div className="stack">
      <div className="row wrap">
        <button className="quiet" onClick={close}>
          <ChevronLeft />
          Back
        </button>
        <h2>Explore the position</h2>
      </div>
      <div className="studyGrid explore">
        <div className="stack">
          <Board
            fen={current}
            orientation={orientation}
            onMove={board.isGameOver() ? undefined : play}
            last={last}
          />
          <div className="row wrap">
            <button title="Reset position" onClick={() => jump(0)}>
              <RotateCcw />
              Reset
            </button>
            <button
              disabled={!played.length}
              onClick={() => {
                update(played.slice(0, -1));
                ask(false);
              }}
            >
              <Undo2 />
              Undo
            </button>
            <button
              className="primary push"
              disabled={!aligned || played.length >= moves.length}
              onClick={() => jump(played.length + 1)}
            >
              Next move
              <ChevronRight />
            </button>
          </div>
        </div>
        <section className="card pad stack fit">
          <div className="row wrap">
            {branches.map((b, i) => (
              <button
                key={i}
                aria-pressed={branchIndex === i}
                onClick={() => {
                  choose(i);
                  update([]);
                  ask(false);
                }}
              >
                {b.title}
              </button>
            ))}
          </div>
          <div className="row wrap variation">
            {moves.map((m, i) => (
              <button
                key={i}
                aria-pressed={aligned && played.length === i + 1}
                onClick={() => jump(i + 1)}
              >
                {m.san}
              </button>
            ))}
          </div>
          {aligned && branch.note && <p>{branch.note}</p>}
          <strong>
            {board.isGameOver()
              ? "Final position"
              : board.turn() === "w"
                ? "White to move"
                : "Black to move"}
          </strong>
          {!aligned && (
            <small>Your line · {played.map((m) => m.san).join(" ")}</small>
          )}
          <p>
            {last
              ? describe(last, board)
              : "Step through a line or play either side on the board. Try a different defense before deciding whether the idea works."}
          </p>
          <small>
            Material change since the start ·{" "}
            {difference === 0
              ? "0 points"
              : (difference > 0 ? "White" : "Black") +
                " +" +
                Math.abs(difference)}{" "}
            {board.isGameOver()
              ? ""
              : "· " + board.moves().length + " legal replies"}
          </small>
          <small>
            Material on the board ·{" "}
            {balance === 0
              ? "Level"
              : (balance > 0 ? "White" : "Black") +
                " +" +
                Math.abs(balance)}{" "}
            · Approximate piece values
          </small>
          {played.some((m) => m.captured) && (
            <p>
              {(["w", "b"] as const).map((c) => {
                const lost = played
                  .filter((m) => m.color !== c && m.captured)
                  .map((m) => pieceNames[m.captured!]);
                return lost.length ? (
                  <span key={c}>
                    {c === "w" ? "White" : "Black"} lost {lost.join(", ")}.{" "}
                  </span>
                ) : null;
              })}
            </p>
          )}
          {suggest ? (
            <Recommendation key={current} fen={current} onPlay={play} />
          ) : (
            !board.isGameOver() && (
              <button onClick={() => ask(true)}>What could happen next?</button>
            )
          )}
        </section>
      </div>
    </div>
  );
}

export function GameExplorer({
  game: g,
  index,
  close,
  prediction = [],
}: {
  game: Game;
  index: number;
  close: () => void;
  prediction?: string[];
}) {
  const r = g.reviews![index];
  const branches: Branch[] = [
    { title: "Suggested line", moves: r.line, note: r.reason },
    {
      title: "Game move",
      moves: [g.moves[index].san, ...(r.reply ?? [])],
      note: "Start with the move played in the game. The following moves show one possible response from Stockfish.",
    },
    {
      title: "Actual game",
      moves: g.moves.slice(index, index + 12).map((m) => m.san),
      note: "These moves were played in the game. Where could the other side have improved?",
    },
  ];
  if (prediction.length)
    branches.unshift({
      title: "Your idea",
      moves: prediction,
      note: "Compare the reply you expected with the engine suggestion. Try both on the board and count what remains after the captures.",
    });
  return (
    <Explore
      fen={position(g, index)}
      orientation={g.side}
      branches={branches}
      close={close}
      startAt={prediction.length === 2 ? 1 : prediction.length}
    />
  );
}

export function Predict({
  game: g,
  index,
  close,
  compare,
}: {
  game: Game;
  index: number;
  close: () => void;
  compare: (moves: string[]) => void;
}) {
  const [moves, update] = useState<Move[]>([]);
  const last = moves.at(-1);
  const previous = g.moves[index - 1];
  const start = position(g, index);
  const end = last && new Chess(last.after).isGameOver();
  return (
    <div className="studyGrid">
      <Board
        fen={last?.after ?? start}
        last={last ?? previous}
        orientation={g.moves[index].color}
        onMove={
          moves.length < 2 && !end ? (m) => update([...moves, m]) : undefined
        }
      />
      <section className="card pad stack fit">
        <h2>Test yourself</h2>
        {previous && <small>Last move · {previous.san}</small>}
        {moves.length === 0 ? (
          <>
            <strong>
              {g.moves[index].color === "w" ? "White" : "Black"} to move
            </strong>
            <p>
              What changed on the last move? Look for checks, captures and loose
              pieces. Play your candidate on the board.
            </p>
          </>
        ) : (
          <>
            <strong>Your idea · {moves.map((m) => m.san).join(" ")}</strong>
            {moves.length === 1 && !end ? (
              <p>
                Switch sides. Play the strongest reply you can find against your
                move.
              </p>
            ) : (
              <p>
                Did the reply change your plan? Explain what each side gains
                before comparing.
              </p>
            )}
            <button onClick={() => update(moves.slice(0, -1))}>Undo</button>
            <button
              className="primary"
              onClick={() => compare(moves.map((m) => m.san))}
            >
              Compare lines
            </button>
          </>
        )}
        <button onClick={close}>Show game review</button>
      </section>
    </div>
  );
}
