import { CheckCircle2, XCircle } from "lucide-react";
import "./mythFact.css";
import type { PointerEvent } from "react";
import type { QuizStation } from "../types";
import { mythExplanation } from "../services/stationLayout";

interface Props {
  station: QuizStation;
  index: number;
  choice: boolean | null;
  onChoose: (choice: boolean) => void;
  onDrag: (event: PointerEvent, statement: string) => void;
  dragging: boolean;
  hover: "myth" | "fact" | null;
}

export function MythFactCards({ station, index, choice, onChoose, onDrag, dragging, hover }: Props) {
  const item = station.mythFactItems?.[index];
  if (!item) return <p className="text-xs">Für diese Station ist keine Aussage hinterlegt.</p>;
  const answered = choice !== null;
  const correct = choice === item.isFact;
  const explanation = mythExplanation(station, item);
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
      {answered && (
        <div role="status" className="zqp-myth-feedback bg-[#fdfcf9] border-t-2" style={{ borderColor: "var(--zqp-primary)" }}>
          <div className="bg-[#f2ede4] border-b border-[#bbd1cd] px-4 py-2 flex items-center gap-2 text-xs font-bold text-[#1b5c53]">
            {correct ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <XCircle className="w-4 h-4 text-rose-600" />}
            {correct ? station.mythCorrectLabel || "Gut erkannt" : station.mythIncorrectLabel || "Leider nicht richtig"}
          </div>
          {explanation && <div className="p-3 sm:p-4"><p className="bg-[#edf7f4] p-2.5 rounded-lg border border-[#bbd1cd] text-[11px] leading-relaxed text-[#1b5c53]">{explanation}</p></div>}
        </div>
      )}
    </>
  );
}
