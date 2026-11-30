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
  { ...base, id: "m2", type: "matching", matchingPairs: [{ id: "p", threatOrTerm: "Begriff", solutionOrDef: "Definition" }] },
  { ...base, id: "o", type: "ordering", orderingSteps: [{ id: "a", text: "Start", correctIndex: 0 }, { id: "b", text: "Ende", correctIndex: 1 }] },
  { ...base, id: "c", type: "comparison", comparisonScenarios: [
    { id: "a", title: "A", description: "Beschreibung", badge: "A", isCorrect: false, explanation: "Falsch." },
    { id: "b", title: "B", description: "Beschreibung", badge: "B", isCorrect: true, explanation: "Richtig." },
  ] },
  { ...base, id: "s", type: "single_choice", options: [{ text: "Richtig", isCorrect: true, explanation: "Ja" }] },
  { ...base, id: "d", type: "dilemma", dilemmaReactions: [{ id: "r", text: "Handlung", isOptimal: true, consequence: "Folge", zqpAdvice: "Rat" }] },
  { ...base, id: "l", type: "checklist", checklistItems: ["A","B","C"].map(id => ({ id, text: id, isCorrect: true, explanation: "" })) },
  { ...base, id: "f", type: "fill_in_the_blank", fillInSentence: "Ein [BLANK_1] hilft.", fillInBlanks: [{ id: "BLANK_1", correctWord: "Handlauf", options: ["Handlauf", "Wort"] }] },
  { ...base, id: "z", type: "branching_scenario", branchingScenario: {
    rootNodeId: "start", depthMode: "compact_2_steps", zqpSummaryAdvice: "Abschluss",
    nodes: {
      start: { id: "start", sceneTitle: "Start", situationDescription: "Situation", choices: [
        { id: "a", text: "Weiter", nextStepId: "ende", consequenceText: "Folge", zqpAdvice: "Tipp", isOptimal: true },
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
    return [top.width-left.width, top.width-right.width, top.height-left.height, top.height-right.height,
      top.x+top.width/2-(left.x+right.right)/2, task.y+task.height/2-stage.y-stage.height/2];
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
      await checkCards(body);
      expect(await body.locator("h3").evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(font * .75);
      const footer = body.locator("footer");
      await expect(footer.getByText("Lösung anzeigen")).toBeHidden();
      await body.getByRole("button", { name: "Fakt", exact: true }).press("Enter");
      await expect(body.getByRole("status")).toContainText("Leider nicht richtig");
      for (const button of await body.locator("[data-drop-myth-target]").all()) await expect(button).toBeDisabled();
      await footer.getByRole("button", { name: "Nächste Aussage" }).click();
      await body.getByRole("button", { name: "Fakt", exact: true }).click();
      await expect(body.getByRole("status")).toContainText("Gut erkannt");
      expect(await height(root)).toBe(fixed);
      await checkCards(body);
      await footer.getByRole("button", { name: "Weiter", exact: true }).click();
      for (let i = 1; i < stations.length; i++) {
        await expect(body.locator(".zqp-task,.zqp-content")).toContainText(stations[i].promptOrInstruction);
        await checkFit(body);
        expect(await height(root)).toBe(fixed);
        const reveal = footer.getByRole("button", { name: /Lösung anzeigen/ });
        await expect(reveal).toBeVisible();
        if (i === 1) {
          const doButton = body.getByRole("button", { name: "Do ✓", exact: true }).first();
          await body.getByRole("button", { name: "Don't ✕", exact: true }).first().click();
          await doButton.click();
          await expect(doButton).toBeEnabled();
        }
        await reveal.click();
        const drawer = root.locator(":scope > .zqp-screen-stack > .zqp-feedback-drawer, :scope > .zqp-screen-stack > .zqp-drawer.open");
        await expect(drawer).toBeVisible();
        expect(await height(root)).toBe(fixed);
        await drawer.getByRole("button", { name: i===stations.length-1 ? /Auswerten/ : /Weiter/ }).click();
      }
      await expect(body.getByRole("img", { name: "Nicht richtig", exact: true })).toHaveCount(stations.length);
      expect(await height(root)).toBeGreaterThanOrEqual(fixed);
      const restart = footer.getByRole("button", { name: "Wiederholen", exact: true });
      const box = (await restart.boundingBox())!;
      const frame = (await root.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width);
      await restart.click();
      await expect(body.getByRole("button", { name: "Mythos", exact: true })).toBeEnabled();
      expect(await height(root)).toBe(fixed);
      expect(errors).toEqual([]);
    });
  }
}

test("Schrift, Breite und die gespeicherte Erklärung bestimmen die Höhe schon vor der ersten Antwort", async ({ page }) => {
  await preview(page, { ...quiz, stations: [myth] });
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
  await page.getByLabel("Erklärung zu dieser Aussage").nth(1).fill("Lange neue Erklärung. ".repeat(140));
  await page.getByRole("button", { name: "Speichern & Schließen" }).click();
  expect(await height(root)).toBeGreaterThan(wide);
  const body = visibleBody(root);
  const edited = await height(root);
  await expect(body).toContainText("Karte wählen.");
  await body.getByRole("button", { name: "Irrtum" }).click();
  await expect(body.getByRole("status")).toContainText("Stimmt");
  await body.getByRole("button", { name: "Nächste Aussage" }).click();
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

test("Eine lange Auswertung wächst separat und eingebettete Quizze laufen unabhängig", async ({ page }) => {
  await preview(page);
  const short = { ...myth, mythFactItems: [myth.mythFactItems![0]] };
  const many = Array.from({length: 16}, (_, i) => ({ ...short, id: String(i), title: "Lange Stationsüberschrift mit vollständigem Text " + (i + 1) }));
  const a = await compile(page, { ...quiz, stations: many });
  const b = await compile(page, { ...quiz, stations: [short] });
  await page.setContent('<style>' + a.css + '</style><div>' + a.html + '</div><div>' + b.html + '</div><script>' + a.js + '</script>');
  const roots = page.locator("[data-zqp-ready]");
  const root = roots.first();
  await size(root, 320, 32);
  const body = visibleBody(root);
  const baseline = await height(root);
  const other = visibleBody(roots.nth(1));
  for (let i = 0; i < many.length; i++) {
    await body.getByRole("button", { name: "Mythos", exact: true }).click();
    expect(await height(root)).toBe(baseline);
    await body.getByRole("button", { name: i === many.length - 1 ? "Auswerten" : "Weiter" }).click();
  }
  expect(await height(root)).toBeGreaterThan(baseline);
  await expect(body.locator(".zqp-result li")).toHaveCount(16);
  expect(await body.locator("ol").evaluate(el => el.clientHeight >= el.scrollHeight - 1)).toBe(true);
  await expect(other.getByRole("button", { name: "Mythos", exact: true })).toBeEnabled();
  await body.getByRole("button", { name: "Wiederholen" }).click();
  expect(await height(root)).toBe(baseline);
});

test("Alle zehn Formate sind im exportierten Quiz regulär lösbar", async ({ page }) => {
  await preview(page);
  const bundle = await compile(page, quiz);
  await page.setContent("<style>" + bundle.css + "</style>" + bundle.html + "<script>" + bundle.js + "</script>");
  const root = page.locator("[data-zqp-ready]");
  const body = visibleBody(root);
  const drawer = root.locator(":scope > .zqp-screen-stack > .zqp-drawer.open");
  const baseline = await height(root);
  for (const station of stations) {
    switch (station.type) {
      case "myth_fact":
        await body.getByRole("button", { name: "Mythos", exact: true }).click();
        await body.getByRole("button", { name: "Nächste Aussage" }).click();
        await body.getByRole("button", { name: "Fakt", exact: true }).click();
        await body.getByRole("button", { name: "Weiter" }).click();
        continue;
      case "bucket_sort":
        await body.locator('[data-side="do"]').first().click();
        await body.locator('[data-side="dont"]').last().click();
        break;
      case "matching":
        await body.locator("[data-threat-id]").click();
        await body.locator("[data-drop-solution-id]").click();
        break;
      case "ordering":
        await body.getByRole("button", { name: "Nach unten" }).first().click();
        await body.getByRole("button", { name: "Reihenfolge prüfen" }).click();
        await drawer.locator("#zqp-btn-close-drawer").click();
        await body.getByRole("button", { name: "Nach oben" }).last().click();
        await body.getByRole("button", { name: "Reihenfolge prüfen" }).click();
        break;
      case "comparison":
        await body.locator('[data-action="SelectComparison"]').last().click(); break;
      case "single_choice":
        await body.locator('[data-action="SelectOption"]').click();
        await body.getByRole("button", { name: "Antwort prüfen" }).click(); break;
      case "dilemma":
        await body.locator('[data-action="SelectDilemma"]').click(); break;
      case "checklist":
        for (const row of await body.locator('[data-action="ToggleCheck"]').all()) await row.click();
        await body.getByRole("button", { name: "Auswahl prüfen" }).click(); break;
      case "fill_in_the_blank":
        await body.getByRole("button", { name: "Handlauf", exact: true }).click();
        await body.getByRole("button", { name: "Lösung prüfen" }).click(); break;
      case "branching_scenario":
        await body.locator('[data-action="SelectBranchingChoice"]').click();
        await expect(body).toContainText("Zweite Szene");
        await body.locator('[data-action="SelectBranchingChoice"]').click(); break;
    }
    expect(await height(root)).toBe(baseline);
    await drawer.locator("#zqp-btn-drawer-next").click();
  }
  await expect(body.getByRole("img", { name: "Richtig", exact: true })).toHaveCount(stations.length);
});
