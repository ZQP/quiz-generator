import type { BranchingChoice, QuizStation } from "../types";

export interface FeedbackState {
  type: "correct" | "incorrect" | "revealed";
  title: string;
  selectionExplanation: string;
  zqpBackground: string;
}

export function previewFeedback(station: QuizStation, type: FeedbackState["type"], index = 0, matched = 0, choice?: BranchingChoice): FeedbackState {
  if (type === "revealed") return {
    type: "revealed",
    title: "Lösung aufgedeckt",
    selectionExplanation: station.solutionExplanation || "Hier sehen Sie die vollständige, empfohlene Lösung für diese Station.",
    zqpBackground: station.zqpRationale || "Fachlich fundiert nach den Empfehlungen der Stiftung ZQP.",
  };
  switch (station.type) {
    case "matching": {
      const pair = station.matchingPairs![index];
      const totalPairs = station.matchingPairs!.length;
      const allSolved = matched === totalPairs;
      return type === "correct" ? {
        type: "correct",
        title: allSolved ? "Großartig! Alle Puzzleteile perfekt verzahnt" : `Puzzleteil eingerastet! (${matched} von ${totalPairs})`,
        selectionExplanation: pair.explanation || "Diese beiden Puzzleteile greifen inhaltlich exakt ineinander.",
        zqpBackground: allSolved
          ? (station.zqpRationale || "Alle Schutzmaßnahmen neutralisieren die jeweiligen Gefahrenquellen nachhaltig.")
          : `Noch ${totalPairs - matched} Puzzleteil(e) offen. Verzahnung fortsetzen.`,
      } : {
        type: "incorrect",
        title: "Puzzleteile passen nicht zusammen",
        selectionExplanation: "Diese Schutzmaßnahme greift bei der gewählten Gefahrenquelle nicht. Prüfen Sie die Anforderungen erneut.",
        zqpBackground: "Typische Gefahrenquellen erfordern spezifische, gezielte Absicherungen nach ZQP-Standard.",
      };
    }
    case "ordering": {
      return type === "correct" ? {
        type: "correct",
        title: "Hervorragend! Perfekte Schrittfolge",
        selectionExplanation: "Alle Schritte wurden in der richtigen Reihenfolge angeordnet.",
        zqpBackground: station.zqpRationale || "Eine methodisch korrekte Abfolge verhindert Komplikationen.",
      } : {
        type: "incorrect",
        title: "Die Kette ist noch nicht optimal",
        selectionExplanation: "Ein Schritt wurde zu früh oder zu spät angesetzt. Überlegen Sie, welcher vorbereitende Schritt zuerst Stabilität verleiht.",
        zqpBackground: "Erst Standfläche sichern, dann Schwerpunkt verlagern, dann aufrichten.",
      };
    }
    case "comparison": {
      const scenario = station.comparisonScenarios![index];
      return type === "correct" ? {
        type: "correct",
        title: "Hervorragend gewählt! Sturzsicheres Wohnen",
        selectionExplanation: scenario.explanation,
        zqpBackground: station.zqpRationale || "Fixierte Kabel und freie Laufwege reduzieren das Sturzrisiko nachhaltig.",
      } : {
        type: "incorrect",
        title: "Vorsicht: Dieses Szenario birgt erhebliche Sturzrisiken",
        selectionExplanation: scenario.explanation,
        zqpBackground: station.solutionExplanation || "Lose Teppichläufer und im Raum liegende Kabel sind häufige Sturzursachen.",
      };
    }
    case "single_choice": {
      const opt = station.options![index];
      return type === "correct" ? {
        type: "correct",
        title: "Richtig entschieden!",
        selectionExplanation: opt.explanation,
        zqpBackground: station.zqpRationale || "Eine fundierte Maßnahme nach aktuellem pflegewissenschaftlichem Stand.",
      } : {
        type: "incorrect",
        title: "Nicht die empfohlene Maßnahme",
        selectionExplanation: opt.explanation,
        zqpBackground: station.solutionExplanation || "Überlegen Sie, welche Option den sichersten Schutz bietet.",
      };
    }
    case "bucket_sort": {
      return type === "correct" ? {
        type: "correct",
        title: "Ausgezeichnet! Alle Maßnahmen richtig eingeordnet",
        selectionExplanation: "Sie haben alle Verhaltensweisen treffsicher in Do (Empfohlen) und Don't (Vermeiden) aufgeteilt.",
        zqpBackground: station.zqpRationale || "Empathische Deeskalation und Validation sind in Krisensituationen entscheidend.",
      } : {
        type: "incorrect",
        title: "Noch nicht alle Zuordnungen stimmen",
        selectionExplanation: "Prüfen Sie insbesondere, welche Verhaltensweisen eher Frustration erzeugen und vermieden werden sollten.",
        zqpBackground: station.solutionExplanation || "Validation statt Widerspruch lautet die ZQP-Empfehlung.",
      };
    }
    case "dilemma": {
      const reaction = station.dilemmaReactions![index];
      return type === "correct" ? {
        type: "correct",
        title: "Beste Handlungsoption gewählt!",
        selectionExplanation: `${reaction.consequence} • ${reaction.zqpAdvice}`,
        zqpBackground: station.zqpRationale || "Autonomie und Schutzbedürfnis stehen in der Pflegeberatung gleichberechtigt nebeneinander.",
      } : {
        type: "incorrect",
        title: "Problematische Reaktion für den Pflegealltag",
        selectionExplanation: `${reaction.consequence} • ${reaction.zqpAdvice}`,
        zqpBackground: station.solutionExplanation || "Versuchen Sie, die Selbstbestimmung der Person mit dezenten Hilfen zu wahren.",
      };
    }
    case "checklist": {
      return type === "correct" ? {
        type: "correct",
        title: "Perfekt ausgewählt! Alle Kernmaßnahmen markiert",
        selectionExplanation: "Sie haben exakt die wirksamen Maßnahmen nach ZQP-Leitlinie identifiziert.",
        zqpBackground: station.zqpRationale || "Gezielte Wohnraumanpassungen senken das Sturzrisiko nachhaltig.",
      } : {
        type: "incorrect",
        title: "Checkliste ist noch nicht stimmig",
        selectionExplanation: "Einige gewählte Punkte sind entweder ineffektiv oder es fehlen wesentliche Sicherheitsmaßnahmen.",
        zqpBackground: station.solutionExplanation || "Feste Haltegriffe, rutschfreie Böden und Licht sind die 3 Säulen.",
      };
    }
    case "fill_in_the_blank": {
      return type === "correct" ? {
        type: "correct",
        title: "Wortbausteine exakt eingesetzt!",
        selectionExplanation: "Der ZQP-Leitsatz ist vollständig und fachlich präzise komplettiert.",
        zqpBackground: station.zqpRationale || "Einprägsame Merksätze sichern klares Handeln im Ernstfall.",
      } : {
        type: "incorrect",
        title: "Ein oder mehrere Wörter passen noch nicht",
        selectionExplanation: "Überlegen Sie, welches Verhalten im Notfall Beruhigung statt Hektik stiftet.",
        zqpBackground: station.solutionExplanation || "Ruhe bewahren und kein überstürztes Aufrichten erzwingen.",
      };
    }
    case "branching_scenario": {
      return {
        type: "correct",
        title: "Fallbeispiel abgeschlossen!",
        selectionExplanation: (choice?.consequenceText || "") + (choice?.zqpAdvice ? ` • ${choice.zqpAdvice}` : ""),
        zqpBackground: station.branchingScenario?.zqpSummaryAdvice || station.zqpRationale || "Personenzentrierte Deeskalation schenkt Betroffenen und Pflegenden Sicherheit.",
      };
    }
    default:
      throw new Error("Für diesen Stationstyp gibt es keinen Lösungsdialog.");
  }
}

