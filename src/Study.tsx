import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronLeft,
  CheckCircle,
  BookOpen,
  Swords,
} from "lucide-react";
import { Board } from "./Board";
import { Explore } from "./Explore";
import { studies, studyPosition, type Study } from "./studies";
import { useGames, usePrefs } from "./store";
import { major, opponent, moveNumber, type Game } from "./model";

export function studyExamples(study: Study, games: Game[]) {
  return games.flatMap((g) => {
    if (study.opening && !g.opening.startsWith(study.opening)) return [];
    const index = g.reviews?.findIndex(
      (r, i) =>
        g.moves[i].color === g.side &&
        (study.theme
          ? r.themes.includes(study.theme)
          : r.phase === "Opening" && major(r)),
    );
    return index !== undefined && index >= 0 ? [{ game: g, index }] : [];
  });
}

export function TopicList() {
  const games = useGames();
  const { studyAnswers } = usePrefs();
  return (
    <div className="pair">
      {["Openings", "Tactics"].map((category, i) => (
        <section className="card pad stack" key={category}>
          <h2 className="row">
            {i ? <Swords /> : <BookOpen />}
            {category}
          </h2>
          <div>
            {studies
              .filter((s) => Boolean(s.opening) === (i === 0))
              .map((s) => {
                const count = studyExamples(s, games).length;
                const answered = s.decisions.filter(
                  (_, n) => studyAnswers[s.id + "-" + n] !== undefined,
                ).length;
                return (
                  <Link
                    key={s.id}
                    className="lineItem row topicRow"
                    to={"/lessons/study/" + s.id}
                  >
                    <div>
                      <strong>{s.title}</strong>
                      <p>{s.goal}</p>
                      <small>
                        {answered}/{s.decisions.length} decisions · {count}{" "}
                        games to review
                      </small>
                    </div>
                    <ArrowRight className="push" />
                  </Link>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
function DecisionView({
  study,
  index,
  advance,
}: {
  study: Study;
  index: number;
  advance: () => void;
}) {
  const { studyAnswers, change } = usePrefs();
  const games = useGames();
  const d = study.decisions[index];
  const start = studyPosition(d.setup);
  const [answer, set] = useState<number>();
  const [message, say] = useState("");
  const [idea, tryMove] = useState<string>();
  const [explore, open] = useState<number>();
  const [step, show] = useState(0);
  const [setup, watch] = useState(false);
  const chosen = answer === undefined ? undefined : d.choices[answer];
  const moves = chosen?.[1].split(" ").map((san) => start.move(san)) ?? [];
  const initial = moves[0]?.before ?? start.fen();
  const orientation = moves[0]?.color ?? start.turn();
  const last = moves[step - 1];
  const key = study.id + "-" + index;
  function choose(i: number) {
    if (studyAnswers[key] === undefined)
      change({ studyAnswers: { ...studyAnswers, [key]: i === d.answer } });
    tryMove(undefined);
    set(i);
    show(1);
    say("");
  }
  if (setup)
    return (
      <Explore
        fen={studyPosition("").fen()}
        orientation={orientation}
        branches={[
          {
            title: "Opening moves",
            moves: d.setup.split(" "),
            note: study.goal,
          },
        ]}
        close={() => watch(false)}
      />
    );
  if (explore !== undefined)
    return (
      <Explore
        fen={initial}
        orientation={orientation}
        initial={explore}
        startAt={idea ? 1 : 0}
        close={() => open(undefined)}
        branches={[
          ...d.choices,
          ...(d.variations ?? []),
          ...(idea
            ? [
                [
                  "Your idea",
                  idea,
                  "Compare the next reply with the two plans.",
                ],
              ]
            : []),
        ].map(([title, line, note]) => ({
          title,
          moves: line.split(" "),
          note,
        }))}
      />
    );
  const examples = studyExamples(study, games);
  return (
    <div className="stack">
      <div className="studyGrid">
        <div className="stack">
          <Board
            fen={last?.after ?? initial}
            orientation={orientation}
            last={last}
            onMove={
              chosen
                ? undefined
                : (move) => {
                    const match = d.choices.findIndex(
                      (c) => c[1].split(" ")[0] === move.san,
                    );
                    if (
                      match >= 0 &&
                      d.choices[0][1].split(" ")[0] ===
                        d.choices[1][1].split(" ")[0]
                    )
                      say(
                        "Both variations start with " +
                          move.san +
                          ". Pick the reply you expect below.",
                      );
                    else if (match >= 0) choose(match);
                    else {
                      tryMove(move.san);
                      say(
                        "Your move is outside the two examples. You can test it before choosing a plan.",
                      );
                    }
                  }
            }
          />
          {chosen && (
            <div className="row wrap variation">
              <button aria-pressed={!step} onClick={() => show(0)}>
                Start
              </button>
              {moves.map((m, i) => (
                <button
                  key={i}
                  aria-pressed={step === i + 1}
                  onClick={() => show(i + 1)}
                >
                  {m.san}
                </button>
              ))}
              <button
                className="push"
                disabled={step === moves.length}
                onClick={() => show(step + 1)}
              >
                Next move
              </button>
            </div>
          )}
        </div>
        <section className="card pad stack fit">
          <small>
            {orientation === "w" ? "White" : "Black"} · Decision {index + 1} of{" "}
            {study.decisions.length}
          </small>
          <h2>{d.title}</h2>
          {study.opening && (
            <button onClick={() => watch(true)}>
              Replay from move one · {d.setup}
            </button>
          )}
          <p className="task">{d.question}</p>
          <small>
            Choose the plan that answers the question. Other moves can also be
            sound.
          </small>
          {message && <p>{message}</p>}
          {idea && (
            <button
              onClick={() =>
                open(d.choices.length + (d.variations?.length ?? 0))
              }
            >
              Test {idea} against Stockfish
            </button>
          )}
          {d.choices.map(([label, line], i) => (
            <button
              key={i}
              aria-pressed={answer === i}
              onClick={() => choose(i)}
            >
              {label} · {line.split(" ")[0]}
            </button>
          ))}
          {chosen && (
            <>
              <strong className={answer === d.answer ? "accent" : ""}>
                {answer === d.answer
                  ? "That fits the goal"
                  : "Compare with " + d.choices[d.answer][0].toLowerCase()}
              </strong>
              <p>{chosen[2]}</p>
              <p className="principle">{d.principle}</p>
              {d.variations?.map(([title], i) => (
                <button key={title} onClick={() => open(d.choices.length + i)}>
                  {title}
                </button>
              ))}
              <button onClick={() => open(answer)}>Try another reply</button>
              {index < study.decisions.length - 1 ? (
                <button className="primary" onClick={advance}>
                  Next decision
                  <ArrowRight />
                </button>
              ) : (
                <Link className="button primary" to="/lessons/plan">
                  Check your progress
                </Link>
              )}
            </>
          )}
        </section>
      </div>
      {!!examples.length && (
        <section className="card pad stack">
          <h2>Find the idea in your games</h2>
          <p>
            Pause before your move. Name the opponent’s threat and predict their
            best reply to your candidate.
          </p>
          <div>
            {examples.slice(0, 4).map(({ game, index }) => (
              <Link
                className="lineItem row exampleRow"
                key={game.id}
                to={"/analyze/" + game.id + "?ply=" + (index + 1) + "&study=1"}
              >
                vs {opponent(game)} · {moveNumber(game, index)}{" "}
                <small>{game.opening}</small>
                <ArrowRight className="push" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
export default function StudyPage() {
  const { topic } = useParams();
  const study = studies.find((s) => s.id === topic);
  const [params, update] = useSearchParams();
  const index = Math.max(
    0,
    study?.decisions.findIndex(
      (_, i) => i + 1 === Number(params.get("decision")),
    ) ?? 0,
  );
  const { studyAnswers } = usePrefs();
  if (!study)
    return (
      <div className="stack">
        <Link className="row accent" to="/lessons">
          <ChevronLeft />
          All lessons
        </Link>
        <h2>Study a topic</h2>
        <p>
          Choose a plan, compare how your opponent can respond and test a
          different move. Your plan records the first choice you make in each
          position.
        </p>
        <TopicList />
      </div>
    );
  function go(i: number) {
    update({ decision: String(i + 1) });
    window.scrollTo(0, 0);
  }
  return (
    <div className="stack">
      <Link className="row accent" to="/lessons/study">
        <ChevronLeft />
        All topics
      </Link>
      <div className="row wrap">
        <h2>{study.title}</h2>
        <div className="row wrap push variation">
          {study.decisions.map((d, i) => (
            <button
              key={i}
              title={d.title}
              aria-pressed={i === index}
              onClick={() => go(i)}
            >
              {studyAnswers[study.id + "-" + i] !== undefined && (
                <CheckCircle />
              )}
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      <DecisionView
        key={study.id + index}
        study={study}
        index={index}
        advance={() => go(index + 1)}
      />
    </div>
  );
}
