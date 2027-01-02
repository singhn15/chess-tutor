import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Target, ChevronRight } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Tooltip,
  YAxis,
  XAxis,
} from "recharts";
import { useGames, usePuzzles, useJobs } from "./store";
import { phases, themes, accuracy, avg, own, major, type Theme } from "./model";
const lesson: Record<Theme, number> = {
  "Hanging pieces": 3,
  "Missed forks": 11,
  "Missed pins": 12,
  "King safety": 8,
  "Time trouble": 39,
  "Missed mate": 16,
  "Slow development": 7,
  "Losing trades": 24,
};
export default function Report() {
  const games = useGames();
  const puzzles = usePuzzles(games);
  const [limit, set] = useState(0);
  const [color, select] = useState("");
  const [metric, choose] = useState("Accuracy");
  const loading = useJobs((s) => s.loading);
  const analyzed = games
    .filter((g) => g.reviews && (!color || g.side === color))
    .slice(0, limit || games.length);
  if (!analyzed.length && !color)
    return (
      <div className="stack">
        {loading ? (
          "Loading games…"
        ) : (
          <Link className="button" to="/analyze">
            Analyze your first game
            <ArrowRight />
          </Link>
        )}
      </div>
    );
  const rows = analyzed.flatMap(own);
  const patterns = themes
    .map((theme) => {
      const found = rows.filter((r) => r.themes.includes(theme));
      return {
        theme,
        count: found.length,
        weight: found.reduce((s, r) => s + Math.min(500, r.loss), 0),
      };
    })
    .sort((a, b) => b.count - a.count);
  const focus = [...patterns].sort((a, b) => b.weight - a.weight)[0];
  const lines = new Map<
    string,
    { games: number; errors: number; loss: number }
  >();
  for (const g of analyzed) {
    const entry = lines.get(g.opening) ?? { games: 0, errors: 0, loss: 0 };
    const opening = own(g).filter((r) => r.phase === "Opening");
    entry.games++;
    entry.errors += Number(opening.some(major));
    entry.loss += opening.reduce((s, r) => s + r.loss, 0);
    lines.set(g.opening, entry);
  }
  const trend = analyzed
    .map((g) => ({
      date: g.date.slice(5, 10),
      Accuracy: accuracy(own(g)),
      Rating: g.rating,
      Blunders: own(g).filter((r) => r.grade === "Blunder").length,
    }))
    .reverse();
  const samples = puzzles.filter((p) => analyzed.some((g) => g.id === p.game));
  const attempts = samples.reduce((s, p) => s + p.attempts, 0);
  const success = samples.reduce((s, p) => s + p.solves, 0);
  const clocks = analyzed.some((g) =>
    g.moves.some((m) => m.clock !== undefined),
  );
  return (
    <div className="stack">
      <div className="row wrap">
        <h2>{analyzed.length} analyzed games</h2>
        <Link className="accent" to="/lessons/plan">
          Track rapid progress →
        </Link>
        <select
          aria-label="Color"
          className="push"
          value={color}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Both colors</option>
          <option value="w">White</option>
          <option value="b">Black</option>
        </select>
        <select
          aria-label="Game range"
          value={limit}
          onChange={(e) => set(+e.target.value)}
        >
          {[0, 10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n ? "Last " + n : "All games"}
            </option>
          ))}
        </select>
      </div>
      <div className="metrics">
        {[
          ["Accuracy", accuracy(rows) + "%"],
          [
            "Blunders / game",
            (
              rows.filter((r) => r.grade === "Blunder").length /
              (analyzed.length || 1)
            ).toFixed(1),
          ],
          ["Avg. centipawn loss", Math.round(avg(rows.map((r) => r.loss)))],
          [
            "Puzzle success",
            attempts ? Math.round((100 * success) / attempts) + "%" : "—",
          ],
        ].map(([title, value]) => (
          <div key={title} className="card pad">
            <p>{title}</p>
            <h1>{value}</h1>
          </div>
        ))}
      </div>
      {focus.count > 0 && (
        <section className="card pad focus row wrap">
          <Target />
          <div className="grow">
            <small>Recommended focus</small>
            <h2>
              {focus.theme} · {focus.count} moves
            </h2>
          </div>
          <Link className="button" to={"/lessons/" + lesson[focus.theme]}>
            Start lesson
          </Link>
          <Link
            className="button primary"
            to={"/puzzles?theme=" + encodeURIComponent(focus.theme)}
          >
            Practice
            <ArrowRight />
          </Link>
        </section>
      )}
      <div className="pair">
        <section className="card pad stack">
          <h2>Accuracy by phase</h2>
          {phases.map((phase) => {
            const list = rows.filter((r) => r.phase === phase);
            return (
              <div key={phase}>
                <div className="row">
                  {phase}
                  <small>{list.length} moves</small>
                  <strong className="push">
                    {list.length ? accuracy(list) + "%" : "—"}
                  </strong>
                </div>
                <div className="track">
                  <div style={{ width: accuracy(list) + "%" }} />
                </div>
              </div>
            );
          })}
          <div className="row wrap">
            {["w", "b"].map((c) => {
              const sample = analyzed.filter((g) => g.side === c).flatMap(own);
              return (
                <span key={c} className="chip">
                  {c === "w" ? "White" : "Black"} ·{" "}
                  {sample.length ? accuracy(sample) + "%" : "—"}
                </span>
              );
            })}
          </div>
        </section>
        <section className="card pad stack">
          <div className="row">
            <h2>Progress</h2>
            <select
              className="push"
              value={metric}
              aria-label="Trend"
              onChange={(e) => choose(e.target.value)}
            >
              {["Accuracy", "Rating", "Blunders"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          {metric === "Rating" && !trend.some((t) => t.Rating) ? (
            <p>No ratings recorded.</p>
          ) : (
            <ResponsiveContainer width="100%" height={205}>
              <LineChart data={trend}>
                <XAxis
                  dataKey="date"
                  minTickGap={40}
                  fontSize={11}
                  stroke="#9da4af"
                />
                <YAxis
                  width={36}
                  domain={["auto", "auto"]}
                  fontSize={11}
                  stroke="#9da4af"
                />
                <Tooltip
                  contentStyle={{ background: "#171a1d", border: "none" }}
                />
                <Line
                  dataKey={metric}
                  stroke="#70dfa5"
                  strokeWidth={2}
                  dot={analyzed.length < 12}
                  connectNulls
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </section>
        <section className="card pad stack">
          <h2>Recurring mistakes</h2>
          {patterns.map(({ theme, count }) => (
            <Link
              key={theme}
              to={
                count
                  ? "/puzzles?theme=" + encodeURIComponent(theme)
                  : "/lessons/" + lesson[theme]
              }
              className="row lineItem"
            >
              <span>{theme}</span>
              <strong className="push">
                {theme === "Time trouble" && !clocks ? "No clocks" : count}
              </strong>
              <ChevronRight />
            </Link>
          ))}
          <small>
            A move can have several themes. Time trouble uses moves started with
            30 seconds or less.
          </small>
        </section>
        <section className="card pad stack">
          <h2>Opening lines to revisit</h2>
          <p>
            Games with an early mistake or blunder and average loss per game in
            pawns.
          </p>
          <div className="lines">
            {[...lines]
              .filter(([, v]) => v.errors)
              .sort((a, b) => b[1].errors - a[1].errors)
              .map(([name, v]) => (
                <Link
                  key={name}
                  className="row lineItem"
                  to={"/analyze?opening=" + encodeURIComponent(name)}
                >
                  <span>{name}</span>
                  <small className="push">
                    {v.errors}/{v.games} · {(v.loss / 100 / v.games).toFixed(1)}
                  </small>
                  <ChevronRight />
                </Link>
              ))}
          </div>
        </section>
      </div>
      <small>
        Accuracy averages 100 × exp(−centipawn loss / 175) over your moves.
        Themes are estimates based on the engine line and the board.
      </small>
    </div>
  );
}
