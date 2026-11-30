import type { QuizStation } from "../types";
import type { AnswerFeedback, FeedbackCatalog } from "./stationFeedback";

export type StationAnswer = string | number | boolean | string[] | Record<string, string>;
export interface StationAttempt {
  feedback: AnswerFeedback | null;
  complete: boolean;
  allCorrect: boolean;
  mythIndex: number;
  mythChoice: boolean | null;
  matchedIds: string[];
  buckets: Record<string, "do" | "dont">;
  nodeId?: string;
  depth: number;
  submit(answer: StationAnswer): boolean;
  advance(): boolean;
}
export default function createStationAttempt(station: QuizStation, catalog: FeedbackCatalog): StationAttempt;
