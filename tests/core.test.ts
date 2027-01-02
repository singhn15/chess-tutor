import { test, expect } from "vitest";
import { Chess } from "chess.js";
import { parseGame, detectPlayer, splitPgn } from "../src/imports";
import { parseScore, terminal } from "../src/engine";
import { classify, review } from "../src/analysis";
import { schedule } from "../src/store";
import { lessons, challengeLessons } from "../src/curriculum";
test("imports annotated games with player, clock and opening", () => {
  const text =
    '[Event "Test"]\n[White "opponent"]\n[Black "student"]\n\n1. e4 e5 {[%clk 0:00:12.5]} 2. Nf3 Nc6 3. Bc4 *';
  const batch = text + "\n\n" + text.replace("opponent", "other");
  expect(splitPgn(batch)).toHaveLength(2);
  expect(detectPlayer(batch)).toBe("student");
  const g = parseGame(text, "Student");
  expect(g.side).toBe("b");
  expect(g.moves[1].clock).toBe(12.5);
  expect(g.opening).toContain("Italian");
  expect(g.id).toBe(parseGame(text.replace("12.5", "10"), "@black").id);
});
test("normalizes evaluations for Black, mates and thresholds", () => {
  expect(parseScore("info score cp 70 pv b8c6", false).cp).toBe(-70);
  expect(parseScore("info score mate -1", false).mate).toBe(1);
  expect([0, 49, 50, 100, 200].map((n) => classify(n, false))).toEqual([
    "Good",
    "Good",
    "Inaccuracy",
    "Mistake",
    "Blunder",
  ]);
  expect(classify(200, true)).toBe("Best");
  const g = parseGame("1. f3 e5 2. g4 Qh4# 0-1", "@white");
  const r = review(
    g,
    2,
    { cp: -50, best: "e2e4", pv: ["e2e4"] },
    { cp: -99999, best: "d8h4", pv: ["d8h4"], mate: -1 },
  );
  expect(r.grade).toBe("Blunder");
  expect(r.themes).toContain("King safety");
  expect(terminal(new Chess(g.moves[3].fen))?.mate).toBe(0);
});
test("higher levels contain distinct playable lines and legal comparisons", () => {
  expect(new Set(challengeLessons.map((l) => l.fen)).size).toBe(80);
  for (const lesson of challengeLessons) {
    expect(lesson.moves).toHaveLength(lesson.id <= 80 ? 3 : 5);
    const original = new Chess(lesson.fen);
    original.move(lesson.miss);
    for (const san of lesson.reply) original.move(san);
  }
});
test("lessons are playable and end with a learner move", () => {
  expect(lessons).toHaveLength(40);
  for (const l of [...lessons, ...challengeLessons]) {
    const board = new Chess(l.fen);
    for (const p of board.board().flat())
      if (p?.type === "k" && p.color !== l.side)
        expect(board.isAttacked(p.square, l.side), l.title).toBe(false);
    for (const move of l.moves) {
      expect(board.isGameOver()).toBe(false);
      board.move(move.lan);
    }
    expect(l.moves.at(-1)!.color).toBe(l.side);
  }
});
test("lesson 15 wins the queen against every reply after removing the defender", () => {
  const lesson = lessons[14];
  const board = new Chess(lesson.fen);
  const target = lesson.moves.at(-1)!.to;

  expect(board.move({ from: "d1", to: target }).captured).toBe("q");
  expect(board.move("Nxd4").captured).toBe("q");
  board.undo();
  board.undo();

  expect(board.move(lesson.moves[0].lan).captured).toBe("n");
  expect(board.isCheck()).toBe(true);
  for (const reply of board.moves()) {
    board.move(reply);
    board.move(reply === "Qd7" ? "Qxd7+" : "Qxd4");
    expect(
      board.moves({ verbose: true }).some((m) => m.captured === "q"),
      reply,
    ).toBe(false);
    expect(
      board
        .board()
        .flat()
        .some((p) => p?.color === "b" && p.type === "q"),
      reply,
    ).toBe(false);
    board.undo();
    board.undo();
  }
});
test("review streak survives successful attempts and resets after an error", () => {
  let p = {
    id: "p",
    game: "g",
    index: 0,
    due: 0,
    streak: 0,
    solves: 0,
    attempts: 0,
  };
  for (const days of [1, 3, 7, 14, 30]) {
    p = schedule(p, true, 0);
    expect(p.due).toBe(days * 86400000);
  }
  expect(p.streak).toBe(5);
  expect(schedule(p, false, 0)).toMatchObject({
    due: 600000,
    streak: 0,
    attempts: 6,
  });
});

