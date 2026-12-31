# Asset Licenses — Skyline Rush: Rooftop Rally

All characters, 3D geometry, procedural textures, animations, sound effects, background music, UI components, branding, and promotional artwork in **Skyline Rush — Rooftop Rally** are original creations produced specifically for this project. No assets, textures, models, code, or audio were extracted or copied from any commercial game.

## Third-Party Libraries

| Asset / Library | Version | Source | License |
| --- | --- | --- | --- |
| Three.js | Latest installed via npm | https://threejs.org / npm `three` | MIT |
| React & React DOM | 19.x | https://react.dev | MIT |
| Lucide React | 0.546.x | https://lucide.dev | ISC |
| Tailwind CSS | 4.3.x | https://tailwindcss.com | MIT |
| Vite | 8.3.x | https://vite.dev | MIT |
| @playgama/bridge | 2.5.3 | https://github.com/Playgama/bridge | LGPL-3.0-or-later |
| Oxanium, Plus Jakarta Sans, JetBrains Mono | Webfonts | Google Fonts | SIL Open Font License 1.1 |

## Original Project Assets

| Asset | Location | Creation Method | License |
| --- | --- | --- | --- |
| Game Cover Key Art | `src/assets/images/cover_skyline_rush_*.jpg` | Original AI-generated illustration (no text/logos) | Project Original |
| Game Store Icon | `src/assets/images/icon_skyline_rush_*.jpg` | Original AI-generated illustration (no text/logos) | Project Original |
| Sky Gardens Thumbnail | `src/assets/images/thumb_sky_gardens_*.jpg` | Original AI-generated illustration | Project Original |
| Neon District Thumbnail | `src/assets/images/thumb_neon_district_*.jpg` | Original AI-generated illustration | Project Original |
| Solar Canyon Thumbnail | `src/assets/images/thumb_solar_canyon_*.jpg` | Original AI-generated illustration | Project Original |
| Frozen Heights Thumbnail | `src/assets/images/thumb_frozen_heights_*.jpg` | Original AI-generated illustration | Project Original |
| 3D Characters (Nova, Atlas, Iris, Zephyr) | `src/game/models.ts` | Procedural Three.js articulated hierarchies | Project Original |
| 3D Obstacles, Drones, Turbines, Trees, Collectibles | `src/game/models.ts` | Procedural Three.js composite meshes | Project Original |
| Rooftop, Facade, Hologram, Rail, Shadow Textures | `src/game/textures.ts` | Procedural HTML5 Canvas textures | Project Original |
| Music & Surface-Varied SFX | `src/game/audio.ts` | Procedural Web Audio API synthesizer | Project Original |

## Nova street-runner visual (2026-12-31)
- Source: [Innerscene — Runner character in hoodie, idle A-pose](https://www.innerscene.com/tools/library/3d-parts/runner-character-in-hoodie-idle-a-pose-40f1fd41), explicitly released as **CC0** by the uploader, identified as its original model.
- Local redistribution: `public/models/nova-runner.glb`. Modified in Blender: reduced mesh from 144,496 to 25,384 triangles, removed 16 redundant solid-color textures, adjusted head proportions and converted colors to glTF material factors. Runtime binds 11 weighted bones in `src/game/novaCharacter.ts`.
- The free model's coral hoodie is the new default Nova outfit; purchased finish IDs still recolor the hoodie and accent. Atlas, Iris and Zephyr retain their existing individual assets. No assets from Subway Surfers or other games were copied.
