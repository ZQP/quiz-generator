// Runs without a framework in standalone documents and CMS custom HTML blocks.
(function () {
function escapeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
function mountQuiz(root) {
  if (root.hasAttribute("data-zqp-ready")) return;
  const config = JSON.parse(root.dataset.zqpQuiz);
  const stationsData = config.stations;
  const actions = {};
  const screen = root.querySelector(".zqp-screen-body");
  const resultActions = root.querySelector(".zqp-result-actions");
  var totalStations = stationsData.length;
  var currentStation = 0;
  var stationResults = {}; // idx -> "solved" | "unsolved"
  var canAdvance = false;
  var suppressClick = false;
  var customLabels = config.labels;
  var resultScreenConfig = config.result;

  // Station specific state
  var selectedThreat = null;
  var matchedIds = [];
  var orderedSteps = [];
  var bucketAssignments = {};
  var filledBlanks = {};
  var checkedItemIds = [];
  var selectedChoiceIdx = null;
  var selectedDilemmaId = null;
  var branchingNodeId = null;
  var branchingHistory = [];
  var branchingCompleted = false;

  // Drag state
  var mythIndex = 0;
  var mythAnswers = [];
  var activeBlank;
  var hoverTarget = null;
  var dragGhost = null;

  var pairColorThemes = [
    { border: "#14b8a6", bg: "#f0fdfa", badgeBg: "#247a6d", label: "Paar #1" },
    { border: "#10b981", bg: "#ecfdf5", badgeBg: "#059669", label: "Paar #2" },
    { border: "#0891b2", bg: "#ecfeff", badgeBg: "#0e7490", label: "Paar #3" },
    { border: "#6366f1", bg: "#eef2ff", badgeBg: "#4338ca", label: "Paar #4" },
    { border: "#f59e0b", bg: "#fffbeb", badgeBg: "#b45309", label: "Paar #5" }
  ];

  var btnReveal = root.querySelector("#zqp-btn-reveal");
  var btnAction = root.querySelector("#zqp-btn-action");
  var progressFill = root.querySelector("#zqp-progress-fill");
  var content = root.querySelector("#zqp-station-content");
  var drawer = root.querySelector("#zqp-drawer");
  var drawerTitle = root.querySelector("#zqp-drawer-title");
  var drawerBody = root.querySelector("#zqp-drawer-body");
  var btnCloseDrawer = root.querySelector("#zqp-btn-close-drawer");
  var btnDrawerNext = root.querySelector("#zqp-btn-drawer-next");

  function closeDrawer() {
    if (drawer) drawer.classList.remove("open");
  }

  function openDrawer(type, title, explanation, zqpInfo) {
    if (!drawer) return;
    drawer.className = "zqp-drawer open " +
      (type === "correct" ? "zqp-drawer-correct" : type === "revealed" ? "zqp-drawer-revealed" : "zqp-drawer-incorrect");
    if (drawerTitle) {
      drawerTitle.textContent = (type === "correct" ? "✓ " : type === "revealed" ? "💡 " : "⚠️ ") + title;
    }
    if (drawerBody) {
      drawerBody.innerHTML =
        '<div class="zqp-drawer-card zqp-drawer-card-explanation">' +
          '<strong style="color:#1b5c53; display:block; margin-bottom:0.25rem;">' + escapeText((customLabels.feedbackWhyLabel || 'Warum richtig / Warum falsch:')) + '</strong>' +
          '<p style="margin:0;">' + escapeText((explanation || "")) + '</p>' +
        '</div>' +
        (zqpInfo ? (
          '<div class="zqp-drawer-card zqp-drawer-card-zqp">' +
            '<strong style="color:#1b5c53; display:block; margin-bottom:0.25rem;">' + escapeText((customLabels.feedbackKnowledgeLabel || 'ZQP-Praxiswissen:')) + '</strong>' +
            '<p style="margin:0; color:#1b5c53;">' + escapeText(zqpInfo) + '</p>' +
          '</div>'
        ) : '');
    }
  }

  function markStationCompleted(mode, explanation, zqpInfo) {
    canAdvance = true;
    stationResults[currentStation] = mode;
    var nextText = config.actionLabels[currentStation] + " ➔";
    if (btnAction) {
      btnAction.disabled = false;
      btnAction.textContent = nextText;
    }
    if (btnDrawerNext) {
      btnDrawerNext.disabled = false;
      btnDrawerNext.textContent = nextText;
    }
    if (btnReveal) btnReveal.textContent = "💡 Erklärung anzeigen";
    openDrawer(mode === "solved" ? "correct" : "revealed", mode === "solved" ? "Richtig gelöst!" : "Lösung aufgedeckt", explanation, zqpInfo);
  }

  function renderStation(idx) {
    closeDrawer();
    canAdvance = false;
    selectedThreat = null;
    matchedIds = [];
    selectedChoiceIdx = null;
    selectedDilemmaId = null;
    checkedItemIds = [];
    bucketAssignments = {};
    filledBlanks = {};
    branchingNodeId = null;
    branchingHistory = [];
    branchingCompleted = false;

    var st = stationsData[idx];
    if (!st) return;

    if (btnAction) {
      btnAction.disabled = true;
      btnAction.textContent = config.actionLabels[idx];
    }
    if (btnReveal) {
      btnReveal.hidden = st.type === "myth_fact";
      btnReveal.textContent = "💡 Lösung anzeigen";
    }
    if (progressFill) progressFill.style.width = (((idx + 1) / totalStations) * 100) + "%";

    btnDrawerNext.disabled = true;
    btnDrawerNext.textContent = config.actionLabels[idx];
    mythIndex = 0;
    mythAnswers = [];
    activeBlank = st.fillInBlanks?.[0]?.id;
    if (st.orderingSteps) {
      orderedSteps = st.orderingSteps.slice().sort(function(a, b) {
        return (a.correctIndex % 2) - (b.correctIndex % 2);
      });
    }
    renderContent(st);
  }

  function renderContent(st) {
    if (st.type === "matching" && st.matchingPairs) {
      renderMatching(st);
    } else if (st.type === "ordering" && st.orderingSteps) {
      renderOrdering(st);
    } else if (st.type === "comparison" && st.comparisonScenarios) {
      renderComparison(st);
    } else if (st.type === "single_choice" && st.options) {
      renderSingleChoice(st);
    } else if (st.type === "dilemma" && st.dilemmaReactions) {
      renderDilemma(st);
    } else if (st.type === "myth_fact") {
      renderMythFact(st);
    } else if (st.type === "bucket_sort" && st.bucketSortItems) {
      renderBucketSort(st);
    } else if (st.type === "checklist" && st.checklistItems) {
      renderChecklist(st);
    } else if (st.type === "fill_in_the_blank" && st.fillInBlanks) {
      renderFillInBlank(st);
    } else if (st.type === "branching_scenario" && st.branchingScenario) {
      renderBranchingScenario(st);
    } else {
      renderGeneric(st);
    }
  }

  // 1. MATCHING RENDERER
  function renderMatching(st) {
    var pairs = st.matchingPairs || [];
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-hint-banner">' +
        '<span>Kärtchen per Drag & Drop oder Klick verknüpfen:</span>' +
        '<span class="zqp-hint-counter" id="zqp-match-counter">' + matchedIds.length + ' von ' + pairs.length + ' verzahnt</span>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.5rem;">' +
        '<div>' +
          '<div class="zqp-papercut-tag" style="background:#fef8eb; border-color:#fcd34d; color:#78350f; margin-bottom:0.35rem;">⚠️ GEFAHRENQUELLE</div>' +
          '<div style="display:flex; flex-direction:column; gap:0.4rem;" id="zqp-threats-col">';

    pairs.forEach(function(pair, pIdx) {
      var isMatched = matchedIds.indexOf(pair.id) !== -1;
      var isSelected = selectedThreat && selectedThreat.id === pair.id;
      var theme = pairColorThemes[pIdx % pairColorThemes.length];
      var cardStyle = isMatched
        ? 'background:' + theme.bg + '; border-color:' + theme.border + ';'
        : (isSelected ? 'background:#f2f8f6; border-color:#247a6d;' : '');

      html += '<div class="zqp-papercut-card ' + (isMatched ? 'zqp-papercut-matched locked' : (isSelected ? 'zqp-papercut-selected' : '')) + '" ' +
        'style="' + cardStyle + '" data-threat-id="' + escapeText(pair.id) + '" data-zqp-drag="matching">' +
          '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; margin-bottom:0.25rem;">' +
            '<span class="zqp-papercut-tag" style="background:#fef4e8; color:#451a03; border-color:#fed7aa;">Teil A-' + (pIdx + 1) + '</span>' +
            (isMatched ? '<span class="zqp-papercut-tag" style="background:' + theme.badgeBg + '; color:#fff;">✓ ' + theme.label + '</span>' : '<span style="font-size:calc(var(--zqp-quiz-em) * 0.5625); color:#8e8578; font-family:monospace;">Ziehen 🖐️</span>') +
          '</div>' +
          '<div style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.25;">' + escapeText(pair.threatOrTerm) + '</div>' +
        '</div>';
    });

    html += '</div></div><div>' +
      '<div class="zqp-papercut-tag" style="background:#edf7f4; border-color:#6ee7b7; color:#064e3b; margin-bottom:0.35rem;">🛡️ SCHUTZMASSNAHME</div>' +
      '<div style="display:flex; flex-direction:column; gap:0.4rem;" id="zqp-solutions-col">';

    // Deterministic shuffle for solutions
    var solPairs = pairs.slice().reverse();
    solPairs.forEach(function(pair, sIdx) {
      var isMatched = matchedIds.indexOf(pair.id) !== -1;
      var pOrigIdx = pairs.findIndex(function(p) { return p.id === pair.id; });
      var theme = pairColorThemes[pOrigIdx % pairColorThemes.length];
      var cardStyle = isMatched ? 'background:' + theme.bg + '; border-color:' + theme.border + ';' : '';

      html += '<div class="zqp-papercut-card ' + (isMatched ? 'zqp-papercut-matched locked' : '') + '" ' +
        'style="' + cardStyle + '" data-drop-solution-id="' + escapeText(pair.id) + '" data-action="ClickSolution" data-value="' + escapeText(pair.id) + '">' +
          '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; margin-bottom:0.25rem;">' +
            '<span class="zqp-papercut-tag" style="background:#ecfdf5; color:#064e3b; border-color:#a7f3d0;">Teil B-' + (sIdx + 1) + '</span>' +
            '<span style="font-size:calc(var(--zqp-quiz-em) * 0.5625); color:#6e6c70;">Gegenstück</span>' +
          '</div>' +
          '<div style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.25;">' + escapeText(pair.solutionOrDef) + '</div>' +
        '</div>';
    });

    html += '</div></div></div>';
    content.innerHTML = html;
  }

  actions.zqpClickSolution = function(solId) {
    if (canAdvance) return;
    if (selectedThreat) {
      checkMatch(selectedThreat.id, solId);
    }
  };

  function checkMatch(thId, solId) {
    var st = stationsData[currentStation];
    if (thId === solId) {
      if (matchedIds.indexOf(solId) === -1) {
        matchedIds.push(solId);
      }
      selectedThreat = null;
      renderMatching(st);
      if (matchedIds.length === st.matchingPairs.length) {
        markStationCompleted("solved", st.solutionExplanation || "Alle Gefahren erfolgreich abgesichert!", st.zqpRationale);
      }
    } else {
      selectedThreat = null;
      renderMatching(st);
      openDrawer("incorrect", "Nicht optimal", "Diese Schutzmaßnahme passt zu einer anderen Gefahrenstelle. Versuchen Sie eine andere Kombination.", st.zqpRationale);
    }
  }

  // 2. ORDERING RENDERER
  function renderOrdering(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-hint-banner"><span>Bringen Sie die Schritte in die richtige chronologische Reihenfolge:</span></div>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">';

    orderedSteps.forEach(function(step, idx) {
      html += '<div class="zqp-papercut-card" style="display:flex; align-items:center; gap:0.625rem;" data-drop-step-idx="' + idx + '" data-zqp-drag="ordering">' +
        '<span style="width:1.5rem; height:1.5rem; border-radius:9999px; background:#247a6d; color:#fff; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.6875); display:flex; align-items:center; justify-content:center; flex-shrink:0;">' + (idx + 1) + '</span>' +
        '<div style="flex:1; font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d;">' + escapeText(step.text) + '</div>' +
        '<button type="button" class="zqp-btn-secondary" aria-label="Nach oben" data-action="Up" data-value="' + idx + '"' + (!idx ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="zqp-btn-secondary" aria-label="Nach unten" data-action="Down" data-value="' + idx + '"' + (idx + 1 === orderedSteps.length ? ' disabled' : '') + '>↓</button>' +
      '</div>';
    });

    html += '</div><button type="button" class="zqp-btn-primary" data-action="CheckOrder">Reihenfolge prüfen</button>';
    content.innerHTML = html;
  }

  // 3. COMPARISON RENDERER
  function renderComparison(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.625rem;">';

    st.comparisonScenarios.forEach(function(sc, idx) {
      html += '<div class="zqp-papercut-card" data-action="SelectComparison" data-value="' + escapeText(idx) + '">' +
        '<span class="zqp-papercut-tag" style="background:#f1f5f9; margin-bottom:0.35rem;">' + escapeText((sc.badge || ('Szenario ' + sc.id))) + '</span>' +
        '<h4 style="font-size:calc(var(--zqp-quiz-em) * 0.8125); font-weight:700; color:#1b5c53; margin-bottom:0.25rem;">' + escapeText(sc.title) + '</h4>' +
        '<p style="font-size:calc(var(--zqp-quiz-em) * 0.6875); color:#555; line-height:1.35;">' + escapeText(sc.description) + '</p>' +
      '</div>';
    });

    html += '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectComparison = function(cIdx) {
    var st = stationsData[currentStation];
    var sc = st.comparisonScenarios[cIdx];
    if (sc.isCorrect) {
      markStationCompleted("solved", sc.explanation, st.zqpRationale);
    } else {
      openDrawer("incorrect", "Erhöhtes Sturzrisiko", sc.explanation, st.zqpRationale);
    }
  };

  // 4. SINGLE CHOICE RENDERER
  function renderSingleChoice(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">';

    st.options.forEach(function(opt, idx) {
      var letters = ["A", "B", "C", "D"];
      var isSel = selectedChoiceIdx === idx;
      html += '<div class="zqp-papercut-card ' + (isSel ? 'zqp-papercut-selected' : '') + '" data-action="SelectOption" data-value="' + escapeText(idx) + '">' +
        '<div style="display:flex; align-items:center; gap:0.5rem;">' +
          '<span style="width:1.35rem; height:1.35rem; border-radius:9999px; border:1px solid ' + (isSel ? '#247a6d' : '#bbd1cd') + '; background:' + (isSel ? '#247a6d' : '#ffffff') + '; color:' + (isSel ? '#ffffff' : '#6e6c70') + '; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.6875); display:flex; align-items:center; justify-content:center;">' + letters[idx] + '</span>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; flex:1;">' + escapeText(opt.text) + '</span>' +
        '</div>' +
      '</div>';
    });

    html += '</div>' +
      '<div style="margin-top:0.75rem; display:flex; justify-content:flex-end;">' +
        '<button type="button" class="zqp-btn-primary" data-action="CheckOption">' +
          'Antwort prüfen' +
        '</button>' +
      '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectOption = function(idx) {
    if (canAdvance) return;
    selectedChoiceIdx = idx;
    var st = stationsData[currentStation];
    renderSingleChoice(st);
  };

  actions.zqpCheckOption = function() {
    if (selectedChoiceIdx === null) return;
    var st = stationsData[currentStation];
    var opt = st.options[selectedChoiceIdx];
    if (opt.isCorrect) {
      markStationCompleted("solved", opt.explanation, st.zqpRationale);
    } else {
      openDrawer("incorrect", "Nicht ganz richtig", opt.explanation, st.zqpRationale);
    }
  };

  // 4b. DILEMMA RENDERER
  function renderDilemma(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-hint-banner"><span>Wählen Sie die pädagogisch und pflegerisch optimalste Reaktion:</span></div>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">';

    (st.dilemmaReactions || []).forEach(function(reaction) {
      var isSel = selectedDilemmaId === reaction.id;
      html += '<div class="zqp-papercut-card ' + (isSel ? 'zqp-papercut-selected' : '') + (canAdvance ? ' locked' : '') + '" data-action="SelectDilemma" data-value="' + escapeText(reaction.id) + '">' +
        '<div style="display:flex; align-items:flex-start; gap:0.5rem;">' +
          '<span style="width:1.25rem; height:1.25rem; border-radius:9999px; border:2px solid #247a6d; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.625); color:#1b5c53; flex-shrink:0; margin-top:0.1rem;">' + (isSel ? '✓' : '') + '</span>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.4; flex:1;">' + escapeText(reaction.text) + '</span>' +
        '</div>' +
      '</div>';
    });

    html += '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectDilemma = function(id) {
    if (canAdvance) return;
    selectedDilemmaId = id;
    var st = stationsData[currentStation];
    renderDilemma(st);
    var reaction = (st.dilemmaReactions || []).find(function(r) { return r.id === id; });
    if (!reaction) return;

    if (reaction.isOptimal) {
      markStationCompleted("solved", reaction.consequence + " • " + reaction.zqpAdvice, st.zqpRationale || st.solutionExplanation);
    } else {
      openDrawer("incorrect", "Problematische Reaktion für den Pflegealltag", reaction.consequence + " • " + reaction.zqpAdvice, st.solutionExplanation || "Versuchen Sie, die Selbstbestimmung der Person mit dezenten Hilfen zu wahren.");
    }
  };

  function renderMythFact(st) {
    const items = st.mythFactItems || [];
    const item = items[mythIndex];
    const answer = mythAnswers[mythIndex];
    const answered = typeof answer === "boolean";
    btnReveal.hidden = true;
    btnAction.disabled = Boolean(item) && !answered;
    btnAction.textContent = mythIndex + 1 < items.length ? "Nächste Aussage" : config.actionLabels[currentStation];
    let html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>';
    if (!item) {
      content.innerHTML = html + '<p>Für diese Station ist keine Aussage hinterlegt.</p>';
      canAdvance = true;
      return;
    }
    if (st.mythHint) html += '<p class="zqp-myth-hint">' + escapeText(st.mythHint) + '</p>';
    html += '<div class="zqp-myth-grid"><div class="zqp-myth-statement zqp-papercut-card" data-zqp-drag="myth_fact">' + escapeText(item.statement) + '</div>';
    for (const fact of [false, true]) {
      const side = fact ? "fact" : "myth";
      html += '<button type="button" class="zqp-papercut-card zqp-myth-choice' + (answer === fact ? ' zqp-papercut-selected' : '') + '" data-action="SelectMyth" data-drop-myth-target="' + side + '" aria-pressed="' + (answer === fact) + '"' + (answered ? ' disabled' : '') + '><span aria-hidden="true">' + (fact ? "✓" : "✕") + '</span><strong>' + escapeText(fact ? st.factLabel || "Fakt" : st.mythLabel || "Mythos") + '</strong></button>';
    }
    html += '</div>';
    if (answered) {
      const correct = answer === item.isFact;
      const label = correct ? st.mythCorrectLabel || "Gut erkannt" : st.mythIncorrectLabel || "Leider nicht richtig";
      html += '<div class="zqp-myth-feedback" role="status"><div><span aria-hidden="true">' + (correct ? "✓" : "✕") + '</span> ' + escapeText(label) + '</div>' + (item.feedbackText ? '<p>' + escapeText(item.feedbackText) + '</p>' : '') + '</div>';
    }
    content.innerHTML = html;
  }

  actions.zqpSelectMyth = function(choice) {
    const st = stationsData[currentStation];
    const items = st.mythFactItems || [];
    if (!items[mythIndex] || mythIndex !== mythAnswers.length) return;
    mythAnswers.push(choice);
    if (mythAnswers.length === items.length) {
      stationResults[currentStation] = items.every((it, i) => it.isFact === mythAnswers[i]) ? "solved" : "unsolved";
      canAdvance = true;
    }
    renderMythFact(st);
  };

  actions.zqpAssignBucket = function(itemId, bucket) {
    if (canAdvance) return;
    bucketAssignments[itemId] = bucket;
    var st = stationsData[currentStation];
    var items = st.bucketSortItems || [];
    var assignedCount = Object.keys(bucketAssignments).length;
    if (assignedCount === items.length) {
      var allCorrect = items.every(function(it) {
        return bucketAssignments[it.id] === it.targetBucket;
      });
      if (allCorrect) {
        markStationCompleted("solved", st.solutionExplanation || "Sie haben alle Verhaltensweisen treffsicher zugeordnet.", st.zqpRationale);
      } else {
        openDrawer("incorrect", "Nicht ganz richtig", st.solutionExplanation || "Einige Zuordnungen waren nicht optimal.", st.zqpRationale);
      }
    }
    renderBucketSort(st);
  };

  // 6. BUCKET SORT RENDERER
  function renderBucketSort(st) {
    var items = st.bucketSortItems || [];
    var doHeader = st.bucketDoHeader || customLabels.bucketDoHeader || '🟢 EMPFOHLEN (DO)';
    var dontHeader = st.bucketDontHeader || customLabels.bucketDontHeader || '🔴 VERMEIDEN (DON\'T)';
    var doBtnLabel = st.bucketDoLabel || customLabels.bucketDoLabel || 'Do ✓';
    var dontBtnLabel = st.bucketDontLabel || customLabels.bucketDontLabel || 'Don\'t ✕';

    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.5rem; margin-bottom:0.75rem;">' +
        '<div class="zqp-papercut-card" data-drop-bucket="do" style="background:#f0fdf4; border-color:#86efac; min-height:80px; padding:0.5rem;">' +
          '<div class="zqp-papercut-tag" style="background:#dcfce7; color:#166534;">' + escapeText(doHeader) + '</div>' +
          '<div id="zqp-bucket-do-items" style="display:flex; flex-direction:column; gap:0.25rem; margin-top:0.35rem;"></div>' +
        '</div>' +
        '<div class="zqp-papercut-card" data-drop-bucket="dont" style="background:#fef2f2; border-color:#fca5a5; min-height:80px; padding:0.5rem;">' +
          '<div class="zqp-papercut-tag" style="background:#fee2e2; color:#991b1b;">' + escapeText(dontHeader) + '</div>' +
          '<div id="zqp-bucket-dont-items" style="display:flex; flex-direction:column; gap:0.25rem; margin-top:0.35rem;"></div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:0.35rem;">';

    items.forEach(function(it) {
      var assigned = bucketAssignments[it.id];
      html += '<div class="zqp-papercut-card" style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; gap:0.5rem;" data-zqp-drag="bucket_sort" data-item="' + escapeText(it.id) + '">' +
        '<div style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; flex:1;">' + escapeText(it.text) + '</div>' +
        '<div style="display:flex; gap:0.25rem; flex-shrink:0;">' +
          '<button type="button" class="zqp-btn-secondary" style="padding:0.2rem 0.5rem; font-size:calc(var(--zqp-quiz-em) * 0.6875); font-weight:700; ' + (assigned === "do" ? 'background:#16a34a; color:#fff; border-color:#16a34a;' : 'color:#166534; border-color:#86efac;') + '" data-action="AssignBucket" data-value="' + escapeText(it.id) + '" data-side="do">' + escapeText(doBtnLabel) + '</button>' +
          '<button type="button" class="zqp-btn-secondary" style="padding:0.2rem 0.5rem; font-size:calc(var(--zqp-quiz-em) * 0.6875); font-weight:700; ' + (assigned === "dont" ? 'background:#e11d48; color:#fff; border-color:#e11d48;' : 'color:#991b1b; border-color:#fca5a5;') + '" data-action="AssignBucket" data-value="' + escapeText(it.id) + '" data-side="dont">' + escapeText(dontBtnLabel) + '</button>' +
        '</div>' +
      '</div>';
    });

    html += '</div>';
    content.innerHTML = html;

    var doContainer = content.querySelector("#zqp-bucket-do-items");
    var dontContainer = content.querySelector("#zqp-bucket-dont-items");
    items.forEach(function(it) {
      var assigned = bucketAssignments[it.id];
      if (assigned === "do" && doContainer) {
        var el = document.createElement("div");
        el.className = "zqp-papercut-card";
        el.style.fontSize = "0.6875rem";
        el.style.padding = "0.25rem 0.4rem";
        el.textContent = "✓ " + it.text;
        doContainer.appendChild(el);
      } else if (assigned === "dont" && dontContainer) {
        var el = document.createElement("div");
        el.className = "zqp-papercut-card";
        el.style.fontSize = "0.6875rem";
        el.style.padding = "0.25rem 0.4rem";
        el.textContent = "✕ " + it.text;
        dontContainer.appendChild(el);
      }
    });
  }

  // 7. CHECKLIST RENDERER
  function renderChecklist(st) {
    var items = st.checklistItems || [];
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">';

    items.forEach(function(item) {
      var checked = checkedItemIds.indexOf(item.id) !== -1;
      html += '<div class="zqp-papercut-card ' + (checked ? 'zqp-papercut-selected' : '') + '" data-action="ToggleCheck" data-value="' + escapeText(item.id) + '">' +
        '<div style="display:flex; align-items:center; gap:0.5rem;">' +
          '<span style="width:1.25rem; height:1.25rem; border-radius:0.25rem; border:1.5px solid ' + (checked ? '#247a6d' : '#bbd1cd') + '; background:' + (checked ? '#247a6d' : '#ffffff') + '; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.6875);">' + (checked ? '✓' : '') + '</span>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; flex:1;">' + escapeText(item.text) + '</span>' +
        '</div>' +
      '</div>';
    });

    html += '</div>' +
      '<div style="margin-top:0.75rem; display:flex; justify-content:flex-end;">' +
        '<button type="button" class="zqp-btn-primary" data-action="CheckChecklist">' +
          'Auswahl prüfen' +
        '</button>' +
      '</div>';
    content.innerHTML = html;
  }

  actions.zqpToggleCheck = function(id) {
    if (canAdvance) return;
    var idx = checkedItemIds.indexOf(id);
    if (idx === -1) checkedItemIds.push(id);
    else checkedItemIds.splice(idx, 1);
    var st = stationsData[currentStation];
    renderChecklist(st);
  };

  actions.zqpCheckChecklist = function() {
    var st = stationsData[currentStation];
    var allCorrect = (st.checklistItems || []).every(function(it) {
      var isChecked = checkedItemIds.indexOf(it.id) !== -1;
      return it.isCorrect === isChecked;
    });
    if (allCorrect) {
      markStationCompleted("solved", st.solutionExplanation || "Alle zutreffenden Punkte korrekt identifiziert!", st.zqpRationale);
    } else {
      openDrawer("incorrect", "Noch nicht vollständig", "Einige ausgewählte Maßnahmen sind nicht optimal oder wichtige Punkte fehlen noch.", st.zqpRationale);
    }
  };

  // 8. FILL IN THE BLANKS RENDERER
  function renderFillInBlank(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-papercut-card" style="padding:0.75rem; margin-bottom:0.75rem; font-size:calc(var(--zqp-quiz-em) * 0.8125); line-height:1.6;">' +
        escapeText(st.fillInSentence).replace(/\[BLANK_(\d+)\]/g, function(match, id) {
          var bKey = "BLANK_" + id;
          var val = filledBlanks[bKey] || "___";
          return '<button type="button" data-action="ChooseBlank" data-drop-blank-id="' + bKey + '" style="font-weight:700; color:#247a6d; border-bottom:2px dashed #247a6d; padding:0 0.35rem; margin:0 0.2rem;">' + escapeText(val) + '</button>';
        }) +
      '</div>' +
      '<div class="zqp-hint-banner"><span>Wortbausteine:</span></div>' +
      '<div style="display:flex; flex-wrap:wrap; gap:0.35rem;">';

    (st.fillInBlanks || []).forEach(function(b) {
      (b.options || []).forEach(function(opt) {
        html += '<button type="button" class="zqp-papercut-card" data-action="Word" data-zqp-drag="fill_in_the_blank" data-word="' + escapeText(opt) + '">' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:700; color:#1b5c53;">' + escapeText(opt) + '</span>' +
        '</button>';
      });
    });

    html += '</div><button type="button" class="zqp-btn-primary" data-action="CheckFill">Lösung prüfen</button>';
    content.innerHTML = html;
  }

  // 8b. BRANCHING SCENARIO RENDERER
  function renderBranchingScenario(st) {
    var scenario = st.branchingScenario;
    if (!scenario || !scenario.nodes) {
      renderGeneric(st);
      return;
    }

    var nodes = scenario.nodes;
    var currentNodeId = branchingNodeId || scenario.rootNodeId || Object.keys(nodes)[0];
    var currentNode = nodes[currentNodeId];
    if (!currentNode) {
      renderGeneric(st);
      return;
    }

    var lastHistory = branchingHistory.length > 0 ? branchingHistory[branchingHistory.length - 1] : null;
    var stepCount = branchingHistory.length + 1;
    var totalSteps = scenario.depthMode === "deep_3_steps" ? 3 : 2;

    var html = '<h3 class="zqp-prompt-instruction">' + escapeText((st.promptOrInstruction || "Fallbeispiel: Entscheiden Sie über das weitere Vorgehen")) + '</h3>' +
      '<div style="display:flex; flex-direction:column; gap:0.6rem;">';

    // Breadcrumbs / Phase
    html += '<div style="display:flex; align-items:center; gap:0.4rem; font-size:calc(var(--zqp-quiz-em) * 0.6875); font-weight:600; color:#1b5c53; padding-bottom:0.25rem; border-bottom:1px solid #e2ddd5;">' +
      '<span class="zqp-papercut-tag" style="background:#e3eeec; color:#1b5c53; border-color:#bbd1cd;">' + escapeText((currentNode.sceneTitle || ('Szene ' + stepCount))) + '</span>' +
      '<span style="color:#6e6c70; font-size:calc(var(--zqp-quiz-em) * 0.625);">(Schritt ' + stepCount + ' von ' + totalSteps + ')</span>' +
    '</div>';

    // Consequence banner of previous step
    if (lastHistory && !branchingCompleted) {
      var isOpt = lastHistory.isOptimal;
      html += '<div style="padding:0.5rem 0.625rem; border-radius:0.5rem; font-size:calc(var(--zqp-quiz-em) * 0.75); border:1px solid ' + (isOpt ? '#86efac; background:#f0fdf4; color:#14532d;' : '#fcd34d; background:#fffbeb; color:#78350f;') + '">' +
        '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; font-size:calc(var(--zqp-quiz-em) * 0.625); font-weight:700; text-transform:uppercase; margin-bottom:0.2rem;">' +
          '<span>' + (isOpt ? '🌿 Deeskalierende Reaktion' : '⚡ Zugespitzte Reaktion') + '</span>' +
          '<span style="opacity:0.8;">Konsequenz</span>' +
        '</div>' +
        '<p style="margin:0 0 0.25rem 0; font-weight:500; line-height:1.4;">' + escapeText((lastHistory.consequenceText || '')) + '</p>' +
        (lastHistory.zqpAdvice ? '<p style="margin:0; font-size:calc(var(--zqp-quiz-em) * 0.625); opacity:0.9; border-top:1px solid rgba(0,0,0,0.08); padding-top:0.2rem;">💡 <strong>ZQP-Tipp:</strong> ' + escapeText(lastHistory.zqpAdvice) + '</p>' : '') +
      '</div>';
    }

    if (!branchingCompleted) {
      // Current situation
      html += '<div style="background:#f3f8f7; border-left:4px solid #247a6d; padding:0.625rem 0.75rem; border-radius:0 0.5rem 0.5rem 0;">' +
        '<p style="margin:0; font-size:calc(var(--zqp-quiz-em) * 0.75); color:#3a352d; line-height:1.5; font-weight:500;">' + escapeText(currentNode.situationDescription) + '</p>' +
      '</div>';

      // Choices
      html += '<div style="display:flex; flex-direction:column; gap:0.4rem; padding-top:0.25rem;">' +
        '<p style="margin:0; font-size:calc(var(--zqp-quiz-em) * 0.6875); font-weight:700; color:#1b5c53; text-transform:uppercase; letter-spacing:0.025em;">Wie reagieren Sie in dieser Situation?</p>' +
        '<div style="display:flex; flex-direction:column; gap:0.35rem;">';

      var letters = ["A", "B", "C", "D"];
      (currentNode.choices || []).forEach(function(choice, cIdx) {
        var letter = letters[cIdx] || (cIdx + 1);
        html += '<button type="button" class="zqp-papercut-card ' + (canAdvance ? 'locked' : '') + '" style="text-align:left; padding:0.5rem 0.625rem; display:flex; align-items:flex-start; gap:0.5rem; cursor:pointer;" data-action="SelectBranchingChoice" data-value="' + escapeText(cIdx) + '">' +
          '<span style="width:1.25rem; height:1.25rem; border-radius:9999px; background:#e3eeec; border:1px solid #bbd1cd; color:#1b5c53; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.6875); display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:0.05rem;">' + letter + '</span>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.4; flex:1;">' + escapeText(choice.text) + '</span>' +
        '</button>';
      });

      html += '</div></div>';
    } else {
      // Completed state
      html += '<div class="zqp-papercut-card" style="padding:0.875rem; border:2px solid #247a6d; background:#f3f8f7; border-radius:0.75rem;">' +
        '<div style="display:flex; align-items:center; gap:0.5rem; color:#1b5c53; margin-bottom:0.5rem;">' +
          '<span style="width:1.5rem; height:1.5rem; border-radius:9999px; background:#247a6d; color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.75);">✓</span>' +
          '<strong style="font-size:calc(var(--zqp-quiz-em) * 0.75);">Fallbeispiel durchgespielt • ZQP-Fachbegründung</strong>' +
        '</div>' +
        '<p style="margin:0 0 0.75rem 0; font-size:calc(var(--zqp-quiz-em) * 0.75); color:#3a352d; line-height:1.5;">' +
          (scenario.zqpSummaryAdvice || st.zqpRationale || "Personenzentrierte Deeskalation schenkt Betroffenen und Pflegenden Sicherheit.") +
        '</p>' +
        '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; border-top:1px solid #bbd1cd; padding-top:0.5rem;">' +
          '<button type="button" class="zqp-btn-secondary" data-action="ResetBranching" style="font-size:calc(var(--zqp-quiz-em) * 0.6875); padding:0.35rem 0.65rem;">' +
            '🔄 Anderen Handlungsweg ausprobieren' +
          '</button>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.6875); color:#247a6d; font-weight:700;">Gelöst ✓</span>' +
        '</div>' +
      '</div>';
    }

    html += '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectBranchingChoice = function(cIdx) {
    if (canAdvance || branchingCompleted) return;
    var st = stationsData[currentStation];
    if (!st || !st.branchingScenario) return;
    var scenario = st.branchingScenario;
    var currentNodeId = branchingNodeId || scenario.rootNodeId || Object.keys(scenario.nodes)[0];
    var currentNode = scenario.nodes[currentNodeId];
    if (!currentNode || !currentNode.choices || !currentNode.choices[cIdx]) return;

    var choice = currentNode.choices[cIdx];
    branchingHistory.push({
      nodeId: currentNodeId,
      choiceId: choice.id,
      choiceText: choice.text,
      consequenceText: choice.consequenceText,
      isOptimal: choice.isOptimal,
      zqpAdvice: choice.zqpAdvice
    });

    if (choice.nextStepId && scenario.nodes[choice.nextStepId]) {
      branchingNodeId = choice.nextStepId;
      renderBranchingScenario(st);
    } else {
      branchingCompleted = true;
      markStationCompleted("solved", choice.consequenceText + (choice.zqpAdvice ? " • " + choice.zqpAdvice : ""), scenario.zqpSummaryAdvice || st.zqpRationale);
      renderBranchingScenario(st);
    }
  };

  actions.zqpResetBranching = function() {
    var st = stationsData[currentStation];
    if (!st || !st.branchingScenario) return;
    branchingNodeId = st.branchingScenario.rootNodeId || Object.keys(st.branchingScenario.nodes)[0];
    branchingHistory = [];
    branchingCompleted = false;
    closeDrawer();
    renderBranchingScenario(st);
  };

  function renderGeneric(st) {
    content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-papercut-card" style="padding:1rem; text-align:center;">' +
        '<p style="font-size:calc(var(--zqp-quiz-em) * 0.8125); color:#6e6c70; margin-bottom:0.5rem;">Klicken Sie auf Lösung anzeigen, um diese Station zu begutachten.</p>' +
      '</div>';
  }

  // 9. END SUMMARY SCREEN
  function renderEndSummary() {
    closeDrawer();
    if (progressFill) progressFill.style.width = "100%";
    if (btnReveal) btnReveal.style.display = "none";
    if (btnAction) btnAction.style.display = "none";

    var solvedCount = 0;
    for (var i = 0; i < totalStations; i++) {
      if (stationResults[i] === "solved") solvedCount++;
    }

    var percentage = totalStations > 0 ? Math.round((solvedCount / totalStations) * 100) : 0;
    var headline = "Praxistest abgeschlossen";
    var subtext = "";

    if (solvedCount === totalStations) {
      headline = resultScreenConfig.perfectScoreTitle || "Hervorragend! Alle Aufgaben gelöst";
      subtext = resultScreenConfig.perfectScoreText
        ? resultScreenConfig.perfectScoreText.replace(/{total}/g, totalStations).replace(/{solved}/g, solvedCount).replace(/{percent}/g, percentage)
        : ("Perfektes Ergebnis: Alle " + totalStations + " Stationen eigenständig gemeistert (100%).");
    } else if (solvedCount >= Math.ceil(totalStations * 0.6)) {
      headline = resultScreenConfig.goodScoreTitle || "Gutes Ergebnis im Praxistest";
      subtext = resultScreenConfig.goodScoreText
        ? resultScreenConfig.goodScoreText.replace(/{total}/g, totalStations).replace(/{solved}/g, solvedCount).replace(/{percent}/g, percentage)
        : ("Solide Leistung: " + solvedCount + " von " + totalStations + " Stationen eigenständig gelöst (" + percentage + "%).");
    } else if (solvedCount > 0) {
      headline = resultScreenConfig.lowScoreTitle || "Praxistest abgeschlossen";
      subtext = resultScreenConfig.lowScoreText
        ? resultScreenConfig.lowScoreText.replace(/{total}/g, totalStations).replace(/{solved}/g, solvedCount).replace(/{percent}/g, percentage)
        : (solvedCount + " von " + totalStations + " Stationen gelöst (" + percentage + "%). Nutzen Sie die ZQP-Erklärungen zur Vertiefung.");
    } else {
      headline = resultScreenConfig.zeroScoreTitle || "Praxistest durchlaufen";
      subtext = resultScreenConfig.zeroScoreText
        ? resultScreenConfig.zeroScoreText.replace(/{total}/g, totalStations).replace(/{solved}/g, solvedCount).replace(/{percent}/g, percentage)
        : "Keine Station eigenständig gelöst. Wiederholen Sie das Training, um das Wissen zu festigen.";
    }

    if (!subtext.includes(solvedCount + " von " + totalStations) && !subtext.includes(percentage + "%")) {
      subtext = solvedCount + " von " + totalStations + " Stationen richtig (" + percentage + "%). " + subtext;
    }
    const advice = resultScreenConfig.subtitle || config.summary;
    let html = '<div class="zqp-result"><h3>' + escapeText(headline) + '</h3><p>' + escapeText(subtext) + '</p>';
    if (advice && advice !== subtext) html += '<p class="zqp-result-advice">' + escapeText(advice) + '</p>';
    html += '<ol aria-label="' + escapeText(resultScreenConfig.scoreLabel || "Ergebnis") + '">';
    stationsData.forEach((st, i) => {
      const solved = stationResults[i] === "solved";
      html += '<li class="' + (solved ? "solved" : "unsolved") + '"><strong>' + (i + 1) + '</strong><span role="img" aria-label="' + (solved ? "Richtig" : "Nicht richtig") + '">' + (solved ? "✓" : "✕") + '</span><span>' + escapeText((st.title || "Station " + (i + 1)).replace(/^Station \d+:\s*/, "")) + '</span></li>';
    });
    content.innerHTML = html + '</ol></div>';
    screen.classList.add("zqp-finished");
    resultActions.hidden = false;
  }

  actions.zqpRestartQuiz = function() {
    resultActions.hidden = true;
    screen.classList.remove("zqp-finished");
    currentStation = 0;
    stationResults = {};
    if (btnReveal) btnReveal.style.display = "";
    if (btnAction) btnAction.style.display = "";
    renderStation(0);
  };

  // POINTER DRAG & DROP ENGINE
  actions.zqpStartDrag = function(e, type, id, label) {
    hoverTarget = null;
    if (e.button !== 0 || canAdvance || (type === "myth_fact" && mythAnswers.length > mythIndex)) return;

    var startX = e.clientX;
    var startY = e.clientY;
    var isDragging = false;

    if (!dragGhost) {
      dragGhost = document.createElement("div");
      dragGhost.className = "zqp-floating-ghost";
      dragGhost.style.display = "none";
      document.body.appendChild(dragGhost);
    }

    function onPointerMove(moveEvt) {
      var dx = moveEvt.clientX - startX;
      var dy = moveEvt.clientY - startY;
      if (!isDragging && Math.hypot(dx, dy) > 4) {
        isDragging = true;
        dragGhost.style.display = "flex";
        dragGhost.innerHTML = '<span>🖐️</span><span style="overflow:hidden; text-overflow:ellipsis;">' + escapeText(label) + '</span>';
      }

      if (isDragging) {
        moveEvt.preventDefault();
        dragGhost.style.left = moveEvt.clientX + "px";
        dragGhost.style.top = moveEvt.clientY + "px";

        var targetEl = document.elementFromPoint(moveEvt.clientX, moveEvt.clientY);
        if (!screen.contains(targetEl)) targetEl = null;
        if (type === "matching") {
          var dropEl = targetEl ? targetEl.closest("[data-drop-solution-id]") : null;
          hoverTarget = dropEl ? dropEl.getAttribute("data-drop-solution-id") : null;
        } else if (type === "myth_fact") {
          var dropEl = targetEl ? targetEl.closest("[data-drop-myth-target]") : null;
          hoverTarget = dropEl ? dropEl.getAttribute("data-drop-myth-target") : null;
        } else if (type === "ordering") {
          hoverTarget = targetEl?.closest("[data-drop-step-idx]")?.dataset.dropStepIdx;
        } else if (type === "fill_in_the_blank") {
          hoverTarget = targetEl?.closest("[data-drop-blank-id]")?.dataset.dropBlankId;
        } else if (type === "bucket_sort") {
          var dropEl = targetEl ? targetEl.closest("[data-drop-bucket]") : null;
          hoverTarget = dropEl ? dropEl.getAttribute("data-drop-bucket") : null;
        }
      }
    }

    function onPointerUp() {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);

      if (dragGhost) {
        dragGhost.style.display = "none";
      }

      if (isDragging) {
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 0);
        if (type === "ordering" && hoverTarget != null) {
          moveStep(Number(id), Number(hoverTarget));
        } else if (type === "fill_in_the_blank" && hoverTarget) {
          assignWord(hoverTarget, id);
        } else if (type === "matching" && hoverTarget) {
          checkMatch(id, hoverTarget);
        } else if (type === "myth_fact" && hoverTarget) {
          actions.zqpSelectMyth(hoverTarget === "fact");
        } else if (type === "bucket_sort" && hoverTarget) {
          actions.zqpAssignBucket(id, hoverTarget);
        }
      } else {
        // Simple click fallback
        if (type === "matching") {
          var st = stationsData[currentStation];
          var threat = (st.matchingPairs || []).find(function(p) { return p.id === id; });
          if (threat) {
            selectedThreat = threat;
            renderMatching(st);
          }
        }
      }
      hoverTarget = null;
    }

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
  };

  // BUTTON HANDLERS
  if (btnReveal) {
    btnReveal.onclick = function() {
      var st = stationsData[currentStation];
      if (!st || st.type === "myth_fact") return;
      if (st.type === "dilemma" && st.dilemmaReactions) {
        var opt = st.dilemmaReactions.find(function(r) { return r.isOptimal; });
        if (opt) selectedDilemmaId = opt.id;
        renderDilemma(st);
      } else if (st.type === "single_choice" && st.options) {
        var cIdx = st.options.findIndex(function(o) { return o.isCorrect; });
        if (cIdx !== -1) selectedChoiceIdx = cIdx;
        renderSingleChoice(st);
      } else if (st.type === "checklist" && st.checklistItems) {
        checkedItemIds = st.checklistItems.filter(function(i) { return i.isCorrect; }).map(function(i) { return i.id; });
        renderChecklist(st);
      } else if (st.type === "branching_scenario" && st.branchingScenario) {
        branchingCompleted = true;
        renderBranchingScenario(st);
      }
      markStationCompleted("unsolved", st.solutionExplanation || "Lösung für die Station", st.zqpRationale);
    };
  }

  if (btnAction) {
    btnAction.onclick = function() {
      const st = stationsData[currentStation];
      if (st.type === "myth_fact" && mythIndex + 1 < (st.mythFactItems || []).length) {
        if (mythAnswers.length > mythIndex) { mythIndex++; renderMythFact(st); }
        return;
      }
      if (!canAdvance) return;
      if (currentStation < totalStations - 1) {
        currentStation++;
        renderStation(currentStation);
      } else {
        renderEndSummary();
      }
    };
  }

  if (btnDrawerNext) {
    btnDrawerNext.onclick = function() {
      if (btnAction) btnAction.click();
    };
  }

  if (btnCloseDrawer) {
    btnCloseDrawer.onclick = closeDrawer;
  }



  function moveStep(from, to) {
    if (canAdvance || from === to || from < 0 || to < 0 || to >= orderedSteps.length) return;
    orderedSteps.splice(to, 0, orderedSteps.splice(from, 1)[0]);
    renderOrdering(stationsData[currentStation]);
  }
  function assignWord(blank, word) {
    if (canAdvance || !blank) return;
    filledBlanks[blank] = word;
    const st = stationsData[currentStation];
    activeBlank = st.fillInBlanks.find(b => !filledBlanks[b.id])?.id || blank;
    renderFillInBlank(st);
  }
  actions.zqpCheckOrder = function() {
    if (canAdvance) return;
    const st = stationsData[currentStation];
    if (orderedSteps.every((step, i) => step.correctIndex === i)) {
      markStationCompleted("solved", st.solutionExplanation || "Alle Schritte sind richtig angeordnet.", st.zqpRationale);
    } else {
      openDrawer("incorrect", "Reihenfolge noch nicht richtig", "Prüfen Sie die Reihenfolge erneut.", st.zqpRationale);
    }
  };
  actions.zqpCheckFill = function() {
    if (canAdvance) return;
    const st = stationsData[currentStation];
    if (st.fillInBlanks.every(b => filledBlanks[b.id] === b.correctWord)) {
      markStationCompleted("solved", st.solutionExplanation || "Alle Wortbausteine sind richtig eingesetzt.", st.zqpRationale);
    } else {
      openDrawer("incorrect", "Noch nicht richtig", "Prüfen Sie die eingesetzten Wörter.", st.zqpRationale);
    }
  };

  root.addEventListener("click", event => {
    const el = event.target.closest("[data-action]");
    if (!el || !screen.contains(el) || el.disabled || suppressClick) return;
    const { action, value, side, word, dropBlankId, dropMythTarget } = el.dataset;
    switch (action) {
      case "Print": window.print(); break;
      case "SelectMyth": actions.zqpSelectMyth(dropMythTarget === "fact"); break;
      case "SelectOption": case "SelectComparison": case "SelectBranchingChoice":
        actions["zqp" + action](Number(value)); break;
      case "ChooseBlank": activeBlank = dropBlankId; break;
      case "Word": assignWord(activeBlank, word); break;
      case "Up": moveStep(Number(value), Number(value) - 1); break;
      case "Down": moveStep(Number(value), Number(value) + 1); break;
      default: actions["zqp" + action]?.(value, side);
    }
  });
  root.addEventListener("pointerdown", event => {
    const el = event.target.closest("[data-zqp-drag]");
    if (!el || !screen.contains(el) || (event.target.closest("button") && !el.matches("button"))) return;
    const st = stationsData[currentStation];
    const { zqpDrag, threatId, dropStepIdx, item, word } = el.dataset;
    switch (zqpDrag) {
      case "matching": actions.zqpStartDrag(event, zqpDrag, threatId, st.matchingPairs.find(p => p.id === threatId)?.threatOrTerm); break;
      case "myth_fact": actions.zqpStartDrag(event, zqpDrag, "statement", st.mythFactItems[mythIndex].statement); break;
      case "ordering": actions.zqpStartDrag(event, zqpDrag, dropStepIdx, orderedSteps[dropStepIdx].text); break;
      case "bucket_sort": actions.zqpStartDrag(event, zqpDrag, item, st.bucketSortItems.find(it => it.id === item)?.text); break;
      case "fill_in_the_blank": actions.zqpStartDrag(event, zqpDrag, word, word); break;
    }
  });

  const samples = document.createDocumentFragment();
  function capture(element) {
    const clone = element.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    samples.append(clone);
  }

  // Render each obtainable feedback through its actual handler before the first
  // play. Inert snapshots have no IDs, listeners, focus stops or score state.
  function measureFeedback(st) {
    function sample(run) {
      canAdvance = false;
      closeDrawer();
      run();
      if (drawer.classList.contains("open")) capture(drawer);
    }
    sample(btnReveal.onclick);
    switch (st.type) {
      case "comparison":
        st.comparisonScenarios?.forEach((_, i) => sample(() => actions.zqpSelectComparison(i))); break;
      case "single_choice":
        st.options?.forEach((_, i) => sample(() => { selectedChoiceIdx = i; actions.zqpCheckOption(); })); break;
      case "dilemma":
        st.dilemmaReactions?.forEach(r => sample(() => actions.zqpSelectDilemma(r.id))); break;
      case "branching_scenario":
        for (const node of Object.values(st.branchingScenario?.nodes || {})) {
          node.choices.forEach((choice, i) => {
            if (st.branchingScenario.nodes[choice.nextStepId]) return;
            sample(() => { branchingCompleted = false; branchingHistory = []; branchingNodeId = node.id; actions.zqpSelectBranchingChoice(i); });
          });
        }
        break;
      case "matching":
        if (st.matchingPairs?.length) {
          const last = st.matchingPairs[st.matchingPairs.length - 1];
          sample(() => checkMatch(null, last.id));
          sample(() => { matchedIds = st.matchingPairs.slice(0, -1).map(p => p.id); checkMatch(last.id, last.id); });
        }
        break;
      case "bucket_sort":
        if (st.bucketSortItems?.length) {
          const last = st.bucketSortItems[st.bucketSortItems.length - 1];
          bucketAssignments = Object.fromEntries(st.bucketSortItems.map(it => [it.id, it.targetBucket]));
          sample(() => actions.zqpAssignBucket(last.id, last.targetBucket));
          sample(() => actions.zqpAssignBucket(last.id, last.targetBucket === "do" ? "dont" : "do"));
        }
        break;
      case "checklist":
        checkedItemIds = (st.checklistItems || []).filter(it => it.isCorrect).map(it => it.id);
        sample(actions.zqpCheckChecklist);
        if (st.checklistItems?.length) {
          const id = st.checklistItems[0].id;
          checkedItemIds = checkedItemIds.includes(id) ? checkedItemIds.filter(it => it !== id) : [...checkedItemIds, id];
          sample(actions.zqpCheckChecklist);
        }
        break;
      case "ordering":
        orderedSteps.sort((a,b) => a.correctIndex - b.correctIndex);
        sample(actions.zqpCheckOrder);
        if (orderedSteps.length > 1) { orderedSteps.reverse(); sample(actions.zqpCheckOrder); }
        break;
      case "fill_in_the_blank":
        if (st.fillInBlanks) {
          filledBlanks = Object.fromEntries(st.fillInBlanks.map(b => [b.id, b.correctWord]));
          sample(actions.zqpCheckFill);
          filledBlanks = {}; sample(actions.zqpCheckFill);
        }
        break;
    }
  }
  stationsData.forEach((st, i) => {
    currentStation = i;
    renderStation(i);
    for (const layout of config.layouts[i]) {
      mythIndex = layout.mythIndex || 0;
      const item = st.mythFactItems?.[mythIndex];
      mythAnswers = [];
      if (item && typeof layout.correct === "boolean") mythAnswers[mythIndex] = layout.correct ? item.isFact : !item.isFact;
      matchedIds = layout.matched ? st.matchingPairs.map(p => p.id) : [];
      bucketAssignments = layout.assignedBucket ? Object.fromEntries(st.bucketSortItems.map(it => [it.id, layout.assignedBucket])) : {};
      filledBlanks = layout.blankWord ? Object.fromEntries(st.fillInBlanks.map(b => [b.id, layout.blankWord])) : {};
      branchingNodeId = layout.nodeId;
      branchingHistory = layout.previousChoice ? Array(layout.depth - 1).fill(layout.previousChoice) : [];
      branchingCompleted = Boolean(layout.branchComplete);
      renderContent(st);
      capture(screen);
    }
    if (st.type !== "myth_fact") {
      measureFeedback(st);
      capture(screen);
    }
  });
  root.querySelector(".zqp-measurements").append(samples);
  stationResults = {};
  currentStation = 0;
  if (totalStations) renderStation(0);
  else {
    content.textContent = "Dieses Quiz enthält keine Stationen.";
    screen.querySelector("footer").hidden = true;
  }
  if (document.querySelectorAll("[data-zqp-quiz]").length === 1) Object.assign(window, actions);
  root.setAttribute("data-zqp-ready", "");
}
function mountAll() {
  document.querySelectorAll("[data-zqp-quiz]").forEach(mountQuiz);
}
mountAll();
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll, { once: true });
})();
