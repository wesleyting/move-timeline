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
    nextReminderAt: null,
reminderId: null,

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
    // write-through today's snapshot into historyByDate
try {
  const todayKey = getLocalDateKey();
  const historyByDate = typeof state.historyByDate === "object" && state.historyByDate
    ? { ...state.historyByDate }
    : {};

  historyByDate[todayKey] = snapshotFromState(state);

  state = { ...state, historyByDate };
} catch {
  // ignore
}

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

export function getTodaySummary(state) {
  const blocks = Array.isArray(state?.blocks) ? state.blocks : [];

  const byType = (type) => blocks.find((b) => b.type === type);

  const morning = byType("MORNING_WALK");
  const routines = byType("ROUTINES");
  const night = byType("NIGHT_WALK");

  const completedBlocks = blocks.filter((b) => b.status === "completed").length;

  return {
    totalBlocks: blocks.length,
    completedBlocks,

    morningWalkDone: morning ? morning.status === "completed" : null,
    nightWalkDone: night ? night.status === "completed" : null,

    routinesDone: routines?.routinesDone ?? 0,
    routinesTarget: routines?.routinesTarget ?? 10,
  };
}


function pad2(n) {
  return String(n).padStart(2, "0");
}

function getLocalDateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function snapshotFromState(state) {
  const blocks = Array.isArray(state?.blocks) ? state.blocks : [];
  const find = (type) => blocks.find((b) => b.type === type);

  const morning = find("MORNING_WALK");
  const routines = find("ROUTINES");
  const night = find("NIGHT_WALK");

  const routinesDone = routines?.routinesDone ?? 0;
  const routinesTarget = routines?.routinesTarget ?? 10;

  return {
    morningWalkDone: !!morning && morning.status === "completed",
    routinesDone,
    routinesTarget,
    routinesHit: routinesDone >= routinesTarget,
    nightWalkDone: !!night && night.status === "completed",
  };
}

export function getLastNDaysKeys(n = 7) {
  const keys = [];
  const base = new Date();
  base.setHours(12, 0, 0, 0); // avoid DST edge weirdness

  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    keys.push(getLocalDateKey(d));
  }
  return keys;
}

export function getHistoryByDate(state) {
  return state && state.historyByDate && typeof state.historyByDate === "object"
    ? state.historyByDate
    : {};
}