import { studies, studyPosition } from "../src/studies";
import { metrics, rapidGames, turningPoint } from "../src/Training";
test("both plans at every decision start in legal positions and are playable", () => {
  expect(new Set(studies.map((s) => s.id)).size).toEqual(studies.length);
  for (const s of studies) {
    expect(s.decisions.length).toBeGreaterThanOrEqual(3);
    for (const d of s.decisions)
      for (const [, line] of [...d.choices, ...(d.variations ?? [])]) {
        const board = studyPosition(d.setup);
        for (const p of board.board().flat())
          if (p?.type === "k" && p.color !== board.turn())
            expect(board.isAttacked(p.square, board.turn()), d.title).toBe(
              false,
            );
        for (const san of line.split(" ")) {
          expect(board.isGameOver(), d.title).toBe(false);
          expect(board.move(san).san, d.title).toEqual(san);
        }
      }
  }
  for (const l of challengeLessons) {
    if (l.study) expect(studies.some((s) => s.id === l.study)).toBe(true);
    const b = new Chess(l.fen);
    for (const san of l.alternative ?? []) b.move(san);
  }
});
test("the immediate d4 gambit and the prepared push have different recaptures", () => {
  const d = studies.find((s) => s.id === "loose")!.decisions[1];
  const b = studyPosition(d.setup + " d4 exd4");
  expect(b.attackers("d4", "b").sort()).toEqual(["c5", "c6"]);
  expect(b.move("Nxd4").captured).toBe("p");
  expect(b.move("Bxd4").captured).toBe("n");
  expect(b.move("Qxd4").captured).toBe("b");
  expect(b.move("Nxd4").captured).toBe("q");
  const prepared = studyPosition(d.setup + " " + d.choices[0][1]);
  expect(prepared.get("d4")).toEqual({ color: "w", type: "p" });
  expect(prepared.attackers("d4", "w").sort()).toEqual(["d1", "f3"]);
});
test("Rg6 allows a retreat and the exchange can finish with White's king on g2", () => {
  const l = challengeLessons[14];
  const b = new Chess(l.fen);
  b.move("Rg6");
  expect(b.moves()).toEqual(expect.arrayContaining(["Qxg6", "Qh3"]));
  b.move("Qh3");
  expect(b.attackers("g2", "w")).toContain("h3");
  expect(new Chess(l.concludingMove!.after).get("g2")).toEqual({
    color: "w",
    type: "k",
  });
});
test("rapid progress counts each issue once per game, from the player's perspective", () => {
  const g = parseGame(
    '[Date "2026.01.23"]\n[TimeControl "900+10"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nf6 1-0',
    "@black",
  );
  g.reviews = g.moves.map(() => ({
    grade: "Blunder",
    themes: ["Hanging pieces"],
    before: { cp: 0 },
    after: { cp: 300 },
    phase: "Opening",
    loss: 300,
    solution: "",
    line: [],
    reason: "",
  }));
  expect(
    rapidGames([
      g,
      { ...g, source: "Practice" },
      { ...g, result: "*" },
      { ...g, control: "180" },
      { ...g, reviews: undefined },
    ]),
  ).toEqual([g]);
  expect(turningPoint(g)).toBe(1);
  expect(metrics([g])).toEqual([1, 0, 1, 1]);
  expect(turningPoint({ ...g, side: "w" })).toBe(-1);
});

import { assess } from "../src/MoveFeedback";
import { mergeVerified } from "../src/store";

