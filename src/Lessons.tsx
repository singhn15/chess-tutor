import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ShieldCheck,
  ChessKnight,
  Swords,
  ChessQueen,
  Map,
  ChessKing,
  BookOpen,
  Brain,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import type { Move } from "chess.js";
import { Board, playSound } from "./Board";
import {
  courses,
  lessons,
  challengeCourses,
  challengeLessons,
} from "./curriculum";
import { LevelPicker, levels } from "./LevelPicker";
import { MoveFeedback } from "./MoveFeedback";
import { db, useLessons, usePrefs } from "./store";

function Exercise({
  lesson: l,
  level,
}: {
  lesson: (typeof lessons)[number] | (typeof challengeLessons)[number];
  level: number;
}) {
  const challenge = "miss" in l;
  const number = ((l.id - 1) % 40) + 1;
  const [index, setIndex] = useState(0);
  const [tip, hint] = useState(false);
  const [message, say] = useState("");
  const [attempt, reset] = useState(0);
  const [alternative, compare] = useState<Move>();
  const current = l.moves[index],
    previous = l.moves[index - 1];
  const followUp = !challenge && index > 0 ? l.followUp : undefined;
  function play(move: Move) {
    if (move.lan !== current.lan) {
      if (challenge) {
        compare(move);
        reset((a) => a + 1);
        return;
      }
      say(
        move.san +
          " is legal. Try another move with the " +
          (
            {
              p: "pawn",
              q: "queen",
              k: "king",
              b: "bishop",
              n: "knight",
              r: "rook",
            } as const
          )[current.piece] +
          " to meet this goal.",
      );
      reset((a) => a + 1);
      return;
    }
    playSound(!!move.captured);
    compare(undefined);
    const reply = l.moves[index + 1];
    hint(false);
    if (reply) {
      say(
        "Good. After " +
          move.san +
          " your opponent played " +
          reply.san +
          (challenge || l.followUp ? "." : ". Find the follow-up."),
      );
      setIndex(index + 2);
    } else {
      say("");
      setIndex(index + 1);
      db.lessons
        .put({ id: l.id, completed: Date.now() })
        .catch(() => say("Could not save progress."));
    }
  }
  return (
    <div className="stack">
      <Link className="row accent" to="/lessons">
        <ChevronLeft />
        {(challenge ? challengeCourses : courses)[l.course][0]}
      </Link>
      <div className="studyGrid">
        <Board
          key={attempt}
          orientation={l.side}
          fen={previous?.after ?? l.fen}
          last={previous}
          arrow={tip ? current?.lan : undefined}
          onMove={current ? play : undefined}
        />
        <div className="card pad stack fit">
          <small>
            {levels[level]} · Lesson {number} of 40
          </small>
          <h2>{l.title}</h2>
          {!challenge && !followUp && <p>{l.body}</p>}
          {current ? (
            <>
              <strong className="accent">
                {l.side === "w" ? "White" : "Black"} to move
              </strong>
              {message && <p role="status">{message}</p>}
              <p className="task">
                {challenge
                  ? "Find Stockfish’s move · " +
                    (index / 2 + 1) +
                    " of " +
                    (level + 1)
                  : (followUp ?? l.task)}
              </p>
              {alternative && <MoveFeedback key={attempt} move={alternative} />}
              <button aria-pressed={tip} onClick={() => hint(!tip)}>
                <Lightbulb />
                {tip ? "Hide" : "Show"} demonstration
              </button>
            </>
          ) : (
            <>
              <h3 className="accent row">
                <CheckCircle />
                Lesson complete
              </h3>
              <p>{l.moves.map((m) => m.san).join(" ")}</p>
              <p>{l.takeaway}</p>
              {challenge && (
                <p>
                  Played in the game · {l.miss}
                  <br />
                  Stockfish’s response · {l.reply.join(" ")}
                </p>
              )}
              {message && <p>{message}</p>}
              <Link
                className="button primary"
                to={number < 40 ? "/lessons/" + (l.id + 1) : "/lessons"}
              >
                {number < 40 ? "Next lesson" : "Choose difficulty"}
                <ArrowRight />
              </Link>
            </>
          )}
          {(index > 0 || message) && (
            <button
              onClick={() => {
                setIndex(0);
                compare(undefined);
                say("");
                hint(false);
                reset((a) => a + 1);
              }}
            >
              <RotateCcw />
              Start over
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
export default function Lessons() {
  const { id } = useParams();
  const { target, minutes, lessonLevel, change } = usePrefs();
  const level = levels[lessonLevel] ? lessonLevel : 0;
  const groups = level === 0 ? courses : challengeCourses;
  const track =
    level === 0
      ? lessons
      : challengeLessons.slice((level - 1) * 40, level * 40);
  const complete = useLessons();
  const done = new Set(
    complete
      .filter((item) => track.some((l) => l.id === item.id))
      .map((l) => l.id),
  );
  const next = track.find((l) => !done.has(l.id));
  const lesson = [...lessons, ...challengeLessons][Number(id) - 1];
  if (lesson)
    return (
      <Exercise
        key={id}
        lesson={lesson}
        level={Math.floor((lesson.id - 1) / 40)}
      />
    );
  const icons = [
    ShieldCheck,
    ChessKnight,
    Swords,
    ChessQueen,
    Map,
    ChessKing,
    BookOpen,
    Brain,
  ];
  return (
    <div className="stack">
      <LevelPicker
        level={level}
        select={(lessonLevel) => change({ lessonLevel })}
        description={
          [
            "40 guided exercises with step-by-step instructions.",
            "40 game positions. Find two moves against a Stockfish reply.",
            "40 game positions. Calculate three moves against two Stockfish replies.",
          ][level]
        }
      />
      <section className="card pad focus stack">
        <div className="row wrap">
          <div className="grow">
            <h2>Road to {target}</h2>
            <p>
              {done.size} of 40 complete · {minutes} min daily goal
            </p>
          </div>
          {next ? (
            <Link to={"/lessons/" + next.id} className="button primary">
              {done.size ? "Continue" : "Start learning"}
              <ArrowRight />
            </Link>
          ) : (
            <Link to="/puzzles" className="button primary">
              Practice puzzles
            </Link>
          )}
        </div>
        <div className="track">
          <div style={{ width: done.size * 2.5 + "%" }} />
        </div>
        <div className="row wrap">
          <small>Daily practice</small>
          <Link to="/puzzles" className="accent">
            Review mistakes
          </Link>
          <span>·</span>
          <Link className="accent" to="/analyze">
            Study a game
          </Link>
        </div>
      </section>
      <div className="pair">
        {groups.map(([title, body], i) => {
          const Icon = icons[i],
            group = track.filter((l) => l.course === i);
          return (
            <section key={title} className="card pad stack">
              <div className="row">
                <Icon className="accent" />
                <h2>{title}</h2>
                <small className="push">
                  {group.filter((l) => done.has(l.id)).length}/{group.length}
                </small>
              </div>
              <p>{body}</p>
              <div>
                {group.map((l) => (
                  <Link
                    key={l.id}
                    className="row lineItem"
                    to={"/lessons/" + l.id}
                  >
                    {done.has(l.id) ? (
                      <CheckCircle className="accent" />
                    ) : (
                      <span className="muted">{((l.id - 1) % 40) + 1}.</span>
                    )}
                    {l.title}
                    <ChevronRight className="push" />
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
