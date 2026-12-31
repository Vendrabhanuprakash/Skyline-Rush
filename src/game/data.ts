import type {
  AchievementDef,
  BiomeDef,
  BiomeId,
  CharacterDef,
  CharacterId,
  CosmeticDef,
  MissionDef,
  PowerUpDef,
  PowerUpId,
  RigSkinId,
  SaveState,
  TrailId,
} from './types';

export const LANE_WIDTH = 2.8;
export const LANES = [-1, 0, 1] as const;
export const DECK_WIDTH = 10.2;
export const CHUNK_LENGTH = 36;
export const BIOME_SEGMENT_METERS = 380;

export const PHYSICS = {
  baseSpeed: 21,           // m/s
  maxSpeed: 42,            // m/s
  speedRampPerSec: 0.24,   // gradual acceleration
  gravity: 42,             // m/s^2
  jumpVelocity: 15.2,      // peak height ~2.75m
  glideGravity: 9.5,       // controlled glide descent
  glideMaxFallSpeed: 3.6,
  fastFallVelocity: -24,
  slideDuration: 0.68,
  laneSwitchRate: 16.5,    // exponential damping speed
  coyoteTime: 0.11,
  jumpBufferTime: 0.14,
  playerHeightStand: 1.78,
  playerHeightSlide: 0.82,
  playerHalfWidth: 0.36,
  nearMissMargin: 1.15,
  abilityCooldownSec: 22,
};

export const MEDIA_ASSETS = {
  cover: '/src/assets/images/cover_skyline_rush_1798295018081.jpg',
  icon: '/src/assets/images/icon_skyline_rush_1798295020761.jpg',
  skyGardens: '/src/assets/images/thumb_sky_gardens_1798295019683.jpg',
  neonDistrict: '/src/assets/images/thumb_neon_district_1798295020054.jpg',
  solarCanyon: '/src/assets/images/thumb_solar_canyon_1798295021008.jpg',
  frozenHeights: '/src/assets/images/thumb_frozen_heights_1798295021910.jpg',
};

export const BIOME_ORDER: BiomeId[] = [
  'sky_gardens',
  'neon_district',
  'solar_canyon',
  'frozen_heights',
];

