import { AppSettings, QuizGenerationResult, TargetAudience, StationType, QuizStation, GlossaryEntry, QuizCustomLabels, QuizResultScreenConfig } from "../types";
import { compileQuizToBundle } from "./exportCompiler";

const SETTINGS_STORAGE_KEY = "zqp_quiz_generator_settings";

export const defaultEditorialRules: string = `1. Personenzentrierte Sprache: Verwende stets empathische, wertschätzende und entlastende Formulierungen für Betroffene und pflegende Angehörige.
2. Keine isolierten Diagnosen: Niemals Heilsversprechen oder Diagnosen abgeben; bei Unsicherheiten stets an Hausarzt, Pflegestützpunkte oder das ZQP-Krisentelefon verweisen.
3. Ressourcen- statt Defizitorientierung: Hebe Fähigkeiten, Selbstbestimmung und Sicherheit hervor, anstatt Hilflosigkeit zu betonen.
4. Fundiertheit: Halte dich streng an die ZQP-Expertenstandards und Leitlinien (z.B. Sturzprävention, Gewaltprävention, Demenz).`;

export const defaultGlossary: GlossaryEntry[] = [
  { id: "g1", term: "Demenzkranke", preferred: "Menschen mit Demenz", explanation: "Person-zentrierte Sprache nach Tom Kitwood" },
  { id: "g2", term: "Pflegefälle", preferred: "Pflegebedürftige / Menschen mit Pflegebedarf", explanation: "Entstigmatisierende Nomenklatur" },
  { id: "g3", term: "Altenheim", preferred: "Pflegeeinrichtung / Seniorenresidenz", explanation: "Zeitgemäße Bezeichnung" },
  { id: "g4", term: "Windeln", preferred: "Inkontinenzmaterialien / Vorlagen", explanation: "Würdevolle Fachsprache" },
  { id: "g5", term: "Verwirrte", preferred: "Menschen mit kognitiven Einschränkungen", explanation: "Entlastende Formulierung" },
  { id: "g6", term: "Bettlägerige", preferred: "im Bett versorgte Personen", explanation: "Aktivierender Sprachgebrauch" },
];

export const defaultCustomLabels: QuizCustomLabels = {
  feedbackWhyLabel: "Warum?",
  feedbackSolutionLabel: "Richtig ist",
  feedbackKnowledgeLabel: "ZQP-Praxiswissen:",
  feedbackCloseLabel: "Ansicht ansehen ✕",
  bucketDoLabel: "Do ✓",
  bucketDontLabel: "Don't ✕",
  bucketDoHeader: "Empfohlen (Do)",
  bucketDontHeader: "Vermeiden (Don't)",
  nextStationLabel: "Nächste Station",
  finishStationLabel: "Zur Gesamtauswertung",
  restartQuizLabel: "Wiederholen",
};

export const defaultResultScreen: QuizResultScreenConfig = {
  title: "Praxistest abgeschlossen",
  subtitle: "",
  scoreLabel: "Ihr Praxistest-Ergebnis:",
  perfectScoreTitle: "Hervorragend! Alle Aufgaben gelöst",
  perfectScoreText: "Perfektes Ergebnis: Alle {total} Stationen eigenständig gemeistert (100%).",
  goodScoreTitle: "Gutes Ergebnis im Praxistest",
  goodScoreText: "Solide Leistung: {solved} von {total} Stationen eigenständig gelöst ({percent}%).",
  lowScoreTitle: "Praxistest abgeschlossen",
  lowScoreText: "{solved} von {total} Stationen gelöst ({percent}%). Nutzen Sie die ZQP-Erklärungen zur Vertiefung.",
  zeroScoreTitle: "Praxistest durchlaufen",
  zeroScoreText: "Keine Station eigenständig gelöst. Wiederholen Sie das Training, um das Wissen zu festigen.",
  restartButtonText: "Wiederholen",
  printButtonText: "Ergebnis als PDF drucken",
};

export const RECOMMENDED_GEMINI_MODELS = [
  "gemini-3.8-flash",
];

export const defaultSettings: AppSettings = {
  geminiApiKey: "",
  selectedModel: "gemini-3.8-flash",
  availableModels: [
    "gemini-3.8-flash",
  ],
  autoUpdate: true,
  editorialRules: defaultEditorialRules,
  glossary: defaultGlossary,
  defaultCustomLabels: defaultCustomLabels,
  defaultResultScreen: defaultResultScreen,
};

export function isInvalidGeminiModel(name?: string): boolean {
  if (!name) return true;
  const n = name.trim().toLowerCase();
  return (
    n.includes("3.0") ||
    n === "gemini-pro" ||
    n === "gemini-3.8-pro" ||
    !n.startsWith("gemini-")
  );
}

export function buildEditorialPromptBlock(rules?: string, glossary?: GlossaryEntry[]): string {
  const activeRules = rules || defaultEditorialRules;
  const activeGlossary = glossary || defaultGlossary;

  const glossaryLines = activeGlossary
    .map((g) => `- Verwende '${g.preferred}' statt '${g.term}'${g.explanation ? ` (${g.explanation})` : ""}`)
    .join("\n");

  return `
REDAKTIONELLER LEITFADEN & ZQP-FACHGLOSSAR (STRENG EINHALTEN):
${activeRules}

GESCHÜTZTE ZQP-NOMENKLATUR:
${glossaryLines}
`;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);

      let selectedModel = parsed.selectedModel || defaultSettings.selectedModel;
      let modelChanged = false;

      // Auto-migrate away from defunct model names (e.g. gemini-3.0-flash)
      if (isInvalidGeminiModel(selectedModel)) {
        selectedModel = "gemini-3.8-flash";
        modelChanged = true;
      }

      let availableModels: string[] = Array.isArray(parsed.availableModels) && parsed.availableModels.length > 0
        ? parsed.availableModels.filter((m: string) => !isInvalidGeminiModel(m))
        : ["gemini-3.8-flash"];

      if (availableModels.length === 0 || !availableModels.includes("gemini-3.8-flash")) {
        availableModels = ["gemini-3.8-flash", ...availableModels];
        modelChanged = true;
      }

      const merged: AppSettings = {
        ...defaultSettings,
        ...parsed,
        selectedModel,
        availableModels,
        editorialRules: parsed.editorialRules || defaultEditorialRules,
        glossary: Array.isArray(parsed.glossary) && parsed.glossary.length > 0 ? parsed.glossary : defaultGlossary,
        defaultCustomLabels: {
          ...defaultCustomLabels,
          ...(parsed.defaultCustomLabels || {}),
        },
        defaultResultScreen: {
          ...defaultResultScreen,
          ...(parsed.defaultResultScreen || {}),
        },
      };

      if (modelChanged) {
        saveSettings(merged);
      }

      return merged;
    }
  } catch (e) {
    console.error("Failed to load settings:", e);
  }
  return defaultSettings;
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error("Failed to save settings:", e);
  }
}

