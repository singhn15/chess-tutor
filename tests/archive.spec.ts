import { test, expect } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import { Chess } from "chess.js";
import { position, timeClass, type Game } from "../src/model";
test("local archive loads into all views at mobile and desktop widths", async ({
  page,
}) => {
  test.skip(
    !existsSync(".local") || !existsSync("chess_com_games_pgn"),
    "Requires a local games cache",
  );
  const size = readdirSync(".local").filter((s) => s.endsWith(".json")).length;
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/analyze");
  await expect(page.getByText("Game library · " + size)).toBeVisible({
    timeout: 15000,
  });
  await page.locator(".gameRow").first().click();
  await expect(page.locator(".history")).toBeVisible();
  await page.goto("/puzzles");
  await expect(page.locator(".gameRow").first()).toBeVisible();
  await page.getByRole("button", { name: "Advanced" }).click();
  await page.locator(".gameRow").first().click();
  await expect(page.getByText("Show solution")).toBeVisible();
  const games: Game[] = await (await page.request.get("/api/folder")).json();
  for (const game of games) {
    for (const [i, row] of (game.reviews ?? []).entries()) {
      if (!row.verified) continue;
      const b = new Chess(position(game, i));
      const response = new Chess(game.moves[i].fen);
      for (const [n, san] of row.line.entries()) {
        const move = b.move(san);
        if (n === 0 && move.lan !== row.solution)
          throw Error("Inconsistent first move at ply " + (i + 1));
      }
      for (const san of row.reply ?? []) response.move(san);
    }
  }
  const id = page.url().split("/").at(-1)!.split("?")[0];
  const game = games.find((g) => id.startsWith(g.id + "-"))!;
  const index = Number(id.split("-").at(-1));
  const board = new Chess(position(game, index));
  const line = game
    .reviews![index].line.slice(0, 5)
    .map((san) => board.move(san));
  for (const i of [0, 2, 4]) {
    await expect(
      page.getByText("Advanced · Move " + (i / 2 + 1) + " of 3"),
    ).toBeVisible();
    const m = line[i];
    await page.locator('[data-square="' + m.from + '"]').click();
    await page.locator('[data-square="' + m.to + '"]').click();
    if (m.promotion) await page.getByText("Queen", { exact: true }).click();
  }
  await expect(page.getByText("Correct ·", { exact: false })).toBeVisible();
  await page.getByText("Explore both sides").click();
  await expect(page.getByText("Suggested line")).toBeVisible();
  await page.goto("/lessons/plan");
  const rapid = games
    .filter(
      (g) =>
        g.reviews &&
        g.result !== "*" &&
        timeClass(g.control) === "Rapid" &&
        /^\d{4}-\d{2}-\d{2}/.test(g.date),
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 20);
  if (rapid.length === 20) {
    await page.getByText("Start tracking 20 games").click();
    await page.reload();
    await expect(page.getByText("0 / 20 new games")).toBeVisible();
    const example = page.locator('a[href*="study=1"]').first();
    if (
      rapid.some((g) =>
        g.reviews?.some(
          (r, i) =>
            g.moves[i].color === g.side && r.themes.includes("Hanging pieces"),
        ),
      )
    ) {
      await example.click();
      await expect(page.getByText("Test yourself")).toBeVisible();
      await expect(page.getByText("Engine line")).toHaveCount(0);
      const g = games.find((g) => page.url().includes(g.id))!;
      const i = Number(new URL(page.url()).searchParams.get("ply")) - 1;
      for (const m of g.moves.slice(i, i + 2)) {
        await page.locator('[data-square="' + m.from + '"]').click();
        await page.locator('[data-square="' + m.to + '"]').click();
        if (m.san.includes("="))
          await page.getByText("Queen", { exact: true }).click();
      }
      await page.getByText("Compare lines").click();
      await expect(page.getByText("Your idea", { exact: true })).toBeVisible();
      await expect(page.locator(".suggestion button")).toBeVisible({
        timeout: 15000,
      });
    }
  }
  for (const route of [
    "play",
    "report",
    "analyze",
    "puzzles",
    "lessons",
    "lessons/1",
    "lessons/plan",
    "lessons/study",
    "lessons/study/defense",
  ]) {
    await page.goto("/" + route);
    await expect(page.locator("main .card").first()).toBeVisible();
    for (const width of [1440, 1024, 390, 360]) {
      await page.setViewportSize({ width, height: 850 });
      await expect
        .poll(() => page.evaluate(() => document.body.scrollWidth), {
          message: route + " at " + width,
        })
        .toBe(width);
    }
  }
});
