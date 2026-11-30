import { expect, test, type Locator, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import type { QuizGenerationResult, QuizStation } from "../src/types";

const base = { title: "Aufgabe", promptOrInstruction: "Was trifft zu?", zqpRationale: "Hintergrund.", solutionExplanation: "Erklärung." };
const myth: QuizStation = {
  ...base, id: "m", type: "myth_fact", title: "Mythos und Fakt",
  mythFactItems: [
    { id: "1", statement: "abends Alkohol trinken", isFact: false, explanation: "Erste Erklärung." },
    { id: "2", statement: "Zweite Aussage", isFact: true, explanation: "Zweite Erklärung. ".repeat(40) },
  ],
};
const stations: QuizStation[] = [
  myth,
  { ...base, id: "b", type: "bucket_sort", bucketSortItems: [
    { id: "d", text: "Do’s & Don'ts", targetBucket: "do", explanation: "" },
    { id: "n", text: "Zweite Karte", targetBucket: "dont", explanation: "" },
  ] },
  { ...base, id: "m2", type: "matching", matchingPairs: [{ id: "p", threatOrTerm: "Begriff", solutionOrDef: "Definition", explanation: "Begründung des Paars." }, { id: "q", threatOrTerm: "Begriff 2", solutionOrDef: "Definition 2" }] },
  { ...base, id: "o", type: "ordering", orderingSteps: [{ id: "a", text: "Start", correctIndex: 0 }, { id: "b", text: "Ende", correctIndex: 1 }] },
  { ...base, id: "c", type: "comparison", comparisonScenarios: [
    { id: "a", title: "A", description: "Beschreibung", badge: "A", isCorrect: false, explanation: "Falsch." },
    { id: "b", title: "B", description: "Beschreibung", badge: "B", isCorrect: true, explanation: "Richtig." },
  ] },
  { ...base, id: "s", type: "single_choice", options: [{ text: "Ja", isCorrect: true, explanation: "Begründung der richtigen Wahl." }, { text: "Nein", isCorrect: false, explanation: "Begründung der falschen Wahl." }] },
  { ...base, id: "d", type: "dilemma", dilemmaReactions: [{ id: "r", text: "Handlung", isOptimal: true, consequence: "Folge", zqpAdvice: "Rat" }, { id: "f", text: "Alternative", isOptimal: false, consequence: "Folge B", zqpAdvice: "Rat B" }] },
  { ...base, id: "l", type: "checklist", checklistItems: ["A","B","C","D"].map(id => ({ id, text: "Maßnahme " + id, isCorrect: id === "A" || id === "C", explanation: "" })) },
  { ...base, id: "f", type: "fill_in_the_blank", fillInSentence: "Ein [BLANK_1] hilft.", fillInBlanks: [{ id: "BLANK_1", correctWord: "Handlauf", options: ["Handlauf", "Wort"] }] },
  { ...base, id: "z", type: "branching_scenario", branchingScenario: {
    rootNodeId: "start", depthMode: "compact_2_steps", zqpSummaryAdvice: "Abschluss",
    nodes: {
      start: { id: "start", sceneTitle: "Start", situationDescription: "Situation", choices: [
        { id: "a", text: "Erste Handlung", nextStepId: "ende", consequenceText: "Folge", zqpAdvice: "Tipp", isOptimal: true },
        { id: "f", text: "Andere Handlung", nextStepId: "ende", consequenceText: "Andere Folge", zqpAdvice: "Tipp", isOptimal: false },
      ] },
      ende: { id: "ende", sceneTitle: "Zweite Szene", situationDescription: "Nächste Situation", choices: [
        { id: "b", text: "Abschließen", consequenceText: "Letzte Folge", zqpAdvice: "Tipp", isOptimal: true },
      ] },
    },
  } },
];
const quiz: QuizGenerationResult = {
  title: "Quiz & Lernspiel", stations, targetAudience: "allgemein", summary: "", generatedCss: "",
  generatedHtml: "", generatedJs: "", needsTailwind: true, needsFontAwesome: false,
  customLabels: { nextStationLabel: "Weiter", finishStationLabel: "Auswerten" },
};

async function preview(page: Page, data = quiz) {
  await page.addInitScript(data => localStorage.setItem("zqp_quiz_generator_draft_v1", JSON.stringify({ history: [data], index: 0 })), data);
  await page.goto("/");
  await expect(page.locator("#zqp-game-root")).toBeVisible();
}

async function size(root: Locator, width: number, fontSize: number) {
  await root.evaluate((element, settings) => {
    element.style.width = settings.width + "px";
    element.parentElement!.style.fontSize = settings.fontSize + "px";
  }, { width, fontSize });
}

const height = (root: Locator) => root.evaluate(el => el.getBoundingClientRect().height);
const visibleBody = (root: Locator) => root.locator(":scope > .zqp-screen-stack > .zqp-screen-body");

// Measure the visible question and its actual controls, independently of the sizing copies.
async function questionGaps(body: Locator) {
  return body.locator(".zqp-stage").evaluate(stage => {
    const box = stage.getBoundingClientRect();
    const task = stage.firstElementChild!.getBoundingClientRect();
    const style = getComputedStyle(stage);
    return {
      top: task.top - box.top - parseFloat(style.paddingTop),
      bottom: box.bottom - parseFloat(style.paddingBottom) - task.bottom,
    };
  });
}

async function checkScrollableResult(body: Locator) {
  const region = body.getByRole("region", { name: "Quiz-Auswertung" });
  const last = region.getByRole("listitem").last();
  expect(await region.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(10);
  const footer = await body.locator("footer").boundingBox();
  await region.focus();
  await region.press("Control+End");
  await expect.poll(() => region.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThan(2);
  const viewport = (await region.boundingBox())!;
  const row = (await last.boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual(viewport.y + viewport.height + 1);
  expect(await body.locator("footer").boundingBox()).toEqual(footer);
  await region.press("Control+Home");
  await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0);
}

async function compile(page: Page, data: QuizGenerationResult) {
  return page.evaluate(async quiz => {
    const modulePath = "/src/services/exportCompiler.ts";
    return (await import(modulePath)).compileQuizToBundle(quiz);
  }, data);
}

async function checkCards(body: Locator) {
  const geometry = await body.locator(".zqp-myth-grid").evaluate(grid => {
    const [top, left, right] = [...grid.children].map(el => el.getBoundingClientRect());
    const task = grid.closest(".zqp-task,.zqp-content")!.getBoundingClientRect();
    const stage = grid.closest(".zqp-stage")!.getBoundingClientRect();
    const centered = task.height <= stage.height && grid.closest(".zqp-stage")!.scrollTop === 0;
    return [top.width-left.width, top.width-right.width, top.height-left.height, top.height-right.height,
      top.x+top.width/2-(left.x+right.right)/2, centered ? task.y+task.height/2-stage.y-stage.height/2 : 0];
  });
  for (const difference of geometry) expect(Math.abs(difference)).toBeLessThan(1);
}

async function checkFit(body: Locator) {
  const fits = await body.evaluate(el => {
    const frame = el.getBoundingClientRect();
    return [...el.querySelectorAll<HTMLElement>(".zqp-stage, footer, button")].every(item => {
      const box = item.getBoundingClientRect();
      return !box.width || (box.left >= frame.left - 1 && box.right <= frame.right + 1
        && item.scrollWidth <= item.clientWidth + 1);
    });
  });
  expect(fits).toBe(true);
}

for (const surface of ["Vorschau", "HTML-Datei", "CMS"] as const) {
  for (const [width, font] of [[672,16],[320,32]]) {
    test(surface + " bei " + width + " px und " + font + " px Schrift", async ({ page }, info) => {
      test.setTimeout(60000);
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.route(/^https:\/\//, route => route.abort());
      await preview(page);
      if (surface !== "Vorschau") {
        const bundle = await compile(page, quiz);
        const file = info.outputPath("quiz.html");
        await writeFile(file, surface === "HTML-Datei" ? bundle.fullStandaloneHtml
          : '<!doctype html><html lang="de"><meta charset="utf-8"><style>' + bundle.css + '</style><main>' + bundle.html + '</main><script>' + bundle.js + '</script></html>');
        await page.goto(pathToFileURL(file).href);
      }
      const root = page.locator("#zqp-game-root");
      const body = visibleBody(root);
      await size(root, width, font);
      const fixed = await height(root);
      const correct = width === 672;
      const footer = body.locator("footer");
      const choose = (name: string) => body.getByRole("button", { name, exact: true }).click();
      const freeSpace: number[] = [];
      async function measureQuestion() {
        const { top, bottom } = await questionGaps(body);
        expect(Math.abs(top - bottom)).toBeLessThan(1);
        expect(top).toBeGreaterThan(-1);
        freeSpace.push(top + bottom);
      }
      async function feedback(right: boolean, solution: string, next = "Weiter", mythCard = false) {
        const panel = body.getByRole("status");
        await expect(panel.locator(".zqp-answer-heading")).toHaveText(new RegExp(mythCard
          ? right ? "Gut erkannt" : "Leider nicht richtig" : right ? "Richtig" : "Falsch"));
        await expect(panel.locator(".zqp-answer-reason")).toContainText(/Warum\?.+\S/);
        if (right) await expect(panel.locator(".zqp-answer-solution")).toHaveCount(0);
        else await expect(panel.locator(".zqp-answer-solution")).toContainText(solution);
        await checkFit(body);
        expect(await height(root)).toBe(fixed);
        await footer.getByRole("button", { name: next, exact: true }).click();
        await expect(body.getByRole("status")).toHaveCount(0);
        if (next !== "Auswerten" && next !== "Nächstes Paar" && next !== "Nächste Zuordnung") await measureQuestion();
      }
      await measureQuestion();
      await checkCards(body);
      await expect(root.getByRole("button", { name: /Lösung anzeigen/ })).toHaveCount(0);
      await expect(footer.getByRole("button")).toBeDisabled();
      await body.getByRole("button", { name: correct ? "Mythos" : "Fakt", exact: true }).press("Enter");
      await checkCards(body);
      await feedback(correct, "Mythos", "Nächste Aussage", true);
      await choose("Fakt");
      await feedback(true, "", "Weiter", true);

      await body.getByRole("button", { name: correct ? "Do ✓" : "Don't ✕", exact: true }).first().click();
      await feedback(correct, "Do", "Nächste Zuordnung");
      await body.getByRole("button", { name: "Don't ✕", exact: true }).last().click();
      await feedback(true, "");

      await body.locator('[data-threat-id="p"]').click();
      await body.locator('[data-drop-solution-id="' + (correct ? "p" : "q") + '"]').click();
      await feedback(correct, "Definition", "Nächstes Paar");
      await body.locator('[data-threat-id="q"]').press("Enter");
      await body.locator('[data-drop-solution-id="q"]').press("Enter");
      await feedback(true, "");

      const top = body.locator("[data-drop-step-idx]").first();
      if ((await top.innerText()).includes("Start") !== correct)
        await top.getByRole("button", { name: /Nach unten/i }).click();
      await choose("Reihenfolge prüfen");
      await feedback(correct, "1. Start");

      const scenarios = body.getByRole("button").filter({ hasText: "Beschreibung" });
      await scenarios.nth(correct ? 1 : 0).click();
      await feedback(correct, "B");
      await body.getByRole("radio", { name: correct ? "Ja" : "Nein" }).click();
      await feedback(correct, "Ja");
      await body.getByRole("button", { name: correct ? "Handlung" : "Alternative", exact: true }).click();
      await feedback(correct, "Handlung");

      const a = body.getByRole("checkbox", { name: "Maßnahme A", exact: true });
      await a.click();
      await expect(a).toBeChecked();
      await body.getByText("Maßnahme A", { exact: true }).click();
      await expect(a).not.toBeChecked();
      await a.press("Space");
      await expect(a).toBeChecked();
      if (correct) await body.getByText("Maßnahme C", { exact: true }).click();
      await expect(body.getByRole("status")).toHaveCount(0);
      await choose("Auswahl prüfen");
      await feedback(correct, "Maßnahme C");

      await choose(correct ? "Handlauf" : "Wort");
      await feedback(correct, "Ein Handlauf hilft.");
      await body.getByRole("button", { name: correct ? /Erste Handlung/ : /Andere Handlung/ }).click();
      await feedback(correct, "Erste Handlung", "Nächste Entscheidung");
      await body.getByRole("button", { name: /Abschließen/ }).click();
      await feedback(true, "", "Auswerten");

      await expect(body.getByRole("img", { name: correct ? "Richtig" : "Nicht richtig", exact: true })).toHaveCount(stations.length);
      expect(Math.abs(Math.min(...freeSpace))).toBeLessThan(1);
      expect(await height(root)).toBe(fixed);
      await footer.getByRole("button", { name: "Wiederholen" }).click();
      await expect(body.getByRole("button", { name: "Mythos", exact: true })).toBeEnabled();
      expect(await height(root)).toBe(fixed);
      expect(errors).toEqual([]);
    });
  }
}

test("Breite, Schrift und bearbeitete Aussagen bestimmen die Höhe vor der ersten Antwort", async ({ page }) => {
  const items = myth.mythFactItems!;
  await preview(page, { ...quiz, stations: [{ ...myth, mythFactItems: [
    { ...items[0], statement: "Wer abends Alkohol trinkt, schläft die ganze Nacht besser und fühlt sich am Morgen erholter." },
    items[1],
  ] }] });
  const root = page.locator("#zqp-game-root");
  await size(root, 672, 16);
  const wide = await height(root);
  await size(root, 320, 16);
  const narrow = await height(root);
  expect(narrow).toBeGreaterThan(wide);
  await size(root, 320, 32);
  expect(await height(root)).toBeGreaterThan(narrow);
  await size(root, 672, 16);
  expect(await height(root)).toBe(wide);

  await page.getByRole("button", { name: "Station bearbeiten", exact: true }).click();
  await page.getByLabel("Beschriftung für Mythos").fill("Irrtum");
  await page.getByText("Überschriften der Rückmeldungen", { exact: true }).click();
  await page.getByLabel("Überschrift bei richtiger Antwort").fill("Stimmt");
  await page.getByLabel("Bedienhinweis (optional)").fill("Karte wählen.");
  await page.getByPlaceholder("Aussage / Behauptung...").nth(1).fill("Eine längere Aussage. ".repeat(18));
  await page.getByRole("button", { name: "Speichern & Schließen" }).click();
  expect(await height(root)).toBeGreaterThan(wide);
  const body = visibleBody(root);
  const edited = await height(root);
  await page.getByRole("button", { name: "Station bearbeiten", exact: true }).click();
  await page.getByLabel("Erklärung zu dieser Aussage").nth(1).fill("Lange neue Erklärung. ".repeat(140));
  await page.getByRole("button", { name: "Speichern & Schließen" }).click();
  expect(await height(root)).toBe(edited);
  await expect(body).toContainText("Karte wählen.");
  await body.getByRole("button", { name: "Irrtum" }).click();
  await expect(body.getByRole("status")).toContainText("Stimmt");
  await body.getByRole("button", { name: "Nächste Aussage" }).click();
  const gaps = await questionGaps(body);
  expect(Math.abs(gaps.top) + Math.abs(gaps.bottom)).toBeLessThan(1);
  await body.getByRole("button", { name: "Fakt", exact: true }).click();
  await expect(body.getByRole("status")).toContainText("Lange neue Erklärung.");
  expect(await height(root)).toBe(edited);
  await body.getByRole("button", { name: "Auswerten" }).click();
  await expect(body.getByRole("img", { name: "Richtig", exact: true })).toHaveCount(1);
});

test("Die erste Zuordnung bleibt beim Stationswechsel im Editor verbindlich", async ({ page }) => {
  await preview(page);
  const body = visibleBody(page.locator("#zqp-game-root"));
  await body.locator(".zqp-myth-statement").dragTo(body.locator('[data-drop-myth-target="fact"]'));
  await expect(body.getByRole("status")).toContainText("Leider nicht richtig");
  await page.getByTitle(/^Zu Station 2 springen/).click();
  await page.getByTitle(/^Zu Station 1 springen/).click();
  await expect(body.getByRole("button", { name: "Mythos", exact: true })).toBeDisabled();
  await expect(body.getByRole("status")).toContainText("Leider nicht richtig");
});

test("Eine lange Auswertung scrollt innerhalb des Rahmens und eingebettete Quizze laufen unabhängig", async ({ page }) => {
  await preview(page);
  const short = { ...myth, mythFactItems: [myth.mythFactItems![0]] };
  const many = Array.from({length: 16}, (_, i) => ({ ...short, id: String(i), title: "Lange Stationsüberschrift mit vollständigem Text " + (i + 1) }));
  const a = await compile(page, { ...quiz, stations: many });
  const b = await compile(page, { ...quiz, stations: [short] });
  await page.setContent('<style>' + a.css + '</style><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr))">' +
    a.html + b.html + '</div><script>' + a.js + '</script>');
  const roots = page.locator("[data-zqp-ready]");
  const root = roots.first();
  await size(root, 320, 32);
  const body = visibleBody(root);
  const baseline = await height(root);
  const other = visibleBody(roots.nth(1));
  expect(await height(roots.nth(1))).toBeLessThan(baseline);
  for (let i = 0; i < many.length; i++) {
    await body.getByRole("button", { name: "Mythos", exact: true }).click();
    expect(await height(root)).toBe(baseline);
    await body.getByRole("button", { name: i === many.length - 1 ? "Auswerten" : "Weiter" }).click();
  }
  expect(await height(root)).toBe(baseline);
  await expect(body.locator(".zqp-result li")).toHaveCount(16);
  await checkScrollableResult(body);
  await expect(other.getByRole("button", { name: "Mythos", exact: true })).toBeEnabled();
  await body.getByRole("button", { name: "Wiederholen" }).click();
  expect(await height(root)).toBe(baseline);
});

for (const surface of ["Vorschau", "Export"] as const) {
  test(surface + " hält bei langer Rückmeldung und Auswertung genau die Höhe der unbeantworteten Frage", async ({ context }) => {
    const heights: number[] = [];
    for (const subtitle of ["Kurz.", "Zusätzlicher Text nur für die Auswertung. ".repeat(130)]) {
      const page = await context.newPage();
      const longResult = subtitle.length > 10;
      const data = { ...quiz, stations: [{ ...myth, mythFactItems: [{ ...myth.mythFactItems![0], explanation: "Begründung. ".repeat(200) }] }],
        enablePrintSummary: longResult, resultScreen: { subtitle, printButtonText: "Die vollständige Auswertung drucken. ".repeat(20) } };
      await preview(page, data);
      if (surface === "Export") {
        const bundle = await compile(page, data);
        await page.setContent("<style>" + bundle.css + "</style>" + bundle.html + "<script>" + bundle.js + "</script>");
      }
      const root = page.locator("#zqp-game-root");
      const body = visibleBody(root);
      await size(root, 320, 32);
      const initial = await height(root);
      heights.push(initial);
      const gaps = await questionGaps(body);
      expect(Math.abs(gaps.top) + Math.abs(gaps.bottom)).toBeLessThan(1);
      await body.getByRole("button", { name: "Fakt", exact: true }).click();
      await expect(body.getByRole("status")).toContainText("Mythos");
      expect(await height(root)).toBe(initial);
      const feedback = body.getByRole("region", { name: "Rückmeldung zur Antwort" });
      expect(await feedback.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(100);
      await body.getByRole("button", { name: "Auswerten" }).click();
      await expect(body.getByText(subtitle.trim(), { exact: true })).toBeVisible();
      expect(await height(root)).toBe(initial);
      if (longResult) {
        await checkScrollableResult(body);
        expect(await body.locator("footer").evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(10);
        await page.emulateMedia({ media: "print" });
        expect(await height(root)).toBeGreaterThan(initial * 2);
        const result = body.getByRole("region", { name: "Quiz-Auswertung" });
        expect(await result.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThan(2);
        await page.emulateMedia({ media: "screen" });
        expect(await height(root)).toBe(initial);
      }
      await body.getByRole("button", { name: "Wiederholen" }).click();
      expect(await height(root)).toBe(initial);
      await page.close();
    }
    expect(heights[0]).toBe(heights[1]);
  });
}