export async function fetchAvailableModels(apiKey: string): Promise<string[]> {
  if (!apiKey) {
    throw new Error("Bitte geben Sie zuerst einen Gemini API-Schlüssel ein.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData?.error?.message || `API-Fehler (${response.status})`);
  }

  const data = await response.json();
  const models = (data.models || [])
    .filter((m: { name?: string; supportedGenerationMethods?: string[] }) =>
      m.supportedGenerationMethods?.includes("generateContent")
    )
    .map((m: { name: string }) => m.name.replace(/^models\//, ""))
    .filter((name: string) => name.toLowerCase().includes("gemini") && !isInvalidGeminiModel(name));

  // Ensure gemini-3.8-flash is present and prioritized at the top
  if (!models.includes("gemini-3.8-flash")) {
    models.unshift("gemini-3.8-flash");
  }

  models.sort((a: string, b: string) => {
    if (a === "gemini-3.8-flash") return -1;
    if (b === "gemini-3.8-flash") return 1;
    return a.localeCompare(b);
  });

  return models.length > 0 ? models : defaultSettings.availableModels;
}

export interface CallGeminiApiOptions {
  apiKey: string;
  model: string;
  payload: any;
  contextDesc?: string;
}

export async function callGeminiApiWithFallback(options: CallGeminiApiOptions): Promise<string> {
  const { apiKey, payload, contextDesc = "Gemini API" } = options;
  let modelToUse = options.model;

  if (isInvalidGeminiModel(modelToUse)) {
    modelToUse = "gemini-3.8-flash";
  }

  const doFetch = async (m: string) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  };

  let response = await doFetch(modelToUse);
  const requestedModel = modelToUse;

  // If 404 (model not found) or 400 (unsupported), automatically fall back to gemini-3.8-flash
  if (!response.ok && (response.status === 404 || response.status === 400) && modelToUse !== "gemini-3.8-flash") {
    console.warn(`[${contextDesc}] Modell '${modelToUse}' scheiterte mit Status ${response.status}. Fallback auf gemini-3.8-flash...`);
    modelToUse = "gemini-3.8-flash";
    response = await doFetch(modelToUse);

  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const rawMsg = errorBody?.error?.message || `Gemini API Fehler (${response.status})`;
    throw new Error(`${rawMsg} (Modell: ${modelToUse})`);
  }

  const resultData = await response.json();
  const textOutput = resultData?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof textOutput !== "string" || !textOutput.trim()) {
    throw new Error(`Keine Antwort von Gemini (${modelToUse}) erhalten.`);
  }

  if (modelToUse !== requestedModel) {
    const current = loadSettings();
    if (current.selectedModel === requestedModel) {
      saveSettings({ ...current, selectedModel: modelToUse });
    }
  }
  return textOutput;
}

export interface GenerateQuizParams {
  apiKey: string;
  model: string;
  topicPrompt: string;
  referenceText?: string;
  questionCount: number;
  targetAudience: TargetAudience;
  mechanics: StationType[];
  editorialRules?: string;
  glossary?: GlossaryEntry[];
}

function withCompiledQuiz(quiz: QuizGenerationResult): QuizGenerationResult {
  const bundle = compileQuizToBundle(quiz);
  return { ...quiz, generatedHtml: bundle.html, generatedCss: bundle.css, generatedJs: bundle.js, tailwindConfig: bundle.tailwindConfig };
}

export async function generateQuizWithGemini(
  params: GenerateQuizParams
): Promise<QuizGenerationResult> {
  const { apiKey, model, topicPrompt, referenceText, questionCount, targetAudience, mechanics, editorialRules, glossary } = params;

  // Fallback demo generation if no API key is set yet
  if (!apiKey || apiKey.trim() === "") {
    const demo = generateLocalDemoQuiz(topicPrompt, questionCount, targetAudience, mechanics);
    demo.title = `[Offline-Demo] ${demo.title}`;
    demo.summary = `Hinweis: Dies ist ein vordefiniertes Offline-Demo-Quiz (Sturzprävention), da kein Gemini API-Schlüssel eingetragen war. Tragen Sie in den Einstellungen Ihren API-Schlüssel ein, um echte KI-Inhalte zu generieren.`;
    demo.referenceSourceText = referenceText || "";
    demo.editorialStatus = "draft";
    return withCompiledQuiz(demo);
  }

  const editorialBlock = buildEditorialPromptBlock(editorialRules, glossary);

  const promptSystem = `Du bist ein preisgekrönter UI/UX-Designer und Fachredakteur für die Stiftung ZQP (Zentrum für Qualität in der Pflege - zqp.de).
Deine Aufgabe ist es, ein visuell ansprechendes ("schickes", modernes), interaktives und barrierearmes HTML5-Lernspiel für zqp.de zu erstellen.

${editorialBlock}

WICHTIGE REDAKTIONELLE & DESIGN-VORGABEN:
1. ZQP Corporate Design (modern, elegant):
   - Primär ZQP-Petrol (#247a6d, Hover #1b5c53, Dark #00473d).
   - Hintergründe: Heller, freundlicher Look (#ffffff, sanftes Sand/Mint #f3f8f7, Akzent #e3eeec, dezente Ränder #bbd1cd).
   - Textfarbe: #444444 (hoher Kontrast, WCAG AA / AAA).
   - Formensprache: Elegante, großzügige Rundungen (rounded-2xl), sanfte Schatten (shadow-sm bis shadow-md), klare visuelle Hierarchien.
2. DIDAKTISCHE QUALITÄT ("Warum richtig / Warum falsch"):
   - Erkläre bei JEDER Antwortoption ausführlich und verständlich, WARUM sie richtig oder falsch ist!
     * Beispiel bei falscher Antwort: "Nicht optimal: Dicke Wollsocken ohne Gummierung bieten auf glattem Parkett keinerlei Haftung. Der Fuß rutscht weg, was das Sturzrisiko verdreifacht."
     * Beispiel bei richtiger Antwort: "Richtig: Feste Schuhe mit Profilsohle und Fersenkappe stabilisieren das Sprunggelenk und verhindern ein Umknicken."
   - Fasse in 'solutionExplanation' die fachliche Lösung der Station zusammen.
3. BARRIEREFREIHEIT (BITV 2.0 / WCAG 2.1 AA):
   - Vollständige Tastaturbedienbarkeit (:focus-visible mit 2px ZQP-Petrol Ring).
   - Screenreader-Unterstützung mit aria-live="polite".
   - Mindest-Touch-Größe für Buttons und Klickkarten.
4. QUIZABLAUF
   - Die App bestimmt den gemeinsamen Rahmen anhand der höchsten Station einschließlich Rückmeldung. Die Webseite steuert die Schriftgröße. Die Auswertung darf mit ihrer Ergebnisliste wachsen.
   - Bei Mythos/Fakt wird jede Aussage einmal zugeordnet. Formuliere pro Aussage einen verständlichen Erklärungstext für die direkte Rückmeldung bei richtiger und falscher Antwort. Die Station zählt als richtig, wenn alle Zuordnungen stimmen.
   - Alle Formate bewerten jede abgegebene Antwort sofort als richtig oder falsch. Gib für jede richtige Lösung eine konkrete fachliche Begründung an. Formuliere Auswahlaufgaben ohne Verrat der Lösung vor der Abgabe.
5. RÜCKGABESCHEMA (reines, valides JSON)
WICHTIG: Erzeuge KEINEN HTML-, CSS- oder JavaScript-Code im JSON (das Bundle wird vom Compiler lokal erzeugt). Konzentriere dich vollständig auf die fachliche und didaktische Qualität der Stationen (Fragen, Begründungen 'Warum richtig/falsch', ZQP-Rationale).
{
  "title": "string",
  "targetAudience": "${targetAudience}",
  "summary": "string (Praxistipp für die Auswertung)",
  "needsTailwind": true,
  "needsFontAwesome": false,
  "stations": [
    {
      "id": "s1",
      "type": "matching" | "ordering" | "comparison" | "single_choice" | "myth_fact" | "bucket_sort" | "dilemma" | "checklist" | "fill_in_the_blank" | "branching_scenario",
      "title": "Stationstitel",
      "promptOrInstruction": "Anweisung",
      "zqpRationale": "ZQP-Hintergrundwissen zur Station",
      "solutionExplanation": "Fachliche Begründung der richtigen Lösung nach der Antwort",
      "matchingPairs": [
        { "id": "1", "threatOrTerm": "...", "solutionOrDef": "...", "explanation": "Warum dieses Paar zusammengehört" }
      ],
      "orderingSteps": [
        { "id": "1", "text": "...", "correctIndex": 0, "reason": "Warum dieser Schritt an dieser Stelle steht" }
      ],
      "comparisonScenarios": [
        { "id": "A", "title": "...", "badge": "...", "description": "...", "isCorrect": true, "explanation": "Detaillierte Analyse, warum A sicher oder gefährlich ist" }
      ],
      "options": [
        { "text": "...", "isCorrect": true, "explanation": "Erklärung warum Option richtig oder falsch ist" }
      ],
      "mythFactItems": [
        { "id": "1", "statement": "Behauptung", "isFact": false, "explanation": "Erklärung warum Mythos oder Fakt" }
      ],
      "bucketSortItems": [
        { "id": "1", "text": "Maßnahme", "targetBucket": "do", "explanation": "Begründung" }
      ],
      "dilemmaReactions": [
        { "id": "1", "text": "Reaktion", "isOptimal": true, "consequence": "Konsequenz", "zqpAdvice": "Fachlicher Rat" }
      ],
      "checklistItems": [
        { "id": "1", "text": "Maßnahme", "isCorrect": true, "explanation": "Begründung" }
      ],
      "fillInSentence": "Satz mit [BLANK_1] und [BLANK_2]",
      "fillInBlanks": [
        { "id": "BLANK_1", "correctWord": "Wort", "options": ["Wort", "AnderesWort", "DrittesWort"] }
      ],
      "branchingScenario": {
        "rootNodeId": "step_1",
        "depthMode": "compact_2_steps",
        "nodes": {
          "step_1": {
            "id": "step_1",
            "sceneTitle": "Ausgangssituation",
            "situationDescription": "Konkreter Pflegekonflikt...",
            "choices": [
              { "id": "1A", "text": "Handlung A (Konfrontativ)", "consequenceText": "Konsequenz A...", "isOptimal": false, "nextStepId": "step_2_confront", "zqpAdvice": "Tipp A" },
              { "id": "1B", "text": "Handlung B (Deeskalierend)", "consequenceText": "Konsequenz B...", "isOptimal": true, "nextStepId": "step_2_validate", "zqpAdvice": "Tipp B" }
            ]
          },
          "step_2_confront": {
            "id": "step_2_confront",
            "sceneTitle": "Zuspitzung & Deeskalation",
            "situationDescription": "Die Lage nach Handlung A...",
            "choices": [
              { "id": "2A1", "text": "Deeskalationsschritt", "consequenceText": "Beruhigung setzt ein", "isOptimal": true, "zqpAdvice": "Validation beruhigt" }
            ]
          },
          "step_2_validate": {
            "id": "step_2_validate",
            "sceneTitle": "Stabilisierung",
            "situationDescription": "Die Lage nach Handlung B...",
            "choices": [
              { "id": "2B1", "text": "Sanfter Übergang", "consequenceText": "Erfolgreich gelöst", "isOptimal": true, "zqpAdvice": "Ressourcenorientiert" }
            ]
          }
        },
        "zqpSummaryAdvice": "Zusammenfassender ZQP-Leitfaden"
      }
    }
  ]
}`;

  const userContent = `Thema & Lernziel: ${topicPrompt}
Zielgruppe: ${targetAudience}
Anzahl Stationen: ${questionCount}
Gewünschte Mechaniken: ${mechanics.join(", ")}
${referenceText ? `ZQP-Referenzinhalte / Wissensbasis:\n${referenceText}` : ""}`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: `${promptSystem}\n\n${userContent}` }],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: "application/json",
    },
  };

  const textOutput = await callGeminiApiWithFallback({
    apiKey,
    model,
    payload,
    contextDesc: "Quiz-Generierung",
  });

  try {
    const parsed: QuizGenerationResult = JSON.parse(textOutput);
    if (!parsed.customLabels) {
      parsed.customLabels = { ...defaultCustomLabels };
    }
    if (!parsed.resultScreen) {
      parsed.resultScreen = { ...defaultResultScreen, subtitle: parsed.summary || "" };
    }
    parsed.referenceSourceText = referenceText || "";
    parsed.editorialStatus = "draft";
    parsed.topicPrompt = topicPrompt;
    parsed.allowedMechanics = mechanics;
    return withCompiledQuiz(parsed);
  } catch (err) {
    console.error("Failed to parse Gemini JSON:", err, textOutput);
    throw new Error("Antwort von Gemini konnte nicht als valides Quiz-JSON interpretiert werden.");
  }
}

