import { Chess, type Move } from "chess.js";
import { lessons, challengeLessons } from "../src/curriculum.ts";
import { studies, studyPosition } from "../src/studies.ts";
import { displayScore, type Search } from "../src/model.ts";
import { terminal } from "../src/engine.ts";
import { localEngine } from "./localEngine.ts";

// Compare the two sides of each requested decision. Example defenses and
// intentionally bad choices are checked for legality by the unit tests.
const nodes = Number(process.argv[2] ?? 220000);
if (!Number.isSafeInteger(nodes) || nodes <= 0)
  throw Error("Expected a positive node budget.");
const decisions: { label: string; move: Move }[] = [];
for (const l of [...lessons, ...challengeLessons]) {
  l.moves.forEach((move, i) => {
    if (i % 2 === 0)
      decisions.push({ label: "Lesson " + l.id + " · " + (i / 2 + 1), move });
  });
}
for (const s of studies)
  for (const d of s.decisions) {
    const start = studyPosition(d.setup);
    const options = d.choices.map((c) => c[1].split(" "));
    const choice = options[d.answer];
    // For questions about a reply, the first move is already given.
    while (
      options[0][0] === options[1][0] &&
      options[0].length &&
      options[1].length
    ) {
      start.move(options[0].shift()!);
      options[1].shift();
    }
    decisions.push({
      label: s.title + " · " + d.title,
      move: start.move(choice[0]),
    });
  }
const scores = new Map<string, Search>();
const queue = [
  ...new Set(decisions.flatMap(({ move }) => [move.before, move.after])),
];
async function run() {
  const engine = localEngine();
  try {
    await engine.ready;
    while (queue.length) {
      const fen = queue.shift()!;
      engine.transport.send("ucinewgame");
      scores.set(
        fen,
        terminal(new Chess(fen)) ?? (await engine.search(fen, nodes)),
      );
    }
  } finally {
    engine.close();
  }
}
await Promise.all(Array.from({ length: 4 }, run));
let flags = 0;
for (const { label, move } of decisions) {
  const before = scores.get(move.before)!,
    after = scores.get(move.after)!;
  const sign = move.color === "w" ? 1 : -1;
  if (move.lan === before.best || sign * (before.cp - after.cp) < 100) continue;
  flags++;
  console.log(
    label,
    move.san,
    displayScore(before),
    "→",
    displayScore(after),
    "· compare",
    new Chess(move.before).move(before.best).san,
  );
}
console.log(
  decisions.length +
    " decisions checked at " +
    nodes +
    " nodes. " +
    flags +
    " flagged for review. Scores are from White’s side. A flag is a prompt for review, not a verdict.",
);
