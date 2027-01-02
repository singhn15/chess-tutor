import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, Target } from "lucide-react";
import {
  type Game,
  outcome,
  timeClass,
  major,
  opponent,
  moveNumber,
} from "./model";
import { useGames, usePrefs, useJobs } from "./store";
import { studies } from "./studies";

export function rapidGames(games: Game[]) {
  return games.filter(
    (g) =>
      g.reviews &&
      g.result !== "*" &&
      timeClass(g.control) === "Rapid" &&
      g.source !== "Practice" &&
      /^\d{4}-\d{2}-\d{2}/.test(g.date),
  );
}
export function focusIndex(g: Game, focus: number) {
  if (focus === 3) return turningPoint(g);
  return (
    g.reviews?.findIndex(
      (r, i) =>
        g.moves[i].color === g.side &&
        (focus === 2
          ? r.phase === "Opening" && major(r)
          : r.themes.includes(focus === 0 ? "Hanging pieces" : "King safety")),
    ) ?? -1
  );
}
export function turningPoint(g: Game) {
  const sign = g.side === "w" ? 1 : -1;
  return (
    g.reviews?.findIndex(
      (r, i) =>
        g.moves[i].color === g.side &&
        r.grade === "Blunder" &&
        r.before.cp * sign >= -100 &&
        r.after.cp * sign <= -150,
    ) ?? -1
  );
}
export function metrics(games: Game[]) {
  return stages.map(
    (_, i) => games.filter((g) => focusIndex(g, i) >= 0).length,
  );
}
const stages = [
  {
    title: "Keep pieces safe",
    id: "loose",
    habit:
      "Before moving, name what their last move attacked. Picture your move and check what it leaves undefended.",
  },
  {
    title: "Stop forcing replies",
    id: "defense",
    habit:
      "Before you attack, find every check your opponent could play. Look for a second attacker near your king.",
  },
  {
    title: "Reach a playable middlegame",
    id: "italian",
    habit:
      "Use one setup as White and a reply to e4 as Black. After each game, explain the first moment you left your plan.",
  },
  {
    title: "Calculate through the recapture",
    id: "defender",
    habit:
      "Compare two candidates. For each, play the strongest reply in your head, then count material after the last capture.",
  },
];
const labels = [
  "Hanging pieces",
  "King safety",
  "Opening errors",
  "Decisive swings",
];
export function Training() {
  const all = useGames();
  const games = rapidGames(all);
  const {
    target,
    studyAnswers,
    trainingStart,
    trainingFocus,
    trainingBaseline,
    trainingCue,
    change,
  } = usePrefs();
  const loading = useJobs((s) => s.loading);
  const baseline = trainingStart
    ? games.filter((g) => trainingBaseline.includes(g.id))
    : games.slice(0, 20);
  const trial = trainingStart
    ? games.filter((g) => g.date > trainingStart).slice(-20)
    : [];
  const comparison = trainingStart ? trial : games.slice(20, 40);
  const previous = metrics(baseline),
    other = metrics(comparison);
  const answers = Object.values(studyAnswers);
  const selected = stages[trainingFocus] ?? stages[0];
  const examples = [...trial, ...baseline].flatMap((g) => {
    const index = focusIndex(g, trainingFocus);
    return index < 0 ? [] : [{ g, index }];
  });
  const goal = Math.max(0, previous[trainingFocus] - 2);
  const complete = trial.length === 20;
  function start() {
    change({
      trainingStart: games[0].date,
      trainingBaseline: games.slice(0, 20).map((g) => g.id),
    });
  }
  const wins = (group: Game[]) =>
    group.length
      ? group.filter((g) => outcome(g) === "Won").length + " / " + group.length
      : "—";
  return (
    <div className="stack">
      <Link className="row accent" to="/lessons">
        <ChevronLeft />
        All lessons
      </Link>
      <section className="card pad focus stack">
        <div className="row wrap">
          <Target />
          <h2>Road to {target} · Rapid</h2>
          <Link className="button push" to="/analyze">
            Import games
          </Link>
        </div>
        <div className="row wrap">
          {stages.map((s, i) => (
            <button
              key={s.id}
              disabled={!!trainingStart && i !== trainingFocus}
              onClick={() => change({ trainingFocus: i })}
              aria-pressed={selected === s}
            >
              {s.title}
            </button>
          ))}
        </div>
        <strong>{selected.habit}</strong>
        <p>
          {baseline.length === 20
            ? "Aim for " +
              goal +
              " or fewer games flagged for " +
              labels[trainingFocus].toLowerCase() +
              " in the next 20. Your baseline is " +
              previous[trainingFocus] +
              " of 20."
            : "Import 20 completed, dated rapid games to set a baseline. You have " +
              baseline.length +
              " so far."}
        </p>
        <div className="row wrap">
          <Link className="button primary" to={"/lessons/study/" + selected.id}>
            Study this skill
            <ArrowRight />
          </Link>
          {baseline.length === 20 && !trainingStart && (
            <button onClick={start}>Start tracking 20 games</button>
          )}
          {trainingStart && (
            <button
              onClick={() =>
                change({ trainingStart: "", trainingBaseline: [] })
              }
            >
              {complete ? "Choose next focus" : "Stop tracking"}
            </button>
          )}
          {trainingStart && <strong>{trial.length} / 20 new games</strong>}
        </div>
        {trainingStart && (
          <div className="track">
            <div style={{ width: trial.length * 5 + "%" }} />
          </div>
        )}
      </section>
      <div className="pair">
        <section className="card pad stack">
          <h2>In your rapid games</h2>
          {loading ? (
            <p>Loading games…</p>
          ) : (
            <>
              <div className="metricRow">
                <small>Games flagged</small>
                <small>{trainingStart ? "Baseline" : "Last 20"}</small>
                <small>{trainingStart ? "New games" : "Prior 20"}</small>
              </div>
              {labels.map((label, i) => (
                <div
                  key={label}
                  className={
                    "metricRow " + (i === trainingFocus ? "accent" : "")
                  }
                >
                  <span>{label}</span>
                  <strong>
                    {baseline.length
                      ? previous[i] + " / " + baseline.length
                      : "—"}
                  </strong>
                  <strong>
                    {comparison.length
                      ? other[i] + " / " + comparison.length
                      : "—"}
                  </strong>
                </div>
              ))}
              <div className="metricRow">
                <span>Games won</span>
                <strong>{wins(baseline)}</strong>
                <strong>{wins(comparison)}</strong>
              </div>
              <small>
                Each game counts once per row. A decisive swing is a blunder
                that takes you from at most a pawn behind to at least 1.5 pawns
                behind. The other rows use estimated themes and opening mistakes
                or blunders.
              </small>
              {trainingStart && (
                <p>
                  Counting the first 20 analyzed rapid games dated after{" "}
                  {trainingStart}.{" "}
                  {complete
                    ? other[trainingFocus] <= goal
                      ? "Target met. Move to the next skill and keep your safety check."
                      : "Repeat this skill and review one missed threat before the next block."
                    : "Compare once you have all 20."}
                </p>
              )}
            </>
          )}
        </section>
        <section className="card pad stack">
          <h2>In each session</h2>
          <p>
            <strong>Before play · </strong>Study one decision. Explain what each
            alternative gives up and name the opponent’s best defense.
          </p>
          <p>
            <strong>During play · </strong>Play one 15+10 rapid game without
            help. Use your chosen check before committing to each move.
          </p>
          <p>
            <strong>After play · </strong>Import the game. Replay one turning
            point before revealing the engine line. Try a different reply, then
            write down one cue for the next game.
          </p>
          <label className="stack">
            My reminder for the next game
            <input
              value={trainingCue}
              placeholder="What changed on their last move?"
              maxLength={160}
              onChange={(e) => change({ trainingCue: e.target.value })}
            />
          </label>
          <h3>First choices in topic studies</h3>
          <p>
            {answers.filter(Boolean).length} correct out of {answers.length}{" "}
            tried ·{" "}
            {studies.reduce((sum, s) => sum + s.decisions.length, 0) -
              answers.length}{" "}
            unseen decisions
          </p>
          <Link className="accent" to="/lessons/study">
            Study an opening or tactic →
          </Link>
        </section>
      </div>
      <section className="card pad stack">
        <h2>Replay a decision · {labels[trainingFocus]}</h2>
        {examples.length ? (
          <div>
            {examples.slice(0, 5).map(({ g, index }) => (
              <Link
                className="row lineItem"
                key={g.id}
                to={"/analyze/" + g.id + "?ply=" + (index + 1) + "&study=1"}
              >
                <span>
                  vs {opponent(g)} · {moveNumber(g, index)}
                </span>
                <small>{g.date.slice(0, 10)}</small>
                <ArrowRight />
              </Link>
            ))}
          </div>
        ) : (
          <p>Examples appear when a game is flagged for this skill.</p>
        )}
      </section>
    </div>
  );
}
