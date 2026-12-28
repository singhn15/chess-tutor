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
