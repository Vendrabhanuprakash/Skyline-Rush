import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audio } from './audio';
import {
  BIOMES,
  CHARACTERS,
  CHUNK_LENGTH,
  DECK_WIDTH,
  LANE_WIDTH,
  PHYSICS,
  POWER_UPS,
  TRAILS,
} from './data';
import {
  buildBlockade,
  buildCharacterRig,
  disposeCharacterRig,
  buildCrystalMesh,
  buildDeliveryDrone,
  buildDistrictLandmark,
  buildHighBarrier,
  buildLowBarrier,
  buildPowerUpMesh,
  buildStylizedTree,
  buildVentStack,
  type CharacterRig,
  updateCharacterAnimation,
} from './models';
import { generateChunk, resetEntityIds } from './procedural';
import { SeededRng } from './rng';
import { chooseResultStage, type ResultStage, type ResultBlocker } from './resultStage';
import { createSkyDomeMaterial, TextureLibrary } from './textures';
import type {
  AnimState,
  BiomeId,
  CharacterId,
  GeneratedChunk,
  GraphicsQuality,
  HudSnapshot,
  PowerUpId,
  RigSkinId,
  RunSummary,
  SaveState,
  TrailId,
} from './types';

interface ChunkVisual {
  data: GeneratedChunk;
  group: THREE.Group;
  obstacleMeshes: {
    id: number;
    mesh: THREE.Object3D;
    rotors?: THREE.Object3D[];
    fan?: THREE.Object3D;
    baseX: number;
    nearMissed: boolean;
    hit: boolean;
  }[];
  crystalMeshes: { id: number; mesh: THREE.Object3D; collected: boolean; isCore: boolean; baseY: number }[];
  pickupMeshes: { id: number; mesh: THREE.Object3D; collected: boolean; powerUp: PowerUpId; y: number }[];
  animators: { obj: THREE.Object3D; type: 'turbine' | 'drone' | 'water' }[];
}

interface SoftParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  opacity:number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

const _tmpColor = new THREE.Color();
const _tmpVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRunEnd: (summary: RunSummary) => void;
  onContextLost: (lost: boolean) => void;
  onFirstReady: () => void;
}

