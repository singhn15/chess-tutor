import { GameExplorer, Predict } from "./Explore";
import { Chess } from "chess.js";
import { useState, useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  ReferenceLine,
  Tooltip,
} from "recharts";
import {
  Upload,
  ChevronRight,
  ChevronLeft,
  ArrowUpDown,
  Puzzle,
  Search,
  ChevronDown,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Board, History, Dialog } from "./Board";
import {
  db,
  processQueue,
  pauseQueue,
  saveGames,
  useGames,
  usePrefs,
  useJobs,
} from "./store";
import {
  accuracy,
  avg,
  displayScore,
  major,
  moveNumber,
  opponent,
  other,
  outcome,
  own,
  position,
  timeClass,
  type Game,
} from "./model";

function Importer({
  close,
  finish,
}: {
  close: () => void;
  finish: (message: string) => void;
}) {
  const [source, setSource] = useState("Chess.com");
  const name = usePrefs((s) => s.name);
  const [user, setUser] = useState<string>();
  const username = (user ?? name).trim();
  const [count, setCount] = useState(10);
  const [rapid, setRapid] = useState(true);
  const [raw, paste] = useState("");
  const [side, choose] = useState("");
  const [busy, status] = useState("");
  const [error, setError] = useState("");
  const local = source === "PGN";
  async function submit() {
    setError("");
    status("Reading games…");
    try {
      const { detectPlayer, splitPgn, parseGame } = await import("./imports");
      let pgn = raw;
      if (!local) {
        const url = new URLSearchParams({
          player: username,
          count: String(count),
          rapid: String(rapid),
        });
        const response = await fetch(
          "/api/" +
            (source === "Chess.com" ? "chesscom" : "lichess") +
            "?" +
            url,
        );
        const data = await response.json();
        if (!response.ok) throw Error(data.error);
        pgn = data.pgn;
      }
      if (!pgn.trim())
        throw Error("No games found. Check the time control or paste a PGN.");
      const selectedPlayer = side.trim() || detectPlayer(pgn) || name;
      const player = local ? selectedPlayer : username;
      if (!player)
        throw Error("Choose your side or enter your name as shown in the PGN.");
      const records: Game[] = [];
      let skipped = 0;
      const parts = splitPgn(pgn);
      for (const [i, part] of parts.entries()) {
        try {
          records.push(parseGame(part, player, source));
        } catch {
          skipped++;
        }
        if (i % 5 === 0) {
          status("Reading game " + (i + 1) + " of " + parts.length);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      if (!records.length)
        throw Error(
          "No playable games found. Check your PGN, player name and standard chess moves.",
        );
      const added = await saveGames(records);
      finish(
        added.length +
          " added · " +
          (records.length - added.length) +
          " duplicates" +
          (skipped ? " · " + skipped + " invalid or unmatched" : ""),
      );
      processQueue();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      status("");
    }
  }
  return (
    <Dialog title="Import games" close={close}>
      <div className="row wrap">
        {["Chess.com", "Lichess", "PGN"].map((s) => (
          <button
            disabled={!!busy}
            key={s}
            aria-pressed={s === source}
            onClick={() => {
              setSource(s);
              setError("");
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {local ? (
        <>
          <label className="button">
            <Upload />
            Choose PGN files
            <input
              type="file"
              accept=".pgn,.txt"
              hidden
              multiple
              onChange={async (e) =>
                paste(
                  (
                    await Promise.all(
                      Array.from(e.target.files ?? []).map((f) => f.text()),
                    )
                  ).join("\n\n"),
                )
              }
            />
          </label>
          <textarea
            rows={7}
            placeholder="Or paste PGN here"
            value={raw}
            onChange={(e) => paste(e.target.value)}
          />
          <select
            aria-label="Your side"
            value={side.startsWith("@") ? side : ""}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Detect player by name</option>
            <option value="@white">I played White</option>
            <option value="@black">I played Black</option>
          </select>
          {!side.startsWith("@") && (
            <input
              aria-label="PGN player"
              placeholder="Player name (auto-detect for batches)"
              value={side}
              onChange={(e) => choose(e.target.value)}
            />
          )}
        </>
      ) : (
        <>
          <label>
            Username
            <input
              value={user ?? name}
              onChange={(e) => setUser(e.target.value)}
            />
          </label>
          <select
            aria-label="Number of games"
            value={count}
            onChange={(e) => setCount(+e.target.value)}
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                Last {n} games
              </option>
            ))}
          </select>
          <label className="row">
            <input
              type="checkbox"
              checked={rapid}
              onChange={() => setRapid(!rapid)}
            />
            Rapid only
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="Blunder">
          {error}
        </p>
      )}
      <button className="primary" disabled={!!busy} onClick={submit}>
        {busy || "Import and analyze"}
      </button>
    </Dialog>
  );
}
function Status() {
  const job = useJobs();
  if (job.loading) return <p>Loading your games…</p>;
  if (job.id)
    return (
      <div className="row wrap card pad">
        <div className="flex-1">
          Analyzing move {job.done} of {job.total} · {job.left} games left
          <div className="track">
            <div style={{ width: (100 * job.done) / job.total + "%" }} />
          </div>
        </div>
        <button
          onClick={(e) => {
            pauseQueue();
            e.currentTarget.textContent = "Pausing…";
          }}
        >
          Pause after game
        </button>
      </div>
    );
  return job.error ? (
    <div role="alert" className="row">
      {job.error}
      <button onClick={processQueue}>Retry</button>
    </div>
  ) : null;
}
function Library() {
  const games = useGames();
  const [show, toggle] = useState(false);
  const [message, notify] = useState("");
  const [filter, set] = useState("");
  const [time, select] = useState("");
  const [params] = useSearchParams();
  const [opening, group] = useState(params.get("opening") ?? "");
  const [limit, more] = useState(20);
  const filtered = games.filter(
    (g) =>
      (!opening || g.opening === opening) &&
      (!time || timeClass(g.control) === time) &&
      [g.white, g.black, g.opening, g.eco]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  const running = useJobs((s) => !!s.id);
  return (
    <div className="stack">
      <div className="row wrap">
        <h2>
          Game library <small> · {games.length}</small>
        </h2>
        <button className="primary push" onClick={() => toggle(true)}>
          <Upload />
          Import games
        </button>
      </div>
      <Status />
      {message && <p role="status">{message}</p>}
      {!running && games.some((g) => !g.reviews) && (
        <button onClick={processQueue}>Resume analysis</button>
      )}
      <div className="row wrap">
        <label className="row search">
          <Search />
          <input
            placeholder="Search players or openings"
            value={filter}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <select
          aria-label="Time control"
          value={time}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All speeds</option>
          {["Rapid", "Blitz", "Bullet", "Classical", "Other"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {opening && <button onClick={() => group("")}>{opening} ×</button>}
      {filtered.length ? (
        <div className="card library">
          {filtered.slice(0, limit).map((g) => {
            const my = own(g);
            return (
              <Link key={g.id} to={"/analyze/" + g.id} className="gameRow">
                <i
                  title={
                    g.side === "w" ? "You played White" : "You played Black"
                  }
                  className={"disc " + g.side}
                />
                <div>
                  <strong>vs {opponent(g)}</strong>
                  <small>{g.opening}</small>
                </div>
                <div className="gameDate">
                  {g.date.slice(0, 10)}
                  <small>
                    {g.source} · {timeClass(g.control)}
                  </small>
                </div>
                <span className={outcome(g)}>{outcome(g)}</span>
                <div>
                  {my.length ? accuracy(my) + "%" : "Pending"}
                  <small>
                    {my.length
                      ? my.filter((r) => r.grade === "Blunder").length +
                        " blunders"
                      : "Analysis"}
                  </small>
                </div>
                <ChevronRight />
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card pad">
          <p>
            {games.length
              ? "No matching games."
              : "Import completed games to review your moves with Stockfish."}
          </p>
        </div>
      )}
      {filtered.length > limit && (
        <button onClick={() => more(limit + 20)}>
          Show more
          <ChevronDown />
        </button>
      )}
      {show && (
        <Importer
          close={() => toggle(false)}
          finish={(s) => {
            notify(s);
            toggle(false);
            group("");
            set("");
            select("");
          }}
        />
      )}
    </div>
  );
}
function ReviewPage({ game: g }: { game: Game }) {
  const [params] = useSearchParams();
  const [mode, setMode] = useState(
    params.get("study") === "1" ? "predict" : "review",
  );
  const [prediction, save] = useState<string[]>([]);
  const reviews = g.reviews!;
  const errors = reviews.flatMap((r, i) =>
    major(r) && g.moves[i].color === g.side ? [i + 1] : [],
  );
  const start = Number(params.get("ply")) || errors[0] || 1;
  const [ply, setPly] = useState(Math.min(g.moves.length, Math.max(0, start)));
  const [flip, setFlip] = useState(false);
  const [step, show] = useState<number>();
  const best = step !== undefined && step >= 0;
  const exploringReply = step !== undefined && step < 0;
  function go(n: number) {
    show(undefined);
    setPly(n);
  }
  const index = Math.max(ply - 1, 0),
    r = reviews[index],
    m = g.moves[index];
  const variation = useMemo(() => {
    const chess = new Chess(position(g, exploringReply ? index + 1 : index));
    return (exploringReply ? (r.reply ?? []) : r.line).map((san) =>
      chess.move(san),
    );
  }, [r, g, index, exploringReply]);
  function close() {
    setMode("review");
    save([]);
  }
  if (mode === "predict")
    return (
      <Predict
        game={g}
        index={index}
        close={close}
        compare={(moves) => {
          save(moves);
          setMode("explore");
        }}
      />
    );
  if (mode === "explore")
    return (
      <GameExplorer
        game={g}
        index={index}
        close={close}
        prediction={prediction}
      />
    );
  const preview = step ? variation[Math.abs(step) - 1] : undefined;
  const mine = own(g);
  const prev = errors.findLast((p) => p < ply),
    next = errors.find((p) => p > ply);
  const scores = reviews.map((r, i) => ({
    ply: i + 1,
    name: moveNumber(g, i) + " " + g.moves[i].san,
    value: Math.max(-10, Math.min(10, r.after.cp / 100)),
    score: displayScore(r.after),
  }));
  return (
    <div className="stack">
      <div className="row reviewName">
        <Link to="/analyze" className="row accent">
          <ChevronLeft />
          Library
        </Link>
        <h2>
          {g.white} vs {g.black}
        </h2>
        <span className={"chip " + outcome(g)}>{outcome(g)}</span>
        <button
          className="icon push"
          title="Flip board"
          onClick={() => setFlip(!flip)}
        >
          <ArrowUpDown />
        </button>
      </div>
      <div className="studyGrid gameReview">
        <div className="stack">
          <Board
            fen={preview?.after ?? position(g, best ? index : ply)}
            orientation={flip ? other(g.side) : g.side}
            bar
            score={preview ? undefined : best || !ply ? r.before : r.after}
            last={preview ?? (best || !ply ? undefined : m)}
            arrow={best && !preview ? r.solution : undefined}
          />
          <div className="card graph">
            <div className="row wrap">
              <strong>Evaluation</strong>
              <small>White ↑ · Black ↓</small>
            </div>
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart
                data={scores}
                onClick={(s) => {
                  if (s.activeTooltipIndex != null)
                    go(Number(s.activeTooltipIndex) + 1);
                }}
              >
                <Area
                  dataKey="value"
                  type="linear"
                  stroke="#70dfa5"
                  fill="#33634e"
                  isAnimationActive={false}
                  baseValue={0}
                />
                <ReferenceLine y={0} stroke="#858993" />
                <ReferenceLine x={index} stroke="#fff" />
                <Tooltip
                  content={({ payload }) =>
                    payload?.[0] ? (
                      <span className="chip">
                        {payload[0].payload.name} · {payload[0].payload.score}
                      </span>
                    ) : null
                  }
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="stack">
          <section className="card pad stack">
            <h2>
              {g.eco} {g.opening}
            </h2>
            <p>
              {accuracy(mine)}% accuracy ·{" "}
              {avg(mine.map((m) => m.loss)).toFixed(0)} avg. loss (cp) ·{" "}
              {errors.length} errors
            </p>
            <div className="row wrap">
              <button disabled={!prev} onClick={() => go(prev!)}>
                <ChevronLeft />
                Prev error
              </button>
              <button disabled={!next} onClick={() => go(next!)}>
                Next error
                <ChevronRight />
              </button>
            </div>
            {ply > 0 ? (
              <>
                <div className="row wrap">
                  <h2>
                    {moveNumber(g, index)} {m.san}
                  </h2>
                  <strong className={r.grade}>{r.grade}</strong>
                  <small>
                    {displayScore(r.before)} → {displayScore(r.after)}
                  </small>
                </div>
                <p>{r.reason}</p>
                <div className="row wrap">
                  <button onClick={() => setMode("predict")}>
                    Test yourself
                  </button>
                  <button onClick={() => setMode("explore")}>
                    Explore both sides
                  </button>
                </div>
                <button
                  aria-pressed={best}
                  onClick={() => show(step === 0 ? undefined : 0)}
                >
                  {step === 0
                    ? "Back to played move"
                    : "Show best move · " + r.line[0]}
                </button>
                <div className="variation row wrap">
                  <small>Engine line</small>
                  {r.line.map((san, i) => (
                    <button
                      key={i}
                      onClick={() => show(i + 1)}
                      aria-pressed={step === i + 1}
                    >
                      {san}
                    </button>
                  ))}
                </div>
                {!!r.reply?.length && (
                  <div className="variation row wrap">
                    <small>After {m.san}</small>
                    {r.reply.map((san, i) => (
                      <button
                        key={i}
                        onClick={() => show(-i - 1)}
                        aria-pressed={step === -i - 1}
                      >
                        {san}
                      </button>
                    ))}
                  </div>
                )}
                {preview && (
                  <button className="quiet" onClick={() => show(undefined)}>
                    Return to game · {Math.abs(step!)} of {variation.length}
                  </button>
                )}
                {errors.includes(ply) && (
                  <Link
                    className="button primary"
                    to={"/puzzles/" + g.id + "-" + index}
                  >
                    <Puzzle />
                    Replay your mistake
                  </Link>
                )}
              </>
            ) : (
              <p>Starting position</p>
            )}
          </section>
          <History
            sans={g.moves.map((m) => m.san)}
            ply={ply}
            go={go}
            reviews={reviews}
            start={g.start}
          />
        </div>
      </div>
    </div>
  );
}
export default function Games() {
  const { id } = useParams();
  const game = useLiveQuery(() => (id ? db.games.get(id) : undefined), [id]);
  const running = useJobs((s) => !!s.id);
  if (!id) return <Library />;
  if (!game?.reviews)
    return (
      <div className="stack">
        <Link className="accent" to="/analyze">
          ‹ Game library
        </Link>
        <Status />
        {!running && <button onClick={processQueue}>Run analysis</button>}
      </div>
    );
  return <ReviewPage key={id} game={game} />;
}
