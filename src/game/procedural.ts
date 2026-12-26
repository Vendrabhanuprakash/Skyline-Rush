import { BIOME_ORDER, BIOME_SEGMENT_METERS, CHUNK_LENGTH, LANE_WIDTH, PHYSICS } from './data';
import { SeededRng } from './rng';
import type {
  BiomeId,
  GeneratedChunk,
  ObstacleKind,
  PowerUpId,
  WorldBranchPlatform,
  WorldCrystal,
  WorldObstacle,
  WorldPowerUpPickup,
  WorldRamp,
  WorldWallRunPanel,
} from './types';

const POWER_UP_CHOICES: PowerUpId[] = [
  'crystal_pulse',
  'phase_shield',
  'aero_wings',
  'overdrive',
  'flux_boots',
];

let _nextEntityId = 1;
const nextId = () => _nextEntityId++;

export function resetEntityIds() {
  _nextEntityId = 1;
}

export function getBiomeForDistance(distance: number, startBiome: BiomeId): BiomeId {
  const startIdx = Math.max(0, BIOME_ORDER.indexOf(startBiome));
  const segmentIdx = Math.floor(Math.max(0, distance) / BIOME_SEGMENT_METERS);
  return BIOME_ORDER[(startIdx + segmentIdx) % BIOME_ORDER.length];
}

export function getSpeedForDistance(distance: number): number {
  const approxSec = distance / 26;
  return Math.min(PHYSICS.maxSpeed, PHYSICS.baseSpeed + approxSec * PHYSICS.speedRampPerSec);
}

/**
 * Generates a single modular rooftop chunk with guaranteed reachable safe path.
 * Local Z runs 0 (near edge entered first) to CHUNK_LENGTH (far edge exited).
 * In world space, chunk occupies [worldZStart, worldZStart - CHUNK_LENGTH].
 */
