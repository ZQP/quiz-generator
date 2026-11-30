// This self-contained function also runs inside downloaded HTML and CMS embeds.
export default function createStationAttempt(station, catalog) {
  const scene = station.branchingScenario;
  const nodeId = scene?.nodes?.[scene.rootNodeId] ? scene.rootNodeId : Object.keys(scene?.nodes || {})[0];
  const visited = new Set(nodeId ? [nodeId] : []);
  let nextNode = null;
  const state = {
    feedback: null, complete: !Object.keys(catalog).length, allCorrect: true,
    mythIndex: 0, mythChoice: null, matchedIds: [], buckets: Object.create(null), nodeId, depth: 1,
    submit, advance,
  };
  if (station.type === "branching_scenario" && !scene?.nodes[nodeId]?.choices?.length) state.complete = true;

  function submit(answer) {
    if (state.complete || state.feedback) return false;
    let key = "task";
    let correct;
    let last = true;
    switch (station.type) {
      case "myth_fact": {
        const item = station.mythFactItems[state.mythIndex];
        if (!item || typeof answer !== "boolean") return false;
        key = String(state.mythIndex);
        correct = answer === item.isFact;
        state.mythChoice = answer;
        last = state.mythIndex + 1 === station.mythFactItems.length;
        break;
      }
      case "single_choice":
      case "comparison":
      case "dilemma": {
        const choices = station.type === "single_choice" ? station.options
          : station.type === "comparison" ? station.comparisonScenarios : station.dilemmaReactions;
        const index = station.type === "dilemma" ? choices.findIndex(c => c.id === answer) : answer;
        const choice = choices[index];
        if (!choice) return false;
        key = String(index);
        correct = Boolean(station.type === "dilemma" ? choice.isOptimal : choice.isCorrect);
        break;
      }
      case "matching": {
        const pairs = station.matchingPairs;
        const index = pairs.findIndex(p => p.id === answer?.term);
        if (index < 0 || !pairs.some(p => p.id === answer.solution) ||
            state.matchedIds.includes(answer.term) || state.matchedIds.includes(answer.solution)) return false;
        key = String(index);
        correct = answer.term === answer.solution;
        state.matchedIds.push(answer.term);
        last = state.matchedIds.length === pairs.length;
        break;
      }
      case "bucket_sort": {
        const items = station.bucketSortItems;
        const index = items.findIndex(item => item.id === answer?.item);
        if (index < 0 || Object.hasOwn(state.buckets, answer.item) || !["do", "dont"].includes(answer.bucket)) return false;
        key = String(index);
        correct = items[index].targetBucket === answer.bucket;
        state.buckets[answer.item] = answer.bucket;
        last = Object.keys(state.buckets).length === items.length;
        break;
      }
      case "ordering": {
        const steps = station.orderingSteps;
        if (!Array.isArray(answer) || answer.length !== steps.length || new Set(answer).size !== steps.length ||
            !answer.every(id => steps.some(step => step.id === id))) return false;
        const sorted = steps.slice().sort((a, b) => a.correctIndex - b.correctIndex);
        correct = sorted.every((step, i) => step.id === answer[i]);
        break;
      }
      case "checklist": {
        const items = station.checklistItems;
        if (!Array.isArray(answer) || !answer.every(id => items.some(item => item.id === id)) ||
            (!answer.length && items.some(item => item.isCorrect))) return false;
        correct = items.every(item => item.isCorrect === answer.includes(item.id));
        break;
      }
      case "fill_in_the_blank":
        if (!station.fillInBlanks.every(blank => typeof answer?.[blank.id] === "string" && answer[blank.id].length)) return false;
        correct = station.fillInBlanks.every(blank => blank.correctWord === answer[blank.id]);
        break;
      case "branching_scenario": {
        const choices = scene.nodes[state.nodeId].choices;
        const index = choices.findIndex(choice => choice.id === answer);
        const choice = choices[index];
        if (!choice) return false;
        key = JSON.stringify([state.nodeId, index]);
        correct = Boolean(choice.isOptimal);
        nextNode = choice.nextStepId;
        last = !scene.nodes[nextNode]?.choices?.length || visited.has(nextNode);
        break;
      }
      default: return false;
    }
    state.feedback = catalog[key][correct ? "right" : "wrong"];
    state.allCorrect = state.allCorrect && correct;
    state.complete = last;
    return true;
  }

  function advance() {
    if (!state.feedback || state.complete) return false;
    if (station.type === "myth_fact") {
      state.mythIndex++;
      state.mythChoice = null;
    } else if (station.type === "branching_scenario") {
      state.nodeId = nextNode;
      state.depth++;
      visited.add(nextNode);
    }
    state.feedback = null;
    return true;
  }
  return state;
}
