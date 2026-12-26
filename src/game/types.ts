export type GameScreen =
  | 'loading'
  | 'menu'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'characters'
  | 'equipment'
  | 'missions'
  | 'records'
  | 'settings';

export type BiomeId = 'sky_gardens' | 'neon_district' | 'solar_canyon' | 'frozen_heights';

export type CharacterId = 'nova' | 'atlas' | 'iris' | 'zephyr';

export type PowerUpId =
  | 'crystal_pulse'
  | 'phase_shield'
  | 'aero_wings'
  | 'overdrive'
  | 'flux_boots';

export type TrailId = 'sky_ribbon' | 'amber_spark' | 'teal_arc' | 'frost_mist';
export type RigSkinId = 'standard' | 'cobalt_carbon' | 'solar_brass' | 'alpine_ceramic';

export type GraphicsQuality = 'auto' | 'high' | 'balanced' | 'low';

export type SurfaceMaterial = 'limestone' | 'composite' | 'steel' | 'ice';

export type AnimState =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'slide'
  | 'wallrun_left'
  | 'wallrun_right'
  | 'glide'
  | 'damage'
  | 'victory';

export type ObstacleKind =
  | 'barrier_low'     // Jump over
  | 'barrier_high'    // Slide under
  | 'blockade'        // Dodge around
  | 'drone'           // Hovering moving drone (dodge or slide under if elevated)
  | 'gap'             // Chasm gap (jump, ramp, or glide)
  | 'vent_stack';     // Tall rooftop obstacle (dodge)

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  tagline: string;
  unlockCost: number;
  signaturePowerUp: PowerUpId;
  stats: {
    speed: number;    // 1–5
    jump: number;     // 1–5
    glide: number;    // 1–5
    shield: number;   // 1–5
  };
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    visor: string;
    suit: string;
  };
}

export interface BiomeDef {
  id: BiomeId;
  name: string;
  shortDesc: string;
  thumbnail: string;
  surface: SurfaceMaterial;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  deckPrimary: string;
  deckAccent: string;
  deckLine: string;
  buildingBase: string;
  buildingTrim: string;
  windowColor: string;
  accentHex: string;
  hazardColor: number;
  milestoneDistance: number;
}

export interface PowerUpDef {
  id: PowerUpId;
  name: string;
  shortDesc: string;
  baseDuration: number;     // seconds
  durationPerLevel: number; // seconds
  upgradeCosts: number[];   // level 1->2, 2->3, 3->4, 4->5
  color: string;
  iconName: 'magnet' | 'shield' | 'wind' | 'zap' | 'footprints';
}

export interface CosmeticDef<T extends string> {
  id: T;
  name: string;
  cost: number;
  primaryColor: string;
  accentColor: string;
}

export type MissionMetric =
  | 'distance'
  | 'crystals'
  | 'cores'
  | 'near_miss'
  | 'jumps'
  | 'slides'
  | 'wall_runs'
  | 'score'
  | 'runs'
  | 'biome_reach';

export interface MissionDef {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  metric: MissionMetric;
  target: number;
  reward: number;
  biomeTarget?: BiomeId;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  metric: MissionMetric;
  target: number;
  reward: number;
  biomeTarget?: BiomeId;
}

export interface SettingsState {
  musicVolume: number;       // 0..1
  sfxVolume: number;         // 0..1
  musicMuted: boolean;
  sfxMuted: boolean;
  reducedMotion: boolean;
  quality: GraphicsQuality;
  startingBiome: BiomeId;
  tutorialCompleted: boolean;
}

export interface BestRecord {
  highScore: number;
  bestDistance: number;
  bestCombo: number;
  totalCrystalsEarned: number;
  totalRuns: number;
  totalDistance: number;
  totalDeliveries: number;
  totalNearMisses: number;
  totalJumps: number;
  totalSlides: number;
  totalWallRuns: number;
  bestBiomeDistances: Record<BiomeId, number>;
}