export class SkylineEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: TextureLibrary;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private skyMesh!: THREE.Mesh;
  private fog!: THREE.FogExp2;
  private cloudGroup!: THREE.Group;
  private pedestal!: THREE.Mesh;
  private ambientPoints!: THREE.Points;
  private ambientGeo!: THREE.BufferGeometry;
  private ambientMat!: THREE.PointsMaterial;
  private playerShadow!: THREE.Mesh;
  private characterRig!: CharacterRig;
  private characterId: CharacterId = 'nova';
  private rigSkinId: RigSkinId = 'standard';
  private trailId: TrailId = 'sky_ribbon';
  private isSoftwareGl = false;
  private disposed = false;
  private frameId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private hudAccum = 0;
  private quality: GraphicsQuality = 'auto';
  private reducedMotion = false;
  private adaptiveDpr = 1;
  private fpsWindow = 0;
  private fpsFrames = 0;

  // Game & showroom state
  private mode: 'menu' | 'playing' | 'paused' | 'gameover' | 'showcase' = 'menu';
  private pausedForAd = false;
  private showcaseAngle = 0.25;
  private showcasePreviewTimer = 0;
  private showcasePreviewPower: PowerUpId | null = null;
  private endAnim: 'damage' | 'victory' = 'damage';
  private resultStage?: ResultStage;
  private resultHidden = new Set<THREE.Object3D>();
  private readonly resultPowerUps = new Set<PowerUpId>();
  private saveSnapshot!: SaveState;
  private startBiome: BiomeId = 'sky_gardens';
  private activeBiome: BiomeId = 'sky_gardens';
  private biomesVisited = new Set<BiomeId>();
  private biomeBanner: string | null = null;
  private biomeBannerTimer = 0;

  // Physics & player
  private rng = new SeededRng(2026);
  private targetLane = 0;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 0;
  private velY = 0;
  private speed = PHYSICS.baseSpeed;
  private isGrounded = true;
  private onRamp = false;
  private onWallSide: -1 | 0 | 1 = 0;
  private slideTimer = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpHeld = false;
  private landTimer = 0;
  private damageTimer = 0;
  private invulnTimer = 0;
  private shakeIntensity = 0;
  private prevSinPhase = 0;
  private lastWallRunId = -1;
  private reviveUsed = false;

  // Score & run metrics
  private score = 0;
  private distance = 0;
  private crystals = 0;
  private coresDelivered = 0;
  private combo = 1;
  private comboTimer = 0;
  private maxCombo = 1;
  private nearMisses = 0;
  private jumps = 0;
  private slides = 0;
  private wallRuns = 0;
  private runTime = 0;
  private abilityCooldownLeft = 0;
  private activePowerUps = new Map<PowerUpId, { remaining: number; duration: number }>();
  private powerUpSet = new Set<PowerUpId>();
  private callout: HudSnapshot['callout'] = null;
  private calloutTimer = 0;
  private calloutSeq = 1;

  // Tutorial
  private tutorialActive = false;
  private tutorialStep = -1;

  // World chunks & refined soft VFX pools
  private chunks: ChunkVisual[] = [];
  private nextChunkIdx = 0;
  private nextChunkZ = 14;
  private lastSafeLane = 0;
  private particles: SoftParticle[] = [];
  private particlePool: THREE.Sprite[] = [];
  private rings: ShockRing[] = [];
  private ringPool: THREE.Mesh[] = [];
  private ringGeo = new THREE.PlaneGeometry(1, 1);
  private trailTimer = 0;

  constructor(container: HTMLElement, save: SaveState, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.saveSnapshot = save;
    this.characterId = save.selectedCharacter;
    this.rigSkinId = save.selectedRigSkin;
    this.trailId = save.selectedTrail;
    this.startBiome = save.settings.startingBiome;
    this.activeBiome = save.settings.startingBiome;
    this.reducedMotion = save.settings.reducedMotion;
    this.quality = save.settings.quality;

    this.initScene();
    this.resetWorld(this.startBiome, false);
    this.bindEvents();
    this.callbacks.onFirstReady();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private initScene() {
    this.isSoftwareGl = detectSoftwareGl();
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.adaptiveDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.adaptiveDpr);
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const b = BIOMES[this.activeBiome];
    this.fog = new THREE.FogExp2(b.fogColor, b.fogDensity * 0.88);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(b.skyHorizon);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.48;
    pmrem.dispose();

    this.textures = new TextureLibrary(this.renderer.capabilities.getMaxAnisotropy());

    // Tuned heroic framing camera (closer, stronger character read + crisp sightlines)
    const aspect = w / h;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 70 : 54, aspect, 0.2, 290);
    this.camera.position.set(0, 3.1, 6.2);
    this.camera.lookAt(0, 1.35, -14);

    this.skyMat = createSkyDomeMaterial(b.skyTop, b.skyHorizon);
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(260, 22, 14), this.skyMat);
    this.scene.add(this.skyMesh);

    this.hemiLight = new THREE.HemisphereLight(b.hemiSky, b.hemiGround, b.hemiIntensity * 0.60);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(b.sunColor, b.sunIntensity * 0.96);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.castShadow = !this.isSoftwareGl && this.quality !== 'low';
    this.sunLight.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.camera.left = -13;
    this.sunLight.shadow.camera.right = 13;
    this.sunLight.shadow.camera.top = 32;
    this.sunLight.shadow.camera.bottom = -14;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(b.rimColor, 0.42);
    this.rimLight.position.set(-14, 10, -22);
    this.scene.add(this.rimLight);

    this.buildCloudSea();
    this.buildAmbientParticles();

    // Sleek circular showroom pedestal (visible only in showroom mode)
    this.pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.65, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: 0x162944, roughness: 0.28, metalness: 0.65 }),
    );
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.035, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x0fb9a8 }),
    );
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.11;
    this.pedestal.add(rim);
    this.pedestal.position.y = -0.11;
    this.pedestal.visible = false;
    this.scene.add(this.pedestal);

    // Contact shadow
    this.playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({
        map: this.textures.shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      }),
    );
    this.playerShadow.rotation.x = -Math.PI * 0.5;
    this.playerShadow.position.y = 0.03;
    this.scene.add(this.playerShadow);

    this.characterRig = buildCharacterRig(this.characterId, this.rigSkinId);
    this.characterRig.root.rotation.y = Math.PI;
    this.scene.add(this.characterRig.root);

    // Soft glowing sprite particle pool (ZERO blocky cubes!)
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.particleTexture,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.particlePool.push(sp);
    }

    // Shockwave ring pool
    for (let i = 0; i < 8; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        map: this.textures.ringTexture,
        color: 0x0fb9a8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.ringGeo, rMat);
      mesh.rotation.x = -Math.PI * 0.5;
      mesh.visible = false;
      this.scene.add(mesh);
      this.ringPool.push(mesh);
    }

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);
  }

  private buildCloudSea() {
    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0,
      transparent: true,
      opacity: 0.78,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    const inst = new THREE.InstancedMesh(puffGeo, cloudMat, 54);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 54; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = Math.random() > 0.28 ? side * (16 + Math.random() * 58) : (Math.random() - 0.5) * 40;
      dummy.position.set(spreadX, -15 - Math.random() * 14, -Math.random() * 210 + 30);
      dummy.scale.set(11 + Math.random() * 14, 3.0 + Math.random() * 3.0, 9 + Math.random() * 12);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.computeBoundingSphere();
    inst.frustumCulled = false;
    this.cloudGroup.add(inst);
    this.scene.add(this.cloudGroup);
  }

  private buildAmbientParticles() {
    // Subtle restrained atmospheric motes (not distracting floating squares)
    const count = 85;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 34;
      positions[i * 3 + 1] = Math.random() * 14 + 1.0;
      positions[i * 3 + 2] = -Math.random() * 75 + 10;
    }
    this.ambientGeo = new THREE.BufferGeometry();
    this.ambientGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.2,
      map: this.textures.particleTexture,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ambientPoints = new THREE.Points(this.ambientGeo, this.ambientMat);
    this.ambientPoints.frustumCulled = false;
    this.scene.add(this.ambientPoints);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 66 : 52;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  syncSave(save: SaveState) {
    const charChanged = save.selectedCharacter !== this.characterId || save.selectedRigSkin !== this.rigSkinId;
    this.saveSnapshot = save;
    this.trailId = save.selectedTrail;
    this.reducedMotion = save.settings.reducedMotion;
    this.quality = save.settings.quality;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.quality !== 'low';
    this.sunLight.castShadow = !this.isSoftwareGl && this.quality !== 'low';

    if ((this.mode === 'menu' || this.mode === 'showcase') && save.settings.startingBiome !== this.startBiome) {
      this.startBiome = save.settings.startingBiome;
      this.activeBiome = this.startBiome;
      this.resetWorld(this.startBiome, false);
    }

    if (charChanged) {
      this.characterId = save.selectedCharacter;
      this.rigSkinId = save.selectedRigSkin;
      disposeCharacterRig(this.characterRig);
      this.characterRig = buildCharacterRig(this.characterId, this.rigSkinId);
      this.characterRig.root.position.set(this.playerX, this.playerY, this.playerZ);
      this.scene.add(this.characterRig.root);
    }
  }

  setMode(mode: 'menu' | 'showcase') {
    const returningFromRun = this.mode === 'playing' || this.mode === 'paused' || this.mode === 'gameover';
    this.clearResultStage();
    this.mode = mode;
    this.pedestal.visible = mode === 'showcase';
    if (mode === 'menu' || mode === 'showcase') {
      this.damageTimer = 0;
      this.slideTimer = 0;
      this.playerY = 0;
      this.playerX = 0;
      this.targetLane = 0;
      this.playerZ = 0;
      this.showcasePreviewPower = null;
      this.showcasePreviewTimer = 0;
      this.activePowerUps.clear();
      this.powerUpSet.clear();
      this.characterRig.root.position.set(0, 0, 0);
      this.characterRig.root.rotation.set(0, Math.PI, 0);
      // A long run unloads the launch chunks; rebuild the starting rooftop
      // instead of moving the avatar into an empty world.
      if (returningFromRun) this.resetWorld(this.saveSnapshot.settings.startingBiome, false);
      this.resetViewOrigins();
    }
  }

  rotateShowcase(deltaRad: number) {
    this.showcaseAngle += deltaRad;
  }

  previewShowcaseCharacter(id: CharacterId) {
    if (this.characterId === id) return;
    this.characterId = id;
    disposeCharacterRig(this.characterRig);
    this.characterRig = buildCharacterRig(id, this.rigSkinId);
    this.characterRig.root.position.set(0, 0, 0);
    this.characterRig.root.rotation.set(0, Math.PI + this.showcaseAngle, 0);
    this.scene.add(this.characterRig.root);
  }

  previewShowcaseAbility(powerUp: PowerUpId) {
    this.showcasePreviewPower = powerUp;
    this.showcasePreviewTimer = 2.8;
    this.powerUpSet.clear();
    this.powerUpSet.add(powerUp);
    audio.unlock();
    audio.playPowerUp(powerUp);
    this.spawnRing(0, 0.12, 0, new THREE.Color(POWER_UPS[powerUp].color).getHex(), 3.6);
    this.spawnBurst(0, 1.0, 0, new THREE.Color(POWER_UPS[powerUp].color).getHex(), 12);
  }

  startRun(withTutorial = false) {
    this.clearResultStage();
    audio.unlock();
    audio.startMusic();
    this.mode = 'playing';
    this.pedestal.visible = false;
    this.pausedForAd = false;
    this.startBiome = this.saveSnapshot.settings.startingBiome;
    this.activeBiome = this.startBiome;
    this.biomesVisited.clear();
    this.biomesVisited.add(this.startBiome);
    this.biomeBanner = BIOMES[this.startBiome].name;
    this.biomeBannerTimer = 2.0;

    this.targetLane = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerZ = 0;
    this.velY = 0;
    const charStats = CHARACTERS[this.characterId].stats;
    this.speed = PHYSICS.baseSpeed + (charStats.speed - 3) * 0.7;
    this.isGrounded = true;
    this.onRamp = false;
    this.onWallSide = 0;
    this.slideTimer = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.landTimer = 0;
    this.damageTimer = 0;
    this.invulnTimer = 0;
    this.shakeIntensity = 0;
    this.reviveUsed = false;

    this.score = 0;
    this.distance = 0;
    this.crystals = 0;
    this.coresDelivered = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxCombo = 1;
    this.nearMisses = 0;
    this.jumps = 0;
    this.slides = 0;
    this.wallRuns = 0;
    this.runTime = 0;
    this.abilityCooldownLeft = 0;
    this.activePowerUps.clear();
    this.powerUpSet.clear();
    this.callout = null;
    this.calloutTimer = 0;
    this.lastWallRunId = -1;
    this.tutorialActive = withTutorial;
    this.tutorialStep = withTutorial ? 0 : -1;

    this.characterRig.root.rotation.set(0, 0, 0);
    this.resetWorld(this.startBiome, withTutorial);
    this.pushHud(true);
  }

  reviveRun() {
    if (this.reviveUsed) return;
    this.clearResultStage();
    this.reviveUsed = true;
    this.mode = 'playing';
    this.damageTimer = 0;
    this.invulnTimer = 2.6;
    this.playerY = Math.max(0.2, this.playerY);
    this.velY = 8;
    for (const chunk of this.chunks) {
      for (const obs of chunk.obstacleMeshes) {
        if (Math.abs(obs.mesh.position.z + chunk.data.worldZStart - this.playerZ) < 16) {
          obs.hit = true;
          obs.mesh.visible = false;
        }
      }
    }
    this.activatePowerUp('phase_shield', 5);
    audio.startMusic();
    this.pushHud(true);
  }

  setPaused(paused: boolean, forAd = false) {
    if (paused && this.mode === 'playing') {
      this.mode = 'paused';
      this.pausedForAd = forAd;
      this.pushHud(true);
    } else if (!paused && this.mode === 'paused') {
      this.mode = 'playing';
      this.pausedForAd = false;
      this.lastTs = performance.now();
      this.pushHud(true);
    }
  }

  skipTutorial() {
    this.tutorialActive = false;
    this.tutorialStep = -1;
    this.pushHud(true);
  }

  moveLeft() {
    if (this.mode !== 'playing') return;
    audio.unlock();
    if (this.targetLane > -1) {
      this.targetLane -= 1;
      audio.playLaneSwitch();
      if (this.tutorialActive && this.tutorialStep === 0) this.tutorialStep = 1;
    }
  }

  moveRight() {
    if (this.mode !== 'playing') return;
    audio.unlock();
    if (this.targetLane < 1) {
      this.targetLane += 1;
      audio.playLaneSwitch();
      if (this.tutorialActive && this.tutorialStep === 0) this.tutorialStep = 1;
    }
  }

  jump(pressed = true) {
    this.jumpHeld = pressed;
    if (!pressed || this.mode !== 'playing') return;
    audio.unlock();
    this.jumpBufferTimer = PHYSICS.jumpBufferTime;
    if (this.tutorialActive && this.tutorialStep === 2) this.tutorialStep = 3;
  }

  slide() {
    if (this.mode !== 'playing') return;
    audio.unlock();
    if (!this.isGrounded && this.onWallSide === 0) {
      this.velY = PHYSICS.fastFallVelocity;
    }
    if (this.slideTimer <= 0.12) {
      this.slideTimer = PHYSICS.slideDuration;
      this.slides += 1;
      audio.playSlide();
      this.spawnBurst(this.playerX, 0.25, this.playerZ, 0xe2e8f0, 5);
      if (this.tutorialActive && this.tutorialStep === 3) this.tutorialStep = 4;
    }
  }

  triggerAbility() {
    if (this.mode !== 'playing' || this.abilityCooldownLeft > 0) return;
    audio.unlock();
    this.activatePowerUp(this.saveSnapshot.equippedAbility);
    this.abilityCooldownLeft = PHYSICS.abilityCooldownSec;
    if (this.tutorialActive && this.tutorialStep === 4) {
      this.tutorialActive = false;
      this.tutorialStep = -1;
      this.crystals += 50;
      this.showCallout('Tutorial done', '+50', 'teal');
    }
    this.pushHud(true);
  }

  private activatePowerUp(id: PowerUpId, overrideDuration?: number) {
    const def = POWER_UPS[id];
    const lvl = this.saveSnapshot.powerUpLevels[id] || 1;
    const dur = overrideDuration ?? def.baseDuration + (lvl - 1) * def.durationPerLevel;
    this.activePowerUps.set(id, { remaining: dur, duration: dur });
    this.powerUpSet.add(id);
    audio.playPowerUp(id);
    const hex = new THREE.Color(def.color).getHex();
    this.spawnRing(this.playerX, this.playerY + 0.12, this.playerZ, hex, 4.0);
    this.spawnBurst(this.playerX, this.playerY + 1.0, this.playerZ, hex, 10);
    this.showCallout(def.name, 'Active', id === 'overdrive' ? 'amber' : id === 'phase_shield' ? 'sky' : 'teal');
  }

  private showCallout(label: string, bonus: string, tone: NonNullable<HudSnapshot['callout']>['tone']) {
    this.callout = { id: this.calloutSeq++, label, bonus, tone };
    this.calloutTimer = 0.85;
  }

  private clearChunks() {
    for (const c of this.chunks) {
      this.scene.remove(c.group);
      c.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose?.();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose?.();
        }
      });
    }
    this.chunks = [];
  }

  private resetViewOrigins() {
    this.skyMesh.position.set(0,0,0);
    this.cloudGroup.position.set(0,0,0);
    this.ambientPoints.position.set(0,0,0);
    this.sunLight.position.set(16,28,18);
    this.sunLight.target.position.set(0,0,-14);
    this.rimLight.position.set(-14,10,-22);
    for (const p of this.particlePool) p.visible=false;
    for (const r of this.ringPool) r.visible=false;
    this.particles.length=0; this.rings.length=0;
    this.playerShadow.position.set(0,.035,0);
    this.playerShadow.visible=true;
    this.camera.fov=this.camera.aspect<.85?66:52;
    this.camera.updateProjectionMatrix();
  }

  private resetWorld(startBiome: BiomeId, isTutorial: boolean) {
    this.clearChunks();
    resetEntityIds();
    this.rng = new SeededRng((Date.now() & 0xfffffff) ^ 0x9e3779b9);
    this.nextChunkIdx = 0;
    this.nextChunkZ = 14;
    this.lastSafeLane = 0;
    this.startBiome = startBiome;
    this.activeBiome = startBiome;
    this.applyBiomeAtmosphere(startBiome);
    this.resetViewOrigins();
    for (let i = 0; i < 6; i++) this.spawnNextChunk(isTutorial);
  }

  private spawnNextChunk(isTutorial = false) {
    const data = generateChunk(this.nextChunkIdx, this.nextChunkZ, this.startBiome, this.rng, this.lastSafeLane, isTutorial);
    this.lastSafeLane = data.safePathLanes[data.safePathLanes.length - 1] ?? 0;
    this.nextChunkIdx += 1;
    this.nextChunkZ -= data.length;
    const visual = this.buildChunkVisual(data);
    this.chunks.push(visual);
    this.scene.add(visual.group);
  }

  private buildChunkVisual(data: GeneratedChunk): ChunkVisual {
    const group = new THREE.Group();
    group.position.z = data.worldZStart;

    const b = BIOMES[data.biome];
    const tex = this.textures.getBiomeTextures(data.biome);
    const deckMat = new THREE.MeshStandardMaterial({
      map: tex.deckMap,
      roughnessMap: tex.deckRoughMap,
      roughness: data.biome === 'frozen_heights' ? 0.3 : data.biome === 'neon_district' ? 0.38 : 0.76,
      metalness: data.biome === 'solar_canyon' ? 0.36 : 0.08,
    });
    const underMat = new THREE.MeshStandardMaterial({ color: b.buildingTrim, roughness: 0.62, metalness: 0.25 });
    const railMat = new THREE.MeshStandardMaterial({
      color: b.deckAccent,
      roughness: 0.36,
      metalness: 0.42,
      emissive: data.biome === 'neon_district' ? b.deckAccent : '#000000',
      emissiveIntensity: data.biome === 'neon_district' ? 0.45 : 0,
    });

    const solidSpans: [number, number][] = [];
    let cursor = 0;
    for (const gap of data.deckGaps) {
      if (gap.zStart > cursor) solidSpans.push([cursor, gap.zStart]);
      cursor = gap.zEnd;
    }
    if (cursor < data.length) solidSpans.push([cursor, data.length]);

    for (const [z0, z1] of solidSpans) {
      const len = z1 - z0;
      const midZ = -(z0 + len * 0.5);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH, 0.72, len), deckMat);
      deck.position.set(0, -0.36, midZ);
      deck.receiveShadow = true;
      group.add(deck);

      const girder = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH * 0.86, 2.0, len), underMat);
      girder.position.set(0, -1.72, midZ);
      group.add(girder);

      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, len), railMat);
        rail.position.set(sx * (DECK_WIDTH * 0.5 - 0.16), 0.17, midZ);
        group.add(rail);
        // Recessed edge trim and mounted posts, entirely outside playable lanes.
        const postCount = Math.floor(len / 3.7);
        if (postCount > 0) {
          const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.18,.65,.18),underMat,postCount);
          const transform = new THREE.Object3D();
          for (let i = 0; i < postCount; i++) {
            transform.position.set(sx*(DECK_WIDTH*.5-.17), .34, -z0-(i+.5)*len/postCount);
            transform.updateMatrix();
            posts.setMatrixAt(i, transform.matrix);
          }
          posts.castShadow = true;
          group.add(posts);
        }
      }

      if (data.biome === 'sky_gardens') {
        const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x22c7cb, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8 });
        for (const sx of [-1, 1]) {
          const ch = new THREE.Mesh(new THREE.PlaneGeometry(0.46, len), waterMat);
          ch.rotation.x = -Math.PI * 0.5;
          ch.position.set(sx * 4.42, 0.028, midZ);
          group.add(ch);
        }
      }
    }

    // Overhead scenic arches giving soaring depth & speed framing
    if (data.index % 3 === 1 || data.index % 5 === 2) {
      const archMat = new THREE.MeshStandardMaterial({
        color: data.biome === 'sky_gardens' ? 0xf2efe6 : data.biome === 'solar_canyon' ? 0xd97706 : data.biome === 'frozen_heights' ? 0x6a4e3b : 0x162944,
        roughness: 0.38,
        metalness: 0.45,
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.2, .20, 10, 40, Math.PI), archMat);
      arch.position.set(0, 0, -18);
      // A structural inset instead of a floating unadorned ring.
      const inset = new THREE.Mesh(new THREE.TorusGeometry(5.96,.055,6,40,Math.PI), railMat);
      arch.add(inset);
      for (const x of [-6.15,6.15]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(.75,.7,.85), underMat);
        foot.position.set(x,-.3,-18); group.add(foot);
      }
      group.add(arch);
    }

    // Jump ramps
    const rampMat = new THREE.MeshStandardMaterial({ map: this.textures.chevronTexture, roughness: 0.32, metalness: 0.35 });
    for (const r of data.ramps) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.3, r.length), rampMat);
      ramp.rotation.x = Math.atan2(r.height, r.length);
      ramp.position.set(r.lane * LANE_WIDTH, r.height * 0.42, -(r.z + r.length * 0.5));
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      group.add(ramp);
    }

    // Wall-run panels
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallRailTexture,
      roughness: 0.3,
      metalness: 0.35,
      emissive: 0x0fb9a8,
      emissiveIntensity: 0.32,
    });
    for (const wp of data.wallPanels) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.2, wp.length), wallMat);
      panel.position.set(wp.side * 5.25, wp.elevation + 0.9, -(wp.zStart + wp.length * 0.5));
      panel.castShadow = true;
      group.add(panel);
    }

    // Branch walkways
    const branchMat = new THREE.MeshStandardMaterial({ color: b.deckAccent, roughness: 0.42, metalness: 0.3 });
    for (const br of data.branches) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.38, br.length), branchMat);
      plat.position.set(br.x, br.elevation - 0.19, -(br.zStart + br.length * 0.5));
      plat.receiveShadow = true;
      group.add(plat);
    }

    // Distinct district landmarks flanking the sky bridge!
    const animators: ChunkVisual['animators'] = [];
    for (const side of [-1, 1] as const) {
      const landmark = buildDistrictLandmark(
        data.biome,
        side,
        tex.buildingMap,
        tex.holoMap,
        this.textures.waterfallTexture,
        this.textures.solarTexture,
        this.textures.awningTexture,
      );
      const variant = ((data.index * 17 + (side === 1 ? 5 : 0)) % 7 + 7) % 7;
      // Shift silhouettes outward, never toward the running lanes.
      landmark.group.scale.set(1, .86 + variant*.075, .92 + (variant%3)*.055);
      landmark.group.rotation.y = (variant - 3)*.045;
      landmark.group.position.set(side * (data.biome === 'sky_gardens' ? 12.6 : 13.8), -0.5, -18 + side * 4);
      group.add(landmark.group);
      animators.push(...landmark.animators);

      // Edge lush vegetation / props right beside the deck
      const veg = buildStylizedTree(
        data.biome === 'sky_gardens' ? (variant % 3 === 0 ? 'cypress' : 'garden') : data.biome === 'frozen_heights' ? 'pine' : 'desert',
      );
      veg.position.set(side * 6.5, 0, -7 - (side === 1 ? 16 : 0));
      veg.scale.setScalar(.67 + (variant%4)*.09);
      veg.rotation.y = variant * 1.17;
      if (data.biome !== 'neon_district') {
        // Cantilevered planters have visible support; no scenery floats beside the deck.
        const planter = new THREE.Mesh(new THREE.BoxGeometry(2.5,.36,2.8),underMat);
        planter.position.set(side*6.35,-.18,veg.position.z);
        planter.receiveShadow = true;
        const soil = new THREE.Mesh(new THREE.BoxGeometry(2.22,.10,2.54),
          new THREE.MeshStandardMaterial({color: data.biome === 'frozen_heights' ? '#c3d9e5' : data.biome === 'solar_canyon' ? '#aa7750' : '#455e42',roughness:.92}));
        soil.position.set(side*6.35,.018,veg.position.z);
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(2.1,.36,.42),underMat);
        bracket.position.set(side*5.82,-.65,veg.position.z);
        bracket.rotation.z = side*.52;
        group.add(planter,soil,bracket,veg);
      }
    }

    // Obstacles
    const obstacleMeshes: ChunkVisual['obstacleMeshes'] = [];
    for (const obs of data.obstacles) {
      let mesh: THREE.Object3D;
      let rotors: THREE.Object3D[] | undefined;
      let fan: THREE.Object3D | undefined;
      if (obs.kind === 'barrier_low') mesh = buildLowBarrier(b.accentHex, this.textures.chevronTexture);
      else if (obs.kind === 'barrier_high') mesh = buildHighBarrier(b.accentHex, tex.holoMap);
      else if (obs.kind === 'vent_stack') {
        const built = buildVentStack(b.buildingBase, b.accentHex);
        mesh = built.group;
        fan = built.fan;
      } else if (obs.kind === 'drone') {
        const built = buildDeliveryDrone(b.accentHex);
        mesh = built.group;
        rotors = built.rotors;
        mesh.position.y = obs.yOffset + 0.55;
      } else {
        mesh = buildBlockade(b.hazardColor, this.textures.chevronTexture);
      }
      const bx = obs.lane * LANE_WIDTH;
      mesh.position.x = bx;
      mesh.position.z = -obs.z;
      group.add(mesh);
      obstacleMeshes.push({ id: obs.id, mesh, rotors, fan, baseX: bx, nearMissed: false, hit: false });
    }

    const crystalMeshes: ChunkVisual['crystalMeshes'] = [];
    for (const c of data.crystals) {
      const m = buildCrystalMesh(Boolean(c.isCore));
      m.position.set(c.x, c.y, -c.z);
      group.add(m);
      crystalMeshes.push({ id: c.id, mesh: m, collected: false, isCore: Boolean(c.isCore), baseY: c.y });
    }

    const pickupMeshes: ChunkVisual['pickupMeshes'] = [];
    for (const p of data.pickups) {
      const m = buildPowerUpMesh(POWER_UPS[p.powerUp].color);
      m.position.set(p.x, p.y, -p.z);
      group.add(m);
      pickupMeshes.push({ id: p.id, mesh: m, collected: false, powerUp: p.powerUp, y: p.y });
    }

    return { data, group, obstacleMeshes, crystalMeshes, pickupMeshes, animators };
  }

  private applyBiomeAtmosphere(biomeId: BiomeId) {
    const b = BIOMES[biomeId];
    this.fog.color.setHex(b.fogColor);
    this.fog.density = b.fogDensity * 0.88;
    (this.scene.background as THREE.Color).setHex(b.skyHorizon);
    this.skyMat.uniforms.uTopColor.value.setHex(b.skyTop);
    this.skyMat.uniforms.uHorizonColor.value.setHex(b.skyHorizon);
    this.sunLight.color.setHex(b.sunColor);
    this.sunLight.intensity = b.sunIntensity * 0.96;
    this.hemiLight.color.setHex(b.hemiSky);
    this.hemiLight.groundColor.setHex(b.hemiGround);
    this.hemiLight.intensity = b.hemiIntensity * 0.60;
    this.rimLight.color.setHex(b.rimColor);
  }

  private lerpAtmosphere(dt: number) {
    const b = BIOMES[this.activeBiome];
    const t = 1 - Math.exp(-dt * 1.4);
    this.fog.color.lerp(_tmpColor.setHex(b.fogColor), t);
    this.fog.density = THREE.MathUtils.lerp(this.fog.density, b.fogDensity * 0.88, t);
    (this.scene.background as THREE.Color).lerp(_tmpColor.setHex(b.skyHorizon), t);
    this.skyMat.uniforms.uTopColor.value.lerp(_tmpColor.setHex(b.skyTop), t);
    this.skyMat.uniforms.uHorizonColor.value.lerp(_tmpColor.setHex(b.skyHorizon), t);
    this.sunLight.color.lerp(_tmpColor.setHex(b.sunColor), t);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, b.sunIntensity * 0.96, t);
    this.hemiLight.color.lerp(_tmpColor.setHex(b.hemiSky), t);
    this.hemiLight.groundColor.lerp(_tmpColor.setHex(b.hemiGround), t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, b.hemiIntensity * 0.60, t);
    this.rimLight.color.lerp(_tmpColor.setHex(b.rimColor), t);
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 8) {
    let spawned = 0;
    for (const sp of this.particlePool) {
      if (sp.visible) continue;
      sp.visible = true;
      sp.position.set(x, y, z);
      const trail = count === 1;
      const baseScale = trail ? .075 + Math.random() * .06 : .15 + Math.random() * .16;
      sp.scale.setScalar(baseScale);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = trail ? .52 : .82;
      const angle = Math.random() * Math.PI * 2;
      const spd = trail ? .35 + Math.random()*.55 : 1.8 + Math.random()*2.6;
      this.particles.push({
        sprite: sp,
        vel: new THREE.Vector3(Math.cos(angle) * spd, trail ? .25 + Math.random()*.45 : 1.5 + Math.random()*2.5, Math.sin(angle) * spd - 2),
        life: 0,
        maxLife: trail ? .22 + Math.random()*.10 : .32 + Math.random()*.13,
        baseScale, opacity: trail ? .52 : .82,
      });
      spawned++;
      if (spawned >= count) break;
    }
  }

  private spawnRing(x: number, y: number, z: number, colorHex: number, maxScale = 2.8) {
    for (const mesh of this.ringPool) {
      if (mesh.visible) continue;
      mesh.visible = true;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.35);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(colorHex);
      mat.opacity = 0.85;
      this.rings.push({ mesh, life: 0, maxLife: 0.42, maxScale });
      break;
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        this.particles.splice(i, 1);
        continue;
      }
      const k = p.life / p.maxLife;
      p.vel.y -= 9.5 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.baseScale * (1 - k * 0.55));
      (p.sprite.material as THREE.SpriteMaterial).opacity = (1 - k) * p.opacity;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.mesh.visible = false;
        this.rings.splice(i, 1);
        continue;
      }
      const k = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(0.35 + eased * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
    }

    // Animate scrolling waterfalls globally
    this.textures.waterfallTexture.offset.y += dt * 0.85;

    const pos = this.ambientGeo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const isSnow = this.activeBiome === 'frozen_heights';
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= (isSnow ? 2.2 : 0.45) * dt;
      if (arr[i + 1] < 0.8) arr[i + 1] = 14;
    }
    pos.needsUpdate = true;
  }

  private getGroundHeightAt(x: number, zWorld: number): { y: number; isGap: boolean; onBranch: boolean; wallSide: -1 | 0 | 1; wallId: number } {
    for (const c of this.chunks) {
      const localZ = c.data.worldZStart - zWorld;
      if (localZ < 0 || localZ > c.data.length) continue;
      for (const br of c.data.branches) {
        if (localZ >= br.zStart && localZ <= br.zStart + br.length && Math.abs(x - br.x) < 1.35) {
          return { y: br.elevation, isGap: false, onBranch: true, wallSide: 0, wallId: -1 };
        }
      }
      for (const wp of c.data.wallPanels) {
        if (localZ >= wp.zStart && localZ <= wp.zStart + wp.length && Math.abs(x - wp.side * 4.55) < 1.35) {
          return { y: wp.elevation, isGap: false, onBranch: false, wallSide: wp.side, wallId: wp.id };
        }
      }
      for (const r of c.data.ramps) {
        if (localZ >= r.z && localZ <= r.z + r.length && Math.abs(x - r.lane * LANE_WIDTH) < 1.35) {
          return { y: ((localZ - r.z) / r.length) * r.height, isGap: false, onBranch: false, wallSide: 0, wallId: -1 };
        }
      }
      for (const g of c.data.deckGaps) {
        if (localZ >= g.zStart && localZ <= g.zEnd) {
          return { y: -12, isGap: true, onBranch: false, wallSide: 0, wallId: -1 };
        }
      }
      return { y: 0, isGap: false, onBranch: false, wallSide: 0, wallId: -1 };
    }
    return { y: 0, isGap: false, onBranch: false, wallSide: 0, wallId: -1 };
  }

  private clearResultStage() {
    for (const mesh of this.resultHidden) mesh.visible = true;
    this.resultHidden.clear();
    this.resultStage = undefined;
    this.pedestal.position.set(0,-.11,0);
    this.pedestal.visible = false;
  }

  private prepareResultStage() {
    this.clearResultStage();
    // Actual visual bounds, including moving obstacles and their protruding parts,
    // rather than a fixed offset from the collision's physics coordinates.
    const blockers: ResultBlocker[] = [];
    const objects: THREE.Object3D[] = [];
    for (const c of this.chunks) {
      for (const obs of c.obstacleMeshes) {
        if (obs.hit || !obs.mesh.visible) continue;
        obs.mesh.updateWorldMatrix(true,true);
        const b = new THREE.Box3().setFromObject(obs.mesh);
        blockers.push({minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z});
        objects.push(obs.mesh);
      }
    }
    const stage = chooseResultStage(this.chunks.map(c=>c.data), blockers, this.playerX, this.playerZ);
    if (stage) {
      this.resultStage = stage;
      for (const i of stage.obscurers) {
        this.resultHidden.add(objects[i]); objects[i].visible = false;
      }
    } else {
      // Emergency showcase platform for an unusual unloaded/gap-only layout.
      // It is presentation-only and is removed before any subsequent play.
      const z = this.playerZ + 2;
      this.resultStage = {x:0,z,obscurers:[]};
      this.pedestal.position.set(0,-.11,z);
      this.pedestal.visible = true;
      for (const mesh of objects) {
        const p = mesh.getWorldPosition(new THREE.Vector3());
        if (Math.abs(p.z-z)<8) {this.resultHidden.add(mesh);mesh.visible=false;}
      }
    }
    this.characterRig.root.position.set(this.resultStage.x,0,this.resultStage.z);
    this.characterRig.root.rotation.set(0,Math.PI-.3,0);
    // Start on the clear shot immediately. No camera travel through the crashed mesh.
    const portrait = this.camera.aspect < .85;
    this.camera.fov=portrait?66:52; this.camera.updateProjectionMatrix();
    this.camera.position.set(this.resultStage.x+(portrait?.9:1.45),portrait?1.55:1.75,
      this.resultStage.z+(portrait?4.8:4.25));
    this.camera.lookAt(this.resultStage.x+(portrait?0:.65),portrait?.45:1.02,this.resultStage.z);
  }

  private handleCrash() {
    if (this.invulnTimer > 0) return;
    if (this.powerUpSet.has('phase_shield')) {
      this.activePowerUps.delete('phase_shield');
      this.powerUpSet.delete('phase_shield');
      this.invulnTimer = 1.6;
      this.shakeIntensity = 0.3;
      audio.playShieldBreak();
      this.spawnRing(this.playerX, this.playerY + 0.9, this.playerZ, 0x38bdf8, 4.4);
      this.spawnBurst(this.playerX, this.playerY + 1, this.playerZ, 0x38bdf8, 16);
      this.showCallout('Shield hit', 'Saved', 'sky');
      return;
    }

    audio.playCrash();
    audio.stopMusic();
    this.mode = 'gameover';
    const isNewBest = Math.floor(this.score) > this.saveSnapshot.records.highScore;
    this.endAnim = isNewBest ? 'victory' : 'damage';
    this.prepareResultStage();
    this.damageTimer = 1.2;
    this.shakeIntensity = 0.45;
    this.spawnRing(this.playerX, this.playerY + 0.5, this.playerZ, 0xf59e0b, 4.2);
    this.spawnBurst(this.playerX, this.playerY + 0.9, this.playerZ, 0xf59e0b, 18);

    this.callbacks.onRunEnd({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      crystals: this.crystals,
      coresDelivered: this.coresDelivered,
      nearMisses: this.nearMisses,
      maxCombo: this.maxCombo,
      jumps: this.jumps,
      slides: this.slides,
      wallRuns: this.wallRuns,
      biomeReached: this.activeBiome,
      biomesVisited: Array.from(this.biomesVisited),
      isNewBest,
      isNewDistance: Math.floor(this.distance) > this.saveSnapshot.records.bestDistance,
      durationSec: Math.round(this.runTime),
      bonusDoubled: false,
      reviveUsed: this.reviveUsed,
    });
  }

  private stepSimulation(dt: number) {
    this.elapsed += dt;
    this.lerpAtmosphere(dt);

    // Animate chunk props, fans, drones, turbines, and collectibles
    for (const c of this.chunks) {
      for (const a of c.animators) {
        if (a.type === 'turbine') a.obj.rotation.z += dt * 1.4;
        else if (a.type === 'drone') a.obj.position.y = 9.2 + Math.sin(this.elapsed * 2.2) * 0.6;
      }
      for (const obs of c.obstacleMeshes) {
        if (obs.rotors) for (const r of obs.rotors) r.rotation.y += dt * 18;
        if (obs.fan) obs.fan.rotation.z += dt * 5.2;
      }
      for (const cr of c.crystalMeshes) {
        if (!cr.collected) {
          const z = c.data.worldZStart + cr.mesh.position.z;
          cr.mesh.visible = (this.mode === 'menu' || this.mode === 'showcase') ? z < -4 : z <= this.playerZ + .2;
          cr.mesh.rotation.y += dt * (cr.isCore ? 2.2 : 2.8);
          cr.mesh.position.y = cr.baseY + Math.sin(this.elapsed * 3.5 + cr.id) * 0.14;
        }
      }
      for (const pk of c.pickupMeshes) {
        if (!pk.collected) {
          const z = c.data.worldZStart + pk.mesh.position.z;
          pk.mesh.visible = (this.mode === 'menu' || this.mode === 'showcase') ? z < -4 : z <= this.playerZ + .2;
          pk.mesh.rotation.y += dt * 2.5;
          pk.mesh.position.y = pk.y + Math.sin(this.elapsed * 3 + pk.id) * 0.15;
        }
      }
    }

    if (this.mode === 'menu') {
      // Turn courier to face camera heroically so expressive face, hair, and outfit shine!
      this.characterRig.root.rotation.y = THREE.MathUtils.damp(this.characterRig.root.rotation.y, Math.PI, 6, dt);
      updateCharacterAnimation(this.characterRig, 'idle', dt, 0, this.powerUpSet, this.elapsed);
      this.playerShadow.position.set(0, 0.03, 0);
      this.playerShadow.scale.setScalar(1);
      this.playerShadow.visible = true;
      (this.playerShadow.material as THREE.MeshBasicMaterial).opacity = .72;
      const driftX = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.35) * 0.65;
      this.camera.position.set(driftX, 1.82, 4.15);
      this.camera.lookAt(0, 1.08, -2);
      this.updateParticles(dt);
      return;
    }

    if (this.mode === 'showcase') {
      if (this.showcasePreviewTimer > 0) {
        this.showcasePreviewTimer -= dt;
        if (this.showcasePreviewTimer <= 0) {
          this.showcasePreviewPower = null;
          this.powerUpSet.clear();
        }
      }
      const anim: AnimState = this.showcasePreviewPower === 'aero_wings' ? 'glide' : this.showcasePreviewPower === 'overdrive' ? 'sprint' : 'idle';
      this.characterRig.root.rotation.y = Math.PI + this.showcaseAngle;
      updateCharacterAnimation(this.characterRig, anim, dt, 0.5, this.powerUpSet, this.elapsed);
      this.playerShadow.position.set(0, 0.03, 0);
      this.playerShadow.scale.setScalar(1);
      this.playerShadow.visible = true;
      (this.playerShadow.material as THREE.MeshBasicMaterial).opacity = .72;
      const portrait = this.camera.aspect < 0.85;
      if (portrait) {
        this.camera.position.set(0, 1.52, 4.4);
        this.camera.lookAt(0, 0.55, 0);
      } else {
        this.camera.position.set(0.65, 1.62, 3.85);
        this.camera.lookAt(0.55, 1.0, 0);
      }
      this.updateParticles(dt);
      return;
    }

    if (this.mode === 'gameover') {
      // Presentation coordinates are isolated from physics and revive state.
      const stage = this.resultStage;
      if (!stage) return;
      this.characterRig.root.position.set(stage.x,0,stage.z);
      this.characterRig.root.rotation.set(0,Math.PI-.3,0);
      updateCharacterAnimation(this.characterRig,this.endAnim,dt,0,this.resultPowerUps,this.elapsed);
      this.playerShadow.position.set(stage.x,.035,stage.z);
      this.playerShadow.scale.setScalar(1);
      this.playerShadow.visible = true;
      (this.playerShadow.material as THREE.MeshBasicMaterial).opacity = .72;
      this.shakeIntensity = 0;
      const portrait = this.camera.aspect < .85;
      this.camera.position.set(stage.x+(portrait?.9:1.45),portrait?1.55:1.75,stage.z+(portrait?4.8:4.25));
      this.camera.lookAt(stage.x+(portrait?0:.65),portrait?.45:1.02,stage.z);
      this.updateParticles(dt);
      return;
    }

    if (this.mode === 'paused') return;

    // ==================== ACTIVE RUN ====================
    this.runTime += dt;
    const charStats = CHARACTERS[this.characterId].stats;
    const overdriveOn = this.powerUpSet.has('overdrive');
    const fluxOn = this.powerUpSet.has('flux_boots');
    const aeroOn = this.powerUpSet.has('aero_wings');
    const magnetOn = this.powerUpSet.has('crystal_pulse');

    const targetSpeed = Math.min(
      PHYSICS.maxSpeed,
      PHYSICS.baseSpeed + (charStats.speed - 3) * 0.7 + this.runTime * PHYSICS.speedRampPerSec,
    );
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed + (overdriveOn ? 11 : 0), 4, dt);
    audio.setIntensity((this.speed - PHYSICS.baseSpeed) / (PHYSICS.maxSpeed - PHYSICS.baseSpeed + 8));

    const dz = this.speed * dt;
    this.playerZ -= dz;
    this.distance += dz;
    this.score += dz * (overdriveOn ? 1.8 : 1.0) * (1 + (this.combo - 1) * 0.2);

    if (this.abilityCooldownLeft > 0) this.abilityCooldownLeft = Math.max(0, this.abilityCooldownLeft - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.biomeBannerTimer > 0) {
      this.biomeBannerTimer -= dt;
      if (this.biomeBannerTimer <= 0) this.biomeBanner = null;
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    for (const [id, st] of this.activePowerUps.entries()) {
      st.remaining -= dt;
      if (st.remaining <= 0) {
        this.activePowerUps.delete(id);
        this.powerUpSet.delete(id);
      }
    }

    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, PHYSICS.laneSwitchRate + (fluxOn ? 4 : 0), dt);

    const surf = this.getGroundHeightAt(this.playerX, this.playerZ);
    const wasGrounded = this.isGrounded;
    this.onWallSide = 0;

    if (surf.wallSide !== 0 && !this.isGrounded && this.playerY >= 0.4) {
      this.onWallSide = surf.wallSide;
      this.velY = Math.max(this.velY, 0);
      this.playerY = THREE.MathUtils.damp(this.playerY, surf.y, 10, dt);
      if (this.lastWallRunId !== surf.wallId) {
        this.lastWallRunId = surf.wallId;
        this.wallRuns += 1;
        this.score += 120 * this.combo;
        this.showCallout('Wall run', `+${120 * this.combo}`, 'teal');
      }
    }

    if (this.isGrounded || wasGrounded) this.coyoteTimer = PHYSICS.coyoteTime;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    const jumpBoost = 1 + (charStats.jump - 3) * 0.045 + (fluxOn ? 0.14 : 0);
    if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0 || this.onWallSide !== 0)) {
      this.velY = PHYSICS.jumpVelocity * jumpBoost;
      this.isGrounded = false;
      this.slideTimer = 0;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.jumps += 1;
      audio.playJump();
      this.spawnRing(this.playerX, this.playerY + 0.08, this.playerZ, 0x99f6e4, 1.8);
    }

    const isGliding = !this.isGrounded && this.onWallSide === 0 && this.velY < 0 && (this.jumpHeld || aeroOn);
    if (this.onWallSide === 0) {
      this.velY -= (isGliding ? PHYSICS.glideGravity : PHYSICS.gravity) * dt;
      if (isGliding) this.velY = Math.max(this.velY, -PHYSICS.glideMaxFallSpeed * (1 - (charStats.glide - 3) * 0.08));
      this.playerY += this.velY * dt;
    }

    if (!surf.isGap && this.playerY <= surf.y && this.velY <= 0) {
      if (!wasGrounded && this.velY < -7) {
        this.landTimer = 0.14;
        audio.playLand(this.velY < -18);
        this.spawnRing(this.playerX, surf.y + 0.06, this.playerZ, 0xffffff, 2.0);
      }
      this.playerY = surf.y;
      this.velY = 0;
      this.isGrounded = true;
    } else if (surf.isGap && this.playerY <= -3.5) {
      if (aeroOn) {
        this.playerY = 1.6;
        this.velY = 3.2;
      } else {
        this.handleCrash();
        return;
      }
    } else if (this.playerY > surf.y + 0.08) {
      this.isGrounded = false;
    }

    if (this.isGrounded && surf.y > 0.4 && !surf.onBranch && this.onWallSide === 0 && !this.onRamp) {
      this.onRamp = true;
      this.velY = Math.max(this.velY, PHYSICS.jumpVelocity * 0.96);
      this.isGrounded = false;
      audio.playJump();
    } else if (surf.y <= 0.05) {
      this.onRamp = false;
    }

    this.characterRig.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.characterRig.root.rotation.y = THREE.MathUtils.damp(this.characterRig.root.rotation.y, 0, 12, dt);
    const bankZ = THREE.MathUtils.clamp(-(this.playerX - prevX) * 2.4, -0.36, 0.36);
    this.characterRig.root.rotation.z = THREE.MathUtils.damp(this.characterRig.root.rotation.z, bankZ, 12, dt);

    let anim: AnimState = 'run';
    if (this.onWallSide === -1) anim = 'wallrun_left';
    else if (this.onWallSide === 1) anim = 'wallrun_right';
    else if (isGliding) anim = 'glide';
    else if (!this.isGrounded && this.velY > 0.5) anim = 'jump';
    else if (!this.isGrounded) anim = 'fall';
    else if (this.slideTimer > 0) anim = 'slide';
    else if (this.landTimer > 0) anim = 'land';
    else if (this.speed > 28 || overdriveOn) anim = 'sprint';

    updateCharacterAnimation(this.characterRig, anim, dt, (this.speed - PHYSICS.baseSpeed) / (PHYSICS.maxSpeed - PHYSICS.baseSpeed), this.powerUpSet, this.elapsed);

    if (this.isGrounded && this.slideTimer <= 0) {
      const s = Math.sin(this.characterRig.phase);
      if ((this.prevSinPhase < 0 && s >= 0) || (this.prevSinPhase > 0 && s <= 0)) {
        audio.playFootstep(BIOMES[this.activeBiome].surface);
      }
      this.prevSinPhase = s;
    }

    // Subtle soft glowing trail (clean & restrained, zero square confetti)
    this.trailTimer += dt;
    if (this.trailTimer > (overdriveOn ? 0.03 : 0.07)) {
      this.trailTimer = 0;
      const tr = TRAILS.find((x) => x.id === this.trailId) ?? TRAILS[0];
      this.spawnBurst(this.playerX, this.playerY + 0.35, this.playerZ + 0.35, new THREE.Color(tr.primaryColor).getHex(), 1);
    }

    this.playerShadow.visible = !surf.isGap;
    this.playerShadow.position.set(this.playerX, surf.y + 0.04, this.playerZ);
    const shadowHeight = Math.max(0, this.playerY - surf.y);
    this.playerShadow.scale.set(0.83 + shadowHeight * .17, 1.05 + shadowHeight * .18, 1);
    (this.playerShadow.material as THREE.MeshBasicMaterial).opacity = .80 / (1 + shadowHeight * .72);

    this.skyMesh.position.z = this.playerZ;
    this.rimLight.position.z = this.playerZ - 22;
    this.sunLight.position.set(this.playerX + 16, 28, this.playerZ + 18);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ - 14);
    this.cloudGroup.position.z = this.playerZ * 0.86;
    this.ambientPoints.position.set(this.playerX, 0, this.playerZ - 18);

    const playerH = this.slideTimer > 0 ? PHYSICS.playerHeightSlide : PHYSICS.playerHeightStand;
    const pMinX = this.playerX - PHYSICS.playerHalfWidth;
    const pMaxX = this.playerX + PHYSICS.playerHalfWidth;
    const pMinY = this.playerY;
    const pMaxY = this.playerY + playerH;

    for (const c of this.chunks) {
      if (this.playerZ < c.data.worldZStart - 4 && this.activeBiome !== c.data.biome) {
        this.activeBiome = c.data.biome;
        if (!this.biomesVisited.has(this.activeBiome)) {
          this.biomesVisited.add(this.activeBiome);
          this.score += 250 * this.combo;
        }
        this.biomeBanner = BIOMES[this.activeBiome].name;
        this.biomeBannerTimer = 2.0;
        audio.playAchievement();
      }

      for (let i = 0; i < c.data.obstacles.length; i++) {
        const obs = c.data.obstacles[i];
        const vis = c.obstacleMeshes[i];
        if (vis.hit) continue;

        let ox = vis.baseX;
        if (obs.moving && obs.moveSpeed && obs.moveAmp) {
          ox += Math.sin(this.elapsed * obs.moveSpeed + (obs.movePhase || 0)) * obs.moveAmp;
          vis.mesh.position.x = ox;
        }

        const oWorldZ = c.data.worldZStart - obs.z;
        const zDist = Math.abs(this.playerZ - oWorldZ);
        if (zDist > obs.length * 0.5 + 1.6) continue;

        const zOverlap = zDist < obs.length * 0.5 + 0.3;
        const xOverlap = pMaxX > ox - obs.width * 0.43 && pMinX < ox + obs.width * 0.43;
        const yOverlap = pMaxY > obs.yOffset && pMinY < obs.yOffset + obs.height;

        if (zOverlap && xOverlap && yOverlap) {
          if (overdriveOn) {
            vis.hit = true;
            vis.mesh.visible = false;
            this.score += 80 * this.combo;
            this.spawnRing(ox, obs.yOffset + 0.9, oWorldZ, 0xf59e0b, 3.4);
            this.spawnBurst(ox, obs.yOffset + 0.9, oWorldZ, 0xf59e0b, 10);
            this.shakeIntensity = 0.16;
            audio.playShieldBreak();
          } else {
            this.handleCrash();
            return;
          }
        } else if (!vis.nearMissed && zDist < 0.72) {
          if (Math.abs(this.playerX - ox) < obs.width * 0.5 + PHYSICS.nearMissMargin && !xOverlap) {
            vis.nearMissed = true;
            this.nearMisses += 1;
            this.combo = Math.min(10, this.combo + 1);
            this.comboTimer = 4.2;
            const pts = 75 * this.combo;
            this.score += pts;
            audio.playNearMiss();
            this.showCallout('Near miss', `+${pts}`, 'amber');
          }
        }
      }

      for (const cr of c.crystalMeshes) {
        if (cr.collected) continue;
        let cx = cr.mesh.position.x;
        let cy = cr.mesh.position.y;
        const cz = c.data.worldZStart + cr.mesh.position.z;
        const dx = this.playerX - cx;
        const dy = this.playerY + 0.95 - cy;
        const dzC = this.playerZ - cz;
        const dSq = dx * dx + dy * dy + dzC * dzC;

        if (magnetOn && dSq < 110) {
          const pull = 1 - Math.exp(-dt * 14);
          cr.mesh.position.x += dx * pull;
          cr.mesh.position.y += dy * pull;
          cr.baseY = cr.mesh.position.y;
          cr.mesh.position.z += dzC * pull;
          cx = cr.mesh.position.x;
          cy = cr.mesh.position.y;
        }

        const collectDist = cr.isCore ? 2.4 : 2.0;
        if (dSq < collectDist * collectDist) {
          cr.collected = true;
          cr.mesh.visible = false;
          if (cr.isCore) {
            this.coresDelivered += 1;
            this.crystals += 15;
            this.combo = Math.min(10, this.combo + 2);
            this.comboTimer = 5.0;
            this.score += 300 * this.combo;
            audio.playCoreDelivery();
            this.spawnRing(cx, cy, cz, 0xf59e0b, 3.6);
            this.spawnBurst(cx, cy, cz, 0xfbbf24, 14);
            this.showCallout('Core', `+${300 * this.combo}`, 'amber');
          } else {
            this.crystals += 1;
            this.comboTimer = Math.max(this.comboTimer, 3.2);
            this.score += 20 * this.combo;
            audio.playCrystal(this.combo);
            this.spawnBurst(cx, cy, cz, 0x18e0cd, 5);
            if (this.tutorialActive && this.tutorialStep === 1) this.tutorialStep = 2;
          }
          if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        }
      }

      for (const pk of c.pickupMeshes) {
        if (pk.collected) continue;
        const cz = c.data.worldZStart + pk.mesh.position.z;
        const dx = this.playerX - pk.mesh.position.x;
        const dy = this.playerY + 0.9 - pk.mesh.position.y;
        const dzP = this.playerZ - cz;
        if (dx * dx + dy * dy + dzP * dzP < 3.6) {
          pk.collected = true;
          pk.mesh.visible = false;
          this.activatePowerUp(pk.powerUp);
        }
      }
    }

    while (this.chunks.length > 0 && this.chunks[0].data.worldZStart - this.chunks[0].data.length > this.playerZ + 18) {
      const old = this.chunks.shift()!;
      this.scene.remove(old.group);
      old.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose?.();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose?.();
        }
      });
    }
    while (this.nextChunkZ > this.playerZ - 190) {
      this.spawnNextChunk(this.tutorialActive);
    }

    // Heroic tighter chase camera (bigger courier silhouette + clear lane view)
    const aspect = this.camera.aspect;
    const baseFov = aspect < 0.85 ? 66 : 52;
    const speedNorm = THREE.MathUtils.clamp((this.speed - PHYSICS.baseSpeed) / 26, 0, 1);
    const targetFov = baseFov + (this.reducedMotion ? 0 : speedNorm * 6 + (overdriveOn ? 3 : 0));
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    const camBack = aspect < 0.85 ? 6.7 : 5.35;
    const camUp = aspect < 0.85 ? 3.30 : 2.70;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.6);
    const shakeAmt = this.reducedMotion ? 0 : this.shakeIntensity;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.playerX * 0.68, 8.5, dt) + (Math.random() - 0.5) * shakeAmt;
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, Math.max(2.1, this.playerY * 0.52 + camUp), 7.5, dt) + (Math.random() - 0.5) * shakeAmt;
    this.camera.position.z = this.playerZ + camBack;
    _tmpVec.set(this.playerX * 0.48, this.playerY * 0.42 + .40, this.playerZ - 16);
    this.camera.lookAt(_tmpVec);

    this.updateParticles(dt);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.066) {
      this.hudAccum = 0;
      this.pushHud(false);
    }

    if (!this.isSoftwareGl && this.quality === 'auto') {
      this.fpsWindow += dt;
      this.fpsFrames += 1;
      if (this.fpsWindow >= 2.0) {
        const fps = this.fpsFrames / this.fpsWindow;
        this.fpsWindow = 0;
        this.fpsFrames = 0;
        if (fps < 34 && this.adaptiveDpr > 1) {
          this.adaptiveDpr = Math.max(1, this.adaptiveDpr - 0.25);
          this.renderer.setPixelRatio(this.adaptiveDpr);
        } else if (fps > 56 && this.adaptiveDpr < Math.min(window.devicePixelRatio || 1, 2)) {
          this.adaptiveDpr = Math.min(Math.min(window.devicePixelRatio || 1, 2), this.adaptiveDpr + 0.25);
          this.renderer.setPixelRatio(this.adaptiveDpr);
        }
      }
    }
  }

  private pushHud(force: boolean) {
    if (!force && this.mode !== 'playing') return;
    const list: HudSnapshot['activePowerUps'] = [];
    this.activePowerUps.forEach((v, id) => list.push({ id, remaining: v.remaining, duration: v.duration }));

    this.callbacks.onHudUpdate({
      score: Math.floor(this.score),
      distance: Math.floor(this.distance),
      crystals: this.crystals,
      coresDelivered: this.coresDelivered,
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboTimer / 4.2)),
      speedKmh: Math.round(this.speed * 3.6),
      biome: this.activeBiome,
      biomeBanner: this.biomeBanner,
      activePowerUps: list,
      abilityCooldown: 1 - this.abilityCooldownLeft / PHYSICS.abilityCooldownSec,
      abilityReady: this.abilityCooldownLeft <= 0,
      hasShield: this.powerUpSet.has('phase_shield'),
      callout: this.callout,
      tutorialStep: this.tutorialActive ? this.tutorialStep : -1,
      canRevive: !this.reviveUsed,
      pausedForAd: this.pausedForAd,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (ts: number) => {
    if (this.disposed) return;
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(() => this.loop(performance.now()));
    else this.frameId = requestAnimationFrame(this.loop);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.clearChunks();
    disposeCharacterRig(this.characterRig);
    this.textures.dispose();
    this.ringGeo.dispose();
    this.ambientGeo.dispose();
    this.ambientMat.dispose();
    this.skyMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
