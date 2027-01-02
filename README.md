# Chess Tutor

A local chess trainer for rapid players. Use Node.js 22.18+ or a current 24+ release with npm. Start from the project root.

```sh
npm install && npm run dev
```

Open the local URL printed by Vite. Use the same URL and browser profile between sessions. IndexedDB stores games, analysis, puzzle records and lesson completions. Preferences and the current practice game use localStorage. Settings includes a JSON backup for the library, review schedule, lessons and preferences. Merging a backup replaces matching entries.

## Start learning

1. **Play** starts a game as White against Beginner Stockfish. Set a level and color and select New game to switch. Select a piece and a destination or drag. Move through the history with the arrow keys. Coach mode offers progressive hints. Turn on blunder warnings and loose-piece highlights in Settings.
2. **Analyze Games** accepts completed standard chess games from Chess.com and Lichess, pasted PGN, and PGN files. For a single pasted game choose your color or enter your player name. Public imports need internet access. Keep the tab open for background analysis. Completed games persist after a refresh and pending games resume.
3. **Weakness Report** shows patterns in your own moves. Select a theme to train it, or an opening to review those games. In a review, select a move in the suggested line to see the board after that move.
4. **My Puzzles** asks for the recorded Stockfish top move. Five independent successful reviews earn Mastered status. Intervals are 1, 3, 7, 14 and 30 days. A different move gets a fresh comparison with the saved move. If it scores within 50 centipawns or better, or preserves a winning mate, the streak is safe. The drill still asks for the recorded move. A weaker attempt or reveal resets the streak and schedules a retry in ten minutes. Solving with help schedules practice the next day.
5. **Lessons** includes a rapid training plan, opening and tactical studies, and 40 exercises per level. Beginner includes guided exercises in both winning and defensive positions. Intermediate and Advanced use positions from both sides of the local game archive, with a tactical explanation and a comparison to the played move after each solve.

Start in **Lessons → Training plan**. Choose one habit and set a baseline with the latest 20 analyzed, completed, dated rapid games outside Practice. The plan compares them with the first 20 games dated after the baseline. Each flag counts at most once per game. Tags are estimates. Replay a flagged decision, try your own move and the strongest reply you expect, then compare the game and engine lines. **Explore both sides** lets you branch anywhere, count captures, and extend the line with fresh Stockfish suggestions. **Openings & tactics** records only your first choice at each decision. Training preferences and your reminder are included in backups.

Choose a difficulty independently in Lessons and My Puzzles. Intermediate asks for two moves and Advanced asks for three, with automatic replies from the exercise. A reply is identified as forced only when it is the sole legal move. The challenge board includes follow-up exchanges and alternative lines under Explore both sides. My Puzzles filters out lines that are too short and shares each position’s review schedule across levels. Difficulty reflects calculation length. A different move can still work, so the trainer shows a fresh Stockfish continuation when you deviate.

## Local game folder

At first launch the local server reads standard PGNs from `chess_com_games_pgn/` and identifies the most frequent player. This works with a batch from one account. Upload subsequent files through Analyze Games. The PGNs and generated cache in `.local/` are ignored by Git. Run `npm run analyze:folder` before the first visit to precompute the games with the same local Stockfish engine. This step is optional. Add `-- --refresh` to regenerate the disk cache. Use `npm run analyze:folder -- --verify` to recheck older cached puzzle positions. On loading an updated archive, the browser applies verified results to matching unverified mistakes for the same player side. Downgraded puzzles leave the active list while their schedules remain in IndexedDB.

## How reviews work

Stockfish 19 Lite runs locally with a first pass of 18,000 nodes per review position. Each potential puzzle gets a second pass at 220,000 nodes both before and after the move. Scores for a rechecked position may differ from an adjacent first-pass evaluation. Scores are expressed from White's perspective. The evaluation bar shows White's share in white. Loss is calculated from the mover's perspective and capped at 2,000 centipawns. Forced mate outranks material. Preserving a forced mate earns zero loss. Search results can vary at greater depth.

The top engine choice is Best. Other moves below 50 cp loss are Good, 50–99 are Inaccuracies, 100–199 are Mistakes, and 200+ are Blunders. Chess Tutor accuracy averages `100 × exp(−loss / 175)` over the player's moves. Opening covers the first ten full moves. Endgame starts when total non-pawn material excluding kings drops to 14 points or less. All other moves are middlegame.

Tactical labels use board geometry and engine replies. They are estimates. King safety includes allowing a forcing check with a negative evaluation or a forced mate. Time trouble requires a recorded clock of 30 seconds or less after the player's preceding move. The recommended theme ranks cumulative loss, capped at 500 cp per incident.

## Development

- `npm test` runs Vitest, including legal lines, exchanges, forced replies and terminal positions.
- `npm run audit:lessons` compares each requested decision with a fresh local search. Use `npm run audit:lessons -- 850000` for a deeper check. Examine flagged positions in context. Separate searches can disagree in already decided games, and a thematic exercise can have several playable solutions.
- `npm run test:e2e` runs Playwright using installed Google Chrome. The archive check uses the optional local cache.
- `npm run build` type-checks and produces the client bundle.
- `npm run preview` serves the production build and the local import endpoints. Both dev and preview use the Vite plugin in `server/api.ts`. Launch on localhost for the folder and username import features.

Vite copies the matching Stockfish JavaScript and WebAssembly files from npm into the generated engine directory. The engine and license are served together. [Stockfish.js source and GPL-3.0 license](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Opening names use the [Lichess opening tables](https://github.com/lichess-org/chess-openings) via chess-openings-graph. The board uses react-chessboard and chess.js for legal moves.