export interface MissionProgressState {
  dayKey: string;
  weekKey: string;
  dailyProgress: Record<string, number>;
  dailyClaimed: Record<string, boolean>;
  weeklyProgress: Record<string, number>;
  weeklyClaimed: Record<string, boolean>;
}

export interface SaveState {
  version: number;
  crystals: number;
  selectedCharacter: CharacterId;
  unlockedCharacters: CharacterId[];
  equippedAbility: PowerUpId;
  powerUpLevels: Record<PowerUpId, number>;
  selectedTrail: TrailId;
  unlockedTrails: TrailId[];
  selectedRigSkin: RigSkinId;
  unlockedRigSkins: RigSkinId[];
  claimedAchievements: Record<string, boolean>;
  claimedMilestones: Record<string, boolean>;
  missions: MissionProgressState;
  records: BestRecord;
  settings: SettingsState;
}

export interface RunSummary {
  score: number;
  distance: number;
  crystals: number;
  coresDelivered: number;
  nearMisses: number;
  maxCombo: number;
  jumps: number;
  slides: number;
  wallRuns: number;
  biomeReached: BiomeId;
  biomesVisited: BiomeId[];
  isNewBest: boolean;
  isNewDistance: boolean;
  durationSec: number;
  bonusDoubled: boolean;
  reviveUsed: boolean;
}

export interface HudSnapshot {
  score: number;
  distance: number;
  crystals: number;
  coresDelivered: number;
  combo: number;
  comboTimer: number; // 0..1
  speedKmh: number;
  biome: BiomeId;
  biomeBanner: string | null;
  activePowerUps: { id: PowerUpId; remaining: number; duration: number }[];
  abilityCooldown: number; // 0..1 (1 = ready)
  abilityReady: boolean;
  hasShield: boolean;
  callout: { id: number; label: string; bonus: string; tone: 'teal' | 'amber' | 'sky' | 'rose' } | null;
  tutorialStep: number; // -1 = inactive, 0..5 = steps
  canRevive: boolean;
  pausedForAd: boolean;
}

export interface WorldObstacle {
  id: number;
  kind: ObstacleKind;
  lane: number;        // -1, 0, 1
  z: number;           // local offset within chunk (0..chunkLength)
  width: number;
  height: number;
  length: number;
  yOffset: number;     // bottom height above deck (e.g. barrier_high hovers)
  moving?: boolean;
  moveSpeed?: number;
  moveAmp?: number;
  movePhase?: number;
}

export interface WorldCrystal {
  id: number;
  x: number;           // world X (lane or side walkway)
  y: number;           // height above ground
  z: number;           // local z within chunk
  isCore?: boolean;    // high-value delivery power core
}

export interface WorldPowerUpPickup {
  id: number;
  powerUp: PowerUpId;
  x: number;
  y: number;
  z: number;
}

export interface WorldRamp {
  id: number;
  lane: number;
  z: number;
  length: number;
  height: number;
}

export interface WorldWallRunPanel {
  id: number;
  side: -1 | 1;        // left or right edge
  zStart: number;
  length: number;
  elevation: number;
}

export interface WorldBranchPlatform {
  id: number;
  side: -1 | 1;
  x: number;
  zStart: number;
  length: number;
  elevation: number;
}

export interface GeneratedChunk {
  index: number;
  worldZStart: number; // negative Z heading forward
  length: number;
  biome: BiomeId;
  patternName: string;
  deckGaps: { zStart: number; zEnd: number; hasRamp: boolean }[];
  obstacles: WorldObstacle[];
  crystals: WorldCrystal[];
  pickups: WorldPowerUpPickup[];
  ramps: WorldRamp[];
  wallPanels: WorldWallRunPanel[];
  branches: WorldBranchPlatform[];
  safePathLanes: number[]; // sampled safe lane per 4m slice for verification
  difficulty: number;
}

export interface PlaygamaAdStatus {
  interstitialSupported: boolean;
  rewardedSupported: boolean;
  platformId: string;
  lastError: string | null;
}
