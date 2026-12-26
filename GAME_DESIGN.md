# Game Design Document — Skyline Rush: Rooftop Rally

## 1. Concept & Tone
Players take the role of high-altitude couriers racing across sunlit and twilight rooftop transit networks above the clouds. The mood is optimistic, bright, kinetic, and adventurous—emphasizing clean architectural silhouettes, crisp visibility, and satisfying momentum rather than dark clutter.

## 2. Core Loop
1. **Run & Dodge**: Auto-forward running across 3 standard lanes (`x = -2.8, 0, +2.8`) with damped lateral switching, jump buffering, coyote time, fast-fall slide, wall-running panels, and controlled gliding.
2. **Collect & Deliver**: Gather energy crystals along safe arcs, collect high-value Power Cores for major score and combo boosts, and trigger near-miss bonuses by skimming past hazards.
3. **Transition & Escalate**: Every 380m transitions seamlessly into the next skyline district (Sky Gardens → Neon District → Solar Canyon → Frozen Heights → looping with higher speed).
4. **Progress & Customize**: Spend collected crystals on new couriers, power-up duration upgrades (Levels 1–5), movement trails, and rig finishes. Complete daily missions, weekly challenges, biome milestones, and achievements.

## 3. Controls
- **Desktop**: `A / D` or `← / →` switch lanes · `Space / ↑ / W` jump (hold midair to glide) · `S / ↓` slide / fast-fall · `E` activate equipped ability · `Esc` pause.
- **Mobile**: Swipe left/right to steer · Swipe up to jump · Swipe down to slide · Tap bottom-right ability button to activate equipment.

## 4. Character Roster
| Courier | Role | Signature Ability | Stats (Speed / Jump / Glide / Shield) | Unlock Cost |
| --- | --- | --- | --- | --- |
| Nova | Rookie Courier | Aero Wings | 4 / 4 / 3 / 3 | Free |
| Atlas | Heavy Specialist | Phase Shield | 3 / 3 / 3 / 5 | 450 crystals |
| Iris | Exploration Specialist | Crystal Pulse | 4 / 5 / 4 / 2 | 750 crystals |
| Zephyr | Aerial Specialist | Overdrive | 5 / 4 / 5 / 2 | 1,200 crystals |

## 5. Power-Ups
- **Crystal Pulse**: Pulls nearby crystals and power cores magnetically.
- **Phase Shield**: Absorbs one collision with a shatter burst and brief invulnerability.
- **Aero Wings**: Deploys glide wings for effortless crossings across wide chasm gaps.
- **Overdrive**: Raises speed, widens camera FOV, deflects obstacles on contact, and boosts score rate.
- **Flux Boots**: Boosts jump height and wall-run control.

## 6. Fair Procedural Generation
- Modular 36m chunks generated deterministically with Mulberry32 PRNG.
- Safe-lane continuity tracked across every chunk row.
- Minimum reaction-time spacing scales automatically with forward speed (`max(7.5m, speed * 0.34s)`).
- Every chasm gap provides jump ramps and/or adjacent wall-run panels.
- Zero 3-lane solid unavoidable blockades ever spawn.