export const BIOMES: Record<BiomeId, BiomeDef> = {
  sky_gardens: {
    id: 'sky_gardens',
    name: 'Sky Gardens',
    shortDesc: 'Sunlit limestone bridges, cypress terraces, and water channels above the clouds.',
    thumbnail: MEDIA_ASSETS.skyGardens,
    surface: 'limestone',
    skyTop: 0x1b62b8,
    skyHorizon: 0xf4dec1,
    fogColor: 0xcbe0f2,
    fogDensity: 0.0068,
    sunColor: 0xfff1d6,
    sunIntensity: 2.35,
    hemiSky: 0x8cc7f5,
    hemiGround: 0x627c5e,
    hemiIntensity: 1.05,
    rimColor: 0x74e5d8,
    deckPrimary: '#e6e4db',
    deckAccent: '#259d93',
    deckLine: '#f3b34c',
    buildingBase: '#dde1db',
    buildingTrim: '#8fa399',
    windowColor: '#6bb8c9',
    accentHex: '#0FB9A8',
    hazardColor: 0xe6653c,
    milestoneDistance: 500,
  },
  neon_district: {
    id: 'neon_district',
    name: 'Neon District',
    shortDesc: 'Twilight transit decks, delivery drones, and holographic rooftop signage.',
    thumbnail: MEDIA_ASSETS.neonDistrict,
    surface: 'composite',
    skyTop: 0x0c1630,
    skyHorizon: 0x263f6b,
    fogColor: 0x182848,
    fogDensity: 0.0074,
    sunColor: 0xaed4ff,
    sunIntensity: 1.65,
    hemiSky: 0x456cb0,
    hemiGround: 0x1f273b,
    hemiIntensity: 0.95,
    rimColor: 0xffb347,
    deckPrimary: '#242c3e',
    deckAccent: '#24b8d6',
    deckLine: '#f5a524',
    buildingBase: '#1d2538',
    buildingTrim: '#394661',
    windowColor: '#56c2e6',
    accentHex: '#22D3EE',
    hazardColor: 0xff6b35,
    milestoneDistance: 900,
  },
  solar_canyon: {
    id: 'solar_canyon',
    name: 'Solar Canyon',
    shortDesc: 'Sandstone mesas, wind turbines, solar collectors, and steel spans.',
    thumbnail: MEDIA_ASSETS.solarCanyon,
    surface: 'steel',
    skyTop: 0x2d699e,
    skyHorizon: 0xf7b974,
    fogColor: 0xe7b98f,
    fogDensity: 0.0066,
    sunColor: 0xffd79e,
    sunIntensity: 2.55,
    hemiSky: 0xffd9b0,
    hemiGround: 0x8f4e2b,
    hemiIntensity: 1.0,
    rimColor: 0x62b4e8,
    deckPrimary: '#52575e',
    deckAccent: '#e8962e',
    deckLine: '#f2ca52',
    buildingBase: '#b86c43',
    buildingTrim: '#d89b6d',
    windowColor: '#4e83a8',
    accentHex: '#F59E0B',
    hazardColor: 0xe24a2b,
    milestoneDistance: 1300,
  },
  frozen_heights: {
    id: 'frozen_heights',
    name: 'Frozen Heights',
    shortDesc: 'Glacial walkways, alpine settlements, warm lanterns, and cable catwalks.',
    thumbnail: MEDIA_ASSETS.frozenHeights,
    surface: 'ice',
    skyTop: 0x355c87,
    skyHorizon: 0xdbe9f6,
    fogColor: 0xc5d8ea,
    fogDensity: 0.0072,
    sunColor: 0xfff5e8,
    sunIntensity: 2.15,
    hemiSky: 0xd3e8fb,
    hemiGround: 0x4c627a,
    hemiIntensity: 1.15,
    rimColor: 0xffbd6b,
    deckPrimary: '#d5e4f0',
    deckAccent: '#4893c7',
    deckLine: '#f0a63a',
    buildingBase: '#4f6278',
    buildingTrim: '#cbd9e8',
    windowColor: '#f7c16a',
    accentHex: '#60A5FA',
    hazardColor: 0xe05d44,
    milestoneDistance: 1700,
  },
};

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  nova: {
    id: 'nova',
    name: 'Nova',
    role: 'Rookie Courier',
    tagline: 'Balanced stride and crisp cornering built for rapid rooftop deliveries.',
    unlockCost: 0,
    signaturePowerUp: 'aero_wings',
    stats: { speed: 4, jump: 4, glide: 3, shield: 3 },
    palette: {
      primary: '#cc6137',
      secondary: '#456b91',
      accent: '#e5dfc9',
      visor: '#cc6137',
      suit: '#1c2b45',
    },
  },
  atlas: {
    id: 'atlas',
    name: 'Atlas',
    role: 'Heavy Specialist',
    tagline: 'Reinforced shoulder rig and impact dampening built to shrug off hazards.',
    unlockCost: 450,
    signaturePowerUp: 'phase_shield',
    stats: { speed: 3, jump: 3, glide: 3, shield: 5 },
    palette: {
      primary: '#d8dde5',
      secondary: '#c26b25',
      accent: '#f5b041',
      visor: '#38bdf8',
      suit: '#2c3340',
    },
  },
  iris: {
    id: 'iris',
    name: 'Iris',
    role: 'Exploration Specialist',
    tagline: 'Featherweight harness with extended lift and wide magnetic crystal pull.',
    unlockCost: 750,
    signaturePowerUp: 'crystal_pulse',
    stats: { speed: 4, jump: 5, glide: 4, shield: 2 },
    palette: {
      primary: '#eef6f5',
      secondary: '#0f766e',
      accent: '#f46d58',
      visor: '#fde047',
      suit: '#18363b',
    },
  },
  zephyr: {
    id: 'zephyr',
    name: 'Zephyr',
    role: 'Aerial Specialist',
    tagline: 'Swept carbon glider fins engineered for long chasm crossings and high speed.',
    unlockCost: 1200,
    signaturePowerUp: 'overdrive',
    stats: { speed: 5, jump: 4, glide: 5, shield: 2 },
    palette: {
      primary: '#1e355e',
      secondary: '#e6ebf5',
      accent: '#f59e0b',
      visor: '#2dd4bf',
      suit: '#141e33',
    },
  },
};

export const CHARACTER_ORDER: CharacterId[] = ['nova', 'atlas', 'iris', 'zephyr'];

