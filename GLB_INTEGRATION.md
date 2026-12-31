# External GLB integration

The existing game has working procedural character rigs in `src/game/models.ts`. They are deliberately unchanged until a verified animated replacement exists.

## User-provided model audit

- Original: 51,585,728 bytes; 1,480,014 triangles; 3 embedded textures; no skin or animation clips.
- Locally generated mobile-oriented derivative: 2,847,748 bytes; 50,000 triangles; three textures resized to 1024 pixels.
- Optimization: Blender mesh decimation and texture resizing. Visual fidelity has not yet been reviewed in the game.
- Source metadata names Tripo. Commercial-use rights and public redistribution rights have not been independently verified.
- The binary is **not included in this commit**. Explicit authorization to publish the model and textures in this public repository is pending.

## Integration module

`src/game/importedCharacter.ts` provides a standalone asynchronous Three.js GLTFLoader wrapper that centers the model, grounds it, normalizes its height, exposes AnimationMixer and embedded animation metadata, and disposes resources.

After authorization, add the model as `public/models/character.glb`. For static assets, use the loader only for inspection or a showroom preview. Do not replace the live courier with a static model.

To support gameplay, create a humanoid rig with skin weights and verified idle, running, jumping, sliding and landing clips. Connect the mixer to the existing frame loop and preserve the gameplay collision controller independently of the visible model. Check orientation, silhouette and action timing on mobile.

This module is not wired into the live game yet. Build and gameplay tests must be executed after the actual asset and rig are available.

### Archived Nova visual replacement
The prior release used the optimized CC0 runner mesh at `public/models/nova-runner.glb`. It was loaded once before the engine started, skinned at runtime and posed by the existing 12-state animation controller. A failed asset request falls back to the original model. No collision dimensions, run logic, or save schema were changed. The other three couriers retain their own assets, pending similarly distinct replacements. This is not a motion-capture rig or fully sculpted custom roster; physically realistic foot contact and facial animation remain future polish.

### Archived cute Nova replacement
The prior release loads `public/models/nova-courier.glb`, the original 19-bone CC0 Grab3D rig, not the preceding orange runner. Authored run, idle, wave and jump clips are played through AnimationMixer; slide, glide, land and damage use contextual visual poses. The original player physics, collision, ability timing, progression and save IDs remain unchanged. The teddy backpack is part of the model. Wing and overdrive effects follow the chest/backpack rig. The standard outfit is yellow; existing cosmetic finish IDs still work. `tests/verify-nova.ts` validates all 12 states and slide height for all four finishes.


### Current realistic Nova replacement
Nova now uses the textured Grab3D Hoodie Teen rigged GLB (CC0), optimized locally in Blender from 300,000 to 26,999 triangles. Three 1024px PBR textures and 24 bones are retained. Run and walk are source clips; neutral is derived from the walk cycle, and jump/land/glide/slide/damage/victory are procedural posing of the imported skeleton, not separate authored motion-capture clips. Gameplay locomotion, hitboxes and progression are unchanged. Existing cosmetic IDs recolor clothing selectively. The physical mobile GPU performance and live Playgama ads remain unverified by this test environment.


### Expressive animation / camera refinement
The original rigged model remains the same 26,999-triangle CC0 asset. Its appearance is now a warm rust hoodie and darker denim via selective clothing material tint; hair and facial texture are unchanged. Locomotion remains the source run clip. Additional original pose choreography blends between anticipation, takeoff, knee tuck, fall, landing, slide, glide, recoil and victory; idle has subtle weight transfer/head motion. The model has no separate facial expression or mouth/eye rig, so facial animation is not claimed. Camera framing and trail VFX are tuned for readability, and menu return restores the unloaded launch deck and atmosphere. No gameplay/SDK/save changes.