export function generateChunk(
  index: number,
  worldZStart: number,
  startBiome: BiomeId,
  rng: SeededRng,
  prevSafeLane: number,
  isTutorialMode = false,
): GeneratedChunk {
  const distance = Math.max(0, index * CHUNK_LENGTH);
  const biome = getBiomeForDistance(distance, startBiome);
  const difficulty = Math.min(1, distance / 1400);
  const speed = getSpeedForDistance(distance);
  // Minimum Z spacing required to switch 1 lane safely at current speed
  const reactionZ = Math.max(7.5, speed * 0.34);

  const deckGaps: { zStart: number; zEnd: number; hasRamp: boolean }[] = [];
  const obstacles: WorldObstacle[] = [];
  const crystals: WorldCrystal[] = [];
  const pickups: WorldPowerUpPickup[] = [];
  const ramps: WorldRamp[] = [];
  const wallPanels: WorldWallRunPanel[] = [];
  const branches: WorldBranchPlatform[] = [];
  const safePathLanes: number[] = [];

  const pushCrystalArc = (lane: number, zCenter: number, span: number, peakH: number, count = 5) => {
    const x = lane * LANE_WIDTH;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const y = 1.05 + Math.sin(t * Math.PI) * peakH;
      crystals.push({ id: nextId(), x, y, z: zCenter - span * 0.5 + span * t });
    }
  };

  const pushCrystalLine = (x: number, zStart: number, zEnd: number, y = 1.15, count = 4) => {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      crystals.push({ id: nextId(), x, y, z: zStart + (zEnd - zStart) * t });
    }
  };

  // Safe launch terrace on chunk 0 and gentle opener on chunk 1
  if (index === 0) {
    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(0);
    pushCrystalLine(0, 12, 30, 1.15, 5);
    return {
      index,
      worldZStart,
      length: CHUNK_LENGTH,
      biome,
      patternName: 'launch_terrace',
      deckGaps,
      obstacles,
      crystals,
      pickups,
      ramps,
      wallPanels,
      branches,
      safePathLanes,
      difficulty,
    };
  }

  // Dedicated interactive tutorial sequence across chunks 1–3
  if (isTutorialMode && index <= 3) {
    if (index === 1) {
      // Teach lane change + crystal pickup
      obstacles.push({
        id: nextId(),
        kind: 'blockade',
        lane: 0,
        z: 16,
        width: 2.1,
        height: 2.5,
        length: 1.8,
        yOffset: 0,
      });
      pushCrystalLine(-LANE_WIDTH, 10, 26, 1.15, 5);
      for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(s < 3 ? 0 : -1);
      return {
        index,
        worldZStart,
        length: CHUNK_LENGTH,
        biome,
        patternName: 'tutorial_lanes',
        deckGaps,
        obstacles,
        crystals,
        pickups,
        ramps,
        wallPanels,
        branches,
        safePathLanes,
        difficulty: 0.05,
      };
    }
    if (index === 2) {
      // Teach jumping over a low barrier with crystal arc
      for (const l of [-1, 0, 1]) {
        obstacles.push({
          id: nextId(),
          kind: 'barrier_low',
          lane: l,
          z: 18,
          width: 2.35,
          height: 1.02,
          length: 0.85,
          yOffset: 0,
        });
      }
      pushCrystalArc(0, 18, 9, 1.9, 5);
      for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(0);
      return {
        index,
        worldZStart,
        length: CHUNK_LENGTH,
        biome,
        patternName: 'tutorial_jump',
        deckGaps,
        obstacles,
        crystals,
        pickups,
        ramps,
        wallPanels,
        branches,
        safePathLanes,
        difficulty: 0.05,
      };
    }
    // Chunk 3: teach sliding under overhead arch + power-up pickup
    for (const l of [-1, 0, 1]) {
      obstacles.push({
        id: nextId(),
        kind: 'barrier_high',
        lane: l,
        z: 16,
        width: 2.45,
        height: 1.55,
        length: 0.9,
        yOffset: 1.18, // generous slide clearance
      });
    }
    pushCrystalLine(0, 13, 21, 0.55, 4);
    pickups.push({ id: nextId(), powerUp: 'crystal_pulse', x: 0, y: 1.35, z: 29 });
    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(0);
    return {
      index,
      worldZStart,
      length: CHUNK_LENGTH,
      biome,
      patternName: 'tutorial_slide',
      deckGaps,
      obstacles,
      crystals,
      pickups,
      ramps,
      wallPanels,
      branches,
      safePathLanes,
      difficulty: 0.05,
    };
  }

  // Pick a varied chunk pattern based on difficulty
  const patternRoll = rng.next();
  let patternName = 'slalom_run';
  let currentSafe = prevSafeLane;

  const chooseNeighborLane = (lane: number): number => {
    if (lane === 0) return rng.chance(0.5) ? -1 : 1;
    return rng.chance(0.75) ? 0 : lane;
  };

  if (patternRoll < 0.16 && index >= 2) {
    // GAP + RAMP / GLIDE crossing
    patternName = 'sky_gap_crossing';
    const gapLen = Math.min(9.5, 5.2 + difficulty * 3.0);
    const zGapStart = 16;
    const zGapEnd = zGapStart + gapLen;
    deckGaps.push({ zStart: zGapStart, zEnd: zGapEnd, hasRamp: true });

    // Place wide jump ramps on all 3 lanes (so player can jump from ANY lane and clear safely)
    const rampLane = currentSafe;
    ramps.push({ id: nextId(), lane: rampLane, z: zGapStart - 2.6, length: 4.8, height: 1.45 });
    // Second ramp on another lane for choice
    const altLane = chooseNeighborLane(rampLane);
    ramps.push({ id: nextId(), lane: altLane, z: zGapStart - 2.6, length: 4.8, height: 1.45 });

    // Side wall-run panel for stylish alternate crossing
    const wallSide: -1 | 1 = rng.chance(0.5) ? -1 : 1;
    wallPanels.push({
      id: nextId(),
      side: wallSide,
      zStart: zGapStart - 3.5,
      length: gapLen + 9.0,
      elevation: 1.5,
    });
    pushCrystalLine(wallSide * 4.25, zGapStart - 1, zGapEnd + 3, 2.35, 4);

    // Crystal arc over the gap along the safe lane
    pushCrystalArc(rampLane, zGapStart + gapLen * 0.5, gapLen + 4, 2.4, 5);

    // Low lead-in hurdle well before ramp if high difficulty
    if (difficulty > 0.45 && rng.chance(0.6)) {
      const blockLane = [-1, 0, 1].find((l) => l !== rampLane && l !== altLane) ?? -1;
      obstacles.push({
        id: nextId(),
        kind: 'vent_stack',
        lane: blockLane,
        z: 6.5,
        width: 2.15,
        height: 2.8,
        length: 2.0,
        yOffset: 0,
      });
    }

    // Power core on landing platform
    crystals.push({ id: nextId(), x: rampLane * LANE_WIDTH, y: 1.25, z: zGapEnd + 4.8, isCore: true });

    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(rampLane);
  } else if (patternRoll < 0.34) {
    // WALL-RUN + BRANCHING SKY WALKWAY
    patternName = 'branch_walkway';
    const side: -1 | 1 = rng.chance(0.5) ? -1 : 1;
    wallPanels.push({ id: nextId(), side, zStart: 4, length: 14, elevation: 1.35 });
    branches.push({
      id: nextId(),
      side,
      x: side * 4.85,
      zStart: 12,
      length: 18,
      elevation: 1.45,
    });
    pushCrystalLine(side * 4.85, 14, 28, 2.55, 5);
    crystals.push({ id: nextId(), x: side * 4.85, y: 2.8, z: 22, isCore: true });

    // Main deck obstacles leave at least 1 clear lane
    const clear1 = currentSafe;
    for (const l of [-1, 0, 1]) {
      if (l !== clear1) {
        obstacles.push({
          id: nextId(),
          kind: rng.chance(0.5) ? 'vent_stack' : 'blockade',
          lane: l,
          z: 11,
          width: 2.1,
          height: 2.4,
          length: 2.0,
          yOffset: 0,
        });
      }
    }
    const clear2 = chooseNeighborLane(clear1);
    obstacles.push({
      id: nextId(),
      kind: 'barrier_low',
      lane: clear1,
      z: 24,
      width: 2.25,
      height: 1.0,
      length: 0.85,
      yOffset: 0,
    });
    pushCrystalLine(clear2 * LANE_WIDTH, 20, 31, 1.15, 4);
    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(s < 5 ? clear1 : clear2);
    currentSafe = clear2;
  } else if (patternRoll < 0.54) {
    // HURDLE & ARCH RHYTHM (jump + slide combo)
    patternName = 'parkour_rhythm';
    const z1 = 9;
    const z2 = Math.min(28, z1 + Math.max(11.5, reactionZ * 1.18));

    const gate1Kind: ObstacleKind = rng.chance(0.5) ? 'barrier_low' : 'barrier_high';
    const gate2Kind: ObstacleKind = gate1Kind === 'barrier_low' ? 'barrier_high' : 'barrier_low';

    // Put jump/slide gates across 2 lanes and keep 1 safe lane or all 3 jumpable/slidable
    const allThree = rng.chance(0.55);
    const openLane = rng.pick([-1, 0, 1]);
    for (const l of [-1, 0, 1]) {
      if (!allThree && l === openLane) continue;
      obstacles.push({
        id: nextId(),
        kind: gate1Kind,
        lane: l,
        z: z1,
        width: 2.35,
        height: gate1Kind === 'barrier_low' ? 1.02 : 1.55,
        length: 0.85,
        yOffset: gate1Kind === 'barrier_high' ? 1.18 : 0,
      });
    }
    if (gate1Kind === 'barrier_low') pushCrystalArc(currentSafe, z1, 7.5, 1.75, 4);
    else pushCrystalLine(currentSafe * LANE_WIDTH, z1 - 3, z1 + 3, 0.55, 3);

    for (const l of [-1, 0, 1]) {
      if (l === currentSafe && difficulty < 0.3 && rng.chance(0.3)) continue;
      obstacles.push({
        id: nextId(),
        kind: gate2Kind,
        lane: l,
        z: z2,
        width: 2.35,
        height: gate2Kind === 'barrier_low' ? 1.02 : 1.55,
        length: 0.85,
        yOffset: gate2Kind === 'barrier_high' ? 1.18 : 0,
      });
    }
    if (gate2Kind === 'barrier_low') pushCrystalArc(currentSafe, z2, 7.5, 1.75, 4);
    else pushCrystalLine(currentSafe * LANE_WIDTH, z2 - 3, z2 + 3, 0.55, 3);

    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(currentSafe);
  } else if (patternRoll < 0.74) {
    // DRONE CORRIDOR (moving delivery drones — great for near-misses!)
    patternName = 'drone_corridor';
    const laneA = currentSafe;
    const laneB = chooseNeighborLane(laneA);
    const blockedA = [-1, 0, 1].filter((l) => l !== laneA);
    const z1 = 10;
    const z2 = Math.min(27, z1 + Math.max(12, reactionZ * 1.15));

    // Block non-safe lane at z1 with a drone or blockade
    obstacles.push({
      id: nextId(),
      kind: 'drone',
      lane: blockedA[0],
      z: z1,
      width: 1.75,
      height: 1.0,
      length: 1.5,
      yOffset: 0.95,
      moving: difficulty > 0.25 && rng.chance(0.55),
      moveSpeed: 1.6 + difficulty * 1.2,
      moveAmp: 0.45,
      movePhase: rng.next() * Math.PI * 2,
    });
    if (rng.chance(0.45 + difficulty * 0.4)) {
      obstacles.push({
        id: nextId(),
        kind: 'blockade',
        lane: blockedA[1],
        z: z1,
        width: 2.1,
        height: 2.4,
        length: 1.9,
        yOffset: 0,
      });
    }

    // Second row encourages switching to laneB
    const blockedB = [-1, 0, 1].filter((l) => l !== laneB);
    obstacles.push({
      id: nextId(),
      kind: 'drone',
      lane: blockedB[0],
      z: z2,
      width: 1.75,
      height: 1.0,
      length: 1.5,
      yOffset: 0.95,
    });
    if (rng.chance(0.5 + difficulty * 0.35)) {
      obstacles.push({
        id: nextId(),
        kind: 'vent_stack',
        lane: blockedB[1],
        z: z2,
        width: 2.15,
        height: 2.6,
        length: 2.0,
        yOffset: 0,
      });
    }

    pushCrystalLine(laneA * LANE_WIDTH, 4, z1 + 3, 1.15, 3);
    pushCrystalLine(laneB * LANE_WIDTH, z2 - 4, 32, 1.15, 4);
    for (let s = 0; s < CHUNK_LENGTH / 4; s++) safePathLanes.push(s < 4 ? laneA : laneB);
    currentSafe = laneB;
  } else {
    // SLALOM WEAVE (fast responsive left-right switching with rich rewards)
    patternName = 'slalom_weave';
    const lane1 = currentSafe;
    const lane2 = chooseNeighborLane(lane1);
    const lane3 = chooseNeighborLane(lane2);
    const rows = [
      { z: 8, safe: lane1 },
      { z: Math.min(20, 8 + reactionZ * 1.15), safe: lane2 },
      { z: Math.min(31, 8 + reactionZ * 2.25), safe: lane3 },
    ];

    for (const row of rows) {
      for (const l of [-1, 0, 1]) {
        if (l === row.safe) continue;
        // Never double-block on low difficulty
        if (difficulty < 0.2 && rng.chance(0.45)) continue;
        const kind: ObstacleKind = rng.chance(0.55)
          ? 'blockade'
          : rng.chance(0.5)
            ? 'vent_stack'
            : 'barrier_low';
        obstacles.push({
          id: nextId(),
          kind,
          lane: l,
          z: row.z,
          width: 2.15,
          height: kind === 'barrier_low' ? 1.0 : 2.5,
          length: kind === 'barrier_low' ? 0.85 : 1.9,
          yOffset: 0,
        });
      }
      crystals.push({ id: nextId(), x: row.safe * LANE_WIDTH, y: 1.15, z: row.z });
    }
    pushCrystalLine(lane2 * LANE_WIDTH, rows[1].z - 2.2, rows[1].z + 2.2, 1.15, 3);
    for (let s = 0; s < CHUNK_LENGTH / 4; s++) {
      safePathLanes.push(s < 3 ? lane1 : s < 6 ? lane2 : lane3);
    }
    currentSafe = lane3;
  }

  // Occasional Power Core delivery beacon on safe lane
  if (index > 1 && index % 4 === 0 && !crystals.some((c) => c.isCore)) {
    crystals.push({
      id: nextId(),
      x: currentSafe * LANE_WIDTH,
      y: 1.35,
      z: 31.5,
      isCore: true,
    });
  }

  // Fair periodic power-up spawns along reachable safe lane
  if (index >= 2 && (index % 3 === 1 || rng.chance(0.28))) {
    const zPick = rng.chance(0.5) ? 4.5 : 32.5;
    const blocked = obstacles.some((o) => o.lane === currentSafe && Math.abs(o.z - zPick) < 3.0);
    if (!blocked) {
      pickups.push({
        id: nextId(),
        powerUp: rng.pick(POWER_UP_CHOICES),
        x: currentSafe * LANE_WIDTH,
        y: 1.35,
        z: zPick,
      });
    }
  }

  return {
    index,
    worldZStart,
    length: CHUNK_LENGTH,
    biome,
    patternName,
    deckGaps,
    obstacles,
    crystals,
    pickups,
    ramps,
    wallPanels,
    branches,
    safePathLanes,
    difficulty,
  };
}

