import { MythFactCards } from "./MythFactCards";
import "./quizFrame.css";
import { stationActionLabel, stationLayouts, continuationLabel } from "../services/stationLayout";
import { stationFeedback } from "../services/stationFeedback";
import createStationAttempt, { type StationAnswer } from "../services/stationAttempt.js";
import { AnswerFeedbackPanel } from "./AnswerFeedbackPanel";
import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  RotateCcw,
  Monitor,
  Smartphone,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Edit3,
  Printer,
  FileSearch,
  Star,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Trophy,
} from "lucide-react";
import {
  QuizGenerationResult,
  QuizStation,
  MatchingPair,
  EditorialStatus,
} from "../types";
import { EditorialStatusDropdown } from "./EditorialStatusDropdown";
import { ThemeSelectorDropdown } from "./ThemeSelectorDropdown";
import { getThemeById, buildThemeCssVariables } from "../services/themeService";
import {
  saveFavoriteStation,
  loadFavoriteStations,
  deleteFavoriteStation,
} from "../services/projectStorage";
import { QuizTheme } from "../types";

interface QuizPreviewProps {
  quiz: QuizGenerationResult;
  onReset: () => void;
  onEditStation?: (stationIdx: number) => void;
  editorialStatus?: EditorialStatus;
  onChangeStatus?: (status: EditorialStatus) => void;
  onOpenSourceInspector?: () => void;
  onOpenFavorites?: () => void;
  onOpenAudit?: () => void;
  currentThemeId?: string;
  onSelectTheme?: (themeId: string, customTheme?: QuizTheme) => void;
  onOpenCreateTheme?: () => void;
  onOpenDuplicateTheme?: (baseTheme: QuizTheme) => void;
  onOpenEditTheme?: (themeToEdit: QuizTheme) => void;
}

