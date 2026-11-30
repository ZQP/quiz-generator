import { AnswerFeedbackPanel } from "./AnswerFeedbackPanel";
import "./mythFact.css";
import type { PointerEvent } from "react";
import type { QuizStation } from "../types";
import type { AnswerFeedback } from "../services/stationFeedback";

interface Props {
  station: QuizStation;
  index: number;
  choice: boolean | null;
  feedback: AnswerFeedback | null;
  onChoose: (choice: boolean) => void;
  onDrag: (event: PointerEvent, statement: string) => void;
  dragging: boolean;
  hover: "myth" | "fact" | null;
}

export function MythFactCards({ station, index, choice, feedback, onChoose, onDrag, dragging, hover }: Props) {
  const item = station.mythFactItems?.[index];
  if (!item) return <p className="text-xs">Für diese Station ist keine Aussage hinterlegt.</p>;
  const answered = choice !== null;
  return (
    <>
      {station.mythHint && <p className="text-[11px] text-[#6e6c70]">{station.mythHint}</p>}
      <div className="zqp-myth-grid">
        <div className={`zqp-myth-statement zqp-papercut-card p-3 sm:p-4 ${answered ? "locked" : "zqp-draggable"} ${dragging ? "opacity-60" : ""}`}
          onPointerDown={event => { if (!answered) onDrag(event, item.statement); }}
          onDragStart={event => event.preventDefault()}>
          <p className="text-xs sm:text-sm font-bold text-[#2d251e] leading-snug">{item.statement}</p>
        </div>
        {([false, true] as const).map(fact => {
          const target = fact ? "fact" : "myth";
          return (
            <button key={target} type="button" data-drop-myth-target={target} disabled={answered}
              aria-pressed={choice === fact} onClick={() => onChoose(fact)}
              className={`zqp-papercut-card p-3 sm:p-3.5 flex flex-col items-center justify-center gap-1.5 text-center ${answered ? "locked" : ""} ${choice === fact || hover === target ? "zqp-papercut-selected" : ""}`}>
              <span aria-hidden="true" className={`w-8 h-8 rounded-full zqp-papercut-tag text-sm flex items-center justify-center font-bold ${fact ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{fact ? "✓" : "✕"}</span>
              <span className={`text-xs font-bold ${fact ? "text-emerald-900" : "text-rose-900"}`}>{fact ? station.factLabel || "Fakt" : station.mythLabel || "Mythos"}</span>
            </button>
          );
        })}
      </div>
      {feedback && <AnswerFeedbackPanel feedback={feedback} />}
    </>
  );
}
