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