export interface RefineQuizParams {
  apiKey: string;
  model: string;
  existingQuiz: QuizGenerationResult;
  refinementPrompt: string;
  editorialRules?: string;
  glossary?: GlossaryEntry[];
}

export async function refineQuizWithGemini(
  params: RefineQuizParams
): Promise<QuizGenerationResult> {
  const { apiKey, model, existingQuiz, refinementPrompt, editorialRules, glossary } = params;

  // Offline demo adjustment simulation
  if (!apiKey || apiKey.trim() === "") {
    const updated = JSON.parse(JSON.stringify(existingQuiz)) as QuizGenerationResult;
    updated.summary = `[Angepasst per KI]: ${refinementPrompt}. ${updated.summary}`;
    const pLower = refinementPrompt.toLowerCase();

    if (pLower.includes("einfach") || pLower.includes("senior")) {
      updated.targetAudience = "senioren";
      updated.title = `${updated.title} (In einfacher Sprache)`;
      if (updated.stations[0]) {
        updated.stations[0].promptOrInstruction = "Verbinden Sie die Gefahren mit der passenden Lösung (in einfacher Sprache):";
      }
    } else if (pLower.includes("fachkraft") || pLower.includes("pflegefach")) {
      updated.targetAudience = "fachkraefte";
      updated.title = `${updated.title} (Für Pflegefachkräfte)`;
    } else if (pLower.includes("kürz") || pLower.includes("knapp")) {
      updated.title = `${updated.title} (Kompaktfassung)`;
      updated.stations.forEach((s) => {
        s.zqpRationale = s.zqpRationale.split(".")[0] + ".";
      });
    } else {
      updated.title = `${updated.title} (Aktualisiert)`;
    }
    return withCompiledQuiz(updated);
  }

  const editorialBlock = buildEditorialPromptBlock(editorialRules, glossary);

  const promptSystem = `Du bist ein erfahrener Bildungsredakteur der Stiftung ZQP (zqp.de).
Der Nutzer hat bereits ein HTML5-Quiz erstellt und möchte nun gezielte ANPASSUNGEN daran vornehmen, OHNE dass das gesamte Quiz neu erstellt wird.

${editorialBlock}

WICHTIGE ANWEISUNGEN:
1. Nimm das bestehende Quiz als Basis und führe die gewünschte Änderung des Nutzers präzise und feinfühlig durch.
2. Behalte alle unveränderten Stationen, Texte und didaktischen Erklärungen exakt bei.
3. Achte weiterhin streng auf ZQP Corporate Design (#247a6d, #1b5c53, #f3f8f7) und Barrierefreiheit (BITV 2.0 / WCAG 2.1 AA).
4. Behalte redaktionell angepasste Beschriftungen und Hinweise bei. Nutze bei Mythos/Fakt das Feld feedbackText für die bearbeitete Erklärung jeder Aussage.
5. Die Ausgabe MUSS zwingend valides JSON sein mit den Feldern 'title', 'targetAudience', 'summary', 'needsTailwind', 'needsFontAwesome', 'stations'. Erzeuge KEINE 'generatedHtml', 'generatedCss' oder 'generatedJs' Felder (diese werden automatisch im Client kompiliert).`;

  const strippedQuiz = {
    title: existingQuiz.title,
    targetAudience: existingQuiz.targetAudience,
    summary: existingQuiz.summary,
    needsTailwind: existingQuiz.needsTailwind,
    needsFontAwesome: existingQuiz.needsFontAwesome,
    stations: existingQuiz.stations,
  };

  const userContent = `Bestehendes Quiz (JSON):
${JSON.stringify(strippedQuiz, null, 2)}

Gewünschte Anpassung des Nutzers:
${refinementPrompt}`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: `${promptSystem}\n\n${userContent}` }],
      },
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: "application/json",
    },
  };

  const textOutput = await callGeminiApiWithFallback({
    apiKey,
    model,
    payload,
    contextDesc: "Quiz-Verfeinerung",
  });

  try {
    const parsed: QuizGenerationResult = JSON.parse(textOutput);
    parsed.customLabels = existingQuiz.customLabels || { ...defaultCustomLabels };
    parsed.resultScreen = existingQuiz.resultScreen || { ...defaultResultScreen, subtitle: parsed.summary || "" };
    parsed.referenceSourceText = existingQuiz.referenceSourceText || "";
    parsed.editorialStatus = existingQuiz.editorialStatus || "draft";
    parsed.editorialNotes = existingQuiz.editorialNotes || "";
    parsed.topicPrompt = existingQuiz.topicPrompt || existingQuiz.title;
    parsed.allowedMechanics = existingQuiz.allowedMechanics;
    return withCompiledQuiz(parsed);
  } catch (err) {
    console.error("Failed to parse Gemini JSON:", err, textOutput);
    throw new Error("Antwort von Gemini konnte nicht als valides Quiz-JSON interpretiert werden.");
  }
}

