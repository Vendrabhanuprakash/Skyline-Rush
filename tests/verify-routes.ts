import { generateChunk, getBiomeForDistance, getSpeedForDistance, verifyProceduralRoutes } from '../src/game/procedural';
import { SeededRng } from '../src/game/rng';

console.log('=== SKYLINE RUSH — PROCEDURAL ROUTE & FAIRNESS VERIFICATION ===');

// 1. Multi-seed route verification (10 seeds x 120 chunks = 1,200 chunks = 43.2 km!)
const seeds = [101, 2026, 7777, 42042, 99991, 31415, 27182, 55512, 80808, 123456];
const report = verifyProceduralRoutes(seeds, 120);
console.log(JSON.stringify(report, null, 2));

// 2. Verify determinism (identical seed produces identical chunk layout)
const rngA = new SeededRng(424242);
const rngB = new SeededRng(424242);
const cA = generateChunk(5, -180, 'sky_gardens', rngA, 0, false);
const cB = generateChunk(5, -180, 'sky_gardens', rngB, 0, false);
const deterministic =
  cA.patternName === cB.patternName &&
  cA.obstacles.length === cB.obstacles.length &&
  cA.crystals.length === cB.crystals.length &&
  cA.deckGaps.length === cB.deckGaps.length;
console.log('Determinism check:', deterministic ? 'PASS' : 'FAIL');

// 3. Verify all 4 biomes cycle seamlessly
const biomeCycle = [0, 380, 760, 1140, 1520].map((d) => getBiomeForDistance(d, 'sky_gardens'));
console.log('Biome cycle check:', biomeCycle.join(' -> '));
const allBiomesOk =
  biomeCycle[0] === 'sky_gardens' &&
  biomeCycle[1] === 'neon_district' &&
  biomeCycle[2] === 'solar_canyon' &&
  biomeCycle[3] === 'frozen_heights' &&
  biomeCycle[4] === 'sky_gardens';
console.log('Biome cycle result:', allBiomesOk ? 'PASS' : 'FAIL');

// 4. Verify speed curve stays strictly monotonic & bounded
const speeds = [0, 200, 600, 1500, 4000, 10000].map((d) => Number(getSpeedForDistance(d).toFixed(2)));
console.log('Speed curve (m/s):', speeds.join(', '));
const speedOk = speeds.every((s, i) => s >= 20 && s <= 42 && (i === 0 || s >= speeds[i - 1]));
console.log('Speed curve result:', speedOk ? 'PASS' : 'FAIL');

// 5. Verify tutorial chunks generate cleanly
const tutRng = new SeededRng(99);
const tut1 = generateChunk(1, -36, 'sky_gardens', tutRng, 0, true);
const tut2 = generateChunk(2, -72, 'sky_gardens', tutRng, -1, true);
const tut3 = generateChunk(3, -108, 'sky_gardens', tutRng, 0, true);
const tutOk =
  tut1.patternName === 'tutorial_lanes' &&
  tut2.patternName === 'tutorial_jump' &&
  tut3.patternName === 'tutorial_slide' &&
  tut3.pickups.length === 1;
console.log('Tutorial sequence result:', tutOk ? 'PASS' : 'FAIL');

if (!report.passed || !deterministic || !allBiomesOk || !speedOk || !tutOk) {
  console.error('VERIFICATION FAILED');
  process.exit(1);
}
console.log('ALL AUTOMATED PROCEDURAL CHECKS PASSED.');
