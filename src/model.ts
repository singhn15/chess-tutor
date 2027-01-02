import type { Color } from "chess.js";
export const phases = ["Opening", "Middlegame", "Endgame"] as const;
export const grades = [
  "Best",
  "Good",
  "Inaccuracy",
  "Mistake",
  "Blunder",
] as const;
export const themes = [
  "Hanging pieces",
  "Missed forks",
  "Missed pins",
  "King safety",
  "Missed mate",
  "Time trouble",
  "Slow development",
  "Losing trades",
] as const;
export type Theme = (typeof themes)[number];
export type Phase = (typeof phases)[number];
export type Grade = (typeof grades)[number];
export type Score = { cp: number; mate?: number };
export type Search = Score & { best: string; pv: string[] };
export type Turn = {
  san: string;
  from: string;
  to: string;
  fen: string;
  color: Color;
  clock?: number;
};
export type Review = {
  verified?: boolean;
  reply?: string[];
  before: Score;
  after: Score;
  loss: number;
  grade: Grade;
  phase: Phase;
  solution: string;
  line: string[];
  themes: Theme[];
  reason: string;
};
export type Game = {
  id: string;
  source: string;
  white: string;
  black: string;
  side: Color;
  rating?: number;
  result: string;
  date: string;
  control: string;
  opening: string;
  eco: string;
  start: string;
  moves: Turn[];
  reviews?: Review[];
};
export type Puzzle = {
  id: string;
  game: string;
  index: number;
  due: number;
  streak: number;
  attempts: number;
  solves: number;
  seen?: number;
};
export function opponent(game: Game) {
  return game.side === "w" ? game.black : game.white;
}
export function outcome(game: Game) {
  if (game.result === "1/2-1/2") return "Draw";
  if (game.result === "*") return "Unfinished";
  return (game.result === "1-0") === (game.side === "w") ? "Won" : "Lost";
}
export const own = (game: Game) =>
  game.reviews?.filter((_, i) => game.moves[i].color === game.side) ?? [];
export function avg(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}
export function accuracy(reviews: Review[]) {
  return Math.round(avg(reviews.map((r) => 100 * Math.exp(-r.loss / 175))));
}
export const major = (r: Review) =>
  r.grade === "Mistake" || r.grade === "Blunder";
export function displayScore(s: Score) {
  return s.mate !== undefined
    ? (s.cp < 0 ? "−" : "") + "M" + Math.abs(s.mate)
    : (s.cp > 0 ? "+" : "") + (s.cp / 100).toFixed(1);
}
export const other = (color: Color) => (color === "w" ? "b" : "w");
export function position(game: Game, ply: number) {
  return ply ? game.moves[ply - 1].fen : game.start;
}
export function moveNumber(game: Game, index: number) {
  const fen = position(game, index);
  return fen.split(" ")[5] + (fen.split(" ")[1] === "w" ? "." : "…");
}
export function timeClass(control: string) {
  const [seconds, increment = 0] = control.split("+").map(Number);
  const duration = seconds + increment * 40;
  if (!duration) return "Other";
  return duration < 180
    ? "Bullet"
    : duration < 600
      ? "Blitz"
      : duration < 3600
        ? "Rapid"
        : "Classical";
}
