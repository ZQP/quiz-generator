import { describe, expect, it } from "vitest";
import type { QuizStation } from "../types";
import createStationAttempt from "./stationAttempt.js";
import { stationFeedback } from "./stationFeedback";
import { stationLayouts } from "./stationLayout";

const base = { id: "test", title: "Aufgabe", promptOrInstruction: "Bitte auswählen", zqpRationale: "Begründung zur Aufgabe." };

describe("Wertung der ersten abgegebenen Antwort", () => {
  it("gibt nach einer falschen Paarung das nächste Paar frei und behält die erste Wertung", () => {
    const st: QuizStation = { ...base, type: "matching", matchingPairs: [
      { id: "a", threatOrTerm: "A", solutionOrDef: "Lösung A", explanation: "Weil A zusammengehört." },
      { id: "b", threatOrTerm: "B", solutionOrDef: "Lösung B" },
    ] };
    const attempt = createStationAttempt(st, stationFeedback(st));
    expect(attempt.advance()).toBe(false);
    expect(attempt.submit({ term: "a", solution: "b" })).toBe(true);
    expect(attempt.feedback).toMatchObject({ correct: false, solution: ["Lösung A"], reason: "Weil A zusammengehört." });
    expect(attempt.submit({ term: "a", solution: "a" })).toBe(false);
    expect(attempt.advance()).toBe(true);
    expect(attempt.submit({ term: "b", solution: "b" })).toBe(true);
    expect(attempt).toMatchObject({ complete: true, allCorrect: false, feedback: { correct: true, solution: [] } });
  });

  it("wertet die gesamte Checkbox-Auswahl unabhängig von der Zahl der richtigen Optionen", () => {
    const st: QuizStation = { ...base, type: "checklist", checklistItems: ["A", "B", "C", "D"].map(id =>
      ({ id, text: id, isCorrect: true, explanation: "" })) };
    const first = createStationAttempt(st, stationFeedback(st));
    expect(first.submit([])).toBe(false);
    expect(first.submit(["A"])).toBe(true);
    expect(first.feedback?.solution).toEqual(["A", "B", "C", "D"]);
    const second = createStationAttempt(st, stationFeedback(st));
    expect(second.submit(["D", "B", "C", "A"])).toBe(true);
    expect(second).toMatchObject({ complete: true, allCorrect: true });
  });

  it("erlaubt dasselbe Wort in zwei Lücken und misst nur die unvollständigen Eingabeansichten", () => {
    const st: QuizStation = { ...base, type: "fill_in_the_blank", fillInSentence: "[BLANK_1] und [BLANK_2]",
      fillInBlanks: ["BLANK_1", "BLANK_2"].map(id => ({ id, options: ["A", "B"], correctWord: "A" })) };
    const catalog = stationFeedback(st);
    const attempt = createStationAttempt(st, catalog);
    expect(attempt.submit({ BLANK_1: "A" })).toBe(false);
    expect(attempt.submit({ BLANK_1: "A", BLANK_2: "A" })).toBe(true);
    expect(attempt.allCorrect).toBe(true);
    const partial = stationLayouts(st, catalog).filter(view => view.blankWord);
    expect(partial.map(view => view.emptyBlank)).toEqual(["BLANK_1", "BLANK_1", "BLANK_2", "BLANK_2"]);
  });
});
