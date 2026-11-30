import type { BranchingChoice, MythFactItem, QuizGenerationResult, QuizStation } from "../types";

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

// Each variant changes the intrinsic dimensions of a station. The browser lays
// these out at the same width and font as the visible station in one grid cell.
export interface StationLayout {
  mythIndex?: number;
  correct?: boolean;
  assignedBucket?: "do" | "dont";
  matched?: boolean;
  blankWord?: string;
  nodeId?: string;
  previousChoice?: BranchingChoice;
  depth?: number;
  branchComplete?: boolean;
}

export function stationLayouts(station: QuizStation): StationLayout[] {
  const views: StationLayout[] = [{}];
  switch (station.type) {
    case "myth_fact":
      station.mythFactItems?.forEach((_, mythIndex) => {
        views.push({ mythIndex, correct: true }, { mythIndex, correct: false });
      });
      break;
    case "matching":
      views.push({ matched: true });
      break;
    case "bucket_sort":
      views.push({ assignedBucket: "do" }, { assignedBucket: "dont" });
      break;
    case "fill_in_the_blank": {
      const words = new Set(station.fillInBlanks?.flatMap(blank => [...(blank.options || []), blank.correctWord]));
      words.forEach(blankWord => views.push({ blankWord }));
      break;
    }
    case "branching_scenario": {
      const scene = station.branchingScenario;
      if (!scene?.nodes) break;
      const visited = new Set<string>();
      const visit = (nodeId: string, depth: number) => {
        if (visited.has(nodeId)) return;
        visited.add(nodeId);
        for (const choice of scene.nodes[nodeId]?.choices || []) {
          if (choice.nextStepId && scene.nodes[choice.nextStepId]) {
            views.push({ nodeId: choice.nextStepId, previousChoice: choice, depth: depth + 1 });
            visit(choice.nextStepId, depth + 1);
          } else {
            views.push({ nodeId, depth, branchComplete: true });
          }
        }
      };
      visit(scene.rootNodeId || Object.keys(scene.nodes)[0], 1);
      break;
    }
  }
  return views;
}
