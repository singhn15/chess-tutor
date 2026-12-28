import { useState, useEffect, useMemo } from "react";
import { Chess, type Color, type Move } from "chess.js";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  UserRound,
  Lightbulb,
  Undo2,
  ArrowUpDown,
  Flag,
  ChessPawn,
  ChessKnight,
  ChessRook,
  ChessQueen,
  Plus,
  SlidersHorizontal,
  GraduationCap,
  Check,
  Save,
} from "lucide-react";
import { Board, History, Dialog, playSound } from "./Board";
import { browserEngine, difficulties, terminal, type Engine } from "./engine";
import { other, type Search } from "./model";
import { pieceNames } from "./analysis";
import { usePrefs, saveGames, processQueue } from "./store";

type Session = {
  side: Color;
  level: number;
  sans: string[];
  resigned: boolean;
  started: string;
};
function fresh(side: Color, level: number): Session {
  return {
    side,
    level,
    sans: [],
    resigned: false,
    started: new Date().toISOString(),
  };
}
function load(): Session {
  return (
    JSON.parse(localStorage.getItem("practice") ?? "null") ?? fresh("w", 0)
  );
}
function replay(sans: string[]) {
  const chess = new Chess();
  for (const san of sans) chess.move(san);
  return chess;
}
function Player({
  me,
  level,
  turn,
  label,
}: {
  me: boolean;
  level: number;
  turn: boolean;
  label: string;
}) {
  const { rating } = usePrefs();
  return (
    <div className="row player">
      <div className={"avatar " + (me ? "human" : "bot")}>
        {me ? <UserRound /> : <Bot />}
      </div>
      <strong>{me ? "You" : "Stockfish"}</strong>
      {me ? (
        <span className="muted">{rating}</span>
      ) : (
        <span className="chip">{difficulties[level]}</span>
      )}
      {turn && (
        <span className="row turn push">
          <i />
          {label}
        </span>
      )}
    </div>
  );
}
export function Play() {
  const prefs = usePrefs();
  const [game, setGame] = useState(load);
  const { side, level, sans } = game;
  const [color, setColor] = useState<string>(side);
  const [difficulty, setDifficulty] = useState(level);
  const [flip, setFlip] = useState(false);
  const [ply, go] = useState(sans.length);
  const [ask, confirm] = useState("");
  const [hint, setHint] = useState(0);
  const [warning, warn] = useState<Move>();
  const [search, setSearch] = useState<{ fen: string; result: Search }>();
  const [error, setError] = useState("");
  const [retry, restart] = useState(0);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const chess = useMemo(() => replay(sans.slice(0, ply)), [sans, ply]);
  const fen = chess.fen();
  const info = search?.fen === fen ? search.result : undefined;
  const last = chess.history({ verbose: true }).at(-1);
  const live = ply === sans.length;
  const end = terminal(chess);
  const over = live && (game.resigned || !!end);
  const mine = side === chess.turn();
  const orientation = flip ? other(side) : side;
  const canMove =
    live &&
    mine &&
    !over &&
    !busy &&
    (!prefs.coach || !prefs.warnings || !!info || !!error);
  const label = chess.isCheckmate()
    ? mine
      ? "Checkmate · You lost"
      : "Checkmate · You won"
    : game.resigned
      ? "You resigned"
      : chess.isStalemate()
        ? "Stalemate"
        : chess.isThreefoldRepetition()
          ? "Draw by repetition"
          : chess.isInsufficientMaterial()
            ? "Insufficient material"
            : "Draw";
  useEffect(() => {
    localStorage.setItem("practice", JSON.stringify(game));
  }, [game]);
  function commit(m: Move) {
    playSound(!!m.captured);
    warn(undefined);
    setSaved("");
    setGame({ ...game, sans: [...sans, m.san] });
    go(sans.length + 1);
  }
  useEffect(() => {
    let stopped = false;
    let engine: Engine | undefined;
    setSearch(undefined);
    setHint(0);
    setError("");
    warn(undefined);
    if (end) {
      setSearch({ fen, result: end });
      return;
    }
    async function run() {
      try {
        engine = browserEngine();
        const history =
          new Chess().fen() +
          (ply
            ? " moves " +
              chess
                .history({ verbose: true })
                .map((m) => m.lan)
                .join(" ")
            : "");
        const data = await engine.search(fen, 24000, 3, history);
        if (stopped) return;
        setSearch({ fen, result: data });
        if (!mine && live && !over) {
          const move = await engine.search(
            fen,
            [1500, 5000, 18000, 120000][level],
            level,
            history,
          );
          await new Promise((r) => setTimeout(r, 450));
          if (!stopped) commit(new Chess(fen).move(move.best));
        }
      } catch (e) {
        if (!stopped) setError(String(e));
      } finally {
        engine?.close();
      }
    }
    run();
    return () => {
      stopped = true;
      engine?.close();
    };
  }, [chess, game, retry]);
  async function play(m: Move) {
    if (prefs.coach && prefs.warnings && info && m.lan !== info.best) {
      const endPosition = terminal(replay([...sans, m.san]));
      const engine = endPosition ? undefined : browserEngine();
      setBusy(true);
      try {
        const result = endPosition ?? (await engine!.search(m.after));
        if ((info.cp - result.cp) * (side === "w" ? 1 : -1) >= 200) {
          warn(m);
          return;
        }
      } catch (e) {
        setError(String(e));
        return;
      } finally {
        engine?.close();
        setBusy(false);
      }
    }
    commit(m);
  }
  function start() {
    const next =
      color === "random" ? (Math.random() < 0.5 ? "w" : "b") : (color as Color);
    setGame(fresh(next, difficulty));
    setFlip(false);
    go(0);
    confirm("");
    setSaved("");
  }
  function undo() {
    const previous = sans.slice(0, sans.length - (mine ? 2 : 1));
    setGame({ ...game, sans: previous, resigned: false });
    go(previous.length);
    setSaved("");
  }
  async function save(open = false) {
    try {
      const full = replay(sans);
      const white = side === "w";
      const stamp = game.started;
      const name = prefs.name || "You";
      const result = game.resigned
        ? white
          ? "0-1"
          : "1-0"
        : full.isCheckmate()
          ? full.turn() === "w"
            ? "0-1"
            : "1-0"
          : full.isDraw()
            ? "1/2-1/2"
            : "*";
      full.header(
        "Event",
        "Practice",
        "White",
        white ? name : "Stockfish",
        "Black",
        white ? "Stockfish" : name,
        "Result",
        result,
        "Date",
        stamp.slice(0, 10).replaceAll("-", "."),
        "UTCTime",
        stamp.slice(11, 19),
      );
      const { parseGame } = await import("./imports");
      const record = parseGame(
        full.pgn(),
        white ? "@white" : "@black",
        "Practice",
      );
      await saveGames([record]);
      setSaved(record.id);
      processQueue();
      if (open) navigate("/analyze/" + record.id);
    } catch (e) {
      setError(String(e));
    }
  }
  const suggested = info?.best ? new Chess(fen).move(info.best) : undefined;
  const tips = suggested
    ? [
        suggested.captured
          ? "Look for a capture."
          : suggested.san.includes("#")
            ? "Can you deliver mate?"
            : suggested.san.includes("+")
              ? "Can you give check?"
              : chess.isCheck()
                ? "Look for a way out of check."
                : suggested.san.startsWith("O-")
                  ? "Look for a way to protect your king."
                  : chess.isAttacked(suggested.from, other(side))
                    ? "One of your pieces is under attack."
                    : ply < 16
                      ? "Look for a move that improves your control of the center."
                      : "Which piece could move to a more active square?",
        "Look for a move with your " + pieceNames[suggested.piece] + ".",
        "Try moving the piece on " + suggested.from + ".",
        "Stockfish suggests " + suggested.san + ".",
      ]
    : [];
  const actions = [
    {
      title: "Hint",
      icon: Lightbulb,
      disabled: !canMove || !info,
      click: () => setHint(prefs.coach ? (hint + 1) % 5 : hint ? 0 : 4),
    },
    {
      title: "Takeback",
      icon: Undo2,
      disabled: busy || !live || sans.length <= (side === "b" ? 1 : 0),
      click: undo,
    },
    {
      title: "Flip board",
      icon: ArrowUpDown,
      disabled: false,
      click: () => setFlip(!flip),
    },
    {
      title: "Resign",
      icon: Flag,
      disabled: busy || over || !live || !sans.length,
      click: () => confirm("Resign"),
    },
  ];
  const player = (who: Color) => (
    <Player
      me={who === side}
      level={level}
      turn={live && !over && chess.turn() === who}
      label={
        busy
          ? "Checking…"
          : mine
            ? chess.isCheck()
              ? "In check"
              : "Your turn"
            : "Thinking…"
      }
    />
  );
  return (
    <div className="playGrid">
      <div className="playBoard">
        {player(other(orientation))}
        <Board
          fen={fen}
          last={last}
          bar={prefs.evalBar}
          orientation={orientation}
          onMove={canMove ? play : undefined}
          score={ply === 0 ? { cp: 0 } : info}
          focus={hint === 3 ? suggested?.from : undefined}
          arrow={hint === 4 ? suggested?.lan : undefined}
          showThreats={prefs.coach && prefs.threats && canMove}
        />
        {player(orientation)}
      </div>
      <div className="playPanel">
        <section className="card setup">
          <div className="row">
            <SlidersHorizontal />
            <h2>Game setup</h2>
          </div>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="difficulty">
              {[ChessPawn, ChessKnight, ChessRook, ChessQueen].map(
                (Icon, i) => (
                  <button
                    key={i}
                    aria-pressed={difficulty === i}
                    onClick={() => setDifficulty(i)}
                  >
                    <Icon />
                    {difficulties[i]}
                  </button>
                ),
              )}
            </div>
          </fieldset>
          <fieldset>
            <legend>Play as</legend>
            <div className="sides">
              {["w", "b", "random"].map((c, i) => (
                <button
                  key={c}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                >
                  <i className={"disc " + c} />
                  {["White", "Black", "Random"][i]}
                </button>
              ))}
            </div>
          </fieldset>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              !over && sans.length ? confirm("New game") : start()
            }
          >
            <Plus />
            New game
          </button>
        </section>
        <div className="card actions">
          {actions.map(({ title, icon: Icon, disabled, click }) => (
            <button key={title} onClick={click} disabled={disabled}>
              <Icon />
              {title}
            </button>
          ))}
        </div>
        {error ? (
          <button onClick={() => restart(retry + 1)}>{error} · Retry</button>
        ) : over ? (
          <div className="card pad stack">
            <h2>{label}</h2>
            <button
              className="primary"
              disabled={!sans.length}
              onClick={() => save(true)}
            >
              Analyze game
            </button>
          </div>
        ) : hint && canMove ? (
          <button className="hint" onClick={() => setHint(0)}>
            <GraduationCap />
            {tips[hint - 1]} ×
          </button>
        ) : !live ? (
          <button onClick={() => go(sans.length)}>Return to game</button>
        ) : null}
        <History
          sans={sans}
          ply={ply}
          go={(n) => {
            if (!busy) go(n);
          }}
        />
        {sans.length > 0 && !over && (
          <button
            className="quiet save"
            disabled={!!saved || busy}
            onClick={() => save()}
          >
            {saved ? <Check /> : <Save />}
            {saved ? "Saved to Analyze Games" : "Save game"}
          </button>
        )}
      </div>
      {ask && (
        <Dialog title={ask + "?"} close={() => confirm("")}>
          <p>
            {ask === "Resign"
              ? "This ends your practice game."
              : "Starting over replaces your current practice game."}
          </p>
          <div className="row">
            <button onClick={() => confirm("")}>Cancel</button>
            <button
              className="primary push"
              onClick={() => {
                if (ask === "Resign") {
                  setGame({ ...game, resigned: true });
                  confirm("");
                } else start();
              }}
            >
              {ask}
            </button>
          </div>
        </Dialog>
      )}
      {warning && (
        <Dialog title="Check that move" close={() => warn(undefined)}>
          <p>
            Stockfish sees a large loss after {warning.san}. Check your
            opponent’s forcing replies.
          </p>
          <button className="primary" onClick={() => warn(undefined)}>
            Think again
          </button>
          <button onClick={() => commit(warning)}>Play anyway</button>
        </Dialog>
      )}
    </div>
  );
}
