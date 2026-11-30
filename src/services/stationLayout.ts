import type { FeedbackCatalog } from "./stationFeedback";
import type { MythFactItem, QuizGenerationResult, QuizStation, StationType } from "../types";

export function stationActionLabel(quiz: QuizGenerationResult, index: number): string {
  const last = index === quiz.stations.length - 1;
  const standard = last ? "Zur Gesamtauswertung" : "Nächste Station";
  const label = last ? quiz.customLabels?.finishStationLabel : quiz.customLabels?.nextStationLabel;
  if (quiz.stations[index]?.type === "myth_fact" && (!label || label === standard)) return "Weiter";
  return label || standard;
}

export function mythExplanation(station: QuizStation, item: MythFactItem): string {
  if (item.feedbackText !== undefined) return item.feedbackText;
  const parts = [item.explanation, station.zqpRationale || station.solutionExplanation];
  return [...new Set(parts.map(part => part?.trim()).filter(Boolean))].join(" ");
}

export function continuationLabel(type: StationType): string {
  switch (type) {
    case "myth_fact": return "Nächste Aussage";
    case "matching": return "Nächstes Paar";
    case "bucket_sort": return "Nächste Zuordnung";
    case "branching_scenario": return "Nächste Entscheidung";
    default: return "";
  }
}

// Only obtainable question and answer views take part in the station grid.
// The final quiz result is rendered separately and can grow beyond that grid.
export interface StationLayout {
  mythIndex?: number;
  matchedExcept?: string;
  blankWord?: string;
  emptyBlank?: string;
  nodeId?: string;
  depth?: number;
  answerKey?: string;
  correct?: boolean;
  more?: boolean;
}

export function stationLayouts(station: QuizStation, catalog: FeedbackCatalog): StationLayout[] {
  const views: StationLayout[] = [];
  const addAnswers = (key: string, view: StationLayout, bothButtons = false) => {
    for (const correct of [true, false]) {
      if (catalog[key]?.[correct ? "right" : "wrong"]) {
        // Once a single pair remains, only its correct partner is selectable.
        if (bothButtons && station.type === "matching" && !correct) {
          views.push({ ...view, answerKey: key, correct, more: true });
          continue;
        }
        views.push({ ...view, answerKey: key, correct });
        if (bothButtons) views.push({ ...view, answerKey: key, correct, more: !view.more });
      }
    }
  };
  if (station.type === "myth_fact") {
    (station.mythFactItems || []).forEach((_, i, items) => {
      const view = { mythIndex: i, more: i + 1 < items.length };
      views.push(view);
      addAnswers(String(i), view);
    });
  } else if (station.type === "branching_scenario") {
    const scene = station.branchingScenario;
    const visited = new Set<string>();
    const visit = (nodeId: string, depth: number) => {
      const node = scene?.nodes[nodeId];
      if (!node || visited.has(nodeId)) return;
      visited.add(nodeId);
      views.push({ nodeId, depth });
      node.choices.forEach((choice, i) => {
        const next = choice.nextStepId;
        const more = Boolean(next && scene?.nodes[next]?.choices.length);
        addAnswers(JSON.stringify([nodeId, i]), { nodeId, depth, more }, more && visited.has(next!));
        if (next && more) visit(next, depth + 1);
      });
    };
    if (scene?.nodes) visit(scene.nodes[scene.rootNodeId] ? scene.rootNodeId : Object.keys(scene.nodes)[0], 1);
  } else {
    views.push({});
    if (station.type === "matching" && (station.matchingPairs?.length || 0) > 1) {
      station.matchingPairs?.forEach(pair => views.push({ matchedExcept: pair.id }));
    }
    if (station.type === "fill_in_the_blank" && (station.fillInBlanks?.length || 0) > 1) {
      const blanks = station.fillInBlanks!;
      const words = new Set(blanks.flatMap(blank => blank.options || []));
      for (const blank of blanks) {
        words.forEach(blankWord => views.push({ blankWord, emptyBlank: blank.id }));
      }
    }
    const multi = station.type === "matching" ? (station.matchingPairs?.length || 0) > 1
      : station.type === "bucket_sort" && (station.bucketSortItems?.length || 0) > 1;
    for (const key of Object.keys(catalog)) addAnswers(key, {}, multi);
  }
  return views.length ? views : [{}];
}
