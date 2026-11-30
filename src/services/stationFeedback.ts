import type { QuizCustomLabels, QuizStation } from "../types";
import { mythExplanation } from "./stationLayout";

export interface AnswerFeedback {
  correct: boolean;
  title: string;
  context: string;
  solutionLabel: string;
  reasonLabel: string;
  solution: string[];
  reason: string;
}
export type FeedbackCatalog = Record<string, { right?: AnswerFeedback; wrong?: AnswerFeedback }>;

const joinReasons = (parts: (string | undefined)[]) =>
  [...new Set(parts.map(part => part?.trim()).filter(Boolean))].join(" ");

export function stationFeedback(station: QuizStation, labels?: QuizCustomLabels): FeedbackCatalog {
  const catalog: FeedbackCatalog = Object.create(null);
  const why = labels?.feedbackWhyLabel?.trim();
  const legacySolution = why && /^richtig ist\s*:?$/i.test(why);
  const solutionLabel = labels?.feedbackSolutionLabel || (legacySolution ? why : "Richtig ist");
  const reasonLabel = legacySolution ? labels?.feedbackKnowledgeLabel || "Warum?"
    : (!why || why === "Warum richtig / Warum falsch:" ? "Warum?" : why);
  const background = station.zqpRationale?.trim() || station.solutionExplanation?.trim() || station.sourceQuote?.trim();
  function add(key: string, possible: boolean[], solution: string[], reason?: string, context = "") {
    const entry: FeedbackCatalog[string] = {};
    for (const correct of possible) {
      const mythTitle = station.type === "myth_fact"
        ? (correct ? station.mythCorrectLabel || "Gut erkannt" : station.mythIncorrectLabel || "Leider nicht richtig") : "";
      entry[correct ? "right" : "wrong"] = {
        correct, solutionLabel, reasonLabel, title: mythTitle || (correct ? "Richtig" : "Falsch"), context,
        solution: correct ? [] : solution,
        reason: reason?.trim() || background || "Für diese Aufgabe wurde keine fachliche Begründung hinterlegt.",
      };
    }
    catalog[key] = entry;
  }
  function choices(options: { text: string; correct: boolean; why?: string }[], node?: string, context = "") {
    const right = options.filter(option => option.correct);
    const solution = right.length ? right.map(option => option.text) : ["Für diese Frage ist keine richtige Antwort hinterlegt."];
    options.forEach((option, i) => {
      const reason = option.correct ? option.why : joinReasons([option.why, ...right.map(answer => answer.why || background)]);
      add(node === undefined ? String(i) : JSON.stringify([node, i]), [option.correct], solution, reason, context);
    });
  }
  switch (station.type) {
    case "single_choice":
      choices((station.options || []).map(o => ({ text: o.text, correct: o.isCorrect, why: o.explanation })));
      break;
    case "comparison":
      choices((station.comparisonScenarios || []).map(o => ({ text: [o.title, o.description].filter(Boolean).join(" – "), correct: o.isCorrect, why: o.explanation })));
      break;
    case "dilemma":
      choices((station.dilemmaReactions || []).map(o => ({ text: o.text, correct: o.isOptimal, why: joinReasons([o.consequence, o.zqpAdvice]) })));
      break;
    case "branching_scenario":
      for (const [id, node] of Object.entries(station.branchingScenario?.nodes || {})) {
        choices(node.choices.map(o => ({ text: o.text, correct: o.isOptimal, why: joinReasons([o.consequenceText, o.zqpAdvice]) || station.branchingScenario?.zqpSummaryAdvice })), id, node.sceneTitle);
      }
      break;
    case "myth_fact":
      station.mythFactItems?.forEach((item, i) => add(String(i), [true, false],
        [item.isFact ? station.factLabel || "Fakt" : station.mythLabel || "Mythos"], mythExplanation(station, item)));
      break;
    case "matching":
      station.matchingPairs?.forEach((pair, i, pairs) => add(String(i), pairs.length > 1 ? [true, false] : [true],
        [pair.solutionOrDef], pair.explanation, pair.threatOrTerm));
      break;
    case "bucket_sort":
      station.bucketSortItems?.forEach((item, i) => add(String(i), [true, false],
        [item.targetBucket === "do" ? station.bucketDoLabel || labels?.bucketDoLabel || "Do" : station.bucketDontLabel || labels?.bucketDontLabel || "Don't"],
        item.explanation, item.text));
      break;
    case "ordering": {
      const steps = (station.orderingSteps || []).slice().sort((a, b) => a.correctIndex - b.correctIndex);
      if (steps.length) add("task", steps.length > 1 ? [true, false] : [true], steps.map((s, i) => (i + 1) + ". " + s.text),
        station.solutionExplanation?.trim() || background || joinReasons(steps.map(s => s.reason)));
      break;
    }
    case "checklist": {
      const items = station.checklistItems || [];
      const right = items.filter(item => item.isCorrect);
      if (items.length) add("task", [true, false], right.length ? right.map(item => item.text) : ["Keine der genannten Antworten."],
        station.solutionExplanation?.trim() || background || joinReasons((right.length ? right : items).map(item => item.explanation)));
      break;
    }
    case "fill_in_the_blank": {
      const blanks = station.fillInBlanks || [];
      if (blanks.length) {
        const words = new Map(blanks.map(b => [b.id, b.correctWord]));
        const sentence = (station.fillInSentence || "").replace(/\[(BLANK_\d+)\]/g, (placeholder, id) => words.get(id) ?? placeholder);
        add("task", [true, false], sentence ? [sentence] : blanks.map(b => b.correctWord), station.solutionExplanation?.trim() || background);
      }
      break;
    }
  }
  return catalog;
}
