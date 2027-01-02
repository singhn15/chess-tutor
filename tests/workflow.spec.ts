import { test, expect, type Page } from "@playwright/test";
async function move(page: Page, from: string, to: string) {
  await page.locator('[data-square="' + from + '"]').click();
  await page.locator('[data-square="' + to + '"]').click();
}
const pgn =
  '[Event "Rapid"]\n[White "Learner"]\n[Black "Teacher"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1';
test("practice levels have separate progress and require full calculations", async ({
  page,
}) => {
  await page.goto("/lessons");
  await page.getByRole("button", { name: "Advanced" }).click();
  await page.getByText("Start learning").click();
  await move(page, "d4", "f3");
  await expect(page.locator(".task")).toContainText("2 of 3");
  await move(page, "e5", "e1");
  await expect(page.locator(".task")).toContainText("3 of 3");
  await move(page, "e8", "e1");
  await expect(page.getByText("Lesson complete")).toBeVisible();
  await page.goto("/lessons");
  await expect(
    page.getByText("1 of 40 complete", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Intermediate" }).click();
  await expect(
    page.getByText("0 of 40 complete", { exact: false }),
  ).toBeVisible();
  await page.getByText("Start learning").click();
  await move(page, "c6", "a5");
  await move(page, "b1", "b5");
  await expect(page.getByText("Lesson complete")).toBeVisible();
});
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.route("**/api/folder", (route) => route.fulfill({ json: [] }));
});
test("Intermediate lesson 11 shows Black’s recapture after the exchange", async ({
  page,
}) => {
  await page.goto("/lessons/51");
  await expect(page.getByText("Intermediate · Lesson 11 of 40")).toBeVisible();
  await move(page, "d4", "c4");
  await expect(page.locator(".task")).toContainText("2 of 2");
  await move(page, "d1", "d8");
  await expect(page.getByText("Lesson complete")).toBeVisible();
  await expect(
    page.getByText("Black’s final reply · Rxd8", { exact: false }),
  ).toBeVisible();
  await expect(
    page.locator('[data-square="d8"] [data-piece="bR"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-square="e1"] [data-piece="wR"]'),
  ).toBeVisible();
  await expect(
    page.locator('[data-piece="bQ"], [data-piece="wQ"]'),
  ).toHaveCount(0);
});
test("practice, hint, takeback and change sides", async ({ page }) => {
  await page.goto("/play");
  await page.getByText("Hint", { exact: true }).click();
  await expect(page.locator(".hint")).toBeVisible();
  await move(page, "e2", "e4");
  await expect(page.locator(".movelist button")).toHaveCount(2);
  await page.getByText("Takeback").click();
  await expect(page.getByText("Moves will appear here")).toBeVisible();
  await page.getByText("Black", { exact: true }).click();
  await page.getByText("Club", { exact: true }).click();
  await page.getByText("New game", { exact: true }).click();
  await expect(page.locator(".movelist button")).toHaveCount(1);
  await expect(page.locator(".turn")).toHaveText("Your turn");
  await move(page, "e7", "e5");
  await expect(page.locator(".movelist button")).toHaveCount(3);
  await page.getByText("Save game", { exact: true }).click();
  await expect(page.getByText("Saved to Analyze Games")).toBeVisible();
});
test("PGN to Stockfish review, puzzle, progress and report", async ({
  page,
}) => {
  await page.goto("/analyze");
  await page.getByText("Import games").click();
  await page.getByText("PGN", { exact: true }).click();
  await page.locator("textarea").fill(pgn);
  await page.getByLabel("Your side").selectOption("@white");
  await page.getByText("Import and analyze").click();
  await expect(page.locator(".gameRow")).toContainText("blunders", {
    timeout: 15000,
  });
  await page.locator(".gameRow").click();
  await page.getByText("Show best move", { exact: false }).click();
  await page.locator(".variation button").first().click();
  await expect(
    page.getByText("Return to game", { exact: false }),
  ).toBeVisible();
  await page.getByText("Replay your mistake").click();
  await page.getByText("Show solution").click();
  await page.getByText("Play the solution").click();
  const [source, target] = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open("ChessTutor");
      open.onsuccess = () => resolve(open.result);
    });
    const game = await new Promise<import("../src/model").Game>((resolve) => {
      const get = db.transaction("games").objectStore("games").getAll();
      get.onsuccess = () => resolve(get.result[0]);
    });
    const answer =
      game.reviews![Number(location.pathname.split("-").at(-1))].solution;
    db.close();
    return [answer.slice(0, 2), answer.slice(2, 4)];
  });
  await move(page, source, target);
  await expect(page.getByText("Correct ·", { exact: false })).toBeVisible();
  await page.goto("/puzzles");
  await expect(page.locator(".gameRow").first()).toBeVisible();
  await page.goto("/report");
  await expect(page.getByText("Accuracy by phase")).toBeVisible();
  await expect(page.getByText("No clocks")).toBeVisible();
  await page.getByTitle("Settings").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Backup", exact: true }).click();
  const path = await (await download).path();
  await page.getByText("Done", { exact: true }).click();
  await page.goto("/analyze");
  await page.getByTitle("Settings").click();
  await page.locator('dialog input[type="file"]').setInputFiles(path);
  await expect(page.getByText("Backup merged.")).toBeVisible();
  await page.getByText("Done", { exact: true }).click();
  await expect(page.locator(".gameRow")).toHaveCount(1);
});
test("lesson completion on phone persists", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/lessons/1");
  await move(page, "d4", "c6");
  await expect(page.getByText("Lesson complete")).toBeVisible();
  await page.goto("/lessons");
  await expect(
    page.getByText("1 of 40 complete", { exact: false }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.body.scrollWidth))
    .toBe(390);
});

