import { Chess } from "chess.js";
import { graph } from "chess-openings-graph";
import type { Game } from "./model.ts";
export function splitPgn(pgn: string) {
  return pgn
    .replace(/^\uFEFF/, "")
    .replaceAll("\r", "")
    .trim()
    .split(/\n(?=\s*\[Event\s+")/)
    .map((s) => s.trim())
    .filter(Boolean);
}
export function detectPlayer(pgn: string) {
  const names = new Map<string, number>();
  for (const [, name] of pgn.matchAll(/^\[(?:White|Black) "([^"]+)"/gm))
    names.set(name, (names.get(name) ?? 0) + 1);
  const sorted = [...names].sort((a, b) => b[1] - a[1]);
  return sorted[0] && sorted[0][1] > (sorted[1]?.[1] ?? 0) ? sorted[0][0] : "";
}
function idFor(key: string) {
  let a = 5381,
    b = 137;
  for (const char of key) {
    a = Math.imul(a, 33) ^ char.charCodeAt(0);
    b = (Math.imul(b, 31) + char.charCodeAt(0)) | 0;
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}
export function parseGame(pgn: string, player: string, source = "PGN"): Game {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const h = chess.getHeaders();
  if (h.Variant && !/^(standard|chess|normal)$/i.test(h.Variant))
    throw Error("Only standard chess is supported.");
  const white = h.White ?? "?",
    black = h.Black ?? "?";
  const side =
    player === "@black" || black.toLowerCase() === player.toLowerCase()
      ? "b"
      : "w";
  if (
    player &&
    !["@white", "@black", black.toLowerCase(), white.toLowerCase()].includes(
      player.toLowerCase(),
    )
  )
    throw Error("Player missing from game.");
  const comments = new Map(chess.getComments().map((c) => [c.fen, c.comment]));
  const history = chess.history({ verbose: true });
  if (!history.length) throw Error("Game has no moves.");
  const start = history[0].before;
  const moves = history.map((m) => {
    const parts = comments.get(m.after)?.match(/\[%clk (\d+):(\d+):([\d.]+)\]/);
    return {
      san: m.san,
      color: m.color,
      from: m.from,
      to: m.to,
      fen: m.after,
      clock: parts
        ? Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3])
        : undefined,
    };
  });
  let opening = "Unclassified",
    eco = "";
  for (const m of moves.slice(0, 32)) {
    const match = graph.getOpeningsByFen(m.fen)[0];
    if (match) {
      opening = match.name;
      eco = match.eco;
    }
  }
  const date =
    (h.UTCDate || h.Date || "?").replaceAll(".", "-") +
    " " +
    (h.UTCTime || h.EndTime || "").split(" ")[0].padStart(8, "0");
  const id = idFor(
    [
      white.toLowerCase(),
      black.toLowerCase(),
      date.split(" ")[0],
      start,
      history.map((m) => m.lan).join(" "),
    ].join("|"),
  );
  return {
    id,
    source,
    white,
    black,
    side,
    rating: Number(side === "w" ? h.WhiteElo : h.BlackElo) || undefined,
    result: h.Result || "*",
    control: h.TimeControl ?? "-",
    date,
    moves,
    start,
    opening,
    eco,
  };
}