export function stationFeedbacks(station: QuizStation): FeedbackState[] {
  if (station.type === "myth_fact") return [];
  const views = [previewFeedback(station, "revealed")];
  if (station.type === "branching_scenario") {
    for (const node of Object.values(station.branchingScenario?.nodes || {})) {
      for (const choice of node.choices || []) {
        if (!choice.nextStepId || !station.branchingScenario?.nodes[choice.nextStepId]) {
          views.push(previewFeedback(station, "correct", 0, 0, choice));
        }
      }
    }
  } else if (station.type === "matching") {
    const pairs = station.matchingPairs || [];
    if (pairs.length) views.push(previewFeedback(station, "incorrect"));
    pairs.forEach((_, index) => {
      views.push(previewFeedback(station, "correct", index, pairs.length));
      if (pairs.length > 1) views.push(previewFeedback(station, "correct", index, 1));
    });
  } else {
    const choices = station.type === "comparison" ? station.comparisonScenarios?.map(o => o.isCorrect)
      : station.type === "single_choice" ? station.options?.map(o => o.isCorrect)
      : station.type === "dilemma" ? station.dilemmaReactions?.map(o => o.isOptimal)
      : ["bucket_sort", "ordering", "checklist", "fill_in_the_blank"].includes(station.type) ? [true, false] : [];
    choices?.forEach((correct, i) => views.push(previewFeedback(station, correct ? "correct" : "incorrect", i)));
  }
  return views;
}