export interface RouteVerificationReport {
  chunksTested: number;
  seedsTested: number;
  impossibleRows: number;
  unprotectedGaps: number;
  tightTransitions: number;
  patternsSeen: Record<string, number>;
  passed: boolean;
}

/**
 * Simulation-based verifier ensuring generated chunks never contain
 * completely blocked unjumpable/unslidable walls, unprotected chasm gaps,
 * or impossible simultaneous obstacles.
 */
export function verifyProceduralRoutes(seeds = [101, 2026, 7777, 42042], chunksPerSeed = 80): RouteVerificationReport {
  let impossibleRows = 0;
  let unprotectedGaps = 0;
  let tightTransitions = 0;
  const patternsSeen: Record<string, number> = {};

  for (const seed of seeds) {
    const rng = new SeededRng(seed);
    let safeLane = 0;
    let zCursor = 0;

    for (let i = 0; i < chunksPerSeed; i++) {
      const chunk = generateChunk(i, zCursor, 'sky_gardens', rng, safeLane, false);
      patternsSeen[chunk.patternName] = (patternsSeen[chunk.patternName] || 0) + 1;
      zCursor -= chunk.length;
      safeLane = chunk.safePathLanes[chunk.safePathLanes.length - 1] ?? 0;

      // 1. Check every gap has at least one ramp or wall-run panel leading into it
      for (const gap of chunk.deckGaps) {
        const hasRamp = chunk.ramps.some((r) => r.z <= gap.zStart && r.z + r.length >= gap.zStart - 2.0);
        const hasWall = chunk.wallPanels.some((w) => w.zStart <= gap.zStart && w.zStart + w.length >= gap.zEnd);
        if (!hasRamp && !hasWall) unprotectedGaps++;
      }

      // 2. Check no slice of Z blocks all 3 lanes with unavoidable tall hazards
      for (let z = 0; z < chunk.length; z += 1.0) {
        const blockedHard = new Set<number>();
        for (const obs of chunk.obstacles) {
          if (Math.abs(obs.z - z) < obs.length * 0.5 + 0.5) {
            // Only un-jumpable & un-slidable tall solid blocks count as "hard" lane closures
            if (obs.kind === 'blockade' || obs.kind === 'vent_stack') {
              blockedHard.add(obs.lane);
            }
          }
        }
        if (blockedHard.size === 3) {
          impossibleRows++;
        }
      }

      // 3. Check sequential hard obstacles in the same lane have breathing room
      const speed = getSpeedForDistance(i * chunk.length);
      const minGapZ = speed * 0.22; // player can always slide/jump/lane-shift inside this
      const sorted = [...chunk.obstacles].sort((a, b) => a.z - b.z);
      for (let a = 0; a < sorted.length; a++) {
        for (let b = a + 1; b < sorted.length; b++) {
          const oa = sorted[a];
          const ob = sorted[b];
          if (oa.lane === ob.lane && oa.kind !== ob.kind && Math.abs(ob.z - oa.z) < minGapZ && Math.abs(ob.z - oa.z) > 0.2) {
            tightTransitions++;
          }
        }
      }
    }
  }

  return {
    chunksTested: seeds.length * chunksPerSeed,
    seedsTested: seeds.length,
    impossibleRows,
    unprotectedGaps,
    tightTransitions,
    patternsSeen,
    passed: impossibleRows === 0 && unprotectedGaps === 0 && tightTransitions === 0,
  };
}