// Built-in authentic ZQP demo quiz generator (used when offline or testing without key)
function generateLocalDemoQuiz(
  topic: string,
  count: number,
  audience: TargetAudience,
  mechanics?: StationType[]
): QuizGenerationResult {
  const allDemoStations: QuizStation[] = [
    {
      id: "st-1",
      type: "matching",
      title: "Station 1: Zuordnungs-Puzzle Sturzgefahren",
      promptOrInstruction: "Verbinden Sie jede typische Gefahrenstelle mit der passenden ZQP-Schutzmaßnahme:",
      zqpRationale: "Antirutschmatten, Haltegriffe und feste Schuhe verringern die Sturzgefahr im Badezimmer um über 70 %.",
      solutionExplanation: "Die ideale Absicherung: Nasse Fliesen brauchen Antirutschmatten und feste Haltegriffe. Bei nächtlichem Harndrang schützt eine Orientierungsbeleuchtung. Auf glatten Böden geben geschlossene Hausschuhe mit Fersenhalt festen Stand.",
      matchingPairs: [
        {
          id: "1",
          threatOrTerm: "Nasse Fliesen in Dusche & Bad",
          solutionOrDef: "Haltegriffe & gummierte Antirutschmatte",
          explanation: "Wasser auf glatten Keramikfliesen hebt die Reibung fast vollständig auf. Feste Haltegriffe bieten mechanischen Halt beim Ein- und Aussteigen."
        },
        {
          id: "2",
          threatOrTerm: "Dunkler Flur bei nächtlichem Aufstehen",
          solutionOrDef: "Bewegungsgesteuertes Orientierungslicht",
          explanation: "Nach dem Aufwachen ist der Blutdruck oft niedrig und die Augen gewöhnen sich nur langsam an die Dunkelheit. Blendfreies Sockellicht weist den Weg sicher zum WC."
        },
        {
          id: "3",
          threatOrTerm: "Rutschige Wollsocken oder Schlappen",
          solutionOrDef: "Geschlossene Hausschuhe mit Profilsohle",
          explanation: "Lose Schlappen ('Schlupfschuhe') rutschen beim Gehen leicht von der Ferse ab und führen zum Umknicken. Feste Fersenkappen geben verlässliche Stabilität."
        },
      ],
    },
    {
      id: "st-2",
      type: "ordering",
      title: "Station 2: Ablauf-Reihenfolge beim Aufstehen",
      promptOrInstruction: "Bringen Sie die 3 biomechanischen Schritte für ein sicheres Aufstehen aus dem Sessel in die richtige Reihenfolge:",
      zqpRationale: "Erst vorrutschen, dann die Standfläche unter dem Körperschwerpunkt sichern, dann mit Vorneigung aufrichten.",
      solutionExplanation: "Die richtige Reihenfolge: 1. Zuerst mit dem Gesäß an die vordere Kante vorrutschen (verkürzt den Hebelarm). 2. Füße schulterbreit fest aufstellen mit den Fersen leicht nach hinten (stabilisiert die Standfläche). 3. Erst jetzt den Oberkörper mit Schwung nach vorne neigen und über die Beine aufrichten.",
      orderingSteps: [
        {
          id: "o1",
          text: "Mit dem Gesäß an die vordere Stuhlkante vorrutschen",
          correctIndex: 0,
          reason: "Schritt 1: Verkürzt den Hebelarm zum Körperschwerpunkt, sodass deutlich weniger Kraftaufwand nötig ist."
        },
        {
          id: "o2",
          text: "Füße schulterbreit fest aufstellen, Fersen leicht nach hinten",
          correctIndex: 1,
          reason: "Schritt 2: Schafft eine stabile Unterstützungsfläche direkt unter den Knien, bevor das Körpergewicht verlagert wird."
        },
        {
          id: "o3",
          text: "Oberkörper mit Vorneigung über die Beine aufrichten",
          correctIndex: 2,
          reason: "Schritt 3: Verlagert den Schwerpunkt dynamisch über die Füße, wodurch die Oberschenkelmuskulatur optimal arbeiten kann."
        },
      ],
    },
    {
      id: "st-3",
      type: "myth_fact",
      title: "Station 3: Mythos vs. Fakt: Bettgitter",
      promptOrInstruction: "Entscheiden Sie: Handelt es sich bei der folgenden Aussage um einen Mythos oder eine belegte Tatsache?",
      zqpRationale: "Bettgitter vermitteln trügerische Sicherheit und erhöhen bei Kletterversuchen die Fallhöhe erheblich.",
      solutionExplanation: "Es handelt sich um einen gefährlichen Mythos! Bettgitter verhindern Stürze bei mobilen, desorientierten Personen nicht zuverlässig. Stattdessen versuchen Betroffene häufig darüberzuklettern und stürzen aus gefährlicher Höhe. Der ZQP-Standard empfiehlt Niedrigstbetten mit Boden-Abrollmatten.",
      mythFactItems: [
        {
          id: "mf-1",
          statement: "Bettgitter schützen ältere und demenziell erkrankte Menschen nachts zuverlässig vor schweren Stürzen.",
          isFact: false,
          explanation: "Mythos! Studien und ZQP-Erhebungen belegen: Bettgitter verhindern Stürze nicht, sondern steigern bei Kletterversuchen die Sturzhöhe und das Risiko schwerer Kopfverletzungen drastisch. Besser sind Niedrigstbetten und Sensormatten."
        }
      ]
    },
    {
      id: "st-4",
      type: "bucket_sort",
      title: "Station 4: Dos & Don'ts: Akute Unruhe bei Demenz",
      promptOrInstruction: "Sortieren Sie die Verhaltensweisen in die richtige Spalte (Empfohlen vs. Vermeiden):",
      zqpRationale: "Empathische Validation und Reizreduktion deeskalieren Verwirrtheitszustände wirksam.",
      solutionExplanation: "Empfohlen (Do): Ruhig auf Augenhöhe sprechen und warmes, schattenfreies Licht einschalten. Vermeiden (Don't): Widersprechen/Korrigieren und Einsperren erzeugen Panik und Gegenwehr.",
      bucketSortItems: [
        {
          id: "bs-1",
          text: "Ruhig auf Augenhöhe ansprechen und sanfte Handberührung anbieten",
          targetBucket: "do",
          explanation: "Do: Beruhigt das vegetative Nervensystem und signalisiert Sicherheit."
        },
        {
          id: "bs-2",
          text: "Laut widersprechen und die Person sachlich korrigieren",
          targetBucket: "dont",
          explanation: "Don't: Zerstört Vertrauen und verstärkt Verzweiflung und Unruhe."
        },
        {
          id: "bs-3",
          text: "Für blendfreie, warme Beleuchtung im Raum sorgen",
          targetBucket: "do",
          explanation: "Do: Beseitigt Schattenwürfe, die bei Demenz leicht als bedrohlich missdeutet werden."
        },
        {
          id: "bs-4",
          text: "Die Person zur Beruhigung im Sessel fixieren oder einschließen",
          targetBucket: "dont",
          explanation: "Don't: Freiheitsentziehende Maßnahme, führt zu massiver Panik und Gegenwehr."
        }
      ]
    },
    {
      id: "st-5",
      type: "comparison",
      title: "Station 5: A/B-Situationsvergleich im Wohnbereich",
      promptOrInstruction: "Vergleichen Sie beide Wohnraumsituationen: Welche Variante entspricht den Kriterien für ein sturzsicheres Zuhause?",
      zqpRationale: "Freie Laufwege und fixierte Kabel sind essenziell, um Stürze älterer Menschen im Alltag zu verhindern.",
      solutionExplanation: "Szenario B ist die sturzsichere Variante: Lose Teppichkanten und querliegende Kabel (aus Szenario A) sind für über 45 % aller häuslichen Stolperstürze verantwortlich. Feste Kabelkanäle und schattenfreie Beleuchtung beseitigen diese Gefahren nachhaltig.",
      comparisonScenarios: [
        {
          id: "A",
          title: "Szenario A: Lose Teppiche & freie Kabel",
          badge: "Hohes Risiko ⚠️",
          description: "Ein gemütlicher Flur mit mehreren kleinen Orientteppichen auf Parkett und einem quer über den Laufweg gespannten Ladekabel.",
          isCorrect: false,
          explanation: "Warum dies gefährlich ist: Lose Teppichläufer ohne gummierte Unterseite rutschen bei jedem Schritt weg. Kanten rollen sich auf und werden zu Stolperfallen. Das querliegende Kabel fängt die Fußspitze ein."
        },
        {
          id: "B",
          title: "Szenario B: Freie Wege & fixierte Kabel",
          badge: "Sturzpräventiv ✓",
          description: "Freie Laufwege ohne lose Vorleger, Kabel sind sauber an der Fußleiste befestigt und nachts leuchtet eine schattenfreie Sockelleuchte.",
          isCorrect: true,
          explanation: "Warum dies optimal ist: Durch den Verzicht auf lose Läufer bleibt der Bodenkontakt plan. Fixierte Kabel schalten Stolperfallen aus und die Sockelbeleuchtung nimmt Sehunsicherheiten bei Dämmerung."
        }
      ]
    },
    {
      id: "st-6",
      type: "dilemma",
      title: "Station 6: Praxis-Dilemma: Nächtlicher Toilettengang",
      promptOrInstruction: "Herr K. (83, beginnende Demenz) möchte nachts aufstehen, weigert sich aber, die helle Deckenlampe einzuschalten. Wie reagieren Sie am besten?",
      zqpRationale: "Autonomie und Sicherheit müssen in der häuslichen Pflege partnerschaftlich ausbalanciert werden.",
      solutionExplanation: "Reaktion 2 ist optimal: Ein blendfreies Orientierungslicht respektiert seinen Schlaf-Wach-Rhythmus, ohne Kompromisse bei der Trittsicherheit einzugehen.",
      dilemmaReactions: [
        {
          id: "dil-1",
          text: "Ihm das Aufstehen verbieten und auf sofortige Bettruhe pochen",
          isOptimal: false,
          consequence: "Herr K. fühlt sich bevormundet und versucht heimlich aufzustehen – akutes Sturzrisiko!",
          zqpAdvice: "Verbote führen bei Demenz fast immer zu heimlichen Aufstehversuchen im Dunkeln."
        },
        {
          id: "dil-2",
          text: "Blendfreies, bodennahes Sockellicht / Nachtlicht mit Bewegungsmelder einschalten",
          isOptimal: true,
          consequence: "Der Laufweg zum Bad wird blendfrei erleuchtet, ohne Herrn K.s Augen zu überreizen.",
          zqpAdvice: "Respektiert seine Autonomie und gewährleistet gleichzeitig sichere Trittsicht."
        },
        {
          id: "dil-3",
          text: "Das grelle Deckenlicht gegen seinen Protest einschalten",
          isOptimal: false,
          consequence: "Die plötzliche Blendung irritiert Herrn K. und führt zu Schwindelgefühlen.",
          zqpAdvice: "Grelle Deckenleuchten führen bei nächtlich erwachten Senioren zu starker Blendung und Desorientierung."
        }
      ]
    },
    {
      id: "st-7",
      type: "checklist",
      title: "Station 7: Interaktive Checkliste: Wohnraumanpassung",
      promptOrInstruction: "Wählen Sie genau die 3 Maßnahmen aus, die das häusliche Sturzrisiko nach ZQP-Leitlinien am stärksten senken:",
      zqpRationale: "Schwellenfreiheit, Griffsicherheit und blendfreie Sicht sind die drei Säulen barrierefreien Wohnens.",
      solutionExplanation: "Die 3 unverzichtbaren Kernmaßnahmen: 1. Beseitigung aller losen Teppiche/Läufer. 2. Montage fester Haltegriffe in Nassbereichen. 3. Blendfreie Nacht-Orientierungsbeleuchtung.",
      checklistItems: [
        {
          id: "chk-1",
          text: "Beseitigung aller losen Teppiche & Läufer ohne rutschhemmende Unterlage",
          isCorrect: true,
          explanation: "Richtig: Beseitigt Stolper- und Rutschkanten als Ursache Nr. 1 für Wohnungsstürze."
        },
        {
          id: "chk-2",
          text: "Montage stabiler, kontrastreicher Haltegriffe in Dusche und neben dem WC",
          isCorrect: true,
          explanation: "Richtig: Bietet zuverlässigen mechanischen Halt bei nassem oder ermüdetem Stand."
        },
        {
          id: "chk-3",
          text: "Installation blendfreier Bewegungsmelder für die Nachtstrecke ins Bad",
          isCorrect: true,
          explanation: "Richtig: Erleichtert die Hell-Dunkel-Adaption älterer Augen und markiert den Gehweg."
        },
        {
          id: "chk-4",
          text: "Komplette Vermeidung von Bewegung zur angeblichen Schonung der Gelenke",
          isCorrect: false,
          explanation: "Falsch: Bewegungsmangel beschleunigt Muskelabbau und verschlechtert das Gleichgewicht drastisch."
        },
        {
          id: "chk-5",
          text: "Kauf von offenen Schlappen für möglichst schnelles Hineinschlüpfen",
          isCorrect: false,
          explanation: "Falsch: Offene Fersen führen zu Instabilität und Ausrutschern."
        }
      ]
    },
    {
      id: "st-8",
      type: "fill_in_the_blank",
      title: "Station 8: Wort-Lückentext: ZQP-Notfall-Leitsatz",
      promptOrInstruction: "Setzen Sie die passenden Wortbausteine in die Lücken des ZQP-Leitsatzes ein:",
      zqpRationale: "Strukturierte Notfallkompetenz verhindert Folgeverletzungen nach einem Sturzereignis.",
      solutionExplanation: "Der ZQP-Leitsatz lautet: 'Nach einem Sturz ist zuerst RUHE zu bewahren und keinesfalls ein überstürztes AUFRICHTEN zu erzwingen.'",
      fillInSentence: "Nach einem Sturz ist zuerst [BLANK_1] zu bewahren und keinesfalls ein überstürztes [BLANK_2] zu erzwingen.",
      fillInBlanks: [
        {
          id: "BLANK_1",
          correctWord: "Ruhe",
          options: ["Ruhe", "Panik", "Hektik"]
        },
        {
          id: "BLANK_2",
          correctWord: "Aufrichten",
          options: ["Aufrichten", "Schlafen", "Wärmen"]
        }
      ]
    },
    {
      id: "st-9",
      type: "single_choice",
      title: "Station 9: Wissenscheck: Sturzsicheres Schuhwerk",
      promptOrInstruction: "Welche Schuhmerkmale bieten älteren und pflegebedürftigen Menschen in der Wohnung nachweislich den sichersten Halt?",
      zqpRationale: "Schuhe mit stabiler Fersenkappe und Profilsohle verringern die Sturzgefahr im Haushalt signifikant.",
      solutionExplanation: "Geschlossene Hausschuhe mit fester Fersenkappe und rutschfester Profilsohle stützen das Sprunggelenk optimal.",
      options: [
        {
          text: "Geschlossene Hausschuhe mit Fersenhalt und rutschfester Profilsohle",
          isCorrect: true,
          explanation: "Richtig: Eine feste Fersenkappe verhindert ein Wegrutschen oder Umknicken des Fußes bei Richtungswechseln."
        },
        {
          text: "Bequeme Schlappen ohne Fersenriemen zum schnellen Hineinschlüpfen",
          isCorrect: false,
          explanation: "Falsch: Offene Schlappen rutschen beim Gehen leicht vom Fuß ab und zwingen zu einem unsicheren Schlurfschritt."
        },
        {
          text: "Dicke Wollsocken ohne Gummierung für maximalen Komfort",
          isCorrect: false,
          explanation: "Falsch: Glatte Wollsocken bieten auf Holz- oder Fliesenböden keinerlei Bodenhaftung – akute Rutschgefahr!"
        }
      ]
    },
    {
      id: "st-10",
      type: "branching_scenario",
      title: "Station 10: Verzweigtes Fallbeispiel: Nächtliche Unruhe",
      promptOrInstruction: "Begleiten Sie diese herausfordernde Situation im Pflegealltag Schritt für Schritt und finden Sie den deeskalierenden Weg:",
      zqpRationale: "Validation und empathisches Eingehen auf die Gefühlswelt deeskalieren Verwirrtheitszustände, während logische Konfrontation Angst und Gegenwehr schürt.",
      solutionExplanation: "Die deeskalierende ZQP-Strategie: Gefühle spiegeln (Sorge um die Schule anerkennen), Vertrauen durch eine gemeinsame Tasse Tee aufbauen und anschließend sanft zur Nachtruhe überleiten.",
      branchingScenario: {
        rootNodeId: "node_1",
        depthMode: "compact_2_steps",
        nodes: {
          "node_1": {
            id: "node_1",
            sceneTitle: "Ausgangssituation: Die Haustür um 2:30 Uhr",
            situationDescription: "Es ist 2:30 Uhr nachts. Ihre 82-jährige Mutter mit Demenz steht im Flur, hat ihren Wintermantel an und sucht hastig ihre Handtasche: „Ich muss sofort los in die Schule, die Kinder warten schon auf mich im Unterricht!“ Sie selbst sind nach einem langen Arbeitstag erschöpft und müssen um 6:00 Uhr wieder aufstehen.",
            choices: [
              {
                id: "c1_a",
                text: "„Mama, zieh bitte den Mantel aus. Du bist seit 25 Jahren pensioniert und es ist mitten in der Nacht!“",
                consequenceText: "Ihre Mutter fühlt sich bevormundet, gerät in Panik und klammert sich an die Haustür: „Ihr wollt mich hier gefangen halten!“",
                isOptimal: false,
                nextStepId: "node_2_confront",
                zqpAdvice: "Logische Richtigstellung scheitert bei Demenz und erzeugt akute Verunsicherung und Abwehr."
              },
              {
                id: "c1_b",
                text: "„Du machst dir Sorgen um deine Klasse, stimmts? Komm, wir setzen uns kurz in die Küche und trinken eine warme Tasse Tee.“",
                consequenceText: "Die Anspannung fällt sichtbar ab. Ihre Mutter lässt den Koffer los, setzt sich an den Küchentisch und nimmt dankbar die warme Tasse.",
                isOptimal: true,
                nextStepId: "node_2_validate",
                zqpAdvice: "Gefühle spiegeln (Validieren) nimmt den Druck und schafft einen Moment des Vertrauens."
              }
            ]
          },
          "node_2_confront": {
            id: "node_2_confront",
            sceneTitle: "Zuspitzung & Deeskalation: Wie fangen Sie die Lage auf?",
            situationDescription: "Die Situation droht zu eskalieren. Ihre Mutter weint und klammert sich an den Türgriff. Wie deeskalieren Sie jetzt?",
            choices: [
              {
                id: "c2_a1",
                text: "Schritt zurücktreten, Stimme senken: „Entschuldige, Mama. Ich sehe, wie wichtig dir die Kinder sind. Lass uns kurz hinsetzen und bereden, was zu tun ist.“",
                consequenceText: "Durch die sanfte Stimme und den Rückzug beruhigt sich die Mutter langsam wieder und lässt die Tür los.",
                isOptimal: true,
                zqpAdvice: "Eigene Fehler eingestehen, Ruhe ausstrahlen und Deeskalation anbieten wirkt auch in zugespitzten Lagen."
              },
              {
                id: "c2_a2",
                text: "Den Kalender holen und ihr das aktuelle Jahr und ihr Alter beweisen wollen.",
                consequenceText: "Die Mutter bricht in Tränen aus, fühlt sich bloßgestellt und zieht sich vollkommen zurück.",
                isOptimal: false,
                zqpAdvice: "Recht haben zu wollen schädigt die Beziehung und verstärkt die Desorientierung."
              }
            ]
          },
          "node_2_validate": {
            id: "node_2_validate",
            sceneTitle: "Stabilisierung: Der Übergang zurück zur Nachtruhe",
            situationDescription: "Die erste Hürde ist geschafft. Ihre Mutter erzählt in der Küche entspannt von früher. Wie leiten Sie nun sanft ins Bett?",
            choices: [
              {
                id: "c2_b1",
                text: "Gemeinsam das Bett vorbereiten: „Vor dem großen Schultag brauchst du frische Energie. Komm, wir kuscheln uns noch 2 Stunden ins warme Bett.“",
                consequenceText: "Die Mutter nickt erleichtert, lässt sich ins Schlafzimmer begleiten und schläft friedlich ein.",
                isOptimal: true,
                zqpAdvice: "In ihrer Realität bleiben und positive Assoziationen (Kraft für den Tag) mit dem Schlafen verknüpfen."
              },
              {
                id: "c2_b2",
                text: "Mitten in ihrer Erzählung die Tasse wegnehmen: „So, jetzt reicht es aber mit dem Gerede, ab ins Bett.“",
                consequenceText: "Der plötzliche Abbruch zerstört das Vertrauen und weckt neue Unruhe.",
                isOptimal: false,
                zqpAdvice: "Abrupte Beziehungsabbrüche ohne Übergang lösen Verlustängste aus."
              }
            ]
          }
        },
        zqpSummaryAdvice: "Personenzentrierte Haltung nach Tom Kitwood: Validieren, Sicherheit schenken und gemeinsame Ruheinseln schaffen."
      }
    }
  ];

  const targetCount = Math.max(1, Math.min(10, count || 3));
  const finalStations = allDemoStations.slice(0, targetCount).map((s, idx) => ({
    ...s,
    id: `st-${idx + 1}`,
    title: `Station ${idx + 1}: ${s.title.split(": ")[1] || s.title}`,
  }));

  return {
    title: topic.trim() ? topic : "Sturzprävention im Alltag: Interaktive ZQP-Lernreise",
    topicPrompt: topic.trim() || undefined,
    allowedMechanics: mechanics,
    targetAudience: audience,
    summary: "Rund 80 % der Stürze im häuslichen Umfeld lassen sich durch einfache Wohnraumanpassungen und passendes Schuhwerk vermeiden. Informieren Sie sich in unserem ZQP-Ratgeber 'Sturzprävention' auf zqp.de.",
    needsTailwind: true,
    needsFontAwesome: false,
    stations: finalStations,
    generatedHtml: "",
    generatedCss: "",
    generatedJs: "",
    customLabels: { ...defaultCustomLabels },
    resultScreen: { ...defaultResultScreen },
  };
}

