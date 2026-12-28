import { Chess, type Move, type Color, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ChevronFirst,
  ChevronLeft,
  ChevronLast,
  ChevronRight,
  Copy,
  Check,
  List,
  ChessKnight,
  X,
} from "lucide-react";
import { displayScore, other, type Review, type Score } from "./model";
import { usePrefs } from "./store";

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack pad">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon push" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
let audio: AudioContext | undefined;
export function playSound(capture = false) {
  if (!usePrefs.getState().sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = capture ? 400 : 600;
  osc.frequency.exponentialRampToValueAtTime(90, audio.currentTime + 0.055);
  gain.gain.value = 0.12;
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.09);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.1);
}
type Props = {
  fen: string;
  orientation: Color;
  onMove?: (move: Move) => void;
  arrow?: string;
  last?: { from: string; to: string };
  focus?: string;
  score?: Score;
  showThreats?: boolean;
  bar?: boolean;
};
export function Board({
  fen,
  orientation,
  onMove,
  arrow,
  last,
  focus,
  score,
  showThreats,
  bar,
}: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, select] = useState<Square>();
  const [promotion, promote] = useState<Move[]>();
  const { coords } = usePrefs();
  useEffect(() => {
    select(undefined);
    promote(undefined);
  }, [fen, onMove === undefined]);
  const styles: Record<string, CSSProperties> = {};
  const highlight = (sq: string, color: string) =>
    (styles[sq] = {
      backgroundImage: "linear-gradient(" + color + "," + color + ")",
    });
  if (last) {
    highlight(last.from, "#ffed5375");
    highlight(last.to, "#ffed5390");
  }
  for (const p of chess.board().flat()) {
    if (!p || p.color !== chess.turn()) continue;
    if (p.type === "k" && chess.isCheck()) highlight(p.square, "#ff5757aa");
    if (
      showThreats &&
      chess.isAttacked(p.square, other(p.color)) &&
      !chess.isAttacked(p.square, p.color)
    )
      styles[p.square] = { boxShadow: "inset 0 0 0 4px #eb7665" };
  }
  if (focus) highlight(focus, "#facc158f");
  if (selected && onMove) {
    highlight(selected, "#ffe1449c");
    for (const m of chess.moves({ square: selected, verbose: true }))
      styles[m.to] = {
        backgroundImage: m.captured
          ? "radial-gradient(transparent 60%, #192a2280 61%)"
          : "radial-gradient(#172b2455 22%, transparent 24%)",
      };
  }
  function attempt(from: string, to: string) {
    if (!onMove) return false;
    const matches = chess
      .moves({ square: from as Square, verbose: true })
      .filter((m) => m.to === to);
    if (!matches.length) return false;
    select(undefined);
    if (matches.length > 1) {
      promote(matches);
      return false;
    }
    onMove(matches[0]);
    return true;
  }
  const pct = 50 + 47 * Math.tanh((score?.cp ?? 0) / 480);
  return (
    <div className="boardWrap">
      {bar && (
        <div
          className={"eval " + (orientation === "b" ? "reverse" : "")}
          aria-label="Evaluation"
        >
          <div style={{ height: pct + "%" }} />
          <span className={(score?.cp ?? 0) < 0 ? "negative" : ""}>
            {score ? displayScore(score).replace("+", "") : "…"}
          </span>
        </div>
      )}
      <div className="board">
        <Chessboard
          options={{
            id: "tutor",
            position: fen,
            boardOrientation: orientation === "w" ? "white" : "black",
            showNotation: coords,
            lightSquareStyle: { backgroundColor: "#e4ebd5" },
            darkSquareStyle: { backgroundColor: "#79a084" },
            lightSquareNotationStyle: {
              color: "#60846a",
              fontWeight: 650,
              fontSize: "clamp(9px,1vw,13px)",
            },
            darkSquareNotationStyle: {
              color: "#eef4dc",
              fontWeight: 650,
              fontSize: "clamp(9px,1vw,13px)",
            },
            animationDurationInMs: 160,
            squareStyles: styles,
            allowDragging: !!onMove,
            allowDrawingArrows: false,
            canDragPiece: ({ piece }) => piece.pieceType[0] === chess.turn(),
            arrows: arrow
              ? [
                  {
                    startSquare: arrow.slice(0, 2),
                    endSquare: arrow.slice(2, 4),
                    color: "#e7a924d9",
                  },
                ]
              : [],
            onSquareClick: ({ square }) => {
              if (!onMove) return;
              if (selected && attempt(selected, square)) return;
              const sq = square as Square;
              select(
                chess.get(sq)?.color === chess.turn() && selected !== sq
                  ? sq
                  : undefined,
              );
            },
            onPieceDrop: ({ sourceSquare, targetSquare }) =>
              !!targetSquare && attempt(sourceSquare, targetSquare),
          }}
        />
      </div>
      {promotion && (
        <Dialog title="Promote your pawn" close={() => promote(undefined)}>
          {promotion.map((m) => (
            <button
              key={m.promotion}
              onClick={() => {
                promote(undefined);
                onMove?.(m);
              }}
            >
              {
                (
                  { n: "Knight", r: "Rook", q: "Queen", b: "Bishop" } as Record<
                    string,
                    string
                  >
                )[m.promotion!]
              }
            </button>
          ))}
        </Dialog>
      )}
    </div>
  );
}
export function History({
  sans,
  ply,
  go,
  reviews,
  start,
}: {
  sans: string[];
  ply: number;
  go: (n: number) => void;
  reviews?: Review[];
  start?: string;
}) {
  const active = useRef<HTMLButtonElement>(null);
  const [copied, copy] = useState(false);
  const first = start?.split(" ")[1] === "b" ? 1 : 0;
  const number = Number(start?.split(" ")[5] ?? 1);
  useEffect(() => {
    const node = active.current;
    if (node) {
      const scroll = node.closest(".movelist")!;
      scroll.scrollTop = node.offsetTop - scroll.clientHeight / 2;
    }
  }, [ply]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        document.querySelector("dialog") ||
        /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "ArrowLeft" && ply) go(ply - 1);
      if (e.key === "ArrowRight" && ply < sans.length) go(ply + 1);
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [go, ply, sans.length]);
  function cell(i: number) {
    if (!sans[i]) return <span />;
    const grade = reviews?.[i]?.grade;
    return (
      <button
        ref={i + 1 === ply ? active : null}
        className={(i + 1 === ply ? "active " : "") + (grade ?? "")}
        onClick={() => go(i + 1)}
        title={grade}
      >
        {sans[i]}
        {grade === "Blunder"
          ? " ??"
          : grade === "Mistake"
            ? " ?"
            : grade === "Inaccuracy"
              ? " ?!"
              : ""}
      </button>
    );
  }
  const rows = Array.from(
    { length: Math.ceil((sans.length + first) / 2) },
    (_, i) => i,
  );
  return (
    <section className="card history">
      <div className="row histHead">
        <List />
        <h2>Move history</h2>
        <button
          className="icon push"
          title="Copy moves"
          disabled={!sans.length}
          onClick={async () => {
            await navigator.clipboard.writeText(
              rows
                .map((i) =>
                  [
                    number + i + (i === 0 && first ? "..." : "."),
                    sans[i * 2 - first],
                    sans[i * 2 - first + 1],
                  ]
                    .filter(Boolean)
                    .join(" "),
                )
                .join(" "),
            );
            copy(true);
            setTimeout(() => copy(false), 1400);
          }}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
      {!sans.length ? (
        <div className="emptyMoves">
          <ChessKnight size={36} />
          <p>Moves will appear here</p>
        </div>
      ) : (
        <div className="movelist">
          {rows.map((i) => (
            <div key={i}>
              <span>{number + i}.</span>
              {cell(i * 2 - first)}
              {cell(i * 2 - first + 1)}
            </div>
          ))}
        </div>
      )}
      <div className="row navMoves">
        {[ChevronFirst, ChevronLeft, ChevronRight, ChevronLast].map(
          (Icon, i) => (
            <button
              className="icon"
              key={i}
              title={
                ["First position", "Previous move", "Next move", "Last move"][i]
              }
              disabled={i < 2 ? !ply : ply === sans.length}
              onClick={() => go([0, ply - 1, ply + 1, sans.length][i])}
            >
              <Icon />
            </button>
          ),
        )}
      </div>
    </section>
  );
}