export const POWER_UPS: Record<PowerUpId, PowerUpDef> = {
  crystal_pulse: {
    id: 'crystal_pulse',
    name: 'Crystal Pulse',
    shortDesc: 'Draws nearby energy crystals and power cores toward your courier.',
    baseDuration: 8,
    durationPerLevel: 2,
    upgradeCosts: [120, 240, 420, 680],
    color: '#0FB9A8',
    iconName: 'magnet',
  },
  phase_shield: {
    id: 'phase_shield',
    name: 'Phase Shield',
    shortDesc: 'Absorbs one collision and shatters nearby hazards on impact.',
    baseDuration: 12,
    durationPerLevel: 3,
    upgradeCosts: [140, 260, 450, 720],
    color: '#3B82F6',
    iconName: 'shield',
  },
  aero_wings: {
    id: 'aero_wings',
    name: 'Aero Wings',
    shortDesc: 'Extends glide wings automatically for smooth crossings over wide gaps.',
    baseDuration: 9,
    durationPerLevel: 2,
    upgradeCosts: [130, 250, 440, 700],
    color: '#06B6D4',
    iconName: 'wind',
  },
  overdrive: {
    id: 'overdrive',
    name: 'Overdrive',
    shortDesc: 'Boosts speed with temporary hazard deflection and bonus score rate.',
    baseDuration: 6,
    durationPerLevel: 1.5,
    upgradeCosts: [160, 300, 500, 800],
    color: '#F59E0B',
    iconName: 'zap',
  },
  flux_boots: {
    id: 'flux_boots',
    name: 'Flux Boots',
    shortDesc: 'Increases jump height and locks effortlessly onto wall-run panels.',
    baseDuration: 10,
    durationPerLevel: 2.5,
    upgradeCosts: [120, 240, 400, 650],
    color: '#10B981',
    iconName: 'footprints',
  },
};

export const POWER_UP_ORDER: PowerUpId[] = [
  'crystal_pulse',
  'phase_shield',
  'aero_wings',
  'overdrive',
  'flux_boots',
];

export const TRAILS: CosmeticDef<TrailId>[] = [
  { id: 'sky_ribbon', name: 'Sky Ribbon', cost: 0, primaryColor: '#38bdf8', accentColor: '#f8fafc' },
  { id: 'amber_spark', name: 'Amber Arc', cost: 220, primaryColor: '#f59e0b', accentColor: '#fef08a' },
  { id: 'teal_arc', name: 'Teal Pulse', cost: 340, primaryColor: '#0fb9a8', accentColor: '#99f6e4' },
  { id: 'frost_mist', name: 'Alpine Mist', cost: 480, primaryColor: '#93c5fd', accentColor: '#ffffff' },
];

export const RIG_SKINS: CosmeticDef<RigSkinId>[] = [
  { id: 'standard', name: 'Original Finish', cost: 0, primaryColor: '#f4f6fa', accentColor: '#0fb9a8' },
  { id: 'cobalt_carbon', name: 'Cobalt Carbon', cost: 280, primaryColor: '#1e3a8a', accentColor: '#38bdf8' },
  { id: 'solar_brass', name: 'Solar Brass', cost: 420, primaryColor: '#b45309', accentColor: '#fcd34d' },
  { id: 'alpine_ceramic', name: 'Alpine Ceramic', cost: 580, primaryColor: '#cbd5e1', accentColor: '#f97316' },
];

export const DAILY_MISSION_POOL: MissionDef[] = [
  { id: 'd_dist_450', period: 'daily', title: 'Sprint 450m in total', metric: 'distance', target: 450, reward: 90 },
  { id: 'd_cryst_40', period: 'daily', title: 'Collect 40 energy crystals', metric: 'crystals', target: 40, reward: 85 },
  { id: 'd_jump_18', period: 'daily', title: 'Execute 18 rooftop jumps', metric: 'jumps', target: 18, reward: 75 },
  { id: 'd_slide_12', period: 'daily', title: 'Slide under 12 obstacles', metric: 'slides', target: 12, reward: 75 },
  { id: 'd_nearmiss_6', period: 'daily', title: 'Earn 6 near-miss bonuses', metric: 'near_miss', target: 6, reward: 110 },
  { id: 'd_core_2', period: 'daily', title: 'Deliver 2 power cores', metric: 'cores', target: 2, reward: 120 },
  { id: 'd_wall_3', period: 'daily', title: 'Complete 3 wall-runs', metric: 'wall_runs', target: 3, reward: 100 },
  { id: 'd_runs_3', period: 'daily', title: 'Complete 3 courier runs', metric: 'runs', target: 3, reward: 80 },
];

