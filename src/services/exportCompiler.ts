import quizRuntime from "./quizRuntime.js?raw";
import mythStyles from "../components/mythFact.css?raw";
import { mythExplanation, stationActionLabel, stationLayouts } from "./stationLayout";
import { QuizGenerationResult } from "../types";
import { getThemeById, buildThemeCssVariablesString } from "./themeService";

export interface CompiledBundle {
  html: string;
  css: string;
  js: string;
  tailwindConfig: string;
  fullStandaloneHtml: string;
}

export function compileQuizToBundle(quiz: QuizGenerationResult): CompiledBundle {

  const targetCount = quiz.stations?.length || 1;
  const actionLabels = (quiz.stations || []).map((_, index) => stationActionLabel(quiz, index));
  const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const config = {
    stations: (quiz.stations || []).map(st => st.type === "myth_fact" ? {
      ...st, mythFactItems: st.mythFactItems?.map(item => ({ ...item, feedbackText: mythExplanation(st, item) })),
    } : st),
    layouts: (quiz.stations || []).map(stationLayouts), actionLabels,
    labels: quiz.customLabels || {}, result: quiz.resultScreen || {}, summary: quiz.summary || "",
  };
  const activeTheme = getThemeById(quiz.themeId, quiz.customTheme);
  const themeVarsCss = buildThemeCssVariablesString(activeTheme);

  const tailwindConfig = `/**
 * ZQP Corporate Design - Tailwind CSS Konfiguration (${activeTheme.name})
 * 
 * Für Tailwind Play CDN im HTML-Header:
 * <script src="https://cdn.tailwindcss.com"></script>
 * <script>
 */
tailwind.config = {
  theme: {
    extend: {
      colors: {
        zqp: {
          petrol: "${activeTheme.colors.primary}",
          "petrol-dark": "${activeTheme.colors.primaryDark}",
          "petrol-deep": "${activeTheme.colors.primaryDeep}",
          "bg-soft": "${activeTheme.colors.bgStage || activeTheme.colors.bgRoot}",
          "bg-accent": "${activeTheme.colors.primaryLight}",
          border: "${activeTheme.colors.border}",
          text: "${activeTheme.colors.textMain}",
          alert: "#722b28",
        }
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        paper: "0 2px 4px -1px rgba(50, 42, 30, 0.04), 1.5px 1.5px 0 #ede8df",
        "paper-hover": "0 3px 6px -1px rgba(50, 42, 30, 0.06), 2px 2px 0 rgba(36, 122, 109, 0.18)",
      }
    }
  }
};
/* </script> */`;

  const css = `/* ==========================================================================
   ZQP INTERAKTIVES QUIZ & LERNSPIEL - STILREGELN (zqp.de)
   Vollständig isoliert unter #zqp-game-root (kompatibel mit WordPress / Gutenberg)
   ========================================================================== */

#zqp-game-root,
#zqp-game-root *,
#zqp-game-root *::before,
#zqp-game-root *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  -webkit-font-smoothing: antialiased;
}

#zqp-game-root {
${themeVarsCss}
  width: 100%;
  max-width: 672px;
  margin: 1.5rem auto;
  background-color: var(--zqp-bg-root, #fbf9f5);
  border: 1px solid var(--zqp-border, #d8d2c7);
  border-radius: 1rem;
  box-shadow: 0 4px 12px -2px rgba(0, 0, 0, 0.08);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  color: var(--zqp-text-main, #444444);
}

@media (max-width: 640px) {
  #zqp-game-root {
    max-width: 100%;
      border-radius: 0.75rem;
    margin: 0.5rem auto;
  }
}

/* 1. HEADER (PETROL-VERLAUF) */
#zqp-game-root .zqp-header {
  flex-shrink: 0;
  background: linear-gradient(135deg, var(--zqp-primary, #247a6d) 0%, var(--zqp-primary-dark, #1b5c53) 100%) !important;
  color: var(--zqp-header-text, #ffffff);
  padding: 0.875rem 1.25rem;
  box-shadow: 0 2px 4px rgba(0,0,0,0.06);
}

#zqp-game-root .zqp-header-title {
  font-size: calc(var(--zqp-quiz-em) * 1.125);
  font-weight: 700;
  margin: 0;
  color: #ffffff;
  overflow-wrap: anywhere;
  line-height: 1.25;
}

#zqp-game-root .zqp-progress-bar {
  width: 100%;
  height: 6px;
  background: var(--zqp-primary-deep, #00473d);
  border-radius: 9999px;
  margin-top: 0.625rem;
  overflow: hidden;
}

#zqp-game-root .zqp-progress-fill {
  height: 100%;
  background: var(--zqp-accent, #3d998c);
  border-radius: 9999px;
  transition: width 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

/* 2. BÜHNE / STAGE */
#zqp-game-root .zqp-stage {
  flex: 1 0 auto;
  min-height: 0;
  overflow: visible;
  padding: 0.875rem 1rem;
  position: relative;
  display: flex;
  flex-direction: column;
}

#zqp-game-root .zqp-prompt-instruction {
  font-size: calc(var(--zqp-quiz-em) * 0.8125);
  font-weight: 700;
  color: var(--zqp-primary-dark, #1b5c53);
  line-height: 1.35;
  margin-bottom: 0.625rem;
}

#zqp-game-root .zqp-hint-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: calc(var(--zqp-quiz-em) * 0.6875);
  color: #6e6c70;
  background: #f2ede4;
  border: 1px solid #e2ddd5;
  padding: 0.25rem 0.625rem;
  border-radius: 0.5rem;
  margin-bottom: 0.5rem;
}

#zqp-game-root .zqp-hint-counter {
  font-weight: 700;
  color: #1b5c53;
}

/* 3. PAPERCUT-KARTEN (AUTHENTISCHER PAPIERSCHNITT) */
#zqp-game-root .zqp-papercut-card {
  position: relative;
  background-color: #fdfbf7;
  background-image: 
    radial-gradient(ellipse at 50% 20%, rgba(255, 255, 255, 0.85) 0%, rgba(248, 244, 237, 0.6) 100%),
    url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.032'/%3E%3C/svg%3E");
  border: 1px solid #e2ddd5;
  border-radius: 0.75rem;
  box-shadow: 
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 1px 0 0 rgba(255, 255, 255, 0.6),
    1.5px 1.5px 0 #ede8df,
    0 2px 4px -1px rgba(50, 42, 30, 0.04);
  padding: 0.5rem 0.625rem;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

#zqp-game-root .zqp-papercut-card:hover:not(.locked) {
  transform: translateY(-1px);
  border-color: #247a6d;
  box-shadow: 
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 1px 0 0 rgba(255, 255, 255, 0.7),
    2px 2px 0 rgba(36, 122, 109, 0.18),
    0 3px 6px -1px rgba(50, 42, 30, 0.06);
}

#zqp-game-root .zqp-papercut-selected {
  background-color: #f2f8f6 !important;
  border-color: #247a6d !important;
  box-shadow: 
    inset 0 1px 0 rgba(255, 255, 255, 0.95),
    inset 1px 0 0 rgba(255, 255, 255, 0.7),
    2px 2px 0 #1b5c53,
    0 2px 6px rgba(36, 122, 109, 0.12) !important;
  transform: translateY(-1px);
}

#zqp-game-root .zqp-papercut-matched {
  border-color: #a3beba !important;
  box-shadow: 
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    1px 1px 0 #dbe6e4,
    0 1px 3px rgba(50, 42, 30, 0.03) !important;
  cursor: default !important;
}

#zqp-game-root .zqp-papercut-tag {
  display: inline-flex;
  align-items: center;
  font-size: calc(var(--zqp-quiz-em) * 0.5625);
  font-weight: 700;
  padding: 0.125rem 0.375rem;
  border-radius: 0.25rem;
  border: 1px solid rgba(60, 50, 40, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 1px 2px rgba(50, 42, 30, 0.03);
}

/* 4. FOOTER & BUTTONS */
#zqp-game-root .zqp-footer {
  flex-shrink: 0;
  border-top: 1px solid #bbd1cd;
  background-color: #ffffff;
  padding: 0.625rem 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

#zqp-game-root .zqp-btn-primary {
  background-color: var(--zqp-primary, #247a6d);
  color: var(--zqp-header-text, #ffffff);
  border: none;
  border-radius: 0.5rem;
  padding: 0.45rem 0.875rem;
  font-size: calc(var(--zqp-quiz-em) * 0.75);
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  transition: background 0.15s, opacity 0.15s;
}

#zqp-game-root .zqp-btn-primary:hover:not(:disabled) {
  background-color: var(--zqp-primary-dark, #1b5c53);
}

#zqp-game-root .zqp-btn-primary:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

#zqp-game-root .zqp-btn-secondary {
  background-color: var(--zqp-bg-stage, #f3f8f7);
  color: var(--zqp-primary-dark, #1b5c53);
  border: 1px solid var(--zqp-border, #bbd1cd);
  border-radius: 0.5rem;
  padding: 0.4rem 0.75rem;
  font-size: calc(var(--zqp-quiz-em) * 0.75);
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  transition: all 0.15s;
}

#zqp-game-root .zqp-btn-secondary:hover {
  background-color: #e3eeec;
  border-color: #247a6d;
}

/* 5. SLIDE-UP DRAWER */
#zqp-game-root .zqp-drawer {
  align-self: end;

  background: #fdfcf9;
  border-top: 2px solid #247a6d;
  box-shadow: 0 -10px 25px -5px rgba(0, 0, 0, 0.15);
  display: none;
  flex-direction: column;
  z-index: 20;
}

#zqp-game-root .zqp-drawer.open {
  display: flex;
}

#zqp-game-root .zqp-drawer-correct {
  border-top-color: #10b981;
}

#zqp-game-root .zqp-drawer-revealed {
  border-top-color: #f59e0b;
}

#zqp-game-root .zqp-drawer-incorrect {
  border-top-color: #ef4444;
}

#zqp-game-root .zqp-drawer-header {
  padding: 0.5rem 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #f2ede4;
  border-bottom: 1px solid #bbd1cd;
}

#zqp-game-root .zqp-drawer-title {
  font-size: calc(var(--zqp-quiz-em) * 0.75);
  font-weight: 700;
  color: #1b5c53;
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

#zqp-game-root .zqp-btn-close-drawer {
  background: transparent;
  border: none;
  font-size: calc(var(--zqp-quiz-em) * 0.6875);
  font-weight: 700;
  color: #6e6c70;
  cursor: pointer;
  padding: 0.2rem 0.4rem;
  border-radius: 0.25rem;
}

#zqp-game-root .zqp-btn-close-drawer:hover {
  background: #e3eeec;
  color: #1b5c53;
}

#zqp-game-root .zqp-drawer-body {
  padding: 0.75rem 1rem;
  font-size: calc(var(--zqp-quiz-em) * 0.75);
  line-height: 1.45;
  color: #334155;
  overflow: visible;
  flex: 1;
}

#zqp-game-root .zqp-drawer-card {
  padding: 0.625rem;
  border-radius: 0.5rem;
  margin-bottom: 0.5rem;
}

#zqp-game-root .zqp-drawer-card-explanation {
  background: #faf8f5;
  border: 1px solid #e2ddd5;
}

#zqp-game-root .zqp-drawer-card-zqp {
  background: #edf7f4;
  border: 1px solid #bbd1cd;
}

#zqp-game-root .zqp-drawer-actions {
  padding: 0.5rem 1rem;
  display: flex;
  justify-content: flex-end;
  border-top: 1px solid #bbd1cd;
  background: #ffffff;
}

${mythStyles}
@property --zqp-quiz-em { syntax: "<length>"; inherits: true; initial-value: 16px; }
#zqp-game-root { --zqp-quiz-em: 1em; font-size: inherit; overflow-wrap: anywhere; }
#zqp-game-root [hidden] { display: none !important; }
#zqp-game-root .zqp-screen-stack, #zqp-game-root .zqp-measurements { display: grid; grid-template-columns: minmax(0,1fr); }
#zqp-game-root .zqp-screen-stack > *, #zqp-game-root .zqp-measurements > * { grid-area: 1/1; min-width: 0; }
#zqp-game-root .zqp-measurements { visibility: hidden; pointer-events: none; }
#zqp-game-root .zqp-screen-body { display: flex; flex-direction: column; min-width: 0; }
#zqp-game-root .zqp-content { margin-block: auto; min-width: 0; }
#zqp-game-root .zqp-footer, #zqp-game-root .zqp-result-actions { flex-wrap: wrap; gap: .5rem; }
#zqp-game-root .zqp-result-actions { margin-inline-start: auto; display: flex; justify-content: flex-end; }
#zqp-game-root .zqp-footer button { max-width: 100%; white-space: normal; }
#zqp-game-root .zqp-myth-grid .zqp-papercut-card { padding: .875rem; text-align: center; }
#zqp-game-root .zqp-myth-statement { font-weight: 700; font-size: calc(var(--zqp-quiz-em) * .875); cursor: grab; touch-action: none; }
#zqp-game-root .zqp-myth-choice { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .375rem; font-size: calc(var(--zqp-quiz-em) * .75); cursor: pointer; }
#zqp-game-root .zqp-myth-choice span { display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; background: #ffe4e6; color: #be123c; }
#zqp-game-root .zqp-myth-choice[data-drop-myth-target="fact"] span { background: #d1fae5; color: #047857; }
#zqp-game-root .zqp-myth-hint { margin-bottom: .625rem; font-size: calc(var(--zqp-quiz-em) * .6875); }
#zqp-game-root .zqp-myth-feedback { margin-top: .625rem; border-top: 2px solid var(--zqp-primary); background: #fdfcf9; }
#zqp-game-root .zqp-myth-feedback > div { background: #f2ede4; border-bottom: 1px solid #bbd1cd; padding: .5rem 1rem; font-size: calc(var(--zqp-quiz-em) * .75); font-weight: bold; color: #1b5c53; }
#zqp-game-root .zqp-myth-feedback p, #zqp-game-root .zqp-result-advice { background: #edf7f4; border: 1px solid #bbd1cd; padding: .625rem; margin: 1rem; border-radius: .5rem; font-size: calc(var(--zqp-quiz-em) * .6875); color: #1b5c53; }
#zqp-game-root .zqp-finished .zqp-footer > :not(.zqp-result-actions) { display: none; }
#zqp-game-root .zqp-finished .zqp-content { display: flex; flex: 1; margin: 0; }
#zqp-game-root .zqp-result { display: flex; flex: 1; flex-direction: column; text-align: center; max-width: 32rem; margin: 0 auto; padding: .5rem; }
#zqp-game-root .zqp-result h3 { color: #1b5c53; font-weight: bold; font-size: calc(var(--zqp-quiz-em) * 1); }
#zqp-game-root .zqp-result > p { font-size: calc(var(--zqp-quiz-em) * .75); margin-bottom: .5rem; }
#zqp-game-root .zqp-result ol { flex: 1; list-style: none; background: #f3f8f7; border: 1px solid #bbd1cd; border-radius: .75rem; padding: .625rem; }
#zqp-game-root .zqp-result li { display: flex; align-items: center; text-align: left; gap: .5rem; border: 1px solid #059669; border-radius: .5rem; background: white; padding: .375rem .625rem; font-size: calc(var(--zqp-quiz-em) * .75); }
#zqp-game-root .zqp-result li + li { margin-top: .375rem; }
#zqp-game-root .zqp-result li.unsolved { border-color: #e11d48; }
#zqp-game-root .zqp-result li [role="img"] { color: #047857; }
#zqp-game-root .zqp-result li.unsolved [role="img"] { color: #be123c; }
#zqp-game-root .zqp-stage :where(div, button, span, p) { min-width: 0; max-width: 100%; }
#zqp-game-root .zqp-hint-banner { flex-wrap: wrap; }
#zqp-game-root [data-zqp-drag] { touch-action: none; }
@media print { #zqp-game-root .zqp-measurements { display: none; } }

/* 6. FLOATING GHOST ELEMENT FOR POINTER DRAG */
.zqp-floating-ghost {
  position: fixed;
  pointer-events: none;
  z-index: 999999;
  box-shadow: 0 12px 28px -4px rgba(0,0,0,0.22);
  border-radius: 0.75rem;
  border: 2px solid #247a6d;
  background: rgba(255,255,255,0.96);
  padding: 0.45rem 0.75rem;
  font-size: calc(var(--zqp-quiz-em) * 0.75);
  font-weight: 700;
  color: #1b5c53;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  transform: translate(-50%, -50%) rotate(2deg) scale(1.05);
  white-space: nowrap;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  user-select: none;
}

/* ==========================================================================
   PRINT / PDF STYLESHEET (zqp.de Merkzettel)
   ========================================================================== */
@media print {
  body * {
    visibility: hidden;
  }
  #zqp-game-root, #zqp-game-root * {
    visibility: visible;
  }
  #zqp-game-root {
    position: absolute;
    left: 0;
    top: 0;
    width: 100% !important;
    max-width: 100% !important;
    height: auto !important;
    max-height: none !important;
    box-shadow: none !important;
    border: 1px solid #bbd1cd !important;
    background: #ffffff !important;
    color: #000000 !important;
    overflow: visible !important;
  }
  .zqp-footer, .zqp-btn-primary, .zqp-btn-secondary, #zqp-drawer {
    display: none !important;
  }
  .zqp-header {
    background: #247a6d !important;
    color: #ffffff !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .zqp-papercut-card, .zqp-hint-banner {
    box-shadow: none !important;
    border: 1px solid #bbd1cd !important;
  }
}
`;

  const html = `<!-- ZQP Interaktives Lern-Quiz (zqp.de) -->
<div id="zqp-game-root" data-zqp-quiz="${escapeHtml(JSON.stringify(config))}" style="${escapeHtml(themeVarsCss)}">
  <header class="zqp-header">
    <h2 id="zqp-game-title" class="zqp-header-title">${escapeHtml(quiz.title)}</h2>
    <div class="zqp-progress-bar">
      <div id="zqp-progress-fill" class="zqp-progress-fill" style="width: ${(1 / targetCount) * 100}%;"></div>
    </div>
  </header>

  <div class="zqp-screen-stack"><div class="zqp-measurements" inert aria-hidden="true"></div>
  <div class="zqp-screen-body"><main id="zqp-game-stage" class="zqp-stage">
    <div id="zqp-station-content" class="zqp-content">
      <!-- Station-Inhalt wird dynamisch gerendert -->
    </div>
  </main>

  <footer class="zqp-footer">
    <div>
      <button id="zqp-btn-reveal" type="button" class="zqp-btn-secondary">
        💡 Lösung anzeigen
      </button>
    </div>
    <div id="zqp-footer-actions">
      <button id="zqp-btn-action" type="button" class="zqp-btn-primary" disabled>
        ${escapeHtml(actionLabels[0] || "")}
      </button>
    </div>
    <div class="zqp-result-actions" hidden>
      ${quiz.enablePrintSummary ? '<button type="button" data-action="Print" class="zqp-btn-secondary">' + escapeHtml(quiz.resultScreen?.printButtonText || "Ergebnis als PDF drucken") + '</button>' : ""}
      <button type="button" data-action="RestartQuiz" class="zqp-btn-primary">${escapeHtml(quiz.resultScreen?.restartButtonText || quiz.customLabels?.restartQuizLabel || "Wiederholen")}</button>
    </div>
  </footer></div>

  <!-- Slide-Up Feedback Drawer -->
  <div id="zqp-drawer" class="zqp-drawer">
    <div class="zqp-drawer-header">
      <div id="zqp-drawer-title" class="zqp-drawer-title">✓ Auswertung</div>
      <button id="zqp-btn-close-drawer" type="button" class="zqp-btn-close-drawer">
        ${escapeHtml(quiz.customLabels?.feedbackCloseLabel || "Ansicht ansehen ✕")}
      </button>
    </div>
    <div id="zqp-drawer-body" class="zqp-drawer-body"></div>
    <div class="zqp-drawer-actions">
      <button id="zqp-btn-drawer-next" type="button" class="zqp-btn-primary">
        ${escapeHtml(actionLabels[0] || "")}
      </button>
    </div>
  </div></div>
</div>`;

  const js = quizRuntime;

  const fullStandaloneHtml = `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(quiz.title)} - ZQP Quiz</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script defer src="https://cdn.tailwindcss.com"></script>
  <script>
    document.addEventListener("DOMContentLoaded", function () {
      if (window.tailwind) {
        ${tailwindConfig.replace(/\/\*[\s\S]*?\*\//g, "").trim()}
      }
    });
  </script>
  <style>
    body {
      background-color: #f7faf9;
      margin: 0;
      padding: 1.5rem 1rem;
      font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #444444;
    }
    ${css}
  </style>
</head>
<body>
  ${html}
  <script>
    ${js}
  </script>
</body>
</html>`;

  return {
    html,
    css,
    js,
    tailwindConfig,
    fullStandaloneHtml,
  };
}
