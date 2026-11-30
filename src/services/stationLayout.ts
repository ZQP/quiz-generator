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

// Each entry is a question as it appears before the participant answers it.
export interface StationLayout {
  mythIndex?: number;
  nodeId?: string;
  depth?: number;
}

export function stationLayouts(station: QuizStation): StationLayout[] {
  if (station.type === "myth_fact" && station.mythFactItems?.length) {
    return station.mythFactItems.map((_, mythIndex) => ({ mythIndex }));
  }
  const scene = station.branchingScenario;
  if (station.type !== "branching_scenario" || !scene?.nodes) return [{}];
  const nodes = scene.nodes;

  const views: StationLayout[] = [];
  const visited = new Set<string>();
  function visit(nodeId: string, depth: number) {
    const node = nodes[nodeId];
    if (!node || visited.has(nodeId)) return;
    visited.add(nodeId);
    views.push({ nodeId, depth });
    for (const { nextStepId } of node.choices) {
      if (nextStepId && nodes[nextStepId]?.choices.length) visit(nextStepId, depth + 1);
    }
  }
  visit(nodes[scene.rootNodeId] ? scene.rootNodeId : Object.keys(nodes)[0], 1);
  return views.length ? views : [{}];
}