test("queen against king prompts for the king move and then the mate", async ({
  page,
}) => {
  await page.goto("/lessons/26");
  const task = page.locator(".task");
  const feedback = page.locator(".studyGrid p[role=status]");
  await expect(task).toHaveText("Move your king from c5 to c6 to protect b7.");
  await move(page, "b5", "b7");
  await expect(feedback).toContainText("Qb7+ is legal");
  await expect(task).toContainText("Move your king");
  await move(page, "c5", "c6");
  await expect(feedback).toContainText("Ka8");
  await expect(task).toHaveText(
    "Your king now protects b7. Move your queen there for checkmate.",
  );
  await move(page, "b5", "b7");
  await expect(page.getByText("Lesson complete")).toBeVisible();
  await expect(page.getByText("Kc6 Ka8 Qb7#")).toBeVisible();
});
test("compare both queen responses, extend a line, and retain the first choice", async ({
  page,
}) => {
  await page.goto("/lessons/55");
  await move(page, "f6", "g6");
  await expect(
    page.locator('[data-square="h3"] [data-piece="wQ"]'),
  ).toBeVisible();
  await move(page, "g6", "g2");
  await expect(
    page.locator('[data-square="g2"] [data-piece="wK"]'),
  ).toBeVisible();
  await page.getByText("Compare the plans").click();
  await expect(page.getByText("What if White declines?")).toBeVisible();
  await move(page, "g4", "g6");
  await expect(page.getByText(/bishop survives/)).toBeVisible();
  await page.getByText(/Defend from the side/).click();
  await page.getByText("Try another reply").click();
  await page.getByRole("button", { name: "Kxg2", exact: true }).click();
  await expect(page.getByText(/White lost pawn, queen/)).toBeVisible();
  await page.getByText("What could happen next?").click();
  await expect(page.locator(".suggestion button")).toBeVisible({
    timeout: 15000,
  });
  await page.locator(".suggestion button").click();
  await expect(page.getByText(/Your line/)).toBeVisible();
  await page.goto("/lessons/plan");
  await expect(page.getByText(/0 correct out of 1 tried/)).toBeVisible();
});
test("replay an opening from the starting position", async ({ page }) => {
  await page.goto("/lessons");
  await page.getByText("Openings & tactics").click();
  await page.getByText("Italian Game", { exact: true }).click();
  await page.getByText(/Replay from move one/).click();
  await page.getByRole("button", { name: "Nc6", exact: true }).click();
  await expect(
    page.locator('[data-square="c6"] [data-piece="bN"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await move(page, "f1", "c4");
  await page.getByText("Next decision").click();
  await expect(page.getByText("Prepare a pawn break")).toBeVisible();
});

test("the d4 study shows why the queen cannot finish the recapture", async ({
  page,
}) => {
  await page.goto("/lessons/study/loose?decision=2");
  await move(page, "d2", "d4");
  await page.getByRole("button", { name: "Why Nxd4 fails" }).click();
  await page.locator(".variation button").last().click();
  await expect(
    page.locator('[data-square="d4"] [data-piece="bN"]'),
  ).toBeVisible();
  await expect(page.locator('[data-piece="wQ"]')).toHaveCount(0);
  await expect(page.getByText(/White lost pawn, knight, queen/)).toBeVisible();
});

test("lesson distinguishes the optional defense and shows the last recapture", async ({
  page,
}) => {
  await page.goto("/lessons/58");
  await move(page, "d1", "f3");
  await expect(page.locator("p[role=status]")).toContainText(
    "one possible reply",
  );
  await move(page, "a1", "e1");
  await expect(page.getByText(/Continuation · Bxf3 Bxd6 Bxd6/)).toBeVisible();
  await expect(
    page.locator('[data-square="d6"] [data-piece="bB"]'),
  ).toBeVisible();
  await page.getByText(/What if the line changes/).click();
  await page.getByText("Play the alternative").click();
  await expect(page.getByText(/If Black takes your queen first/)).toBeVisible();
  await page.goto("/lessons/41");
  await move(page, "c6", "a5");
  await expect(page.locator("p[role=status]")).toContainText(
    "only legal reply",
  );
});

test("a verified archive update retires a puzzle without deleting its schedule", async ({
  page,
}) => {
  const { parseGame } = await import("../src/imports");
  const game = parseGame(pgn, "@white");
  game.reviews = game.moves.map((m, i) => ({
    grade: i === 2 ? "Blunder" : "Best",
    loss: i === 2 ? 300 : 0,
    solution: m.from + m.to,
    line: [m.san],
    phase: "Opening",
    before: { cp: 0 },
    after: { cp: 0 },
    themes: [],
    reason: "",
  }));
  await page.unroute("**/api/folder");
  await page.route("**/api/folder", (route) => route.fulfill({ json: [game] }));
  await page.goto("/puzzles");
  await expect(page.getByText("1 puzzle", { exact: true })).toBeVisible();
  await page.getByText("Start practice").click();
  await page.getByText("Show solution").click();
  await expect(page.getByText("Play the solution")).toBeVisible();
  game.reviews[2] = {
    ...game.reviews[2],
    grade: "Good",
    loss: 35,
    verified: true,
  };
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("folder-puzzles-v2")))
    .toBe("yes");
  await expect(page.getByText("Show solution")).toHaveCount(0);
  const schedule = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open("ChessTutor");
      req.onsuccess = () => resolve(req.result);
    });
    const records = await new Promise<import("../src/model").Puzzle[]>(
      (resolve) => {
        const req = db.transaction("puzzles").objectStore("puzzles").getAll();
        req.onsuccess = () => resolve(req.result);
      },
    );
    db.close();
    return records;
  });
  expect(schedule).toHaveLength(1);
  expect(schedule[0].attempts).toBe(1);
});