// ----------------------------------------------------
// 1. Quelltext-Abgleich & Zitat-Finder (Anti-Halluzination)
// ----------------------------------------------------

export interface SourceCitationMatch {
  isVerified: boolean;
  score: number; // 0-100%
  bestQuote: string;
  matchedKeywords: string[];
  explanation: string;
}

export function findSourceCitationsForStation(
  station: QuizStation,
  sourceText?: string
): SourceCitationMatch {
  if (!sourceText || sourceText.trim().length === 0) {
    return {
      isVerified: false,
      score: 0,
      bestQuote: "",
      matchedKeywords: [],
      explanation: "Kein Quelltext hinterlegt (Basiert auf allgemeinem Fachwissen).",
    };
  }

  // Extract key search terms from title, prompt, rationale, and options
  const rawTerms = [
    station.title,
    station.promptOrInstruction,
    station.zqpRationale,
    ...(station.options?.map((o) => o.text) || []),
    ...(station.matchingPairs?.map((m) => `${m.threatOrTerm} ${m.solutionOrDef}`) || []),
    ...(station.orderingSteps?.map((o) => o.text) || []),
    ...(station.mythFactItems?.map((m) => m.statement) || []),
    ...(station.bucketSortItems?.map((b) => b.text) || []),
    ...(station.dilemmaReactions?.map((d) => `${d.text} ${d.zqpAdvice}`) || []),
  ].join(" ");

  const stopWords = new Set([
    "der", "die", "das", "und", "oder", "ein", "eine", "einer", "eines", "einem", "einen",
    "in", "im", "an", "am", "auf", "aus", "bei", "mit", "nach", "von", "zu", "zum", "zur",
    "ist", "sind", "war", "wird", "werden", "hat", "haben", "kann", "können", "soll", "sollte",
    "nicht", "auch", "wie", "für", "über", "unter", "durch", "vor", "nach", "beim", "dass",
    "wenn", "aber", "sehr", "mehr", "immer", "noch", "hier", "dort", "man", "sich", "ihre", "ihr",
    "station", "frage", "richtig", "falsch", "warum", "welche", "welcher", "welches", "diese", "dieser"
  ]);

  const words = rawTerms
    .toLowerCase()
    .replace(/[^a-zäöüß0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !stopWords.has(w));

  const uniqueKeywords = Array.from(new Set(words));
  if (uniqueKeywords.length === 0) {
    return {
      isVerified: false,
      score: 0,
      bestQuote: "",
      matchedKeywords: [],
      explanation: "Keine spezifischen Fachbegriffe für den Abgleich extrahiert.",
    };
  }

  // Split source text into sentences and paragraphs
  const paragraphs = sourceText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 20);

  let bestParagraph = "";
  let highestMatches: string[] = [];
  let maxScore = 0;

  for (const para of paragraphs) {
    const paraLower = para.toLowerCase();
    const matched = uniqueKeywords.filter((k) => paraLower.includes(k));
    const score = Math.round((matched.length / Math.min(uniqueKeywords.length, 5)) * 100);
    if (score > maxScore) {
      maxScore = score;
      highestMatches = matched;
      bestParagraph = para;
    }
  }

  if (bestParagraph.length > 350) {
    const sentences = bestParagraph.split(/(?<=[.!?])\s+/);
    let bestSentence = "";
    let maxSentScore = 0;
    for (const sent of sentences) {
      const sentLower = sent.toLowerCase();
      const matched = uniqueKeywords.filter((k) => sentLower.includes(k));
      if (matched.length > maxSentScore) {
        maxSentScore = matched.length;
        bestSentence = sent;
      }
    }
    if (bestSentence.length > 30) {
      bestParagraph = bestSentence.trim();
    }
  }

  const isVerified = maxScore >= 40;
  return {
    isVerified,
    score: Math.min(maxScore, 100),
    bestQuote: bestParagraph,
    matchedKeywords: highestMatches.slice(0, 5),
    explanation: isVerified
      ? `Belegt im Dokument (${maxScore}% Übereinstimmung anhand: ${highestMatches.slice(0, 3).join(", ")})`
      : `Geringe direkte Übereinstimmung (${maxScore}%). Beruht vermutlich auf allgemeinem Fachwissen oder abweichender Wortwahl.`,
  };
}

