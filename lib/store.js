import AsyncStorage from "@react-native-async-storage/async-storage";
import { buildDefaultPlan, getTodayKey } from "./plan.js";

const STORAGE_KEY = "move_timeline_state_v1";

// ---------- Helpers ----------
function initialState() {
  const blocks = buildDefaultPlan();
  blocks[0].status = "active";

  return {
    dateKey: getTodayKey(),
    isPaused: false,
    pausedAt: null,
    activeIndex: 0,
    blocks,
    history: [],
  };
}

function ensureCorrectDay(state) {
  const today = getTodayKey();
  if (!state || state.dateKey !== today) return initialState();
  return state;
}

function cloneBlocks(blocks) {
  return blocks.map((b) => ({ ...b }));
}

function findNextPendingIndex(blocks, startIndex) {
  for (let i = startIndex; i < blocks.length; i++) {
    if (blocks[i].status === "pending") return i;
  }
  return -1;
}

function getHistoryArray(state) {
  return Array.isArray(state.history) ? [...state.history] : [];
}

// ---------- Persistence ----------
export async function loadState() {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  const parsed = raw ? JSON.parse(raw) : null;
  return ensureCorrectDay(parsed);
}

export async function saveState(state) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ---------- Pause / Resume ----------
export function pauseState(state) {
  if (state.isPaused) return state;

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "pause",
  });

  return {
    ...state,
    isPaused: true,
    pausedAt: new Date().toISOString(),
    history,
  };
}

export function resumeState(state) {
  const fixed = ensureCorrectDay(state);

  const history = getHistoryArray(fixed);
  history.push({
    ts: new Date().toISOString(),
    action: "resume",
  });

  return {
    ...fixed,
    isPaused: false,
    pausedAt: null,
    history,
  };
}

// ---------- Block transitions ----------
export function completeBlock(state, blockId) {
  if (state.isPaused) return state;

  const blocks = cloneBlocks(state.blocks);
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return state;

  if (blocks[idx].status !== "active") return state;

  blocks[idx].status = "completed";

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "complete",
    blockId,
  });

  const nextIdx = findNextPendingIndex(blocks, idx + 1);
  if (nextIdx !== -1) {
    blocks[nextIdx].status = "active";
    return { ...state, blocks, activeIndex: nextIdx, history };
  }

  // Day complete
  return { ...state, blocks, activeIndex: -1, history };
}

export function skipBlock(state, blockId) {
  if (state.isPaused) return state;

  const blocks = cloneBlocks(state.blocks);
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return state;

  if (blocks[idx].status !== "active") return state;

  blocks[idx].status = "skipped";

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "skip",
    blockId,
  });

  const nextIdx = findNextPendingIndex(blocks, idx + 1);
  if (nextIdx !== -1) {
    blocks[nextIdx].status = "active";
    return { ...state, blocks, activeIndex: nextIdx, history };
  }

  return { ...state, blocks, activeIndex: -1, history };
}

// ---------- Routines ----------
export function incrementRoutine(state, blockId) {
  if (state.isPaused) return state;

  const blocks = cloneBlocks(state.blocks);
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return state;

  const block = blocks[idx];
  if (block.type !== "ROUTINES") return state;
  if (block.status !== "active") return state;

  const target = typeof block.routinesTarget === "number" ? block.routinesTarget : 10;
  const done = typeof block.routinesDone === "number" ? block.routinesDone : 0;

  const nextDone = Math.min(done + 1, target);
  block.routinesDone = nextDone;

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "routine_complete",
    blockId,
    routinesDone: nextDone,
    routinesTarget: target,
  });

  // Auto-complete when target is hit
  if (nextDone >= target) {
    const intermediate = { ...state, blocks, history };
    return completeBlock(intermediate, blockId);
  }

  return { ...state, blocks, history };
}

// ---------- Backtrack ----------
export function goBack(state) {
  if (state.isPaused) return state;

  const blocks = cloneBlocks(state.blocks);

  // Find current active
  let currentIdx = blocks.findIndex((b) => b.status === "active");
  if (currentIdx === -1) currentIdx = state.activeIndex;

  // If day complete (activeIndex = -1), go back to last block
  if (currentIdx === -1) currentIdx = blocks.length - 1;

  if (currentIdx <= 0) return state;

  const prevIdx = currentIdx - 1;

  // Current active becomes pending again (so it can be resumed later)
  if (blocks[currentIdx].status === "active") {
    blocks[currentIdx].status = "pending";
  }

  // Previous block becomes active (even if it was completed/skipped)
  const prevOldStatus = blocks[prevIdx].status;
  blocks[prevIdx].status = "active";

  // Ensure no other "active" exists
  for (let i = 0; i < blocks.length; i++) {
    if (i !== prevIdx && blocks[i].status === "active") {
      blocks[i].status = "pending";
    }
  }

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "back",
    fromIndex: currentIdx,
    toIndex: prevIdx,
    prevWas: prevOldStatus,
  });

  return { ...state, blocks, activeIndex: prevIdx, history };
}

export function decrementRoutine(state, blockId) {
  if (state.isPaused) return state;

  const blocks = cloneBlocks(state.blocks);
  const idx = blocks.findIndex((b) => b.id === blockId);
  if (idx === -1) return state;

  const block = blocks[idx];
  if (block.type !== "ROUTINES") return state;
  if (block.status !== "active") return state;

  const done = typeof block.routinesDone === "number" ? block.routinesDone : 0;
  const nextDone = Math.max(done - 1, 0);
  block.routinesDone = nextDone;

  const history = getHistoryArray(state);
  history.push({
    ts: new Date().toISOString(),
    action: "routine_undo",
    blockId,
    routinesDone: nextDone,
  });

  return { ...state, blocks, history };
}

export async function resetTodayState() {
  await AsyncStorage.removeItem(STORAGE_KEY);
  return await loadState();
}