export const QuizPreview: React.FC<QuizPreviewProps> = ({
  quiz,
  onReset,
  onEditStation,
  editorialStatus = "draft",
  onChangeStatus,
  onOpenSourceInspector,
  onOpenFavorites,
  onOpenAudit,
  currentThemeId,
  onSelectTheme,
  onOpenCreateTheme,
  onOpenDuplicateTheme,
  onOpenEditTheme,
}) => {
  const activeThemeId = currentThemeId || quiz.themeId || quiz.customTheme?.id || "zqp-petrol";
  const activeTheme = getThemeById(activeThemeId, quiz.customTheme);
  const themeCssVars = buildThemeCssVariables(activeTheme);

  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [currentStationIdx, setCurrentStationIdx] = useState<number>(0);
  const [completed, setCompleted] = useState<boolean>(false);
  const [run, setRun] = useState(0);

  const currentStation: QuizStation | undefined = quiz.stations[currentStationIdx];
  const [favorites, setFavorites] = useState(() => loadFavoriteStations());
  const [savedFavToast, setSavedFavToast] = useState<string>("");

  useEffect(() => {
    setFavorites(loadFavoriteStations());
  }, [quiz]);

  useEffect(() => {
    const handleUpdate = () => {
      setFavorites(loadFavoriteStations());
    };
    window.addEventListener("zqp_favorites_changed", handleUpdate);
    return () => window.removeEventListener("zqp_favorites_changed", handleUpdate);
  }, []);

  const isCurrentStationSaved = Boolean(
    currentStation && favorites.some((f) => f.station.title === currentStation.title)
  );

  const handleToggleSaveFavorite = () => {
    if (!currentStation) return;
    const existing = favorites.find((f) => f.station.title === currentStation.title);
    if (existing) {
      deleteFavoriteStation(existing.id);
      setFavorites(loadFavoriteStations());
      setSavedFavToast("Aus Schatzkiste entfernt");
      setTimeout(() => setSavedFavToast(""), 2500);
    } else {
      saveFavoriteStation(currentStation, quiz.targetAudience || "Allgemein");
      setFavorites(loadFavoriteStations());
      setSavedFavToast("In Schatzkiste gespeichert! ⭐");
      setTimeout(() => setSavedFavToast(""), 2500);
    }
  };

  // UNIVERSAL POINTER DRAG STATE (Robust mouse & touch drag engine)
  interface ActivePointerDrag {
    type: "matching" | "ordering" | "myth_fact" | "bucket_sort" | "fill_in_the_blank";
    id: string;
    label: string;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    isDragging: boolean;
  }
  const [pointerDrag, setPointerDrag] = useState<ActivePointerDrag | null>(null);
  const pointerDragRef = useRef<ActivePointerDrag | null>(null);
  const hoverTargetRef = useRef<{ type: string; id: string } | null>(null);
  const wasDraggingRef = useRef<boolean>(false);

  // 1. MATCHING STATE
  const [selectedThreat, setSelectedThreat] = useState<{ id: string; btnId: string } | null>(null);
  const [selectedSolution, setSelectedSolution] = useState<{ id: string; btnId: string } | null>(null);
  const [shuffledSolutions, setShuffledSolutions] = useState<MatchingPair[]>([]);
  const [draggedThreatId, setDraggedThreatId] = useState<string | null>(null);
  const [dragOverSolId, setDragOverSolId] = useState<string | null>(null);

  // 2. ORDERING STATE
  const [orderedList, setOrderedList] = useState<{ id: string; text: string; correctIndex: number; reason?: string }[]>([]);
  const [dragOverStepIdx, setDragOverStepIdx] = useState<number | null>(null);

  const [draggedMythStatement, setDraggedMythStatement] = useState<boolean>(false);
  const [dragOverMythTarget, setDragOverMythTarget] = useState<"myth" | "fact" | null>(null);

  // 6. BUCKET SORT (DOS & DON'TS) STATE
  const [draggedBucketItemId, setDraggedBucketItemId] = useState<string | null>(null);
  const [dragOverBucket, setDragOverBucket] = useState<"do" | "dont" | null>(null);

  // 8. CHECKLIST STATE
  const [checkedItemIds, setCheckedItemIds] = useState<string[]>([]);

  // 9. FILL IN THE BLANKS STATE
  const [filledBlanks, setFilledBlanks] = useState<Record<string, string>>({});
  const [activeBlankId, setActiveBlankId] = useState<string | null>(null);
  const [draggedWord, setDraggedWord] = useState<string | null>(null);
  const [dragOverBlankId, setDragOverBlankId] = useState<string | null>(null);

  const catalogs = useMemo(() => quiz.stations.map(station => stationFeedback(station, quiz.customLabels)), [quiz.stations, quiz.customLabels]);
  const attempts = useMemo(() => quiz.stations.map((station, i) => createStationAttempt(station, catalogs[i])), [catalogs, run]);
  const attempt = attempts[currentStationIdx];
  const player = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  useEffect(() => {
    const body = player.current?.querySelector("[data-active-screen]");
    const stage = body?.querySelector<HTMLElement>(".zqp-stage");
    if (stage) stage.scrollTop = 0;
    if (!moveFocus.current) return;
    moveFocus.current = false;
    const target = body?.querySelector<HTMLElement>(".zqp-answer-heading") || body?.querySelector<HTMLElement>("h3");
    if (target) {
      target.tabIndex = -1;
      target.focus();
    }
  }, [attempt?.feedback, currentStationIdx, completed, run]);
  const [, refreshAttempt] = React.useReducer((count: number) => count + 1, 0);
  const canAdvance = Boolean(attempt?.feedback || attempt?.complete);
  const stationResults = attempts.map(state => state.complete && state.feedback && state.allCorrect ? "solved" : "unsolved");

  // Reset station state on change
  useEffect(() => {
    setSelectedThreat(null);
    setSelectedSolution(null);
    setDraggedThreatId(null);
    setDragOverSolId(null);
    setDragOverStepIdx(null);

    setDraggedMythStatement(false);
    setDragOverMythTarget(null);

    setDraggedBucketItemId(null);
    setDragOverBucket(null);

    setCheckedItemIds([]);

    setFilledBlanks({});
    setActiveBlankId(null);
    setDraggedWord(null);
    setDragOverBlankId(null);

    // Shuffle solutions for matching station
    if (currentStation?.type === "matching" && currentStation.matchingPairs) {
      const original = [...currentStation.matchingPairs];
      const shuffled = [...original];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      if (shuffled.length > 1 && shuffled.every((p, idx) => p.id === original[idx].id)) {
        [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
      }
      setShuffledSolutions(shuffled);
    }

    // Shuffle steps for ordering station
    if (currentStation?.type === "ordering" && currentStation.orderingSteps) {
      const shuffled = [...currentStation.orderingSteps];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      if (shuffled.length > 1 && shuffled.every((step, i) => !i || shuffled[i - 1].correctIndex <= step.correctIndex)) {
        [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
      }
      setOrderedList(shuffled);
    }

    // Set first blank active if fill_in_the_blank
    if (currentStation?.type === "fill_in_the_blank" && currentStation.fillInBlanks?.length) {
      setActiveBlankId(currentStation.fillInBlanks[0].id);
    }
  }, [currentStationIdx, currentStation, completed, run]);

  const handleReset = () => {
    moveFocus.current = true;
    setRun(value => value + 1);
    setCurrentStationIdx(0);
    setCompleted(false);
    onReset();
  };

  function submit(answer: StationAnswer) {
    if (attempt?.submit(answer)) {
      moveFocus.current = true;
      setSelectedThreat(null);
      setSelectedSolution(null);
      refreshAttempt();
    }
  }

  const handleSelectThreat = (pair: MatchingPair) => {
    if (canAdvance || attempt.matchedIds.includes(pair.id)) return;
    if (selectedSolution) submit({ term: pair.id, solution: selectedSolution.id });
    else setSelectedThreat({ id: pair.id, btnId: `threat-${pair.id}` });
  };
  const handleSelectSolution = (pair: MatchingPair) => {
    if (canAdvance || attempt.matchedIds.includes(pair.id)) return;
    if (selectedThreat) submit({ term: selectedThreat.id, solution: pair.id });
    else setSelectedSolution({ id: pair.id, btnId: `sol-${pair.id}` });
  };
  const checkMatch = (term: string, solution: string) => submit({ term, solution });
  const handleSelectMythFact = (choice: boolean) => submit(choice);
  const handleAssignBucket = (item: string, bucket: "do" | "dont") => submit({ item, bucket });

  // --- 2. ORDERING LOGIC (DRAG-REORDER & ARROWS) ---
  const handleMoveOrderItem = (fromIndex: number, direction: -1 | 1) => {
    if (canAdvance) return;
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= orderedList.length) return;
    const nextList = [...orderedList];
    const [moved] = nextList.splice(fromIndex, 1);
    nextList.splice(toIndex, 0, moved);
    setOrderedList(nextList);
  };

  const handleReorderDrop = (fromIndex: number, toIndex: number) => {
    if (canAdvance || fromIndex === toIndex) return;
    const nextList = [...orderedList];
    const [moved] = nextList.splice(fromIndex, 1);
    nextList.splice(toIndex, 0, moved);
    setOrderedList(nextList);
    setDragOverStepIdx(null);
  };

  const handleToggleChecklist = (id: string) => {
    if (canAdvance) return;
    setCheckedItemIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleAssignWordToBlank = (blankId: string, word: string) => {
    if (canAdvance) return;
    const next = { ...filledBlanks, [blankId]: word };
    setFilledBlanks(next);

    // Auto advance active blank
    const blanks = currentStation?.fillInBlanks || [];
    const nextEmpty = blanks.find((b) => !next[b.id]);
    if (nextEmpty) setActiveBlankId(nextEmpty.id);
    else submit(next);
  };

  const handleNextStation = () => {
    moveFocus.current = true;
    if (attempt?.advance()) {
      refreshAttempt();
      return;
    }
    if (!attempt?.complete) return;
    if (currentStationIdx + 1 < quiz.stations.length) setCurrentStationIdx(i => i + 1);
    else setCompleted(true);
  };

  // --- UNIVERSAL POINTER DRAG ENGINE ---
  const startPointerDrag = (
    e: React.PointerEvent,
    type: ActivePointerDrag["type"],
    id: string,
    label: string
  ) => {
    if (e.button !== 0 || canAdvance || ((e.target as Element).closest("button") && !(e.currentTarget as Element).matches("button"))) return;

    const initialDrag: ActivePointerDrag = {
      type,
      id,
      label,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      isDragging: false,
    };
    pointerDragRef.current = initialDrag;
    hoverTargetRef.current = null;

    const handlePointerMove = (moveEvt: PointerEvent) => {
      if (!pointerDragRef.current) return;
      const dx = moveEvt.clientX - pointerDragRef.current.startX;
      const dy = moveEvt.clientY - pointerDragRef.current.startY;
      const distance = Math.hypot(dx, dy);

      if (!pointerDragRef.current.isDragging && distance > 4) {
        pointerDragRef.current.isDragging = true;
      }

      if (pointerDragRef.current.isDragging) {
        moveEvt.preventDefault();

        pointerDragRef.current.currentX = moveEvt.clientX;
        pointerDragRef.current.currentY = moveEvt.clientY;
        setPointerDrag({ ...pointerDragRef.current });

        const el = document.elementFromPoint(moveEvt.clientX, moveEvt.clientY);

        if (type === "matching") {
          const dropEl = el?.closest("[data-drop-solution-id]") as HTMLElement | null;
          const solId = dropEl?.dataset.dropSolutionId || null;
          setDragOverSolId(solId);
          hoverTargetRef.current = solId ? { type: "matching", id: solId } : null;
        } else if (type === "ordering") {
          const dropEl = el?.closest("[data-drop-step-idx]") as HTMLElement | null;
          const stepIdx = dropEl ? Number(dropEl.dataset.dropStepIdx) : null;
          setDragOverStepIdx(stepIdx);
          hoverTargetRef.current = stepIdx !== null ? { type: "ordering", id: String(stepIdx) } : null;
        } else if (type === "myth_fact") {
          const dropEl = el?.closest("[data-drop-myth-target]") as HTMLElement | null;
          const mythTarget = (dropEl?.dataset.dropMythTarget as "myth" | "fact") || null;
          setDragOverMythTarget(mythTarget);
          hoverTargetRef.current = mythTarget ? { type: "myth_fact", id: mythTarget } : null;
        } else if (type === "bucket_sort") {
          const dropEl = el?.closest("[data-drop-bucket]") as HTMLElement | null;
          const bucket = (dropEl?.dataset.dropBucket as "do" | "dont") || null;
          setDragOverBucket(bucket);
          hoverTargetRef.current = bucket ? { type: "bucket_sort", id: bucket } : null;
        } else if (type === "fill_in_the_blank") {
          const dropEl = el?.closest("[data-drop-blank-id]") as HTMLElement | null;
          const blankId = dropEl?.dataset.dropBlankId || null;
          setDragOverBlankId(blankId);
          hoverTargetRef.current = blankId ? { type: "fill_in_the_blank", id: blankId } : null;
        }
      }
    };

    const handlePointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);

      const drag = pointerDragRef.current;
      if (drag && drag.isDragging) {
        wasDraggingRef.current = true;
        setTimeout(() => {
          wasDraggingRef.current = false;
        }, 150);

        const el = document.elementFromPoint(upEvt.clientX, upEvt.clientY);
        const activeHover = hoverTargetRef.current;

        if (drag.type === "matching") {
          const dropEl = el?.closest("[data-drop-solution-id]") as HTMLElement | null;
          const targetSolId = dropEl?.dataset.dropSolutionId || (activeHover?.type === "matching" ? activeHover.id : undefined);
          if (targetSolId) {
            checkMatch(drag.id, targetSolId);
          }
        } else if (drag.type === "ordering") {
          const dropEl = el?.closest("[data-drop-step-idx]") as HTMLElement | null;
          const targetStepIdx = dropEl?.dataset.dropStepIdx !== undefined
            ? Number(dropEl.dataset.dropStepIdx)
            : (activeHover?.type === "ordering" ? Number(activeHover.id) : undefined);
          if (targetStepIdx !== undefined && !isNaN(targetStepIdx)) {
            handleReorderDrop(Number(drag.id), targetStepIdx);
          }
        } else if (drag.type === "myth_fact") {
          const dropEl = el?.closest("[data-drop-myth-target]") as HTMLElement | null;
          const target = dropEl?.dataset.dropMythTarget || (activeHover?.type === "myth_fact" ? activeHover.id : undefined);
          if (target === "myth") handleSelectMythFact(false);
          else if (target === "fact") handleSelectMythFact(true);
        } else if (drag.type === "bucket_sort") {
          const dropEl = el?.closest("[data-drop-bucket]") as HTMLElement | null;
          const bucket = dropEl?.dataset.dropBucket || (activeHover?.type === "bucket_sort" ? activeHover.id : undefined);
          if (bucket === "do" || bucket === "dont") {
            handleAssignBucket(drag.id, bucket as "do" | "dont");
          }
        } else if (drag.type === "fill_in_the_blank") {
          const dropEl = el?.closest("[data-drop-blank-id]") as HTMLElement | null;
          const blankId = dropEl?.dataset.dropBlankId || (activeHover?.type === "fill_in_the_blank" ? activeHover.id : undefined);
          if (blankId) {
            handleAssignWordToBlank(blankId, drag.id);
          }
        }
      }

      hoverTargetRef.current = null;
      setDragOverSolId(null);
      setDragOverStepIdx(null);
      setDragOverMythTarget(null);
      setDragOverBucket(null);
      setDragOverBlankId(null);
      setDraggedThreatId(null);
      setDraggedBucketItemId(null);
      setDraggedWord(null);
      setDraggedMythStatement(false);

      pointerDragRef.current = null;
      setPointerDrag(null);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
  };

  const pairColorThemes = [
    { border: "border-teal-500", bg: "bg-teal-50", badge: "bg-[#247a6d] text-white", label: "Paar #1" },
    { border: "border-emerald-500", bg: "bg-emerald-50", badge: "bg-emerald-600 text-white", label: "Paar #2" },
    { border: "border-cyan-600", bg: "bg-cyan-50", badge: "bg-cyan-700 text-white", label: "Paar #3" },
    { border: "border-indigo-500", bg: "bg-indigo-50", badge: "bg-indigo-700 text-white", label: "Paar #4" },
    { border: "border-amber-500", bg: "bg-amber-50", badge: "bg-amber-700 text-white", label: "Paar #5" },
  ];

  const getStationIcon = (type?: string) => {
    switch (type) {
      case "matching":
        return "🧩";
      case "ordering":
        return "🔢";
      case "myth_fact":
        return "❌";
      case "bucket_sort":
        return "📥";
      case "comparison":
        return "⚖️";
      case "dilemma":
        return "🎭";
      case "checklist":
        return "📋";
      case "fill_in_the_blank":
        return "✍️";
      case "branching_scenario":
        return "🌿";
      case "single_choice":
      default:
        return "💡";
    }
  };

  const live = { currentStation, currentStationIdx, completed, canAdvance,
    feedback: attempt?.feedback ?? null, mythIndex: attempt?.mythIndex || 0,
    mythFactChoice: attempt?.mythChoice ?? null, orderedList, shuffledSolutions, matchedIds: attempt?.matchedIds || [],
    bucketAssignments: attempt?.buckets || {}, filledBlanks, branchingCurrentNodeId: attempt?.nodeId, depth: attempt?.depth || 1,
    more: Boolean(attempt && !attempt.complete && (attempt.feedback || (currentStation?.type === "myth_fact" && attempt.mythIndex + 1 < (currentStation.mythFactItems?.length || 0)))),
  };

  function renderBody(view: typeof live, sizing = false) {
    const { currentStation, currentStationIdx, completed, canAdvance, feedback, mythIndex, mythFactChoice, orderedList,
      shuffledSolutions, matchedIds, bucketAssignments, filledBlanks, branchingCurrentNodeId, depth, more } = view;
    const getPairTheme = (pairId: string) => {
      const idx = currentStation?.matchingPairs?.findIndex((p) => p.id === pairId) ?? 0;
      return pairColorThemes[Math.max(0, idx) % pairColorThemes.length];
    };
    return (
      <div className={`zqp-screen-body${completed ? " zqp-finished" : feedback ? " zqp-answered" : ""}`} data-active-screen={sizing ? undefined : ""}>
          <div className="zqp-stage flex-1 p-3 sm:p-4 flex flex-col relative"
            role="region" aria-label={completed ? "Quiz-Auswertung" : feedback ? "Rückmeldung zur Antwort" : "Quizfrage"}
            tabIndex={!sizing && (completed || feedback) ? 0 : undefined}>
            {!completed && currentStation && (
              <div className="zqp-task flex flex-col gap-2.5 my-auto">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#1b5c53] leading-snug">
                    {currentStation.promptOrInstruction}
                  </h3>
                </div>

                {feedback && currentStation.type !== "myth_fact" ? <AnswerFeedbackPanel feedback={feedback} /> : <>
                {/* ==============================================================
                    1. MATCHING PUZZLE (DRAG & DROP + CLICK FALLBACK)
                    ============================================================== */}
                {currentStation.type === "matching" && currentStation.matchingPairs && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[#6e6c70] bg-[#f2ede4] px-2.5 py-1 rounded-lg border border-[#e2ddd5]">
                      <span>
                        Kärtchen per Drag & Drop oder Klick verknüpfen:
                      </span>
                      <span className="font-bold text-[#1b5c53] shrink-0 ml-2">
                        {matchedIds.length} von {currentStation.matchingPairs.length} bearbeitet
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Left: Threats */}
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded zqp-papercut-tag bg-[#fef8eb] border border-amber-300/80 text-amber-900 text-[10px] font-bold uppercase tracking-wider mb-0.5">
                          <span>⚠️</span>
                          <span>Gefahrenquelle</span>
                        </div>
                        {currentStation.matchingPairs.map((pair, idx) => {
                          const isMatched = matchedIds.includes(pair.id);
                          const isSelected = !sizing && selectedThreat?.id === pair.id;
                          const theme = getPairTheme(pair.id);

                          return (
                            <button type="button" disabled={isMatched} data-threat-id={pair.id}
                              key={`th-${pair.id}`}
                              style={{ touchAction: "none" }}
                              onPointerDown={(e) => {
                                if (!isMatched && !canAdvance) {
                                  startPointerDrag(e, "matching", pair.id, pair.threatOrTerm);
                                }
                              }}
                              onDragStart={(e) => e.preventDefault()}
                              onClick={() => {
                                if (!wasDraggingRef.current) handleSelectThreat(pair);
                              }}
                              className={`zqp-papercut-card zqp-draggable w-full select-none p-2 text-left transition-all ${
                                isMatched
                                  ? `zqp-papercut-matched ${theme.border} ${theme.bg} cursor-default`
                                  : isSelected
                                  ? "zqp-papercut-selected"
                                  : ""
                              } ${canAdvance ? "locked pointer-events-none" : ""}`}
                            >
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded zqp-papercut-tag bg-[#fef4e8] text-amber-950 border-amber-300/80">
                                  Teil A-{idx + 1}
                                </span>
                                {isMatched ? (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full zqp-papercut-tag ${theme.badge} flex items-center gap-0.5`}>
                                    <span>{theme.label}</span>
                                  </span>
                                ) : isSelected ? (
                                  <span className="text-[9px] font-bold text-[#247a6d]">Wählen ➔</span>
                                ) : (
                                  <span className="text-[9px] text-[#8e8578] font-mono">Ziehen 🖐️</span>
                                )}
                              </div>
                              <p className="text-[11px] sm:text-xs font-semibold text-[#3a352d] leading-tight">
                                {pair.threatOrTerm}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Right: Shuffled Solutions (Drop Targets) */}
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded zqp-papercut-tag bg-[#edf7f4] border border-emerald-300/80 text-emerald-900 text-[10px] font-bold uppercase tracking-wider mb-0.5">
                          <span>🛡️</span>
                          <span>Schutzmaßnahme</span>
                        </div>
                        {shuffledSolutions.map((pair, idx) => {
                          const isMatched = matchedIds.includes(pair.id);
                          const isSelected = !sizing && selectedSolution?.id === pair.id;
                          const isDragTarget = !sizing && dragOverSolId === pair.id;
                          const theme = getPairTheme(pair.id);

                          return (
                            <button type="button" disabled={isMatched}
                              key={`sol-${pair.id}`}
                              data-drop-solution-id={pair.id}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                if (!isMatched && !canAdvance) setDragOverSolId(pair.id);
                              }}
                              onDragLeave={() => setDragOverSolId(null)}
                              onDrop={(e) => {
                                e.preventDefault();
                                setDragOverSolId(null);
                                const threatId = e.dataTransfer.getData("text/plain") || draggedThreatId;
                                if (threatId) checkMatch(threatId, pair.id);
                              }}
                              onClick={() => {
                                if (!wasDraggingRef.current) handleSelectSolution(pair);
                              }}
                              className={`zqp-papercut-card w-full p-2 text-left cursor-pointer transition-all ${
                                isMatched
                                  ? `zqp-papercut-matched ${theme.border} ${theme.bg} cursor-default`
                                  : isSelected
                                  ? "zqp-papercut-selected"
                                  : isDragTarget
                                  ? "border-dashed border-2 border-[#247a6d] bg-[#edf7f4] scale-[1.02] shadow-md"
                                  : ""
                              } ${canAdvance ? "locked pointer-events-none" : ""}`}
                            >
                              <div className="flex items-center justify-between mb-0.5">
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded zqp-papercut-tag bg-[#eef7f4] text-emerald-950 border-emerald-300/80">
                                  Teil B-{idx + 1}
                                </span>
                                {isMatched ? (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full zqp-papercut-tag ${theme.badge} flex items-center gap-0.5`}>
                                    <span>{theme.label}</span>
                                  </span>
                                ) : isSelected ? (
                                  <span className="text-[9px] font-bold text-[#247a6d]">Wählen ➔</span>
                                ) : isDragTarget ? (
                                  <span className="text-[9px] font-bold text-[#247a6d] animate-pulse">Hier einrasten!</span>
                                ) : (
                                  <span className="text-[9px] text-[#8e8578] font-mono">Gegenstück</span>
                                )}
                              </div>
                              <p className="text-[11px] sm:text-xs font-semibold text-[#3a352d] leading-tight">
                                {pair.solutionOrDef}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    2. ORDERING STATION (DRAG-REORDER & ARROWS)
                    ============================================================== */}
                {currentStation.type === "ordering" && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#6e6c70]">
                      Per Anfasser 🖐️ ziehen oder mit den Pfeilen sortieren:
                    </p>
                    <div className="space-y-1.5">
                      {orderedList.map((step, idx) => {
                        const isFirst = idx === 0;
                        const isLast = idx === orderedList.length - 1;
                        const isDragOver = dragOverStepIdx === idx;
                        return (
                          <div
                            key={step.id}
                            data-drop-step-idx={idx}
                            style={{ touchAction: "none" }}
                            onPointerDown={(e) => {
                              if (!canAdvance) {
                                startPointerDrag(e, "ordering", String(idx), step.text);
                              }
                            }}
                            onDragStart={(e) => e.preventDefault()}
                            className={`zqp-papercut-card zqp-draggable select-none p-2 sm:p-2.5 flex items-center justify-between text-xs relative transition-all ${
                              canAdvance
                                ? "border-emerald-500 bg-[#edf7f4] locked cursor-default"
                                : isDragOver
                                ? "border-dashed border-2 border-[#247a6d] bg-[#edf7f4] scale-[1.01]"
                                : ""
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <GripVertical className="w-3.5 h-3.5 text-[#888] shrink-0" />
                              <span className="w-5 h-5 rounded bg-[#247a6d] text-white flex items-center justify-center font-bold text-[10px] zqp-papercut-tag shrink-0 shadow-xs">
                                #{idx + 1}
                              </span>
                              <span className="font-semibold text-[#3a352d] text-xs leading-snug">
                                {step.text}
                              </span>
                            </div>

                            <div className="flex gap-1 shrink-0 ml-2">
                              <button
                                type="button"
                                onClick={() => handleMoveOrderItem(idx, -1)}
                                disabled={isFirst || canAdvance}
                                className="p-1 rounded zqp-papercut-tag bg-[#faf8f5] hover:bg-[#edf5f3] text-[#1b5c53] disabled:opacity-30 transition-colors"
                                title="Nach oben schieben"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveOrderItem(idx, 1)}
                                disabled={isLast || canAdvance}
                                className="p-1 rounded zqp-papercut-tag bg-[#faf8f5] hover:bg-[#edf5f3] text-[#1b5c53] disabled:opacity-30 transition-colors"
                                title="Nach unten schieben"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    3. MYTH VS FACT STATION (SWIPE / BUCKET CHOICE)
                    ============================================================== */}
                {currentStation.type === "myth_fact" && (
                  <MythFactCards station={currentStation} index={mythIndex} choice={mythFactChoice} feedback={feedback}
                    onChoose={choice => { if (!wasDraggingRef.current) handleSelectMythFact(choice); }}
                    onDrag={(e, statement) => startPointerDrag(e, "myth_fact", "statement", statement)}
                    dragging={draggedMythStatement} hover={dragOverMythTarget} />
                )}

                {/* ==============================================================
                    4. BUCKET SORT STATION (DOS & DON'TS)
                    ============================================================== */}
                {currentStation.type === "bucket_sort" && currentStation.bucketSortItems && (
                  <div className="space-y-2">
                    {/* Two Trays */}
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        data-drop-bucket="do"
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDragOverBucket("do");
                        }}
                        onDragLeave={() => setDragOverBucket(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverBucket(null);
                          const id = e.dataTransfer.getData("text/plain") || draggedBucketItemId;
                          if (id) handleAssignBucket(id, "do");
                        }}
                        className={`rounded-lg p-2 border transition-all ${
                          dragOverBucket === "do"
                            ? "border-dashed border-2 border-emerald-500 bg-emerald-50 scale-[1.02] shadow-md"
                            : "bg-[#edf7f4] border-emerald-300"
                        }`}
                      >
                        <span className="text-[10px] font-bold text-emerald-900 uppercase block mb-1">
                          {currentStation.bucketDoHeader || quiz.customLabels?.bucketDoHeader || "🟢 Empfohlen (Do)"}
                        </span>
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          {Object.values(bucketAssignments).filter((b) => b === "do").length} zugeordnet
                        </div>
                      </div>

                      <div
                        data-drop-bucket="dont"
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          setDragOverBucket("dont");
                        }}
                        onDragLeave={() => setDragOverBucket(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverBucket(null);
                          const id = e.dataTransfer.getData("text/plain") || draggedBucketItemId;
                          if (id) handleAssignBucket(id, "dont");
                        }}
                        className={`rounded-lg p-2 border transition-all ${
                          dragOverBucket === "dont"
                            ? "border-dashed border-2 border-rose-500 bg-rose-50 scale-[1.02] shadow-md"
                            : "bg-[#fdf2f2] border-rose-300"
                        }`}
                      >
                        <span className="text-[10px] font-bold text-rose-900 uppercase block mb-1">
                          {currentStation.bucketDontHeader || quiz.customLabels?.bucketDontHeader || "🔴 Vermeiden (Don't)"}
                        </span>
                        <div className="text-[10px] text-rose-700 font-semibold">
                          {Object.values(bucketAssignments).filter((b) => b === "dont").length} zugeordnet
                        </div>
                      </div>
                    </div>

                    {/* Items to sort */}
                    <div className="space-y-1.5 pt-1">
                      {currentStation.bucketSortItems.map((item) => {
                        const assigned = bucketAssignments[item.id];
                        const doLabel = currentStation.bucketDoLabel || quiz.customLabels?.bucketDoLabel || "Do ✓";
                        const dontLabel = currentStation.bucketDontLabel || quiz.customLabels?.bucketDontLabel || "Don't ✕";
                        return (
                          <div
                            key={item.id}
                            style={{ touchAction: "none" }}
                            onPointerDown={(e) => {
                              if (!canAdvance && !assigned) {
                                startPointerDrag(e, "bucket_sort", item.id, item.text);
                              }
                            }}
                            onDragStart={(e) => e.preventDefault()}
                            className={`zqp-papercut-card zqp-draggable select-none p-2 flex items-center justify-between text-xs transition-all ${
                              assigned === "do"
                                ? "border-emerald-400 bg-emerald-50/50"
                                : assigned === "dont"
                                ? "border-rose-400 bg-rose-50/50"
                                : ""
                            }`}
                          >
                            <span className="font-semibold text-[#3a352d] leading-tight pr-2">
                              {item.text}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={canAdvance || Boolean(assigned)}
                                onClick={() => handleAssignBucket(item.id, "do")}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                                  assigned === "do"
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : "bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                                }`}
                              >
                                {doLabel}
                              </button>
                              <button
                                type="button"
                                disabled={canAdvance || Boolean(assigned)}
                                onClick={() => handleAssignBucket(item.id, "dont")}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                                  assigned === "dont"
                                    ? "bg-rose-600 text-white shadow-xs"
                                    : "bg-white border border-rose-300 text-rose-800 hover:bg-rose-50"
                                }`}
                              >
                                {dontLabel}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    5. COMPARISON STATION (A/B SCENARIOS)
                    ============================================================== */}
                {currentStation.type === "comparison" && currentStation.comparisonScenarios && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#6e6c70]">
                      Klicken Sie auf das Szenario, das die ZQP-Präventionskriterien erfüllt:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {currentStation.comparisonScenarios.map((scen, index) => (
                          <button type="button"
                            key={scen.id}
                            onClick={() => submit(index)}
                            className={`zqp-papercut-card cursor-pointer text-left p-2.5 sm:p-3 flex flex-col justify-between ${canAdvance ? "locked pointer-events-none" : ""}`}
                          >
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-xs text-[#1b5c53]">
                                  {scen.title}
                                </span>
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded zqp-papercut-tag bg-[#faf8f5] text-[#554a3e] border-[#e2ddd5]">
                                  {scen.badge}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#3a352d] leading-snug">
                                {scen.description}
                              </p>
                            </div>
                            <div className="mt-2 pt-1 border-t border-[#ede8df] text-[10px] font-semibold text-[#1b5c53] flex justify-between items-center">
                              <span>Wählen</span>
                              <span className="w-3.5 h-3.5 rounded-full border-2 border-[#247a6d] flex items-center justify-center font-bold text-[9px]">

                              </span>
                            </div>
                          </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    6. DILEMMA STATION
                    ============================================================== */}
                {currentStation.type === "dilemma" && currentStation.dilemmaReactions && (
                  <div className="space-y-2">
                    <p className="text-[11px] text-[#6e6c70]">
                      Wählen Sie die pädagogisch und pflegerisch optimalste Reaktion:
                    </p>
                    <div className="space-y-1.5">
                      {currentStation.dilemmaReactions.map((reaction) => (
                          <button type="button"
                            key={reaction.id}
                            onClick={() => submit(reaction.id)}
                            className={`zqp-papercut-card p-2 sm:p-2.5 text-left w-full cursor-pointer flex items-start gap-2.5 transition-all ${canAdvance ? "locked pointer-events-none" : ""}`}
                          >
                            <span className="w-5 h-5 rounded-full border-2 border-[#247a6d] flex items-center justify-center font-bold text-[10px] text-[#1b5c53] shrink-0 mt-0.5">

                            </span>
                            <span className="text-xs font-semibold text-[#3a352d] leading-snug">
                              {reaction.text}
                            </span>
                          </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    7. CHECKLIST STATION
                    ============================================================== */}
                {currentStation.type === "checklist" && currentStation.checklistItems && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-[#6e6c70] bg-[#f2ede4] px-2.5 py-1 rounded-lg border border-[#e2ddd5]">
                      <span>Wählen Sie alle zutreffenden Antworten.</span>
                      <span className="font-bold text-[#1b5c53]">
                        {sizing ? 0 : checkedItemIds.length} gewählt
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {currentStation.checklistItems.map((item) => {
                        const isChecked = !sizing && checkedItemIds.includes(item.id);
                        return (
                          <label key={item.id}
                            className={`zqp-papercut-card p-2 flex items-center gap-2.5 cursor-pointer transition-all ${
                              isChecked ? "zqp-papercut-selected" : ""
                            } ${canAdvance ? "locked pointer-events-none" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleChecklist(item.id)}
                              disabled={canAdvance}
                              className="w-4 h-4 text-[#247a6d] rounded focus:ring-[#247a6d]"
                            />
                            <span className="text-xs font-semibold text-[#3a352d] leading-snug">
                              {item.text}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    8. FILL IN THE BLANKS STATION
                    ============================================================== */}
                {currentStation.type === "fill_in_the_blank" && currentStation.fillInBlanks && (
                  <div className="space-y-3">
                    {/* Sentence with Blank slots */}
                    <div className="zqp-papercut-card p-3 sm:p-3.5 bg-white text-xs sm:text-sm font-semibold text-[#3a352d] leading-relaxed">
                      {(() => {
                        const parts = (currentStation.fillInSentence || "").split(/(\[BLANK_\d+\])/g);
                        return parts.map((part, pIdx) => {
                          const match = part.match(/\[(BLANK_\d+)\]/);
                          if (match) {
                            const blankId = match[1];
                            const currentWord = filledBlanks[blankId];
                            const isActive = activeBlankId === blankId;
                            const isOver = dragOverBlankId === blankId;
                            return (
                              <button
                                key={pIdx}
                                type="button"
                                data-drop-blank-id={blankId}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.dataTransfer.dropEffect = "move";
                                  setDragOverBlankId(blankId);
                                }}
                                onDragLeave={() => setDragOverBlankId(null)}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  setDragOverBlankId(null);
                                  const word = e.dataTransfer.getData("text/plain") || draggedWord;
                                  if (word) handleAssignWordToBlank(blankId, word);
                                }}
                                onClick={() => {
                                  if (!wasDraggingRef.current) setActiveBlankId(blankId);
                                }}
                                className={`inline-flex items-center px-2 py-0.5 mx-1 rounded border font-bold transition-all ${
                                  currentWord
                                    ? "bg-[#edf7f4] border-[#247a6d] text-[#1b5c53]"
                                    : isActive || isOver
                                    ? "bg-amber-50 border-dashed border-2 border-amber-600 text-amber-900 animate-pulse"
                                    : "bg-gray-100 border-gray-300 text-gray-500"
                                }`}
                              >
                                {currentWord || "___"}
                              </button>
                            );
                          }
                          return <span key={pIdx}>{part}</span>;
                        });
                      })()}
                    </div>

                    {/* Word Pills to Drag or Tap */}
                    <div>
                      <span className="text-[10px] text-[#6e6c70] block mb-1">
                        Wortbausteine (🖐️ Ziehen oder Antippen):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.from(
                          new Set(currentStation.fillInBlanks.flatMap((b) => b.options))
                        ).map((word, wIdx) => {
                          const isUsed = Object.values(filledBlanks).includes(word);
                          return (
                            <button
                              key={wIdx}
                              style={{ touchAction: "none" }}
                              onPointerDown={(e) => {
                                if (!canAdvance) {
                                  startPointerDrag(e, "fill_in_the_blank", word, word);
                                }
                              }}
                              onDragStart={(e) => e.preventDefault()}
                              onClick={() => {
                                if (!wasDraggingRef.current && activeBlankId) {
                                  handleAssignWordToBlank(activeBlankId, word);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg zqp-papercut-card zqp-draggable select-none text-xs font-bold transition-all ${
                                isUsed
                                  ? "bg-[#edf7f4] border-[#bbd1cd] text-[#1b5c53]"
                                  : "text-[#1b5c53] hover:border-[#247a6d]"
                              }`}
                            >
                              {word}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    9. SINGLE CHOICE STATION
                    ============================================================== */}
                {currentStation.type === "single_choice" && currentStation.options && (
                  <div className="space-y-2">
                    <div className="space-y-1.5">
                      {currentStation.options.map((opt, idx) => (
                          <label
                            key={idx}
                            className={`zqp-papercut-card flex items-start gap-2.5 p-2 sm:p-2.5 cursor-pointer  ${canAdvance ? "locked pointer-events-none" : ""}`}
                          >
                            <input
                              type="radio"
                              name={sizing ? undefined : "sc-option"}
                              disabled={canAdvance}
                              checked={false}
                              onChange={() => submit(idx)}
                              className="mt-0.5 text-[#247a6d] focus:ring-[#247a6d]"
                            />
                            <span className="text-xs font-medium text-[#3a352d] leading-snug">
                              {opt.text}
                            </span>
                          </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* ==============================================================
                    10. BRANCHING SCENARIO STATION
                    ============================================================== */}
                {currentStation.type === "branching_scenario" && currentStation.branchingScenario && (
                  <div className="space-y-3">
                    {(() => {
                      const scenario = currentStation.branchingScenario;
                      const nodes = scenario.nodes || {};
                      const currentNode = nodes[branchingCurrentNodeId || ""] || nodes[scenario.rootNodeId] || Object.values(nodes)[0];

                      if (!currentNode) return <p>Für diese Station sind keine Entscheidungen hinterlegt.</p>;
                      return (
                        <div className="space-y-2">
                          <p className="text-[11px] font-bold text-[#1b5c53]">Schritt {depth} · {currentNode.sceneTitle}</p>
                          <div className="zqp-papercut-card p-3 text-xs">{currentNode.situationDescription}</div>
                          {currentNode.choices.map((choice, i) => (
                            <button key={choice.id} type="button" onClick={() => submit(choice.id)}
                              className="zqp-papercut-card w-full text-left p-2.5 sm:p-3 flex items-start gap-2.5 text-xs font-semibold">
                              <span className="font-bold text-[#1b5c53]">{String.fromCharCode(65 + i)}</span>{choice.text}
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
                </>}
              </div>
            )}

            {/* Completed Score & Evaluation View */}
            {completed && (
              <div className="zqp-result-view grow flex flex-col items-center text-center p-2 sm:p-3">
                {(() => {
                  const solvedCount = stationResults.filter((v) => v === "solved").length;
                  const totalCount = quiz.stations.length;
                  const percentage = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

                  const resCfg = quiz.resultScreen || {};

                  let headline = resCfg.title || "Praxistest abgeschlossen";
                  let subtext = resCfg.subtitle || `Sie haben ${solvedCount} von ${totalCount} Stationen erfolgreich gelöst (${percentage}%).`;




                  if (solvedCount === totalCount) {
                    headline = resCfg.perfectScoreTitle || "Hervorragend! Alle Aufgaben gelöst";
                    subtext = resCfg.perfectScoreText
                      ? resCfg.perfectScoreText.replace(/{total}/g, String(totalCount)).replace(/{solved}/g, String(solvedCount)).replace(/{percent}/g, String(percentage))
                      : `Perfektes Ergebnis: Alle ${totalCount} Stationen eigenständig gemeistert (100%).`;



                  } else if (solvedCount >= Math.ceil(totalCount * 0.6)) {
                    headline = resCfg.goodScoreTitle || "Gutes Ergebnis im Praxistest";
                    subtext = resCfg.goodScoreText
                      ? resCfg.goodScoreText.replace(/{total}/g, String(totalCount)).replace(/{solved}/g, String(solvedCount)).replace(/{percent}/g, String(percentage))
                      : `Solide Leistung: ${solvedCount} von ${totalCount} Stationen eigenständig gelöst (${percentage}%).`;



                  } else if (solvedCount > 0) {
                    headline = resCfg.lowScoreTitle || "Praxistest abgeschlossen";
                    subtext = resCfg.lowScoreText
                      ? resCfg.lowScoreText.replace(/{total}/g, String(totalCount)).replace(/{solved}/g, String(solvedCount)).replace(/{percent}/g, String(percentage))
                      : `${solvedCount} von ${totalCount} Stationen gelöst (${percentage}%). Nutzen Sie die ZQP-Erklärungen zur Vertiefung.`;



                  } else {
                    headline = resCfg.zeroScoreTitle || "Praxistest durchlaufen";
                    subtext = resCfg.zeroScoreText
                      ? resCfg.zeroScoreText.replace(/{total}/g, String(totalCount)).replace(/{solved}/g, String(solvedCount)).replace(/{percent}/g, String(percentage))
                      : `Keine Station eigenständig gelöst. Wiederholen Sie das Training, um das Wissen zu festigen.`;



                  }

                  if (!subtext.includes(`${solvedCount} von ${totalCount}`) && !subtext.includes(`${percentage}%`)) {
                    subtext = `${solvedCount} von ${totalCount} Stationen richtig (${percentage}%). ${subtext}`;
                  }

                  return (
                    <div className="w-full max-w-lg flex-1 flex flex-col items-center">
                      <h3 className="text-sm sm:text-base font-bold text-[#1b5c53] mb-0.5 leading-tight">
                        {headline}
                      </h3>
                      <p className="text-[11px] text-[#6e6c70] mb-2 leading-tight px-2">
                        {subtext}
                      </p>

                      {/* Optional Subtitle / Advice */}
                      {resCfg.subtitle && resCfg.subtitle !== subtext && (
                        <div className="text-[10px] text-[#1b5c53] bg-[#edf7f4] border border-[#bbd1cd] px-3 py-1.5 rounded-lg mb-2 text-center w-full">
                          {resCfg.subtitle}
                        </div>
                      )}

                      {/* Score & Evaluation Box (Vertical Stack for clear readability) */}
                      <div className="bg-[#f3f8f7] border border-[#bbd1cd] p-2.5 sm:p-3 rounded-xl text-left text-xs text-[#444] w-full flex-1 shadow-xs">
                        <div className="flex flex-col gap-1.5" role="list" aria-label={resCfg.scoreLabel || "Ergebnis"}>
                          {quiz.stations.map((st, sIdx) => {
                            const isSolved = stationResults[sIdx] === "solved";
                            return (
                              <div
                                key={st.id || sIdx}
                                role="listitem"
                                className={`flex items-center gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-white/95 border shadow-2xs ${isSolved ? "border-emerald-600" : "border-rose-600"}`}
                              >
                                <span className="font-bold text-[#1b5c53] shrink-0">{sIdx + 1}</span>
                                <span className={`shrink-0 p-0.5 rounded bg-[#edf7f4] ${isSolved ? "text-emerald-700" : "text-rose-700"}`} role="img" aria-label={isSolved ? "Richtig" : "Nicht richtig"}>{isSolved ? "✓" : "✕"}</span>
                                <span className="min-w-0 font-medium text-[#2d2a26]">{st.title.replace(/^Station \d+:\s*/, "")}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>


                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          {/* 4. FIXED ACTION FOOTER */}
          <footer className="bg-white border-t border-[#bbd1cd] px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-2 shrink-0">
            {completed ? (
              <div className="flex flex-wrap items-center justify-end gap-2 w-full">
                  {quiz.enablePrintSummary && (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#bbd1cd] text-[#1b5c53] hover:bg-[#f3f8f7] shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Ergebnis drucken oder als PDF sichern"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#247a6d]" />
                      <span>{quiz.resultScreen?.printButtonText || "Ergebnis als PDF drucken"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReset}
                    style={{ backgroundColor: activeTheme.colors.primary }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg text-white shadow-sm flex items-center gap-1 transition-colors hover:brightness-110"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{quiz.resultScreen?.restartButtonText || quiz.customLabels?.restartQuizLabel || "Wiederholen"}</span>
                  </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-end gap-2 ml-auto">
                  {!canAdvance && currentStation?.type === "ordering" ? (
                    <button type="button" className="zqp-primary-action" onClick={() => submit(orderedList.map(step => step.id))}>Reihenfolge prüfen</button>
                  ) : !canAdvance && currentStation?.type === "checklist" ? (
                    <button type="button" className="zqp-primary-action"
                      disabled={!checkedItemIds.length && currentStation.checklistItems?.some(item => item.isCorrect)}
                      onClick={() => submit(checkedItemIds)}>Auswahl prüfen</button>
                  ) : (
                    <button type="button" className="zqp-primary-action" disabled={!canAdvance} onClick={handleNextStation}>
                      <span>{more && currentStation ? continuationLabel(currentStation.type) : stationActionLabel(quiz, currentStationIdx)}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            )}
          </footer>
      </div>
    );
  }

  const measurements = useMemo(() => quiz.stations.map((station, index) =>
    stationLayouts(station).map((layout, i) => {
      const mythIndex = layout.mythIndex ?? 0;
      return <React.Fragment key={i}>{renderBody({
        currentStation: station, currentStationIdx: index, completed: false, canAdvance: !Object.keys(catalogs[index]).length,
        feedback: null, mythIndex, mythFactChoice: null,
        orderedList: station.orderingSteps || [], shuffledSolutions: station.matchingPairs || [],
        matchedIds: [], filledBlanks: {}, bucketAssignments: {},
        branchingCurrentNodeId: layout.nodeId || station.branchingScenario?.rootNodeId, depth: layout.depth ?? 1,
        more: station.type === "myth_fact" && mythIndex + 1 < (station.mythFactItems?.length ?? 0),
      }, true)}</React.Fragment>;
    })), [quiz, catalogs, activeThemeId]);

  return (
    <div className="flex flex-col min-h-full">
      {/* 1. EDITORIAL & PREVIEW TOOLBAR (Top Bar) */}
      <div className="flex flex-col gap-2 pb-2.5 mb-2.5 border-b border-[#bbd1cd] shrink-0">
        {/* Row 1: Status & Redaktions-Tools (Links) + Aktionen (Rechts) */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {/* Custom Editorial Status Dropdown */}
            {onChangeStatus && (
              <EditorialStatusDropdown
                status={editorialStatus || "draft"}
                onChange={onChangeStatus}
              />
            )}

            {/* Theme Selector Dropdown */}
            {onSelectTheme && (
              <ThemeSelectorDropdown
                currentThemeId={activeThemeId}
                customTheme={quiz.customTheme}
                onSelectTheme={onSelectTheme}
                onOpenCreateModal={onOpenCreateTheme || (() => {})}
                onOpenDuplicateModal={onOpenDuplicateTheme || (() => {})}
                onOpenEditModal={onOpenEditTheme || (() => {})}
              />
            )}

            {/* Segmented Editorial Tools Group */}
            <div className="inline-flex items-center rounded-lg border border-[#bbd1cd] bg-white divide-x divide-[#bbd1cd] shadow-2xs overflow-hidden h-7 text-xs font-semibold text-[#1b5c53]">
              {onOpenSourceInspector && (
                <button
                  type="button"
                  onClick={onOpenSourceInspector}
                  className="px-2.5 h-full hover:bg-[#f3f8f7] flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Quelltext-Abgleich & Zitat-Finder (Anti-Halluzination)"
                >
                  <FileSearch className="w-3.5 h-3.5 text-[#247a6d]" />
                  <span>Quellen</span>
                </button>
              )}

              {onOpenFavorites && (
                <button
                  type="button"
                  onClick={onOpenFavorites}
                  className="px-2.5 h-full hover:bg-[#f3f8f7] flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Stations-Schatzkiste (Favoriten & Vorlagen)"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  <span>Schatzkiste</span>
                </button>
              )}

              {onOpenAudit && (
                <button
                  type="button"
                  onClick={onOpenAudit}
                  className="px-2.5 h-full hover:bg-[#f3f8f7] flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Qualitäts- & Barrierefreiheitsprüfung (WCAG 2.1 AA)"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#247a6d]" />
                  <span>Audit</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Station in Schatzkiste & Station bearbeiten & Viewport / Reset */}
          <div className="flex items-center gap-1.5">
            {!completed && currentStation && (
              <button
                type="button"
                onClick={handleToggleSaveFavorite}
                className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold rounded-lg border shadow-2xs transition-all cursor-pointer ${
                  isCurrentStationSaved
                    ? "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
                    : "bg-white text-[#1b5c53] border-[#bbd1cd] hover:border-amber-400 hover:bg-amber-50/50"
                }`}
                title={
                  isCurrentStationSaved
                    ? "In der Schatzkiste gespeichert (Klicken zum Entfernen)"
                    : "Diese Station als Vorlage in der Schatzkiste speichern"
                }
              >
                <Star
                  className={`w-3.5 h-3.5 transition-colors ${
                    isCurrentStationSaved
                      ? "text-amber-500 fill-amber-400"
                      : "text-amber-500 hover:fill-amber-300"
                  }`}
                />
                <span className="hidden sm:inline">
                  {savedFavToast || (isCurrentStationSaved ? "In Schatzkiste" : "In Schatzkiste")}
                </span>
              </button>
            )}

            {onEditStation && (
              <button
                type="button"
                onClick={() => onEditStation(completed ? -1 : currentStationIdx)}
                className="flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-[#1b5c53] bg-white hover:bg-[#e3eeec] rounded-lg border border-[#bbd1cd] hover:border-[#247a6d] shadow-2xs transition-colors cursor-pointer"
                title={completed ? "Ergebnis-Station und Abschluss-Texte bearbeiten" : "Diese Station direkt im WYSIWYG-Editor anpassen"}
              >
                <Edit3 className="w-3.5 h-3.5 text-[#247a6d]" />
                <span className="hidden sm:inline">
                  {completed ? "Ergebnis-Station bearbeiten" : "Station bearbeiten"}
                </span>
              </button>
            )}

            <div className="flex bg-[#e3eeec] p-0.5 rounded-lg border border-[#bbd1cd] h-7 items-center">
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                  viewport === "desktop" ? "bg-white text-[#1b5c53] shadow-xs" : "text-[#6e6c70]"
                }`}
                title="Desktop-Ansicht"
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                className={`p-1 rounded text-xs transition-colors cursor-pointer ${
                  viewport === "mobile" ? "bg-white text-[#1b5c53] shadow-xs" : "text-[#6e6c70]"
                }`}
                title="Smartphone-Ansicht"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="p-1 h-7 w-7 flex items-center justify-center rounded-lg bg-white hover:bg-[#e3eeec] border border-[#bbd1cd] text-[#6e6c70] hover:text-[#1b5c53] shadow-2xs transition-colors cursor-pointer"
              title="Vorschau komplett auf Anfang zurücksetzen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Freie Redaktions-Navigation zwischen Stationen */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#bbd1cd]/50 flex-wrap">
          {/* Klickbare Stationen-Leiste */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[11px] font-bold text-[#6e6c70] mr-1 hidden sm:inline">
              Station wählen:
            </span>

            {/* Prev Button */}
            <button
              type="button"
              onClick={() => {
                if (completed) {
                  setCompleted(false);
                  setCurrentStationIdx(quiz.stations.length - 1);
                } else if (currentStationIdx > 0) {
                  setCurrentStationIdx((prev) => prev - 1);
                }
              }}
              disabled={!completed && currentStationIdx === 0}
              className="h-6 w-6 rounded flex items-center justify-center border border-[#bbd1cd] bg-white text-[#1b5c53] hover:bg-[#e3eeec] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Vorherige Station"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* Clickable Station Pills with Format Icons */}
            {quiz.stations.map((st, idx) => {
              const isActive = !completed && currentStationIdx === idx;
              const isSolved = stationResults[idx] === "solved";
              const isFav = favorites.some((f) => f.station.title === st.title);
              return (
                <button
                  key={st.id || idx}
                  type="button"
                  onClick={() => {
                    setCompleted(false);
                    setCurrentStationIdx(idx);
                  }}
                  className={`h-6.5 px-2 rounded-md text-xs font-bold transition-all cursor-pointer border flex items-center justify-center gap-1 ${
                    isActive
                      ? "bg-[#247a6d] text-white border-[#1b5c53] shadow-2xs"
                      : "bg-white hover:bg-[#e3eeec] text-[#1b5c53] border-[#bbd1cd]"
                  }`}
                  title={`Zu Station ${idx + 1} springen: „${st.title}“ (${st.type})${
                    isFav ? " (⭐ In Schatzkiste)" : ""
                  }`}
                >
                  <span>{idx + 1}</span>
                  <span className="text-[10px] leading-none opacity-85">{getStationIcon(st.type)}</span>
                  {isFav && (
                    <Star
                      className={`w-2.5 h-2.5 -mr-0.5 ${
                        isActive ? "text-amber-300 fill-amber-300" : "text-amber-500 fill-amber-400"
                      }`}
                    />
                  )}
                  {isSolved && !isActive && !isFav && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  )}
                </button>
              );
            })}

            {/* Next Button */}
            <button
              type="button"
              onClick={() => {
                if (currentStationIdx < quiz.stations.length - 1) {
                  setCurrentStationIdx((prev) => prev + 1);
                } else {
                  setCompleted(true);
                }
              }}
              disabled={completed}
              className="h-6 w-6 rounded flex items-center justify-center border border-[#bbd1cd] bg-white text-[#1b5c53] hover:bg-[#e3eeec] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              title="Nächste Station"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            {/* Auswertung Jump Button */}
            <button
              type="button"
              onClick={() => setCompleted(true)}
              className={`h-6 px-2 rounded text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1 ${
                completed
                  ? "bg-[#247a6d] text-white border-[#1b5c53] shadow-2xs"
                  : "bg-white hover:bg-[#e3eeec] text-[#1b5c53] border-[#bbd1cd]"
              }`}
              title="Direkt zur Abschluss-Auswertung springen"
            >
              <Trophy className="w-3 h-3" />
              <span>Ergebnis</span>
            </button>
          </div>

          {/* Current Station Type & Quote indicator */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#e3eeec] text-[#1b5c53] font-semibold border border-[#bbd1cd] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#247a6d]"></span>
              <span>
                {completed
                  ? "Praxistest-Auswertung"
                  : currentStation?.type === "matching"
                  ? "🧩 Zuordnungs-Puzzle"
                  : currentStation?.type === "ordering"
                  ? "🔢 Ablauf-Reihenfolge"
                  : currentStation?.type === "myth_fact"
                  ? "❌/💡 Mythos vs. Fakt"
                  : currentStation?.type === "bucket_sort"
                  ? "📥 Dos & Don'ts"
                  : currentStation?.type === "comparison"
                  ? "⚖️ Situationsvergleich"
                  : currentStation?.type === "dilemma"
                  ? "🎭 Praxis-Dilemma"
                  : currentStation?.type === "checklist"
                  ? "📋 Checkliste"
                  : currentStation?.type === "fill_in_the_blank"
                  ? "✍️ Wort-Lückentext"
                  : currentStation?.type === "branching_scenario"
                  ? "🌿 Verzweigtes Fallbeispiel"
                  : "💡 Wissenscheck"}
              </span>
            </span>

            {currentStation?.sourceQuote && !completed && (
              <span
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
                title={`Quelltext-Zitat: "${currentStation.sourceQuote}"`}
              >
                📖 Belegt
              </span>
            )}
          </div>
        </div>
      </div>

      {/* The question views set the frame height at the current preview width. */}
      <div className="flex justify-center items-start my-auto py-1 px-1 shrink-0">
        <div
          ref={player}
          id="zqp-game-root"
          style={{
            ...(themeCssVars as React.CSSProperties),
            backgroundColor: activeTheme.colors.bgRoot,
            borderColor: activeTheme.colors.border,
          }}
          className={`zqp-quiz w-full border rounded-2xl shadow-md overflow-hidden relative flex flex-col ${viewport === "mobile" ? "max-w-[390px]" : "max-w-2xl"}`}
        >
          {/* 1. FIXED HEADER (shrink-0) */}
          <header
            style={{
              background: `linear-gradient(to right, ${activeTheme.colors.primary}, ${activeTheme.colors.primaryDark})`,
              color: activeTheme.colors.headerText,
            }}
            className="text-white px-4 py-3 sm:px-5 sm:py-3.5 shadow-sm shrink-0"
          >
            <h2 className="text-base sm:text-lg font-bold leading-tight text-white">
              {quiz.title}
            </h2>

            {/* Stepper Progress Bar */}
            <div
              className="w-full h-1.5 rounded-full mt-2.5 overflow-hidden shadow-inner"
              style={{ backgroundColor: `${activeTheme.colors.primaryDark}80` }}
            >
              <div
                className="h-full transition-all duration-500 rounded-full"
                style={{
                  backgroundColor: activeTheme.colors.accent,
                  width: `${
                    completed
                      ? 100
                      : ((currentStationIdx + 1) / quiz.stations.length) * 100
                  }%`,
                }}
              />
            </div>
          </header>

          <div className="zqp-screen-stack">
            <div className="zqp-measurements" inert aria-hidden="true">{measurements}</div>
            {renderBody(live)}
          </div>
        </div>
      </div>

      {/* Floating Ghost Element during Pointer Drag */}
      {pointerDrag?.isDragging && (
        <div
          className="fixed pointer-events-none z-[99999] shadow-2xl rounded-xl border-2 border-[#247a6d] bg-white/95 px-3 py-2 text-xs font-bold text-[#1b5c53] flex items-center gap-2 transform -translate-x-1/2 -translate-y-1/2 rotate-2 scale-105 transition-none select-none"
          style={{
            left: `${pointerDrag.currentX}px`,
            top: `${pointerDrag.currentY}px`,
          }}
        >
          <span className="text-sm">🖐️</span>
          <span className="truncate max-w-[220px]">{pointerDrag.label}</span>
        </div>
      )}
    </div>
  );
};
