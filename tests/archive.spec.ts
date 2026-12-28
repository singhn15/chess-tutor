import { test, expect } from "@playwright/test";
import { existsSync, readdirSync } from "node:fs";
import { Chess } from "chess.js";
import { position, type Game } from "../src/model";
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
  for (const route of [
    "play",
    "report",
    "analyze",
    "puzzles",
    "lessons",
    "lessons/1",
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
