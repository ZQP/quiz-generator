import type { AnswerFeedback } from "../services/stationFeedback";

export function AnswerFeedbackPanel({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <div className="zqp-answer-feedback" role="status" aria-live="polite">
      <div className="zqp-answer-heading">
        <span aria-hidden="true" className={feedback.correct ? "zqp-right" : "zqp-wrong"}>{feedback.correct ? "✓" : "✕"}</span>
        {feedback.title}
      </div>
      <div className="zqp-answer-detail">
        {feedback.context && <p><strong>{feedback.context}</strong></p>}
        {feedback.solution.length > 0 && (
          <div className="zqp-answer-solution">
            <strong>{feedback.solutionLabel}</strong>{" "}
            {feedback.solution.length === 1 ? <p>{feedback.solution[0]}</p> :
              <ul>{feedback.solution.map((line, i) => <li key={i}>{line}</li>)}</ul>}
          </div>
        )}
        <p className="zqp-answer-reason"><strong>{feedback.reasonLabel}</strong> {feedback.reason}</p>
      </div>
    </div>
  );
}
