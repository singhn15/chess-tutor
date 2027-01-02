import { Chess } from "chess.js";
import type { Theme } from "./model";
import challenges from "./challenges.json" with { type: "json" };

type Branch = [title: string, moves: string, explanation: string];
export type Decision = {
  title: string;
  setup: string;
  question: string;
  choices: [Branch, Branch];
  variations?: Branch[];
  answer: 0 | 1;
  principle: string;
};
export type Study = {
  id: string;
  title: string;
  goal: string;
  opening?: string;
  theme?: Theme;
  decisions: Decision[];
};
export function studyPosition(setup: string) {
  if (setup.includes("/"))
    return new Chess(setup.includes(" ") ? setup : setup + " w - - 0 1");
  const board = new Chess();
  for (const san of setup.split(" ").filter(Boolean)) board.move(san);
  return board;
}
function afterMoves(fen: string, line: string) {
  const board = new Chess(fen);
  for (const san of line.split(" ")) board.move(san);
  return board.fen();
}
export const studies: Study[] = [
  {
    id: "italian",
    title: "Italian Game",
    opening: "Italian Game",
    goal: "Build a center as White and time the d4 break.",
    decisions: [
      {
        title: "Choose the bishop’s job",
        setup: "e4 e5 Nf3 Nc6",
        question:
          "Which move develops a piece toward f7 and clears the way to castle?",
        answer: 0,
        choices: [
          [
            "Aim at the king",
            "Bc4 Bc5 O-O",
            "On c4 the bishop watches f7. Castling puts your rook on f1 and lets you prepare the center.",
          ],
          [
            "Attack the defender",
            "Bb5 a6 Ba4",
            "This is the Spanish Opening. The bishop attacks the knight guarding e5. It has a different job from the Italian bishop.",
          ],
        ],
        principle:
          "Remember the target f7. The bishop creates pressure while your other pieces develop.",
      },
      {
        title: "Prepare a pawn break",
        setup: "e4 e5 Nf3 Nc6 Bc4 Bc5",
        question:
          "You want to put two pawns in the center. Which move prepares a pawn recapture on d4?",
        answer: 1,
        choices: [
          [
            "Develop the other knight",
            "Nc3 Nf6 d3",
            "The knight supports e4, but it occupies the square the c-pawn needs. This setup often favors a slower game.",
          ],
          [
            "Support d4 with a pawn",
            "c3 Nf6 d4 exd4 cxd4",
            "Your c-pawn replaces the d-pawn and attacks the bishop on c5. Watch for Bb4+ before assuming you have a free move.",
          ],
        ],
        principle:
          "A pawn break depends on what can recapture. Prepare the square before opening the center.",
      },
      {
        title: "Respond to a different defense",
        setup: "e4 e5 Nf3 Nc6 Bc4 Nf6",
        question:
          "The knight on f6 attacks e4. Which plan keeps the game quiet and secures that pawn now?",
        answer: 0,
        choices: [
          [
            "Protect e4",
            "d3 Bc5 O-O d6 c3",
            "The d-pawn guards e4. Castle, then prepare d4 when you can handle exchanges in the center.",
          ],
          [
            "Attack f7 twice",
            "Ng5 d5 exd5 Na5",
            "The knight joins the bishop against f7. Black strikes back in the center and chases the bishop. This is a sharper line that needs calculation.",
          ],
        ],
        principle:
          "When Black changes the move order, identify the new threat before continuing your plan.",
      },
      {
        title: "Recount after castling",
        setup: "e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Ng5 O-O O-O d6",
        question:
          "This position occurred in your games. Black has castled. Count the defenders on f7. Which plan keeps both of your attackers and prepares d4?",
        answer: 1,
        choices: [
          [
            "Cash in on f7",
            "Nxf7 Rxf7 Bxf7+ Kxf7",
            "You get a rook and pawn for two active pieces. Even by the usual point count, you gained nothing. Black’s king can return to g8 and your queenside pieces are still at home.",
          ],
          [
            "Prepare the center",
            "c3 h6 Nf3",
            "The c-pawn supports d4. If Black chases your knight, it can return to f3 where it also supports d4. You still have both pieces.",
          ],
        ],
        principle:
          "Castling added a rook to the defense of f7. Recount the attackers and defenders before repeating a familiar attack.",
      },
    ],
  },
  {
    id: "caro",
    title: "Caro-Kann Defense",
    opening: "Caro-Kann Defense",
    goal: "Meet e4 as Black and free your light-squared bishop.",
    decisions: [
      {
        title: "Fight for the center",
        setup: "e4 c6 d4",
        question: "Which move uses the support of the c6 pawn to challenge e4?",
        answer: 1,
        choices: [
          [
            "Play quietly",
            "d6 Nf3 Nf6 Nc3",
            "White develops while keeping both center pawns. Black still needs to decide when to challenge them.",
          ],
          [
            "Advance two squares",
            "d5 exd5 cxd5",
            "The c6 pawn replaces your d-pawn. You keep a foothold on d5 and clear the c-file for your rook to face White’s c-pawn.",
          ],
        ],
        principle:
          "The purpose of c6 is to support d5 and allow a pawn recapture.",
      },
      {
        title: "Against the Advance",
        setup: "e4 c6 d4 d5 e5",
        question:
          "Which move gets the c8 bishop outside the pawn chain before you play e6?",
        answer: 0,
        choices: [
          [
            "Develop the bishop",
            "Bf5 Nf3 e6 Bd3 Bxd3 Qxd3",
            "The bishop got outside the chain and traded for an active attacker. Prepare c5 to challenge White’s d4 pawn.",
          ],
          [
            "Secure d5 first",
            "e6 Nf3 c5",
            "The central break makes sense, but your pawn on e6 blocks the bishop’s route to f5. You will need another route to develop it.",
          ],
        ],
        principle:
          "Check which piece a pawn move might block. Develop it first when you have time.",
      },
      {
        title: "Against the Classical",
        setup: "e4 c6 d4 d5 Nc3",
        question:
          "White defended e4. Which capture brings a knight onto a square your bishop can attack?",
        answer: 1,
        choices: [
          [
            "Close the center",
            "e6 e5 c5",
            "White takes space. Your c8 bishop must find a route around e6.",
          ],
          [
            "Make space for the bishop",
            "dxe4 Nxe4 Bf5 Ng3 Bg6",
            "Your bishop develops with an attack on e4. When the knight chases it, g6 is the retreat square.",
          ],
        ],
        principle:
          "In the Advance the pawn stays on e5. In the Classical the knight comes to e4. Both lines can give your bishop a useful job.",
      },
      {
        title: "When the f-pawn is gone",
        setup: "e4 c6 Nf3 d5 e5 f6 d4 fxe5 Nxe5",
        question:
          "In this game your f-pawn has disappeared. White can bring the queen to h5. Which move shuts off the path to e8 before the check?",
        answer: 0,
        choices: [
          [
            "Play g6",
            "g6 Bd3 Bg7",
            "The g6 pawn blocks h5–g6–f7–e8 and is protected by h7. Your bishop can develop to g7. Watch the e5 knight before committing other pawns.",
          ],
          [
            "Play e6",
            "e6 Qh5+ g6 Nxg6 hxg6 Qxh8",
            "After Qh5+ the queen covers g6, giving the knight a way in. If h7 takes the knight, the h-file opens for the queen to take the rook. Black can decline that capture.",
          ],
        ],
        principle:
          "Moving the f-pawn changes king safety immediately. Check the h5 diagonal before playing your normal setup.",
      },
    ],
  },
  {
    id: "scandinavian",
    title: "Scandinavian Defense",
    opening: "Scandinavian Defense",
    goal: "Develop with tempo as White while tracking the black queen.",
    decisions: [
      {
        title: "Use the exposed queen",
        setup: "e4 d5 exd5 Qxd5",
        question: "Which developing move attacks the queen immediately?",
        answer: 0,
        choices: [
          [
            "Use the b1 knight",
            "Nc3 Qa5 d4",
            "The knight attacks d5 and makes Black spend time on the queen. Now claim the center.",
          ],
          [
            "Use the g1 knight",
            "Nf3 Bg4 Be2",
            "The knight develops, but Black has time to pin it against the queen. You can still play Nc3 later.",
          ],
        ],
        principle: "Look for a useful move that makes the opponent respond.",
      },
      {
        title: "Notice the pin",
        setup: "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6",
        question:
          "The knight on c3 is pinned to your king. Which move breaks that pin immediately?",
        answer: 1,
        choices: [
          [
            "Develop toward the center",
            "Nf3 c6",
            "The knight on f3 helps d4. The line a5–b4–c3–d2–e1 still ties down your other knight.",
          ],
          [
            "Block the diagonal",
            "Bd2 c6 Nf3",
            "Your bishop stands between the c3 knight and your king. The knight can now move without exposing a check.",
          ],
        ],
        principle:
          "After a queen retreat, trace its new lines. A retreat can create a fresh threat.",
      },
      {
        title: "Against a checking retreat",
        setup: "e4 d5 exd5 Qxd5 Nc3 Qe5+",
        question:
          "Which block comes with development and prepares kingside castling?",
        answer: 0,
        choices: [
          [
            "Use the bishop",
            "Be2 Nf6 Nf3 Qa5 O-O",
            "The bishop blocks the check. Nf3 attacks the queen and lets you castle.",
          ],
          [
            "Offer a queen exchange",
            "Qe2 Qxe2+ Ngxe2",
            "The king is safe, but your knight now occupies the natural e2 square for your bishop. You need another plan for that bishop.",
          ],
        ],
        principle:
          "For every check, compare blocking, moving the king and capturing. Choose a reply that also improves your position.",
      },
      {
        title: "Make the queen pay for another move",
        setup: "e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 Qg6 g3 Qc6",
        question:
          "A position from your games. Trace the diagonal from e8 through c6. Which move traps the queen against the king?",
        answer: 1,
        choices: [
          [
            "Develop the knight",
            "Nf3 Qb6",
            "The knight develops, but Black can move the queen off the diagonal immediately. The pin is gone.",
          ],
          [
            "Use the bishop",
            "Bb5 Bd7 Bxc6 Nxc6",
            "The bishop pins the queen to the king. Even when Black breaks the pin with Bd7, you can take the queen for a bishop. If Qxb5, your c3 knight takes it.",
          ],
        ],
        principle:
          "Every queen move gives you a new square to examine. Sometimes you can do better than chasing the queen.",
      },
    ],
  },

  {
    id: "defense",
    title: "King safety",
    theme: "King safety",
    goal: "Find the threat behind an attack and choose what to give up.",
    decisions: [
      {
        title: "Two threats on one file",
        setup: challenges[14].fen,
        question:
          "Black is down material. Which move attacks the queen and lines up a second attack on g2 if the queen steps aside?",
        answer: 1,
        choices: [
          [
            "Build pressure on c6",
            "Qc6 Ne4 Rg6",
            "The queen on c6 blocks your own bishop’s b7–g2 diagonal. Ne4 attacks the rook on f6. Even after it moves, the knight on e4 blocks that diagonal too.",
          ],
          [
            "Lift the rook",
            "Rg6 Qh3",
            "The rook attacks g4. If the queen leaves the g-file, the rook also bears down on g2 alongside the b7 bishop. White can sidestep and defend g2 from h3.",
          ],
        ],
        principle:
          "Trace every line opened or blocked by a move. An attack on a queen buys time, but the queen may find a useful square.",
      },
      {
        title: "What if White declines?",
        setup: new Chess(challenges[14].fen).move("Rg6").after,
        question:
          "You are White. Which queen move guards g2 and lets you take both attacking pieces if Black goes all in?",
        answer: 0,
        choices: [
          [
            "Defend from the side",
            "Qh3 Rxg2+ Qxg2 Bxg2 Kxg2",
            "The queen on h3 guards g2 diagonally. After the checks you give a queen and pawn for a rook and bishop. Black’s attack ends. Your two rooks, knight and connected passed pawns on c5 and d6 face a lone queen and pawns.",
          ],
          [
            "Take the rook immediately",
            "Qxg6 hxg6",
            "White gives the queen for just the rook. That removes one attacker and White still has the stronger army, but the bishop survives. White has other legal replies.",
          ],
        ],
        principle:
          "When your queen is attacked, look for a retreat that also covers the threat. Taking the rook immediately is just one option.",
      },
      {
        title: "Should Black take on g2?",
        setup: afterMoves(challenges[14].fen, "Rg6 Qh3"),
        question:
          "Back to Black. The queen now covers g2. How could you keep both attackers and block the advance of the c5 pawn?",
        answer: 1,
        choices: [
          [
            "Play the check",
            "Rxg2+ Qxg2 Bxg2 Kxg2",
            "White has traded away the queen but Black’s attacking pieces are gone. Black’s queen must now deal with two connected passed pawns.",
          ],
          [
            "Block the pawn",
            "Bc6 Ne4 h6",
            "The bishop sits in front of the c5 pawn. White can bring the knight to e4 to guard both c5 and d6 and block the bishop. Black is still worse, but keeps the rook and bishop.",
          ],
        ],
        principle:
          "A check is a candidate. Compare the position at the end of the checks with a quiet defensive move.",
      },
      {
        title: "Back to the actual game",
        setup: afterMoves(challenges[14].fen, "Qc6 Ne4 Rg6"),
        question:
          "In the game you were White. Black delayed the rook move by one turn. Your knight now blocks the c6 queen. Which move saves your queen and keeps that line closed?",
        answer: 0,
        choices: [
          [
            "Step aside",
            "Qh3 Qc8 Rad1",
            "The queen covers g2. The knight blocks c6–g2 and protects both passed pawns. If the queen retreats, the a-rook can support the d-pawn from behind.",
          ],
          [
            "Check first",
            "Nf6+ Rxf6 f3 Qxc5+",
            "This happened in the game. The rook escapes the attack by taking your knight. The knight no longer guards c5, and the queen collects the pawn with check.",
          ],
        ],
        principle:
          "Compare the two boards. In the game Black’s queen is on c6 in front of the bishop. The knight on e4 protects both passed pawns and interrupts that diagonal.",
      },
      {
        title: "The hidden second attacker",
        setup: "e4 e5 Bc4 Nc6 Qh5",
        question:
          "Black to move. What stops the immediate threat on f7 and gains time?",
        answer: 1,
        choices: [
          [
            "Attack the queen with a knight",
            "Nf6 Qxf7#",
            "The queen gets to f7 with check. The c4 bishop protects it, so the king cannot capture it.",
          ],
          [
            "Block the diagonal",
            "g6 Qf3 Nf6",
            "The pawn blocks h5–f7 while attacking the queen. After Qf3, the threat switches to the f-file. Now the knight on f6 actually blocks it.",
          ],
        ],
        principle:
          "When the queen attacks f7, check whether another piece supports it. Recheck the same target after the attacker moves.",
      },
    ],
  },
  {
    id: "loose",
    title: "Hanging pieces",
    theme: "Hanging pieces",
    goal: "Spot a loose piece before it costs you a move or a game.",
    decisions: [
      {
        title: "Read the last move",
        setup: "e4 e5 Nf3 Nc6 Bc4 d5",
        question:
          "Black’s last move attacked both e4 and c4. Which of these moves takes away the threat and keeps the bishop aimed at f7?",
        answer: 0,
        choices: [
          [
            "Remove the attacker",
            "Bxd5 Nf6 Bxc6+ bxc6",
            "The bishop takes the attacker and still looks at f7. The e4 pawn protects it from Qxd5. If the knight on f6 chases it, you can trade on c6, leaving Black with doubled c-pawns.",
          ],
          [
            "Castle immediately",
            "O-O dxc4",
            "Black takes a bishop on c4. Castling helps your king, but the attack on the bishop needed attention first.",
          ],
        ],
        principle:
          "Name every square attacked by your opponent’s last move, especially the two diagonals of a pawn.",
      },
      {
        title: "Can the knight take back on d4?",
        setup: "e4 e5 Nf3 Nc6 Bc4 Bc5",
        question:
          "White wants to challenge e5. Which move offers a pawn for faster development? Count Black’s defenders of d4 before you plan to take back.",
        answer: 1,
        choices: [
          [
            "Prepare the push",
            "c3 Nf6 d4 exd4 cxd4",
            "This is the simpler plan. The pawn from c3 can take back on d4 and attack the bishop on c5. Each side has lost one pawn. Your knight and queen still guard d4.",
          ],
          [
            "Push immediately",
            "d4 exd4 O-O d6 c3 dxc3 Nxc3",
            "This is a gambit. The pawn attacks e5 and the c5 bishop, but Black can take it. Castling gets your king safe. In this example, c3 draws the pawn away from d4 and Nxc3 brings out your other knight. You are still a pawn down. Black can decline the second capture.",
          ],
        ],
        variations: [
          [
            "Why Nxd4 fails",
            "d4 exd4 Nxd4 Bxd4 Qxd4 Nxd4",
            "The bishop takes your knight. Stop there and you have lost a knight for a pawn. If your queen takes the bishop, the c6 knight takes your queen.",
          ],
          [
            "Black develops instead",
            "d4 exd4 c3 Nf6 cxd4",
            "White can also play c3 immediately after the capture. If Black develops the knight, the c-pawn takes back and attacks the bishop. The same position can arise by playing c3 first.",
          ],
        ],
        principle:
          "After 4.d4 exd4, the bishop on c5 and knight on c6 guard d4. Try 5.Nxd4 Bxd4 6.Qxd4 Nxd4. Your queen is the last white piece to capture, but Black still has a reply.",
      },
      {
        title: "After the queen moves",
        setup: "4r1k1/5pp1/7p/8/4B3/8/3Q1PPP/6K1",
        question:
          "Your queen is on d2. Which move adds protection to the attacked bishop on e4?",
        answer: 0,
        choices: [
          [
            "Bring the queen to d3",
            "Qd3 Rxe4 Qxe4",
            "If the rook takes, the queen recaptures diagonally. White has traded a bishop for a rook. Black can decline.",
          ],
          [
            "Move the queen to b2",
            "Qb2 Rxe4 Qb8+ Kh7",
            "The queen on b2 misses e4. After the rook takes, Qb8+ does not trap the king because h7 is open.",
          ],
        ],
        principle: "Check the square your defender will guard after it moves.",
      },
      {
        title: "Two loose pieces in your game",
        setup: "r5k1/p4pb1/2QR3p/5p2/8/8/PPP2PqP/2K1R3 b - - 0 20",
        question:
          "White’s queen on c6 attacks your rook on a8 and your queen on g2. Which target should move first?",
        answer: 0,
        choices: [
          [
            "Move the queen with check",
            "Qg5+ Kb1 Rb8",
            "The queen escapes with check along g5–f4–e3–d2–c1. When the king moves you have time to save the rook too.",
          ],
          [
            "Save the rook",
            "Rf8 Qxg2",
            "The rook escapes but the c6 queen can take your queen along the long diagonal. You saved the less valuable target.",
          ],
        ],
        principle:
          "When two pieces hang, first look for an escape with check. It may give you time to save both.",
      },
    ],
  },
  {
    id: "defender",
    title: "Remove the defender",
    theme: "Losing trades",
    goal: "Use move order to change which piece can recapture.",
    decisions: [
      {
        title: "Remove a defender with check",
        setup: "4k3/1p6/2n5/8/3q4/8/6B1/3Q3K",
        question: "How can White deny the knight a recapture on d4?",
        answer: 1,
        choices: [
          [
            "Trade on d4",
            "Qxd4 Nxd4",
            "The knight recaptures and the queens come off evenly.",
          ],
          [
            "Take with check first",
            "Bxc6+ bxc6 Qxd4",
            "Check buys a move. A king move also leaves the queen hanging. If Black blocks with Qd7, Qxd7+ works because the bishop on c6 protects d7.",
          ],
        ],
        principle:
          "Before removing a defender, ask whether your opponent can move the target. A check can take that option away.",
      },
      {
        title: "Which piece defends e4?",
        setup: challenges[11].fen,
        question:
          "White wants the e4 pawn. Which order removes both its original defenders and damages Black’s kingside?",
        answer: 0,
        choices: [
          [
            "Trade queens first",
            "Qxd8 Rxd8 Bxf6 gxf6 Bxe4",
            "The rook leaves e8 to recapture. Your b2 bishop removes the knight on f6. With the queen gone Black recaptures with a pawn. Your other bishop takes e4, leaving doubled f-pawns.",
          ],
          [
            "Take the knight first",
            "Bxf6 Qxf6 Nbc3",
            "The queen can take on f6. The rook stays on e8 guarding e4, and Black keeps the g-pawn beside the king.",
          ],
        ],
        principle:
          "Look behind the piece being traded. Where will the recapturing piece come from, and what will it stop defending?",
      },
      {
        title: "Count to the last capture",
        setup: challenges[10].fen,
        question:
          "Which move uses the fact that Black’s d5 pawn is blocking the d-file?",
        answer: 1,
        choices: [
          [
            "Retreat the queen",
            "Qd2 Qd6 h3",
            "Your queen leaves danger, but the rook stays active on c4 and the pawn still blocks your rook.",
          ],
          [
            "Take the rook",
            "Qxc4 dxc4 Rxd8 Rxd8",
            "The pawn leaves the d-file so White takes the queen. Black’s f8 rook takes back. Each side lost a queen and rook. White can pressure e4 with the knight and rook.",
          ],
        ],
        principle:
          "Count through the last recapture. Opening a file can make a trade work even when material stays balanced.",
      },
    ],
  },
  {
    id: "forks",
    title: "Knight forks",
    theme: "Missed forks",
    goal: "Find landing squares and check whether the knight survives.",
    decisions: [
      {
        title: "Work backward",
        setup: "3q3k/8/8/4N3/8/8/8/6K1",
        question: "Which check also attacks the queen on d8?",
        answer: 1,
        choices: [
          [
            "Check from g6",
            "Ng6+ Kg7",
            "The knight checks the king, but the queen on d8 is out of reach.",
          ],
          [
            "Check from f7",
            "Nf7+ Kg8 Nxd8",
            "Black cannot capture the checking knight. After Nxd8, only kings and one knight remain, so White saves a draw.",
          ],
        ],
        principle:
          "Start from the two targets. Look for a square one knight jump from each.",
      },
      {
        title: "Is the landing square safe?",
        setup: "3q1r1k/8/8/4N3/8/8/8/6K1",
        question:
          "Black has added a rook on f8. Can the same fork still win the queen?",
        answer: 0,
        choices: [
          [
            "The rook can take",
            "Nf7+ Rxf7",
            "The rook takes the checking knight, ending the attack on the queen.",
          ],
          [
            "The king has to move",
            "Nf7+ Kg8 Nxd8 Rxd8",
            "Even if Black moves the king, the rook can take back on d8. White gives a knight for the queen and still faces a rook with a bare king.",
          ],
        ],
        principle:
          "Before a checking fork, search for captures of the knight. A king move is only one way to answer check.",
      },
      {
        title: "Find the fork as Black",
        setup: "6k1/8/8/8/4n3/8/8/3Q3K b - - 0 1",
        question: "Black to move. Which knight check wins the queen?",
        answer: 0,
        choices: [
          [
            "Jump to f2",
            "Nf2+ Kg1 Nxd1",
            "The knight checks h1 and attacks d1. White cannot take the knight. After Nxd1 the remaining knight cannot mate alone, so Black saves a draw.",
          ],
          [
            "Jump to g3",
            "Ng3+ Kg2",
            "The check drives the king away but misses d1.",
          ],
        ],
        principle:
          "A check earns a tempo. Decide what you can use that tempo to do.",
      },
    ],
  },
  {
    id: "pins",
    title: "Pins",
    theme: "Missed pins",
    goal: "Tell a legal defender from a piece tied to its king.",
    decisions: [
      {
        title: "Find the line",
        setup: "4k3/8/2n5/8/8/8/8/5BK1",
        question: "Which bishop move stops the knight from moving?",
        answer: 0,
        choices: [
          [
            "Line up with the king",
            "Bb5 Kd7",
            "On b5 the bishop looks through c6 and d7 toward e8. Even on d7 the king remains behind the knight.",
          ],
          [
            "Control a central square",
            "Bc4 Ne5",
            "The bishop misses the king’s diagonal, so the knight can move and attack the bishop.",
          ],
        ],
        principle:
          "Trace a straight line from attacker through the pinned piece to the king.",
      },
      {
        title: "Exploit the pin",
        setup: "4k3/1p6/2n5/1B6/3p4/8/8/3R2K1",
        question: "Which capture exploits the knight’s inability to move?",
        answer: 1,
        choices: [
          [
            "Exchange the bishop",
            "Bxc6+ bxc6 Rxd4",
            "This also wins d4. You first trade your bishop for the knight. Taking d4 directly lets you keep the bishop and the pin.",
          ],
          [
            "Take the pawn first",
            "Rxd4 Kf8",
            "The knight attacks d4 geometrically, but Nxd4 would expose the king to the bishop, so it is illegal.",
          ],
        ],
        principle:
          "Test whether a supposed defender can legally make the recapture.",
      },
      {
        title: "Break the pin",
        setup: "4k3/8/2n5/1B6/3p4/8/8/3R2K1 b - - 0 1",
        question: "Which king move frees the c6 knight to defend d4?",
        answer: 1,
        choices: [
          [
            "Step to d7",
            "Kd7 Rxd4+",
            "The king is still on the diagonal. The knight still cannot move.",
          ],
          [
            "Step to f8",
            "Kf8 Rxd4 Nxd4",
            "The king leaves the diagonal. If White takes d4, the knight can take the rook. White can choose Bxc6 instead, so this only illustrates how the pin works.",
          ],
        ],
        principle:
          "Recheck every pin after a king move. Stepping along the same line may leave it in place.",
      },
    ],
  },
];
