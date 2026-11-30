// Runs without a framework in standalone documents and CMS custom HTML blocks.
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
  let attempts = stationsData.map((st, i) => createStationAttempt(st, config.catalogs[i]));
  let view, canAdvance, selectedThreat, selectedSolution, orderedSteps, filledBlanks, checkedItemIds;
  let matchedIds, bucketAssignments, mythIndex;
  const customLabels = config.labels;
  const resultScreenConfig = config.result;
  let suppressClick = false;

  // Drag state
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

  var btnAction = root.querySelector("#zqp-btn-action");
  var progressFill = root.querySelector("#zqp-progress-fill");
  var content = root.querySelector("#zqp-station-content");
  function focusQuestionOrFeedback() {
    const target = content.querySelector(".zqp-answer-heading") || content.querySelector("h3");
    if (target) { target.tabIndex = -1; target.focus(); }
  }

  function submit(answer) {
    if (view !== attempts[currentStation] || !view.submit(answer)) return;
    selectedThreat = selectedSolution = null;
    renderView(stationsData[currentStation]);
    focusQuestionOrFeedback();
  }

  function renderFeedback(feedback) {
    const solution = feedback.solution.map(escapeText);
    return '<div class="zqp-answer-feedback" role="status" aria-live="polite"><div class="zqp-answer-heading"><span aria-hidden="true" class="' +
      (feedback.correct ? 'zqp-right">✓' : 'zqp-wrong">✕') + '</span> ' + escapeText(feedback.title) + '</div><div class="zqp-answer-detail">' +
      (feedback.context ? '<p><strong>' + escapeText(feedback.context) + '</strong></p>' : '') +
      (solution.length ? '<div class="zqp-answer-solution"><strong>' + escapeText(feedback.solutionLabel) + '</strong> ' +
        (solution.length === 1 ? '<p>' + solution[0] + '</p>' : '<ul>' + solution.map(line => '<li>' + line + '</li>').join('') + '</ul>') + '</div>' : '') +
      '<p class="zqp-answer-reason"><strong>' + escapeText(feedback.reasonLabel) + '</strong> ' + escapeText(feedback.reason) + '</p></div></div>';
  }

  function renderStation(idx) {
    const st = stationsData[idx];
    if (!st) return;
    currentStation = idx;
    view = attempts[idx];
    selectedThreat = selectedSolution = null;
    checkedItemIds = [];
    filledBlanks = Object.create(null);
    activeBlank = st.fillInBlanks?.[0]?.id;
    orderedSteps = (st.orderingSteps || []).slice().sort((a, b) => a.correctIndex - b.correctIndex);
    if (orderedSteps.length > 1) orderedSteps.push(orderedSteps.shift());
    progressFill.style.width = ((idx + 1) / totalStations * 100) + "%";
    renderView(st);
  }

  function renderView(st) {
    canAdvance = Boolean(view.feedback || view.complete);
    matchedIds = view.matchedIds || [];
    bucketAssignments = view.buckets || {};
    mythIndex = view.mythIndex || 0;
    const more = view.more ?? (!view.complete && (view.feedback || (st.type === "myth_fact" && mythIndex + 1 < st.mythFactItems?.length)));
    btnAction.textContent = more ? config.continuationLabels[currentStation] : config.actionLabels[currentStation];
    btnAction.disabled = !canAdvance;
    if (!canAdvance) {
      if (st.type === "ordering") { btnAction.textContent = "Reihenfolge prüfen"; btnAction.disabled = !orderedSteps.length; }
      if (st.type === "checklist") { btnAction.textContent = "Auswahl prüfen"; btnAction.disabled = !checkedItemIds.length && st.checklistItems.some(item => item.isCorrect); }
    }
    if (view.feedback && st.type !== "myth_fact") {
      content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' + renderFeedback(view.feedback);
    } else if (!view.feedback && view.complete) {
      renderGeneric(st);
    } else {
      renderContent(st);
    }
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
        '<span class="zqp-hint-counter" id="zqp-match-counter">' + matchedIds.length + ' von ' + pairs.length + ' bearbeitet</span>' +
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

      html += '<button type="button" class="zqp-papercut-card ' + (isMatched ? 'zqp-papercut-matched locked' : (isSelected ? 'zqp-papercut-selected' : '')) + '" ' +
        'style="' + cardStyle + '" data-action="ClickThreat" data-value="' + escapeText(pair.id) + '" data-threat-id="' + escapeText(pair.id) + '" data-zqp-drag="matching">' +
          '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; margin-bottom:0.25rem;">' +
            '<span class="zqp-papercut-tag" style="background:#fef4e8; color:#451a03; border-color:#fed7aa;">Teil A-' + (pIdx + 1) + '</span>' +
            (isMatched ? '<span class="zqp-papercut-tag" style="background:' + theme.badgeBg + '; color:#fff;">' + theme.label + '</span>' : '<span style="font-size:calc(var(--zqp-quiz-em) * 0.5625); color:#8e8578; font-family:monospace;">Ziehen 🖐️</span>') +
          '</div>' +
          '<div style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.25;">' + escapeText(pair.threatOrTerm) + '</div>' +
        '</button>';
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
      var cardStyle = isMatched ? 'background:' + theme.bg + '; border-color:' + theme.border + ';' : selectedSolution === pair.id ? 'border-color:#247a6d;' : '';

      html += '<button type="button" class="zqp-papercut-card ' + (isMatched ? 'zqp-papercut-matched locked' : '') + '" ' +
        'style="' + cardStyle + '" data-drop-solution-id="' + escapeText(pair.id) + '" data-action="ClickSolution" data-value="' + escapeText(pair.id) + '">' +
          '<div style="display:flex; justify-content:space-between; flex-wrap:wrap; align-items:center; margin-bottom:0.25rem;">' +
            '<span class="zqp-papercut-tag" style="background:#ecfdf5; color:#064e3b; border-color:#a7f3d0;">Teil B-' + (sIdx + 1) + '</span>' +
            '<span style="font-size:calc(var(--zqp-quiz-em) * 0.5625); color:#6e6c70;">Gegenstück</span>' +
          '</div>' +
          '<div style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.25;">' + escapeText(pair.solutionOrDef) + '</div>' +
        '</button>';
    });

    html += '</div></div></div>';
    content.innerHTML = html;
  }

  actions.zqpClickThreat = function(id) {
    if (canAdvance || matchedIds.includes(id)) return;
    if (selectedSolution) checkMatch(id, selectedSolution);
    else { selectedThreat = {id}; renderMatching(stationsData[currentStation]); }
  };
  actions.zqpClickSolution = function(id) {
    if (canAdvance || matchedIds.includes(id)) return;
    if (selectedThreat) checkMatch(selectedThreat.id, id);
    else { selectedSolution = id; renderMatching(stationsData[currentStation]); }
  };
  function checkMatch(term, solution) { submit({term, solution}); }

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

    html += '</div>';
    content.innerHTML = html;
  }

  // 3. COMPARISON RENDERER
  function renderComparison(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0.625rem;">';

    st.comparisonScenarios.forEach(function(sc, idx) {
      html += '<button type="button" class="zqp-papercut-card" data-action="SelectComparison" data-value="' + escapeText(idx) + '">' +
        '<span class="zqp-papercut-tag" style="background:#f1f5f9; margin-bottom:0.35rem;">' + escapeText((sc.badge || ('Szenario ' + sc.id))) + '</span>' +
        '<h4 style="font-size:calc(var(--zqp-quiz-em) * 0.8125); font-weight:700; color:#1b5c53; margin-bottom:0.25rem;">' + escapeText(sc.title) + '</h4>' +
        '<p style="font-size:calc(var(--zqp-quiz-em) * 0.6875); color:#555; line-height:1.35;">' + escapeText(sc.description) + '</p>' +
      '</button>';
    });

    html += '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectComparison = submit;

  // 4. SINGLE CHOICE RENDERER
  function renderSingleChoice(st) {
    content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3><div class="zqp-answer-options">' +
      st.options.map((opt, i) => '<label class="zqp-papercut-card"><input type="radio" data-option-index="' + i +
        '"><span>' + escapeText(opt.text) + '</span></label>').join('') + '</div>';
  }
  actions.zqpSelectOption = submit;

  // 4b. DILEMMA RENDERER
  function renderDilemma(st) {
    var html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>' +
      '<div class="zqp-hint-banner"><span>Wählen Sie die pädagogisch und pflegerisch optimalste Reaktion:</span></div>' +
      '<div style="display:flex; flex-direction:column; gap:0.45rem;">';

    (st.dilemmaReactions || []).forEach(function(reaction) {
            html += '<button type="button" class="zqp-papercut-card " data-action="SelectDilemma" data-value="' + escapeText(reaction.id) + '">' +
        '<div style="display:flex; align-items:flex-start; gap:0.5rem;">' +
          '<span style="width:1.25rem; height:1.25rem; border-radius:9999px; border:2px solid #247a6d; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:calc(var(--zqp-quiz-em) * 0.625); color:#1b5c53; flex-shrink:0; margin-top:0.1rem;"></span>' +
          '<span style="font-size:calc(var(--zqp-quiz-em) * 0.75); font-weight:600; color:#3a352d; line-height:1.4; flex:1;">' + escapeText(reaction.text) + '</span>' +
        '</div>' +
      '</div>';
    });

    html += '</div>';
    content.innerHTML = html;
  }

  actions.zqpSelectDilemma = submit;

  function renderMythFact(st) {
    const items = st.mythFactItems || [];
    const item = items[mythIndex];
    const answer = view.mythChoice;
    const answered = typeof answer === "boolean";
    let html = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3>';
    if (!item) {
      content.innerHTML = html + '<p>Für diese Station ist keine Aussage hinterlegt.</p>';
      return;
    }
    if (st.mythHint) html += '<p class="zqp-myth-hint">' + escapeText(st.mythHint) + '</p>';
    html += '<div class="zqp-myth-grid"><div class="zqp-myth-statement zqp-papercut-card" data-zqp-drag="myth_fact">' + escapeText(item.statement) + '</div>';
    for (const fact of [false, true]) {
      const side = fact ? "fact" : "myth";
      html += '<button type="button" class="zqp-papercut-card zqp-myth-choice' + (answer === fact ? ' zqp-papercut-selected' : '') + '" data-action="SelectMyth" data-drop-myth-target="' + side + '" aria-pressed="' + (answer === fact) + '"' + (answered ? ' disabled' : '') + '><span aria-hidden="true">' + (fact ? "✓" : "✕") + '</span><strong>' + escapeText(fact ? st.factLabel || "Fakt" : st.mythLabel || "Mythos") + '</strong></button>';
    }
    html += '</div>';
    if (view.feedback) html += renderFeedback(view.feedback);
    content.innerHTML = html;
  }

  actions.zqpSelectMyth = submit;
  actions.zqpAssignBucket = (item, bucket) => submit({ item, bucket });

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

    for (const side of ["do", "dont"]) {
      const count = Object.values(bucketAssignments).filter(value => value === side).length;
      content.querySelector("#zqp-bucket-" + side + "-items").textContent = count + " zugeordnet";
    }
    content.querySelectorAll('[data-action="AssignBucket"]').forEach(btn => { btn.disabled = Object.hasOwn(bucketAssignments, btn.dataset.value); });
  }

  // 7. CHECKLIST RENDERER
  function renderChecklist(st) {
    content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) +
      '</h3><div class="zqp-hint-banner">Wählen Sie alle zutreffenden Antworten.</div><div class="zqp-answer-options">' +
      st.checklistItems.map(item => '<label class="zqp-papercut-card"><input type="checkbox" data-check-id="' + escapeText(item.id) +
        '"' + (checkedItemIds.includes(item.id) ? ' checked' : '') + '><span>' + escapeText(item.text) + '</span></label>').join('') + '</div>';
  }
  screen.addEventListener("change", event => {
    const input = event.target;
    if (canAdvance) return;
    if (input.matches("input[data-option-index]")) { submit(Number(input.dataset.optionIndex)); return; }
    if (!input.matches("input[data-check-id]")) return;
    const id = input.dataset.checkId;
    checkedItemIds = checkedItemIds.filter(value => value !== id);
    if (input.checked) checkedItemIds.push(id);
    input.closest("label").classList.toggle("zqp-papercut-selected", input.checked);
    btnAction.disabled = !checkedItemIds.length && stationsData[currentStation].checklistItems.some(item => item.isCorrect);
  });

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

    const options = new Set(st.fillInBlanks.flatMap(b => b.options || []));
    for (const word of options) {
      html += '<button type="button" class="zqp-papercut-card" data-action="Word" data-zqp-drag="fill_in_the_blank" data-word="' +
        escapeText(word) + '">' + escapeText(word) + '</button>';
    }
    html += '</div>';
    content.innerHTML = html;
  }

  // 8b. BRANCHING SCENARIO RENDERER
  function renderBranchingScenario(st) {
    const node = st.branchingScenario.nodes[view.nodeId];
    if (!node) return renderGeneric(st);
    content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) +
      '</h3><div class="zqp-hint-banner">Schritt ' + view.depth + ' · ' + escapeText(node.sceneTitle) +
      '</div><div class="zqp-papercut-card">' + escapeText(node.situationDescription) + '</div><div class="zqp-answer-options">' +
      node.choices.map((choice, i) => '<button type="button" class="zqp-papercut-card" data-action="SelectBranchingChoice" data-value="' +
        i + '">' + String.fromCharCode(65 + i) + ' · ' + escapeText(choice.text) + '</button>').join('') + '</div>';
  }
  actions.zqpSelectBranchingChoice = i => {
    const choice = stationsData[currentStation].branchingScenario.nodes[view.nodeId]?.choices[i];
    if (choice) submit(choice.id);
  };
  function renderGeneric(st) {
    content.innerHTML = '<h3 class="zqp-prompt-instruction">' + escapeText(st.promptOrInstruction) + '</h3><p>Für diese Station sind keine Antworten hinterlegt.</p>';
  }

  // 9. END SUMMARY SCREEN
  function renderEndSummary() {
    if (progressFill) progressFill.style.width = "100%";
    if (btnAction) btnAction.style.display = "none";

    var solvedCount = 0;
    for (var i = 0; i < totalStations; i++) {
      if (attempts[i].complete && attempts[i].feedback && attempts[i].allCorrect) solvedCount++;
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
      const solved = attempts[i].complete && attempts[i].feedback && attempts[i].allCorrect;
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
    attempts = stationsData.map((st, i) => createStationAttempt(st, config.catalogs[i]));
    if (btnAction) btnAction.style.display = "";
    renderStation(0);
  };

  // POINTER DRAG & DROP ENGINE
  actions.zqpStartDrag = function(e, type, id, label) {
    hoverTarget = null;
    if (e.button !== 0 || canAdvance) return;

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
      }
      hoverTarget = null;
    }

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
  };

  btnAction.onclick = () => {
    const st = stationsData[currentStation];
    if (!canAdvance) {
      if (st.type === "ordering") submit(orderedSteps.map(step => step.id));
      if (st.type === "checklist") submit(checkedItemIds);
    } else if (view.advance()) {
      renderView(st);
      focusQuestionOrFeedback();
    } else if (view.complete) {
      if (currentStation + 1 < totalStations) renderStation(currentStation + 1);
      else renderEndSummary();
      focusQuestionOrFeedback();
    }
  };

  function moveStep(from, to) {
    if (canAdvance || from === to || from < 0 || to < 0 || to >= orderedSteps.length) return;
    orderedSteps.splice(to, 0, orderedSteps.splice(from, 1)[0]);
    renderOrdering(stationsData[currentStation]);
  }
  function assignWord(blank, word) {
    if (canAdvance || !blank) return;
    filledBlanks[blank] = word;
    const st = stationsData[currentStation];
    const next = st.fillInBlanks.find(b => !filledBlanks[b.id]);
    if (!next) { submit(filledBlanks); return; }
    activeBlank = next.id;
    renderView(st);
  }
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
    clone.querySelector(".zqp-result-actions")?.remove();
    samples.append(clone);
  }

  stationsData.forEach((st, i) => {
    renderStation(i);
    for (const layout of config.layouts[i]) {
      const feedback = layout.answerKey === undefined ? null : config.catalogs[i][layout.answerKey][layout.correct ? "right" : "wrong"];
      const item = st.mythFactItems?.[layout.mythIndex || 0];
      view = {
        ...attempts[i], feedback, more: Boolean(layout.more), mythIndex: layout.mythIndex || 0,
        mythChoice: item && feedback ? (feedback.correct ? item.isFact : !item.isFact) : null,
        nodeId: layout.nodeId || attempts[i].nodeId, depth: layout.depth || 1,
        matchedIds: layout.matchedExcept ? st.matchingPairs.filter(p => p.id !== layout.matchedExcept).map(p => p.id) : [],
      };
      filledBlanks = Object.fromEntries((st.fillInBlanks || []).map(b => [b.id, b.id === layout.emptyBlank ? "" : layout.blankWord || ""]));
      renderView(st);
      capture(screen);
    }
  });
  root.querySelector(".zqp-measurements").append(samples);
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