// ----------------------------------------------------
// 2. Einzelstations-Varianten-Generator ("3 Varianten / Neu würfeln")
// ----------------------------------------------------

export interface GenerateStationVariantsParams {
  apiKey: string;
  model: string;
  station: QuizStation;
  contextTopic: string;
  targetAudience?: TargetAudience;
  editorialRules?: string;
  glossary?: GlossaryEntry[];
}

export async function generateStationVariantsWithGemini(
  params: GenerateStationVariantsParams
): Promise<QuizStation[]> {
  const { apiKey, model, station, contextTopic, targetAudience = "angehoerige", editorialRules, glossary } = params;

  // Offline simulation fallback
  if (!apiKey || apiKey.trim() === "") {
    return [
      {
        ...station,
        id: `var-1-${Date.now()}`,
        title: `${station.title} (Fokussiert)`,
        promptOrInstruction: `Auf den Punkt gebracht: ${station.promptOrInstruction.replace(/^.+?:\s*/, "")}`,
        zqpRationale: `Didaktisch pointierte Variante: ${station.zqpRationale}`,
      },
      {
        ...station,
        id: `var-2-${Date.now()}`,
        title: `${station.title} (Praxisfall)`,
        promptOrInstruction: `Alltagssituation aus der häuslichen Pflege: Eine pflegende Angehörige steht vor folgender Situation. ${station.promptOrInstruction}`,
        zqpRationale: `Praxisorientierte Fallvariante mit direktem Alltagsbezug: ${station.zqpRationale}`,
      },
      {
        id: `var-3-${Date.now()}`,
        type: "dilemma",
        title: `${station.title} (Ethisches Dilemma)`,
        promptOrInstruction: `Wie entscheiden Sie sich in diesem Pflegekonflikt?`,
        zqpRationale: `Reflexionsaufgabe für wertschätzendes Handeln im ZQP-Sinne: ${station.zqpRationale}`,
        dilemmaReactions: [
          {
            id: "d1",
            text: "Sofort rigoros eingreifen und alle Freiheiten einschränken",
            isOptimal: false,
            consequence: "Erzeugt Abwehr, Angst und Misstrauen beim Pflegebedürftigen.",
            zqpAdvice: "Besser: Im Dialog bleiben und sanfte Kompromisse erarbeiten.",
          },
          {
            id: "d2",
            text: "Verstehend zuhören, Ressourcen stärken und gemeinsam eine sichere Lösung vereinbaren",
            isOptimal: true,
            consequence: "Fördert das Vertrauen und bewahrt Würde und Autonomie.",
            zqpAdvice: "Optimal: Personenzentriertes Handeln entspricht den ZQP-Qualitätskriterien.",
          },
        ],
      },
    ];
  }

  const editorialBlock = buildEditorialPromptBlock(editorialRules, glossary);

  const promptSystem = `Du bist Bildungsredakteur der Stiftung ZQP (zqp.de).
Deine Aufgabe ist es, für eine EINZELNE Quiz-Station 3 didaktisch hochwertige ALTERNATIVEN (Varianten) zu generieren.

${editorialBlock}

THEMA DES GESAMT-QUIZ: ${contextTopic}
ZIELGRUPPE: ${targetAudience}

ANFORDERUNGEN AN DIE 3 VARIANTEN:
- Variante 1: Prägnanter, kürzer und didaktisch direkter formuliert.
- Variante 2: Ein konkretes Fallbeispiel aus dem Pflegealltag (z.B. mit fiktiver Person / Alltagsszene).
- Variante 3: Alternative Aufgabenmechanik (z.B. als Dilemma, Mythos/Fakt oder Bucket-Sort).
- Jede Option muss ausführliche 'Warum richtig / Warum falsch' Erklärungen enthalten!
- Die Ausgabe MUSS ein JSON-Array mit genau 3 Stationen sein ([Station1, Station2, Station3]), konform zum QuizStation-Schema.`;

  const userContent = `Aktuelle Station (JSON):
${JSON.stringify(station, null, 2)}`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: [{ text: `${promptSystem}\n\n${userContent}` }],
      },
    ],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: "application/json",
    },
  };

  const textOutput = await callGeminiApiWithFallback({
    apiKey,
    model,
    payload,
    contextDesc: "Stations-Varianten",
  });

  const parsed = JSON.parse(textOutput);
  const list = Array.isArray(parsed) ? parsed : parsed.stations || [parsed];
  return list.slice(0, 3).map((st: QuizStation, idx: number) => ({
    ...st,
    id: `variant-${idx + 1}-${Date.now()}`,
    editorialStatus: "draft",
  }));
}


