# Skyline Rush — Rooftop Rally

An original 3D endless runner built with **TypeScript**, **React**, **Three.js / WebGL**, **Tailwind CSS**, **Vite**, and the official **Playgama Bridge SDK (`@playgama/bridge` v2.5.3)**.

## Features

- **4 Original Couriers**: Nova, Atlas, Iris, and Zephyr with distinct articulated 3D silhouettes, animations (idle, run, sprint, jump, fall, land, slide, wall-run left/right, glide, damage, victory), and unlockable rig finishes and trails.
- **4 Interconnected Biomes**: Sky Gardens, Neon District, Solar Canyon, and Frozen Heights with smooth atmosphere/lighting/fog transitions, procedural PBR textures, and distinct props.
- **Responsive Controls**: Desktop keyboard (`A/D`/Arrows, `Space`/`Up` jump & hold glide, `S`/`Down` slide/fast-fall, `E` ability, `Esc` pause) and mobile swipe gestures with duplicate-input suppression and touch ability button.
- **Fair Procedural World Generation**: Seeded Mulberry32 modular chunks with guaranteed reachable routes, jump ramps, wall-run panels, optional branching walkways, moving delivery drones, power core deliveries, near-miss bonuses, and combo multipliers.
- **5 Upgradeable Power-Ups**: Crystal Pulse, Phase Shield, Aero Wings, Overdrive, and Flux Boots.
- **Progression & Replayability**: Daily missions, weekly challenges, achievements, biome milestones, persistent currency, and personal records synced through Playgama Bridge Storage (with standalone `localStorage` fallback).
- **Playgama Bridge Integration**: SDK initialization, loading progress, lifecycle messages, platform pause/audio/visibility handling, interstitial ads at natural breaks, and strictly honest opt-in rewarded ads (rewards fire only on `REWARDED_STATE.REWARDED`).
- **Original Procedural Audio**: Web Audio API upbeat synth soundtrack with intensity scaling plus surface-varied footsteps, combo-pitched crystal chimes, power-ups, and collision cues.

## Commands

```bash
npm install
npm run dev          # Local development server on port 3000
npm run lint         # TypeScript strict check (tsc --noEmit)
npx tsx tests/verify-routes.ts  # Execute procedural route fairness tests
npm run build        # Production build into ./dist (relative asset paths)
```

## Packaging for Playgama

After `npm run build`, archive the **contents** of `dist/` (so `index.html` and `playgama-bridge-config.json` sit at the root of the ZIP):

```bash
cd dist && zip -r ../skyline-rush-playgama.zip .
```

The generated archive `skyline-rush-playgama.zip` is ready to upload directly to Playgama and partner portals.

## Visual polish update

The original runner, saved progression and Playgama adapter are unchanged. The
visual pass introduces fitted garment profiles, rounded gear/obstacle shells,
faceted crystals, animated secondary motion, distinct decorative landmark
silhouettes and supported edge planters. Menu and HUD improvements retain the
existing controls and routes.

The checked-in historical ZIP predates this update. Rebuild from the current
source before uploading it to Playgama. The additional visual regression test
can be run with `node --import tsx tests/verify-visuals.ts`.
