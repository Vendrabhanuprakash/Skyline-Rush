import {
  createDefaultSaveState,
  getActiveDailyMissions,
  getActiveWeeklyMissions,
  getDayKey,
  getWeekKey,
} from './data';
import { playgama } from './playgama';
import type { MissionDef, MissionMetric, RunSummary, SaveState } from './types';

const STORAGE_KEY = 'save_v1';

function mergeSave(raw: Partial<SaveState> | null): SaveState {
  const base = createDefaultSaveState();
  if (!raw || typeof raw !== 'object') return base;

  const merged: SaveState = {
    ...base,
    ...raw,
    powerUpLevels: { ...base.powerUpLevels, ...(raw.powerUpLevels ?? {}) },
    records: {
      ...base.records,
      ...(raw.records ?? {}),
      bestBiomeDistances: {
        ...base.records.bestBiomeDistances,
        ...(raw.records?.bestBiomeDistances ?? {}),
      },
    },
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    missions: { ...base.missions, ...(raw.missions ?? {}) },
    claimedAchievements: { ...(raw.claimedAchievements ?? {}) },
    claimedMilestones: { ...(raw.claimedMilestones ?? {}) },
    unlockedCharacters: Array.isArray(raw.unlockedCharacters) && raw.unlockedCharacters.length
      ? Array.from(new Set(['nova', ...raw.unlockedCharacters]))
      : base.unlockedCharacters,
    unlockedTrails: Array.isArray(raw.unlockedTrails) && raw.unlockedTrails.length
      ? Array.from(new Set(['sky_ribbon', ...raw.unlockedTrails]))
      : base.unlockedTrails,
    unlockedRigSkins: Array.isArray(raw.unlockedRigSkins) && raw.unlockedRigSkins.length
      ? Array.from(new Set(['standard', ...raw.unlockedRigSkins]))
      : base.unlockedRigSkins,
  };

  // Rollover daily / weekly mission periods automatically
  const today = getDayKey();
  if (merged.missions.dayKey !== today) {
    merged.missions.dayKey = today;
    merged.missions.dailyProgress = {};
    merged.missions.dailyClaimed = {};
  }
  const thisWeek = getWeekKey();
  if (merged.missions.weekKey !== thisWeek) {
    merged.missions.weekKey = thisWeek;
    merged.missions.weeklyProgress = {};
    merged.missions.weeklyClaimed = {};
  }

  return merged;
}

export async function loadSaveState(): Promise<SaveState> {
  const [raw] = await playgama.storageGet([STORAGE_KEY]);
  if (!raw) return createDefaultSaveState();
  try {
    return mergeSave(JSON.parse(raw) as Partial<SaveState>);
  } catch {
    return createDefaultSaveState();
  }
}

let _saveTimer: number | null = null;
let _pendingState: SaveState | null = null;

/** Debounced save so storage writes only happen on meaningful state changes. */
export function scheduleSaveState(state: SaveState, immediate = false): void {
  _pendingState = state;
  if (_saveTimer !== null) {
    window.clearTimeout(_saveTimer);
    _saveTimer = null;
  }
  if (immediate) {
    const payload = JSON.stringify(state);
    _pendingState = null;
    playgama.storageSet([STORAGE_KEY], [payload]).catch(() => {});
    return;
  }
  _saveTimer = window.setTimeout(() => {
    if (_pendingState) {
      const payload = JSON.stringify(_pendingState);
      _pendingState = null;
      playgama.storageSet([STORAGE_KEY], [payload]).catch(() => {});
    }
    _saveTimer = null;
  }, 250);
}

export function getMetricDelta(summary: RunSummary, metric: MissionMetric, m: MissionDef): number {
  switch (metric) {
    case 'distance':
      return summary.distance;
    case 'crystals':
      return summary.crystals;
    case 'cores':
      return summary.coresDelivered;
    case 'near_miss':
      return summary.nearMisses;
    case 'jumps':
      return summary.jumps;
    case 'slides':
      return summary.slides;
    case 'wall_runs':
      return summary.wallRuns;
    case 'score':
      return summary.score;
    case 'runs':
      return 1;
    case 'biome_reach':
      return m.biomeTarget && summary.biomesVisited.includes(m.biomeTarget) ? 1 : 0;
  }
}

export function applyRunToSave(prev: SaveState, summary: RunSummary): { next: SaveState; isNewBest: boolean; isNewDistance: boolean } {
  const isNewBest = summary.score > prev.records.highScore;
  const isNewDistance = summary.distance > prev.records.bestDistance;

  const bestBiomeDistances = { ...prev.records.bestBiomeDistances };
  for (const b of summary.biomesVisited) {
    if (summary.distance > (bestBiomeDistances[b] || 0)) {
      bestBiomeDistances[b] = summary.distance;
    }
  }

  const dayKey = getDayKey();
  const weekKey = getWeekKey();
  const dailyProgress = prev.missions.dayKey === dayKey ? { ...prev.missions.dailyProgress } : {};
  const dailyClaimed = prev.missions.dayKey === dayKey ? { ...prev.missions.dailyClaimed } : {};
  const weeklyProgress = prev.missions.weekKey === weekKey ? { ...prev.missions.weeklyProgress } : {};
  const weeklyClaimed = prev.missions.weekKey === weekKey ? { ...prev.missions.weeklyClaimed } : {};

  for (const m of getActiveDailyMissions(dayKey)) {
    const cur = dailyProgress[m.id] || 0;
    dailyProgress[m.id] = Math.min(m.target, cur + getMetricDelta(summary, m.metric, m));
  }
  for (const m of getActiveWeeklyMissions(weekKey)) {
    const cur = weeklyProgress[m.id] || 0;
    weeklyProgress[m.id] = Math.min(m.target, cur + getMetricDelta(summary, m.metric, m));
  }

  const next: SaveState = {
    ...prev,
    crystals: prev.crystals + summary.crystals,
    records: {
      highScore: Math.max(prev.records.highScore, summary.score),
      bestDistance: Math.max(prev.records.bestDistance, summary.distance),
      bestCombo: Math.max(prev.records.bestCombo, summary.maxCombo),
      totalCrystalsEarned: prev.records.totalCrystalsEarned + summary.crystals,
      totalRuns: prev.records.totalRuns + 1,
      totalDistance: prev.records.totalDistance + summary.distance,
      totalDeliveries: prev.records.totalDeliveries + summary.coresDelivered,
      totalNearMisses: prev.records.totalNearMisses + summary.nearMisses,
      totalJumps: prev.records.totalJumps + summary.jumps,
      totalSlides: prev.records.totalSlides + summary.slides,
      totalWallRuns: prev.records.totalWallRuns + summary.wallRuns,
      bestBiomeDistances,
    },
    missions: {
      dayKey,
      weekKey,
      dailyProgress,
      dailyClaimed,
      weeklyProgress,
      weeklyClaimed,
    },
  };

  return { next, isNewBest, isNewDistance };
}