test("every game lesson distinguishes forced first replies from playable alternatives", () => {
  for (const l of challengeLessons) {
    expect(l.goal).toBeTruthy();
    const first = new Chess(l.moves[0].after);
    if (!l.alternative)
      expect(first.moves(), String(l.id)).toEqual([l.moves[1].san]);
    else {
      expect(l.contrast).toBeTruthy();
      expect(l.alternative).not.toEqual(l.moves.map((m) => m.san));
    }
    for (const line of [
      [...l.moves.map((m) => m.san), ...l.continuation],
      [l.miss, ...l.reply],
      l.alternative ?? [],
    ]) {
      const board = new Chess(l.fen);
      for (const san of line) {
        expect(board.isGameOver(), String(l.id)).toBe(false);
        expect(board.move(san).san, String(l.id)).toBe(san);
      }
    }
  }
});
test("discovered attack survives every legal response and the d5 fork is removed", () => {
  const lesson = lessons[13];
  const board = new Chess(lesson.moves[0].after);
  for (const san of board.moves()) {
    board.move(san);
    const win = board.move(san === "Qc6" ? "Bxc6+" : "Rxa8");
    expect(win.captured, san).toBe("q");
    expect(
      board.moves({ verbose: true }).some((m) => m.to === win.to && m.captured),
      san,
    ).toBe(false);
    board.undo();
    board.undo();
  }
  const d5 = new Chess(lessons[35].moves[0].after);
  expect(d5.get("d5")).toEqual({ type: "p", color: "w" });
  expect(d5.attackers("d5", "w")).toContain("c4");
});
test("the example endings show mates, draws and the actual cost of exchanges", () => {
  for (const n of [1, 2, 10, 28, 30, 44, 46]) {
    const l = challengeLessons[n - 1];
    expect(
      new Chess((l.concludingMove ?? l.moves.at(-1)!).after).isCheckmate(),
      String(n),
    ).toBe(true);
  }
  for (const n of [11, 37, 39])
    expect(
      new Chess(lessons[n - 1].moves.at(-1)!.after).isInsufficientMaterial(),
    ).toBe(true);
  const trap = challengeLessons[8],
    b = new Chess(trap.fen);
  for (const m of trap.alternative!) b.move(m);
  expect(b.isStalemate()).toBe(true);
  const exchange = challengeLessons[17];
  const result = new Chess(exchange.fen);
  const captures = [
    ...exchange.moves.map((m) => m.san),
    ...exchange.continuation,
  ].map((s) => result.move(s).captured);
  expect(captures).toEqual(["n", "r", "r", "q", "q", "b"]);
  const pawnEnding = new Chess(challengeLessons[53].concludingMove!.after);
  for (const color of ["w", "b"])
    expect(
      pawnEnding
        .board()
        .flat()
        .filter((p) => p?.color === color && p.type !== "k")
        .map((p) => p!.type),
    ).toEqual(["p", "p", "p", "p"]);
});
test("comparable alternatives are judged from the mover's side", () => {
  const b = new Chess(),
    white = b.move("e4"),
    black = b.move("c5");
  const score = (cp: number) => ({ cp, best: "", pv: [] });
  expect(assess(white, score(20), score(40)).close).toBe(true);
  expect(assess(black, score(-200), score(0)).close).toBe(true);
  expect(assess(black, score(200), score(0)).close).toBe(false);
  expect(assess(white, score(-200), score(0)).close).toBe(false);
});
test("only a verified result for the same game and player replaces an old puzzle grade", () => {
  const game = parseGame("1. f3 e5 2. g4 Qh4# 0-1", "@white");
  const row = review(
    game,
    0,
    { best: "e2e4", cp: 0, pv: ["e2e4"] },
    { best: "e7e5", cp: -240, pv: ["e7e5"] },
  );
  const saved = { ...game, reviews: [row] };
  const incoming = {
    ...game,
    reviews: [{ ...row, loss: 45, grade: "Good" as const, verified: true }],
  };
  expect(mergeVerified(saved, incoming).reviews![0].grade).toBe("Good");
  expect(mergeVerified(saved, { ...incoming, side: "b" })).toBe(saved);
  expect(mergeVerified(saved, { ...incoming, id: "other" })).toBe(saved);
  expect(mergeVerified(saved, saved)).toBe(saved);
});