export const WEEKLY_MISSION_POOL: MissionDef[] = [
  { id: 'w_dist_4500', period: 'weekly', title: 'Cover 4,500m across all runs', metric: 'distance', target: 4500, reward: 320 },
  { id: 'w_cryst_350', period: 'weekly', title: 'Collect 350 energy crystals', metric: 'crystals', target: 350, reward: 300 },
  { id: 'w_cores_15', period: 'weekly', title: 'Deliver 15 power cores', metric: 'cores', target: 15, reward: 380 },
  { id: 'w_nearmiss_40', period: 'weekly', title: 'Pull off 40 near-misses', metric: 'near_miss', target: 40, reward: 350 },
  { id: 'w_wall_20', period: 'weekly', title: 'Link 20 wall-runs', metric: 'wall_runs', target: 20, reward: 340 },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'a_first_run', title: 'First Dispatch', desc: 'Complete your first rooftop run.', metric: 'runs', target: 1, reward: 60 },
  { id: 'a_dist_500', title: 'Cloudline Sprinter', desc: 'Run 500m total distance.', metric: 'distance', target: 500, reward: 100 },
  { id: 'a_dist_3000', title: 'Skyline Veteran', desc: 'Run 3,000m total distance.', metric: 'distance', target: 3000, reward: 220 },
  { id: 'a_cryst_250', title: 'Crystal Collector', desc: 'Gather 250 energy crystals.', metric: 'crystals', target: 250, reward: 160 },
  { id: 'a_core_10', title: 'Core Specialist', desc: 'Deliver 10 power cores.', metric: 'cores', target: 10, reward: 240 },
  { id: 'a_nearmiss_25', title: 'Razor Margin', desc: 'Score 25 near-miss bonuses.', metric: 'near_miss', target: 25, reward: 200 },
  { id: 'a_wall_10', title: 'Wall Runner', desc: 'Chain 10 wall-run transfers.', metric: 'wall_runs', target: 10, reward: 180 },
  { id: 'a_neon_visit', title: 'Night Shift', desc: 'Reach the Neon District.', metric: 'biome_reach', target: 1, biomeTarget: 'neon_district', reward: 140 },
  { id: 'a_solar_visit', title: 'Mesa Runner', desc: 'Reach Solar Canyon.', metric: 'biome_reach', target: 1, biomeTarget: 'solar_canyon', reward: 200 },
  { id: 'a_frozen_visit', title: 'Peak Express', desc: 'Reach Frozen Heights.', metric: 'biome_reach', target: 1, biomeTarget: 'frozen_heights', reward: 280 },
];

export function getDayKey(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
}

export function getWeekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getActiveDailyMissions(dayKey: string): MissionDef[] {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  const picked: MissionDef[] = [];
  const indices = new Set<number>();
  while (indices.size < 3) {
    indices.add(hash % DAILY_MISSION_POOL.length);
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  indices.forEach((idx) => picked.push(DAILY_MISSION_POOL[idx]));
  return picked;
}

export function getActiveWeeklyMissions(weekKey: string): MissionDef[] {
  let hash = 0;
  for (let i = 0; i < weekKey.length; i++) hash = (hash * 37 + weekKey.charCodeAt(i)) >>> 0;
  const picked: MissionDef[] = [];
  const indices = new Set<number>();
  while (indices.size < 3) {
    indices.add(hash % WEEKLY_MISSION_POOL.length);
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  indices.forEach((idx) => picked.push(WEEKLY_MISSION_POOL[idx]));
  return picked;
}

export function createDefaultSaveState(): SaveState {
  return {
    version: 1,
    crystals: 100, // Small starter stipend so players can immediately try upgrading gear
    selectedCharacter: 'nova',
    unlockedCharacters: ['nova'],
    equippedAbility: 'aero_wings',
    powerUpLevels: {
      crystal_pulse: 1,
      phase_shield: 1,
      aero_wings: 1,
      overdrive: 1,
      flux_boots: 1,
    },
    selectedTrail: 'sky_ribbon',
    unlockedTrails: ['sky_ribbon'],
    selectedRigSkin: 'standard',
    unlockedRigSkins: ['standard'],
    claimedAchievements: {},
    claimedMilestones: {},
    missions: {
      dayKey: getDayKey(),
      weekKey: getWeekKey(),
      dailyProgress: {},
      dailyClaimed: {},
      weeklyProgress: {},
      weeklyClaimed: {},
    },
    records: {
      highScore: 0,
      bestDistance: 0,
      bestCombo: 0,
      totalCrystalsEarned: 0,
      totalRuns: 0,
      totalDistance: 0,
      totalDeliveries: 0,
      totalNearMisses: 0,
      totalJumps: 0,
      totalSlides: 0,
      totalWallRuns: 0,
      bestBiomeDistances: {
        sky_gardens: 0,
        neon_district: 0,
        solar_canyon: 0,
        frozen_heights: 0,
      },
    },
    settings: {
      musicVolume: 0.55,
      sfxVolume: 0.8,
      musicMuted: false,
      sfxMuted: false,
      reducedMotion: false,
      quality: 'auto',
      startingBiome: 'sky_gardens',
      tutorialCompleted: false,
    },
  };
}
