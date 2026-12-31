import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CHARACTERS, RIG_SKINS } from './data';
import { attachNova, poseNova, type NovaVisual } from './novaCharacter';
import type { AnimState, CharacterId, PowerUpId, RigSkinId } from './types';

export interface CharacterRig {
  root: THREE.Group;
  novaVisual?: NovaVisual;
  bodyPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairTail?: THREE.Object3D;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  pack: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  shieldDome: THREE.Mesh;
  magnetRing: THREE.Mesh;
  overdriveJets: THREE.Group;
  leftBootGlow: THREE.Mesh;
  rightBootGlow: THREE.Mesh;
  scarf?: THREE.Group;
  limbSurfaces: BentLimb[];
  currentState: AnimState;
  phase: number;
  stateTime: number;
}

const std = (
  color: string | number,
  roughness = 0.5,
  metalness = 0.08,
  emissive: string | number = 0x000000,
  emissiveIntensity = 0,
) => new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

// Rounded garment and industrial shells keep the original extents and pivots.
function rounded(w: number, h: number, d: number, r = 0.04) {
  return new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
}
function fittedLimb(length: number, top: number, bottom: number, fullness = 1.06) {
  const profile = [[0, 0], [bottom * .84, 0], [bottom, .07],
    [bottom * 1.13, .22], [top * fullness, .63], [top, .91],
    [top * .83, 1], [0, 1]];
  const g = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r, y * length - length / 2)), 16);
  g.scale(1, 1, .91);
  return g;
}
function seam(points: THREE.Vector3[], radius: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, radius, 5, false), material);
}

/** Continuous fabric surface around an articulated joint. Existing groups still
 * drive movement, but the garment bends as one volume instead of disconnected tubes. */
interface BentLimb {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  joint: THREE.Group;
  upper: number;
  lower: number;
  radii: readonly number[];
}
const LIMB_RADIAL = 14;
function makeBentLimb(parent: THREE.Group, joint: THREE.Group, upper: number, lower: number,
  radii: readonly number[], mat: THREE.Material): BentLimb {
  const count = radii.length;
  const indices: number[] = [];
  const pos = new Float32Array(count * LIMB_RADIAL * 3);
  for (let r=0;r<count-1;r++) for(let i=0;i<LIMB_RADIAL;i++) {
    const a=r*LIMB_RADIAL+i,b=r*LIMB_RADIAL+(i+1)%LIMB_RADIAL,c=a+LIMB_RADIAL,d=b+LIMB_RADIAL;
    indices.push(a,b,c,b,d,c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geo,mat);mesh.castShadow=true;mesh.frustumCulled=false;
  parent.add(mesh);
  const limb={mesh,joint,upper,lower,radii}; updateBentLimb(limb);return limb;
}
function updateBentLimb(limb: BentLimb) {
  const {mesh,joint,upper,lower,radii}=limb;
  const bend=joint.rotation.x;
  const pos=mesh.geometry.attributes.position;
  for(let r=0;r<radii.length;r++){
    const at=r/(radii.length-1)*(upper+lower);
    const before=Math.min(at,upper), after=Math.max(0,at-upper);
    const turn=THREE.MathUtils.smoothstep(at,upper-.09,upper+.09)*bend;
    const cy=-before-after*Math.cos(bend), cz=-after*Math.sin(bend);
    const radius=radii[r];
    for(let i=0;i<LIMB_RADIAL;i++){
      const a=2*Math.PI*i/LIMB_RADIAL, z=Math.sin(a)*radius*.90;
      pos.setXYZ(r*LIMB_RADIAL+i,Math.cos(a)*radius,cy-z*Math.sin(turn),cz+z*Math.cos(turn));
    }
  }
  pos.needsUpdate=true; mesh.geometry.computeVertexNormals();
}

const SKIN_TONES: Record<CharacterId, string> = {
  nova: '#f0bfa0',
  atlas: '#b57b56',
  iris: '#d99e7d',
  zephyr: '#f5ccb0',
};

const HAIR_COLORS: Record<CharacterId, string> = {
  nova: '#23314c',
  atlas: '#1f1916',
  iris: '#4c2620',
  zephyr: '#e7edf5',
};

/**
 * Builds an expressive, stylized, human-proportioned 3D rooftop courier
 * with recognizable facial features (eyes, iris highlights, brows, nose,
 * smile), sculpted hair, fitted athletic outfit, courier backpack rig,
 * articulated sneaker boots seated strictly at y = 0, and deployable Aero Wings.
 */
export function buildCharacterRig(charId: CharacterId, rigSkinId: RigSkinId = 'standard'): CharacterRig {
  const def = CHARACTERS[charId];
  const skin = RIG_SKINS.find((s) => s.id === rigSkinId) ?? RIG_SKINS[0];

  const jacketColor = rigSkinId === 'standard' ? def.palette.primary : skin.primaryColor;
  const accentColor = rigSkinId === 'standard' ? def.palette.accent : skin.accentColor;

  const jacketMat = std(jacketColor, 0.78, 0.015);
  const secondaryMat = std(def.palette.secondary, 0.65, 0.06);
  const pantsMat = std(def.palette.suit, 0.72, 0.04);
  const skinMat = std(SKIN_TONES[charId], 0.62, 0.02);
  const hairMat = std(HAIR_COLORS[charId], 0.58, 0.08);
  const accentMat = std(accentColor, 0.3, 0.28, accentColor, 0.35);
  const soleMat = std('#f8fafc', 0.5, 0.05);
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: def.palette.visor,
    roughness: 0.1,
    metalness: 0.55,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.85,
  });
  const bootGlowMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0 });

  const isHeavy = charId === 'atlas';
  const isSlim = charId === 'iris';
  const isAerial = charId === 'zephyr';
  const scaleMult = isHeavy ? 1.09 : isSlim ? 0.96 : 1.0;

  const root = new THREE.Group();
  const limbSurfaces: BentLimb[] = [];
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(scaleMult);
  root.add(bodyPivot);

  // Hips height exactly matches thigh (0.40) + shin (0.39) + boot sole (0.11) = 0.90m
  const hipBaseY = 0.9;
  const hips = new THREE.Group();
  hips.position.y = hipBaseY;
  bodyPivot.add(hips);

  // Sculpted pelvis using smooth rounded capsule-like form
  const pelvis = new THREE.Mesh(
    new THREE.SphereGeometry(isHeavy ? 0.22 : 0.185, 14, 10),
    pantsMat,
  );
  pelvis.scale.set(isHeavy ? 1.15 : 1.05, 0.68, 0.82);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Utility courier belt + pouch
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(isHeavy ? 0.225 : 0.19, isHeavy ? 0.235 : 0.2, 0.075, 16),
    secondaryMat,
  );
  belt.scale.set(1.06, 1, 0.82);
  belt.position.y = 0.06;
  belt.castShadow = true;
  hips.add(belt);

  const pouch = new THREE.Mesh(rounded(0.11, 0.11, 0.08, 0.025), accentMat);
  pouch.position.set(isHeavy ? 0.21 : 0.18, 0.02, 0.06);
  hips.add(pouch);

  // Sculpted Torso (Athletic Tapered Silhouette via LatheGeometry)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const profile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(isHeavy ? 0.18 : 0.14, 0.04),
    new THREE.Vector2(isHeavy ? 0.2 : 0.155, 0.22),
    new THREE.Vector2(isHeavy ? 0.265 : isSlim ? 0.195 : 0.22, 0.42),
    new THREE.Vector2(isHeavy ? 0.22 : 0.17, 0.54),
    new THREE.Vector2(0.09, 0.57),
    new THREE.Vector2(0.01, 0.58),
  ];
  const torsoGeo = new THREE.LatheGeometry(profile, 28);
  const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
  torsoMesh.scale.set(1.06, 1, 0.72);
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  // Jacket zipper / inner vest panel facing forward (-Z)
  const vestPanel = new THREE.Mesh(rounded(isHeavy ? 0.22 : 0.17, 0.36, 0.06, 0.025), secondaryMat);
  vestPanel.position.set(0, 0.34, -0.14);
  torso.add(vestPanel);
  const zipMat = std('#d0dce0', .55, .24);
  torso.add(seam([new THREE.Vector3(0,.12,-.119), new THREE.Vector3(0,.31,-.181), new THREE.Vector3(0,.52,-.163)], .009, zipMat));
  for (const x of [-1,1]) {
    torso.add(seam([new THREE.Vector3(x*.095,.15,-.10),new THREE.Vector3(x*.13,.19,-.105),new THREE.Vector3(x*.14,.25,-.105)], .007, secondaryMat));
  }

  // Popped collar framing neck
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.036, 8, 18),
    secondaryMat,
  );
  collar.rotation.x = Math.PI * 0.48;
  collar.position.set(0, 0.55, 0.01);
  torso.add(collar);

  // Glowing chest courier emblem
  const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentMat);
  badge.position.set(0, 0.4, -0.175);
  torso.add(badge);

  // Character-unique silhouette trim on torso
  if (isHeavy) {
    const chestPlate = new THREE.Mesh(rounded(0.46, 0.22, 0.12, 0.055), secondaryMat);
    chestPlate.position.set(0, 0.41, -0.13);
    chestPlate.castShadow = true;
    torso.add(chestPlate);
    for (const sx of [-1, 1]) {
      const rigPad = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), secondaryMat);
      rigPad.scale.set(1.05, 0.78, 1.1);
      rigPad.position.set(sx * 0.29, 0.48, 0);
      rigPad.castShadow = true;
      torso.add(rigPad);
    }
  } else if (isSlim) {
    // Explorer satchel strap crossing torso
    const strap = new THREE.Mesh(rounded(0.055, 0.5, 0.26, 0.018), accentMat);
    strap.position.set(0, 0.32, 0);
    strap.rotation.z = 0.55;
    torso.add(strap);
  }

  // Flowing multi-segment scarf / courier ribbon (Nova & Iris)
  let scarf: THREE.Group | undefined;
  if (charId === 'nova' || charId === 'iris') {
    scarf = new THREE.Group();
    scarf.position.set(0, 0.54, 0.1);
    const seg1 = new THREE.Mesh(rounded(0.14, 0.035, 0.34, 0.017), accentMat);
    seg1.position.set(0, 0, 0.17);
    const seg2 = new THREE.Mesh(rounded(0.11, 0.025, 0.36, 0.012), accentMat);
    seg2.position.set(0, -0.02, 0.48);
    seg2.rotation.x = 0.16;
    scarf.add(seg1, seg2);
    torso.add(scarf);
  }

  // ==================== EXPRESSIVE HEAD & FACE ====================
  const head = new THREE.Group();
  head.position.set(0, 0.6, 0);
  torso.add(head);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  head.add(neck);

  // Rounded stylized head facing FORWARD (-Z)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.175, 32, 24), skinMat);
  const facePositions = skull.geometry.attributes.position;
  for (let i = 0; i < facePositions.count; i++) {
    const y = facePositions.getY(i) / .175;
    const jaw = 1 - .20 * Math.max(0, -y) + .055 * Math.exp(-((y + .13) ** 2) * 18);
    facePositions.setX(i, facePositions.getX(i) * jaw);
  }
  skull.geometry.computeVertexNormals();
  skull.scale.set(1.02, 1.08, 0.99);
  skull.position.y = 0.21;
  skull.castShadow = true;
  head.add(skull);

  // Subtle nose bridge
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), skinMat);
  nose.scale.set(0.9, 1.1, 1.25);
  nose.position.set(0, 0.19, -0.168);
  head.add(nose);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    ear.scale.set(0.55, 1.0, 0.75);
    ear.position.set(sx * 0.162, 0.21, -0.01);
    head.add(ear);
  }

  // Expressive Eyes (sclera + dark iris + bright specular glint!)
  const scleraMat = std('#ffffff', 0.2, 0);
  const irisColor = charId === 'nova' ? '#0e7490' : charId === 'iris' ? '#15803d' : charId === 'zephyr' ? '#1d4ed8' : '#3b2416';
  const irisMat = std(irisColor, 0.2, 0.05);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = std(HAIR_COLORS[charId], 0.7, 0);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), scleraMat);
    eye.scale.set(1.0, 1.18, 0.45);
    eye.position.set(sx * 0.064, 0.228, -0.148);
    head.add(eye);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), irisMat);
    iris.scale.set(1.0, 1.15, 0.4);
    iris.position.set(sx * 0.064, 0.228, -0.162);
    head.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), glintMat);
    glint.position.set(sx * 0.064 - 0.008, 0.24, -0.17);
    head.add(glint);

    const brow = new THREE.Mesh(rounded(0.058, 0.014, 0.02, 0.007), browMat);
    brow.position.set(sx * 0.066, 0.278, -0.148);
    brow.rotation.z = charId === 'atlas' ? -sx * 0.14 : sx * 0.08;
    head.add(brow);
  }

  // Friendly athletic grin
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.036, 0.007, 6, 12, Math.PI * 0.85),
    std('#9c4738', 0.5, 0),
  );
  smile.position.set(0, 0.148, -0.155);
  smile.rotation.set(Math.PI, 0, Math.PI * 0.075);
  head.add(smile);

  // Subtle cheek warmth
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xe8796b, transparent: true, opacity: 0.28 });
  for (const sx of [-1, 1]) {
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.026, 8), blushMat);
    blush.position.set(sx * 0.095, 0.175, -0.142);
    blush.rotation.y = Math.PI + sx * 0.35;
    head.add(blush);
  }

  // Stylized sculpted HAIR + Goggles / Headgear unique per character!
  let hairTail: THREE.Object3D | undefined;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.186, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.215, 0.018);
  hairCap.rotation.x = 0.22;
  hairCap.castShadow = true;
  head.add(hairCap);

  if (charId === 'nova') {
    // Swept athletic bangs + energetic bouncy ponytail + pilot goggles resting on forehead!
    const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), hairMat);
    bangs.scale.set(1.8, 0.65, 0.72);
    bangs.position.set(0.02, 0.315, -0.12);
    bangs.rotation.z = -0.18;
    head.add(bangs);

    const tail = new THREE.Group();
    tail.position.set(0, 0.28, 0.17);
    const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.28, 10), hairMat);
    t1.rotation.x = Math.PI * 0.68;
    t1.position.set(0, -0.05, 0.12);
    tail.add(t1);
    head.add(tail);
    hairTail = tail;

    // Signature forehead flight goggles
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 14), visorMat);
      lens.rotation.x = Math.PI * 0.5;
      lens.position.set(sx * 0.068, 0.335, -0.145);
      head.add(lens);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.01, 6, 14), secondaryMat);
      rim.position.set(sx * 0.068, 0.335, -0.16);
      head.add(rim);
    }
  } else if (charId === 'atlas') {
    // Bold fade haircut + rugged headset mic + sturdy brow visor band
    const topHair = new THREE.Mesh(rounded(0.28, 0.08, 0.26, 0.039), hairMat);
    topHair.position.set(0, 0.37, 0.0);
    head.add(topHair);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 8, 22), secondaryMat);
    band.rotation.x = Math.PI * 0.5;
    band.position.y = 0.28;
    head.add(band);
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), accentMat);
      cup.rotation.z = Math.PI * 0.5;
      cup.position.set(sx * 0.182, 0.22, 0);
      head.add(cup);
    }
  } else if (charId === 'iris') {
    // Wavy explorer bob + twin side buns + round brass explorer goggles
    for (const sx of [-1, 1]) {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 10), hairMat);
      bun.position.set(sx * 0.16, 0.33, 0.11);
      head.add(bun);
      const lock = new THREE.Mesh(fittedLimb(0.22, 0.032, 0.02, 1.1), hairMat);
      lock.position.set(sx * 0.155, 0.16, -0.05);
      lock.rotation.z = sx * 0.15;
      head.add(lock);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.016, 8, 20), accentMat);
    band.rotation.x = Math.PI * 0.44;
    band.position.y = 0.295;
    head.add(band);
  } else {
    // Zephyr: swept silver aerodynamic wind-hair + sleek translucent visor shield
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 8), hairMat);
      spike.position.set((i - 1) * 0.08, 0.37, 0.08);
      spike.rotation.x = 0.72;
      head.add(spike);
    }
    const visorBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.182, 0.18, 0.082, 16, 1, true, Math.PI * 0.65, Math.PI * 0.7),
      visorMat,
    );
    visorBand.position.set(0, 0.232, 0);
    head.add(visorBand);
  }

  // ==================== COURIER PACK & ANIMATED AERO WINGS ====================
  const pack = new THREE.Group();
  pack.position.set(0, 0.36, isHeavy ? 0.2 : 0.165);
  torso.add(pack);

  const packShell = new THREE.Mesh(
    rounded(isHeavy ? 0.36 : 0.26, isHeavy ? 0.36 : 0.3, isHeavy ? 0.17 : 0.12, 0.055),
    secondaryMat,
  );
  packShell.castShadow = true;
  pack.add(packShell);
  const packFront = new THREE.Mesh(rounded(isHeavy ? .29 : .21, .18, .065, .025), jacketMat);
  packFront.position.set(0,-.045, isHeavy ? .087 : .068);
  pack.add(packFront);
  for (const x of [-1, 1]) {
    const strap = new THREE.Mesh(rounded(.032,.25,.025,.012), secondaryMat);
    strap.position.set(x*.083,.01,.088);
    pack.add(strap);
  }

  const coreSlot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12), accentMat);
  coreSlot.position.set(0, 0, isHeavy ? 0.095 : 0.068);
  pack.add(coreSlot);

  // Articulated feathered-panel Aero Wings (fold neatly when stowed, sweep wide during Glide / Aero Wings!)
  const makeAeroWing = (side: -1 | 1) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(side * 0.12, 0.1, 0.07);
    const wingMat = new THREE.MeshStandardMaterial({
      color: isAerial ? '#f59e0b' : '#38bdf8',
      emissive: isAerial ? '#f59e0b' : '#0ea5e9',
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const sparMat = std('#e2e8f0', 0.28, 0.72);
    // 3 layered sleek airfoil feathers per wing
    for (let i = 0; i < 3; i++) {
      const featherLen = 1.05 - i * 0.2;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.quadraticCurveTo(side * featherLen * 0.6, 0.08, side * featherLen, -0.14 - i * 0.06);
      shape.lineTo(side * featherLen * 0.68, -0.26 - i * 0.06);
      shape.lineTo(0, -0.14 - i * 0.04);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1 });
      const fMesh = new THREE.Mesh(geo, i === 0 ? sparMat : wingMat);
      fMesh.rotation.x = Math.PI * 0.42;
      fMesh.rotation.z = side * (i * -0.14);
      fMesh.position.y = -i * 0.05;
      wGroup.add(fMesh);
    }
    wGroup.scale.set(isAerial ? 0.36 : 0.08, isAerial ? 0.36 : 0.08, 1);
    return wGroup;
  };
  const leftWing = makeAeroWing(-1);
  const rightWing = makeAeroWing(1);
  pack.add(leftWing, rightWing);

  // Overdrive twin jet plumes
  const overdriveJets = new THREE.Group();
  overdriveJets.position.set(0, -0.16, 0.075);
  const jetGeo = new THREE.ConeGeometry(0.065, 0.56, 10);
  jetGeo.rotateX(Math.PI);
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 });
  const lJet = new THREE.Mesh(jetGeo, jetMat);
  lJet.position.x = -0.09;
  const rJet = lJet.clone();
  rJet.position.x = 0.09;
  overdriveJets.add(lJet, rJet);
  overdriveJets.visible = false;
  pack.add(overdriveJets);

  // ==================== ARTICULATED ARMS & HANDS ====================
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (isHeavy ? 0.285 : isSlim ? 0.22 : 0.24), 0.46, 0);

    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(isHeavy ? 0.082 : 0.064, 10, 8), jacketMat);
    arm.add(shoulderJoint);

    const forearm = new THREE.Group();
    forearm.position.y = -0.27;
    arm.add(forearm);

    const shoulder = isHeavy ? .078 : .066;
    limbSurfaces.push(makeBentLimb(arm,forearm,.27,.24,
      [shoulder,shoulder*.97,shoulder*.92,.057,.053,.052,.052,.048,.045,.041],jacketMat));

    // Fingerless courier glove + wrist guard
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.075, 10), secondaryMat);
    guard.position.y = -0.21;
    forearm.add(guard);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), secondaryMat);
    hand.scale.set(.79,1.18,.84);
    hand.position.y = -0.265;
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), skinMat);
    thumb.scale.set(.8,1.5,.88);
    thumb.position.set(-side*.032,-.255,-.023);
    forearm.add(thumb);
    forearm.add(hand);

    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeArm(-1);
  const { arm: rightArm, forearm: rightForearm } = makeArm(1);
  torso.add(leftArm, rightArm);

  // ==================== ARTICULATED LEGS & DETAILED SNEAKER BOOTS ====================
  const makeLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * (isHeavy ? 0.125 : 0.105), -0.02, 0);

    const shin = new THREE.Group();
    shin.position.y = -0.38;
    leg.add(shin);

    const upperRadius=isHeavy ? .103 : .093;
    limbSurfaces.push(makeBentLimb(leg,shin,.38,.36,
      [upperRadius,upperRadius*.97,upperRadius*.92,.076,.069,.065,.066,.068,.064,.052,.046],pantsMat));

    // High-top athletic runner shoe (bottom sole rests strictly at -0.50 from knee = -0.90 from hip = y: 0!)
    const upperShoe = new THREE.Mesh(rounded(0.132, 0.108, 0.25, 0.048), jacketMat);
    upperShoe.position.set(0, -0.415, -0.045);
    upperShoe.castShadow = true;
    shin.add(upperShoe);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), secondaryMat);
    toeCap.scale.set(0.95, 0.65, 1.1);
    toeCap.position.set(0, -0.43, -0.155);
    shin.add(toeCap);

    const sole = new THREE.Mesh(rounded(0.138, 0.036, 0.285, 0.017), soleMat);
    sole.position.set(0, -0.482, -0.055);
    shin.add(sole);
    const tread = new THREE.Mesh(rounded(.128,.014,.265,.006), secondaryMat);
    tread.position.set(0,-.493,-.055);
    shin.add(tread);
    for (let i=0;i<3;i++) {
      const lace = new THREE.Mesh(rounded(.085,.012,.015,.006), soleMat);
      lace.position.set(0,-.366,-.09-i*.026);
      shin.add(lace);
    }

    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 16), bootGlowMat);
    glowRing.rotation.x = Math.PI * 0.5;
    glowRing.position.set(0, -0.35, 0);
    shin.add(glowRing);

    return { leg, shin, glowRing };
  };
  const { leg: leftLeg, shin: leftShin, glowRing: leftBootGlow } = makeLeg(-1);
  const { leg: rightLeg, shin: rightShin, glowRing: rightBootGlow } = makeLeg(1);
  hips.add(leftLeg, rightLeg);

  // Phase Shield translucent faceted dome
  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.16, 1),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.48,
      transparent: true,
      opacity: 0.22,
      wireframe: false,
      roughness: 0.1,
      depthWrite: false,
    }),
  );
  shieldDome.position.y = 0.96;
  shieldDome.visible = false;
  root.add(shieldDome);

  // Crystal Pulse magnetic orbit halo
  const magnetRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.028, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x0fb9a8, transparent: true, opacity: 0.78 }),
  );
  magnetRing.rotation.x = Math.PI * 0.5;
  magnetRing.position.y = 0.92;
  magnetRing.visible = false;
  root.add(magnetRing);

  const result: CharacterRig = {
    root,
    bodyPivot,
    hips,
    torso,
    head,
    hairTail,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftShin,
    rightShin,
    pack,
    leftWing,
    rightWing,
    shieldDome,
    magnetRing,
    overdriveJets,
    leftBootGlow,
    rightBootGlow,
    scarf,
    limbSurfaces,
    currentState: 'idle',
    phase: 0,
    stateTime: 0,
  };
  if (charId === 'nova') result.novaVisual = attachNova(result, rigSkinId);
  return result;
}

export function disposeCharacterRig(rig: CharacterRig) {
  if(rig.novaVisual){ rig.novaVisual.mixer.stopAllAction(); rig.novaVisual.mixer.uncacheRoot(rig.novaVisual.model); }
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const skeletons = new Set<THREE.Skeleton>();
  rig.root.traverse(o => {
    if (o instanceof THREE.Mesh) {
      geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
      if (o instanceof THREE.SkinnedMesh) skeletons.add(o.skeleton);
    }
  });
  geometries.forEach(g => g.dispose());
  materials.forEach(m => m.dispose());
  skeletons.forEach(s => s.dispose());
  rig.root.removeFromParent();
}

export function updateCharacterAnimation(
  rig: CharacterRig,
  state: AnimState,
  dt: number,
  speedRatio: number,
  activePowerUps: Set<PowerUpId>,
  elapsed: number,
) {
  if (rig.currentState !== state) {
    rig.currentState = state;
    rig.stateTime = 0;
  } else {
    rig.stateTime += dt;
  }

  const damp = (cur: number, target: number, rate = 15) => THREE.MathUtils.damp(cur, target, rate, dt);

  const cycleRate = state === 'sprint' ? 14.5 + speedRatio * 4.5 : 11.4 + speedRatio * 3.8;
  rig.phase += dt * cycleRate;
  const p = rig.phase;

  let hipY = 0.9;
  let bodyRotX = 0;
  let bodyRotZ = 0;
  let torsoRotX = 0;
  let torsoRotY = 0;
  let headRotX = 0;
  let headRotY = 0;
  let lLegX = 0;
  let rLegX = 0;
  let lShinX = 0;
  let rShinX = 0;
  let lArmX = 0;
  let rArmX = 0;
  let lArmZ = 0.1;
  let rArmZ = -0.1;
  let lForeX = -0.25;
  let rForeX = -0.25;
  let wingTarget = activePowerUps.has('aero_wings') ? 1.08 : 0.1;

  switch (state) {
    case 'idle': {
      const b = Math.sin(elapsed * 2.2);
      hipY = 0.9 + b * 0.015;
      torsoRotX = 0.02 + b * 0.02;
      torsoRotY = Math.sin(elapsed * 0.85) * 0.08;
      headRotY = Math.sin(elapsed * 0.7) * 0.12;
      headRotX = b * 0.02;
      lArmX = 0.06 + b * 0.03;
      rArmX = -0.06 - b * 0.03;
      lArmZ = 0.14;
      rArmZ = -0.14;
      lForeX = -0.35;
      rForeX = -0.35;
      break;
    }
    case 'run':
    case 'sprint': {
      const amp = state === 'sprint' ? 0.96 : 0.78;
      const bounce = (1 - Math.cos(p * 2)) * (state === 'sprint' ? 0.033 : 0.025);
      hipY = 0.86 + bounce;
      bodyRotX = state === 'sprint' ? -0.24 : -0.14;
      torsoRotY = Math.sin(p) * 0.16;
      headRotX = state === 'sprint' ? 0.18 : 0.1;
      lLegX = Math.sin(p) * amp;
      rLegX = -Math.sin(p) * amp;
      lShinX = 0.10 + Math.max(0, -Math.cos(p + .3)) * 1.05;
      rShinX = 0.10 + Math.max(0, Math.cos(p + .3)) * 1.05;
      lArmX = -Math.sin(p) * (amp * 0.9);
      rArmX = Math.sin(p) * (amp * 0.9);
      lArmZ = 0.16;
      rArmZ = -0.16;
      lForeX = -0.85 - Math.max(0, Math.sin(p)) * 0.42;
      rForeX = -0.85 - Math.max(0, -Math.sin(p)) * 0.42;
      break;
    }
    case 'jump': {
      // Dynamic athletic tuck jump
      hipY = 0.98;
      bodyRotX = -0.16;
      lLegX = 0.72;
      rLegX = -0.45;
      lShinX = 0.95;
      rShinX = 0.4;
      lArmX = -1.1;
      rArmX = -0.58;
      lForeX = -0.55;
      rForeX = -0.48;
      break;
    }
    case 'fall': {
      hipY = 0.94;
      bodyRotX = 0.06;
      lLegX = 0.25;
      rLegX = -0.22;
      lShinX = 0.45;
      rShinX = 0.35;
      lArmX = -1.3;
      rArmX = -1.15;
      lArmZ = 0.45;
      rArmZ = -0.45;
      break;
    }
    case 'land': {
      // Crisp knee compression on landing impact
      hipY = 0.68;
      bodyRotX = -0.26;
      lLegX = 0.58;
      rLegX = 0.48;
      lShinX = 1.05;
      rShinX = 0.92;
      lArmX = -0.48;
      rArmX = -0.48;
      lArmZ = 0.28;
      rArmZ = -0.28;
      break;
    }
    case 'slide': {
      hipY = 0.34;
      bodyRotX = 1.02;
      headRotX = -0.72;
      lLegX = -0.18;
      rLegX = -0.45;
      lShinX = 0.14;
      rShinX = 1.15;
      lArmX = 0.38;
      rArmX = -0.68;
      lArmZ = 0.3;
      rArmZ = -0.3;
      break;
    }
    case 'wallrun_left':
    case 'wallrun_right': {
      const side = state === 'wallrun_left' ? 1 : -1;
      hipY = 0.9;
      bodyRotX = -0.18;
      bodyRotZ = side * 0.5;
      lLegX = Math.sin(p * 1.12) * 0.85;
      rLegX = -Math.sin(p * 1.12) * 0.85;
      lShinX = Math.max(0, -Math.cos(p * 1.12)) * 0.88;
      rShinX = Math.max(0, Math.cos(p * 1.12)) * 0.88;
      lArmX = -Math.sin(p * 1.12) * 0.65;
      rArmX = Math.sin(p * 1.12) * 0.65;
      break;
    }
    case 'glide': {
      hipY = 0.95;
      bodyRotX = -0.88;
      headRotX = 0.72;
      lLegX = -0.18 + Math.sin(elapsed * 5) * 0.05;
      rLegX = -0.24 - Math.sin(elapsed * 5) * 0.05;
      lShinX = 0.28;
      rShinX = 0.34;
      lArmX = -0.2;
      rArmX = -0.2;
      lArmZ = 0.92;
      rArmZ = -0.92;
      wingTarget = 1.24;
      break;
    }
    case 'damage': {
      const stagger = Math.sin(rig.stateTime * 16) * Math.exp(-rig.stateTime * 2.2);
      hipY = 0.76;
      bodyRotX = 0.32 + stagger * 0.14;
      bodyRotZ = stagger * 0.22;
      headRotX = -0.2;
      lArmX = 0.55;
      rArmX = -0.9;
      lArmZ = 0.5;
      rArmZ = -0.5;
      lLegX = 0.48;
      rLegX = -0.3;
      break;
    }
    case 'victory': {
      const hop = Math.abs(Math.sin(elapsed * 5.2));
      hipY = 0.9 + hop * 0.14;
      torsoRotY = Math.sin(elapsed * 2.4) * 0.2;
      lArmX = -2.45 + Math.sin(elapsed * 5.2) * 0.2;
      rArmX = -2.45 - Math.sin(elapsed * 5.2) * 0.2;
      lArmZ = 0.25;
      rArmZ = -0.25;
      break;
    }
  }

  rig.hips.position.y = damp(rig.hips.position.y, hipY, 16);
  // Keep stride under the body; lean through the waist rather than tipping the whole rig at its feet.
  const groundedStride = state === 'run' || state === 'sprint';
  rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, groundedStride ? bodyRotX * .28 : bodyRotX, 14);
  if (groundedStride) torsoRotX += bodyRotX * .72;
  rig.hips.rotation.y = damp(rig.hips.rotation.y, groundedStride ? -Math.sin(p) * .085 : 0, 14);
  rig.pack.rotation.x = damp(rig.pack.rotation.x, groundedStride ? Math.sin(p*2-.6)*.065 : 0, 12);
  rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, bodyRotZ, 12);
  rig.torso.rotation.x = damp(rig.torso.rotation.x, torsoRotX, 12);
  rig.torso.rotation.y = damp(rig.torso.rotation.y, torsoRotY, 14);
  rig.head.rotation.x = damp(rig.head.rotation.x, headRotX, 12);
  rig.head.rotation.y = damp(rig.head.rotation.y, headRotY, 10);

  rig.leftLeg.rotation.x = damp(rig.leftLeg.rotation.x, lLegX, 18);
  rig.rightLeg.rotation.x = damp(rig.rightLeg.rotation.x, rLegX, 18);
  rig.leftShin.rotation.x = damp(rig.leftShin.rotation.x, lShinX, 18);
  rig.rightShin.rotation.x = damp(rig.rightShin.rotation.x, rShinX, 18);
  rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, lArmX, 18);
  rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, rArmX, 18);
  rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, lArmZ, 14);
  rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, rArmZ, 14);
  rig.leftForearm.rotation.x = damp(rig.leftForearm.rotation.x, lForeX, 16);
  rig.rightForearm.rotation.x = damp(rig.rightForearm.rotation.x, rForeX, 16);
  for (const limb of rig.limbSurfaces) updateBentLimb(limb);

  if (rig.novaVisual) poseNova(rig.novaVisual, rig, state, dt, speedRatio);

  rig.leftWing.visible = rig.rightWing.visible = wingTarget > 0.2 || rig.leftWing.scale.x > 0.23;
  rig.leftWing.scale.x = damp(rig.leftWing.scale.x, wingTarget, 9);
  rig.leftWing.scale.y = damp(rig.leftWing.scale.y, wingTarget, 9);
  rig.rightWing.scale.x = damp(rig.rightWing.scale.x, wingTarget, 9);
  rig.rightWing.scale.y = damp(rig.rightWing.scale.y, wingTarget, 9);

  if (rig.hairTail) {
    rig.hairTail.rotation.x = Math.sin(p) * 0.22 + (state === 'sprint' ? 0.35 : 0.1);
  }
  if (rig.scarf) {
    rig.scarf.rotation.x = Math.sin(elapsed * 12) * 0.18 + (state === 'sprint' ? 0.25 : 0.05);
    rig.scarf.rotation.y = Math.cos(elapsed * 8) * 0.14;
  }

  rig.shieldDome.visible = activePowerUps.has('phase_shield');
  if (rig.shieldDome.visible) {
    rig.shieldDome.rotation.y += dt * 0.9;
  }
  rig.magnetRing.visible = activePowerUps.has('crystal_pulse');
  if (rig.magnetRing.visible) {
    const pulse = 1 + Math.sin(elapsed * 10) * 0.12;
    rig.magnetRing.scale.set(pulse, pulse, 1);
    rig.magnetRing.rotation.z += dt * 4;
  }
  rig.overdriveJets.visible = activePowerUps.has('overdrive');
  if (rig.overdriveJets.visible) {
    rig.overdriveJets.scale.set(1, 0.85 + Math.sin(elapsed * 42) * 0.28, 1);
  }
  (rig.leftBootGlow.material as THREE.MeshBasicMaterial).opacity = activePowerUps.has('flux_boots') ? 0.92 : 0;
}

/* ==================== STYLIZED VEGETATION (ZERO BARE CONES!) ==================== */
export function buildStylizedTree(variant: 'garden' | 'cypress' | 'pine' | 'desert'): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = std(variant === 'pine' ? '#4a372b' : '#6c4b37', 0.88, 0.02);

  if (variant === 'garden' || variant === 'cypress') {
    // Organic curved multi-branch trunk with lush clustered rounded canopy & blossoms
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 2.2, 8), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    g.add(trunk);

    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 1.2, 7), trunkMat);
    b1.position.set(0.42, 2.15, 0.1);
    b1.rotation.z = -0.6;
    g.add(b1);

    const leafDark = std('#2d7a4f', 0.78, 0.02);
    const leafMid = std('#419a61', 0.76, 0.02);
    const leafBright = std('#63b86d', 0.74, 0.02);
    const blossom = std('#f9a8d4', 0.65, 0.02);

    const puffs: [number, number, number, number, THREE.Material][] = [
      [0, 3.0, 0, 1.35, leafDark],
      [0.85, 2.75, 0.25, 0.98, leafMid],
      [-0.78, 2.85, -0.22, 1.02, leafMid],
      [0.18, 3.72, -0.15, 0.95, leafBright],
      [-0.25, 3.45, 0.55, 0.82, leafBright],
      [0.55, 3.4, -0.5, 0.52, blossom],
      [-0.65, 3.15, 0.48, 0.42, blossom],
    ];
    for (const [x, y, z, r, m] of puffs) {
      const leafGeo = new THREE.SphereGeometry(r, 12, 9);
      const lp = leafGeo.attributes.position;
      for(let i=0;i<lp.count;i++){
        const xx=lp.getX(i)/r, yy=lp.getY(i)/r, zz=lp.getZ(i)/r;
        const bump = 1 + .065*Math.sin(xx*9+yy*7)*Math.cos(zz*8-yy*5);
        lp.setXYZ(i,lp.getX(i)*bump,lp.getY(i)*bump,lp.getZ(i)*bump);
      }
      leafGeo.computeVertexNormals();
      const p = new THREE.Mesh(leafGeo, m);
      p.position.set(x, y, z);
      p.scale.set(1.05, 0.78, 1.0);
      if (variant === 'cypress') { p.position.x *= .5; p.position.z *= .5; p.position.y *= 1.15; p.scale.set(.65,1.12,.65); }
      p.castShadow = true;
      g.add(p);
    }
  } else if (variant === 'pine') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.6, 8), trunkMat);
    trunk.position.y = 0.8;
    g.add(trunk);
    const pineMat = std('#285161', 0.76, 0.04);
    const snowMat = std('#eef5fc', 0.6, 0.04);
    for (let i = 0; i < 4; i++) {
      const y = 1.6 + i * 0.95;
      const rad = 1.45 - i * 0.28;
      const bough = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), pineMat);
      bough.scale.set(1.15, 0.46, 1.15);
      bough.position.y = y;
      bough.castShadow = true;
      g.add(bough);
      const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 0.85, 1), snowMat);
      cap.scale.set(1.05, 0.28, 1.05);
      cap.position.y = y + 0.24;
      g.add(cap);
    }
  } else {
    // Stylized sandstone boulders + sage scrub
    const rock1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), std('#c06e45', 0.9, 0.03));
    rock1.scale.set(1.3, 0.7, 1.1);
    rock1.position.y = 0.5;
    g.add(rock1);
    const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), std('#d58c5c', 0.88, 0.03));
    rock2.position.set(0.75, 0.36, 0.3);
    g.add(rock2);
    const scrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), std('#6d8c4d', 0.82, 0.02));
    scrub.scale.set(1.2, 0.7, 1.0);
    scrub.position.set(-0.5, 0.55, 0.4);
    g.add(scrub);
  }
  return g;
}

/* ==================== DESIGNED MECHANICAL HAZARDS ==================== */
export function buildLowBarrier(accentHex: string, chevronTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const baseMat = std('#243044', 0.4, 0.65);
  const pistonMat = std('#cbd5e1', 0.24, 0.85);
  const plateMat = new THREE.MeshStandardMaterial({ map: chevronTex, roughness: 0.34, metalness: 0.24 });
  const glowMat = std(accentHex, 0.2, 0.2, accentHex, 0.65);

  for (const sx of [-1.06, 1.06]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.14, 10), baseMat);
    base.position.set(sx, 0.07, 0);
    base.castShadow = true;
    g.add(base);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.88, 10), pistonMat);
    piston.position.set(sx, 0.5, 0);
    piston.castShadow = true;
    g.add(piston);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 10), glowMat);
    cap.position.set(sx, 0.96, 0);
    g.add(cap);
  }
  const blade = new THREE.Mesh(rounded(2.14, 0.44, 0.18, 0.065), plateMat);
  blade.position.set(0, 0.66, 0);
  blade.castShadow = true;
  g.add(blade);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.26), glowMat);
  bar.position.set(0, 0.9, 0);
  g.add(bar);
  return g;
}

export function buildHighBarrier(accentHex: string, holoTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const steelMat = std('#283548', 0.36, 0.68);
  const panelMat = new THREE.MeshStandardMaterial({
    map: holoTex,
    roughness: 0.22,
    metalness: 0.25,
    emissive: accentHex,
    emissiveIntensity: 0.32,
  });
  const warnMat = std('#f59e0b', 0.28, 0.4, '#f59e0b', 0.45);

  for (const sx of [-1.22, 1.22]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 2.75, 10), steelMat);
    leg.position.set(sx, 1.375, 0);
    leg.castShadow = true;
    g.add(leg);
    const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.48), steelMat);
    gusset.position.set(sx, 0.08, 0);
    g.add(gusset);
  }
  const truss = new THREE.Mesh(rounded(2.62, 1.34, 0.26, 0.10), panelMat);
  truss.position.set(0, 1.94, 0);
  truss.castShadow = true;
  g.add(truss);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 0.34), warnMat);
  bumper.position.set(0, 1.24, 0);
  g.add(bumper);
  return g;
}

export function buildVentStack(baseHex: string, accentHex: string): { group: THREE.Group; fan?: THREE.Object3D } {
  const g = new THREE.Group();
  const bodyMat = std(baseHex, 0.48, 0.42);
  const frameMat = std('#283446', 0.35, 0.72);
  const accentMat = std(accentHex, 0.28, 0.32, accentHex, 0.4);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 1.92), frameMat);
  plinth.position.y = 0.14;
  plinth.castShadow = true;
  g.add(plinth);

  const housing = new THREE.Mesh(rounded(1.94, 1.88, 1.56, 0.15), bodyMat);
  housing.position.y = 1.2;
  housing.castShadow = true;
  g.add(housing);

  // Circular turbine intake shroud with spinning fan blades!
  const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.085, 8, 20), frameMat);
  shroud.position.set(0, 1.28, 0.8);
  g.add(shroud);

  const fan = new THREE.Group();
  fan.position.set(0, 1.28, 0.81);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.92, 0.04), accentMat);
    blade.rotation.z = (i * Math.PI) / 4;
    fan.add(blade);
  }
  g.add(fan);

  for (const sx of [-0.52, 0.52]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.52, 12), frameMat);
    stack.position.set(sx, 2.38, 0);
    stack.castShadow = true;
    g.add(stack);
  }
  return { group: g, fan };
}

export function buildBlockade(hazardColor: number, chevronTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const shellMat = std('#e2e8f0', 0.36, 0.38);
  const darkMat = std('#1e293b', 0.38, 0.66);
  const hazardMat = new THREE.MeshStandardMaterial({ map: chevronTex, roughness: 0.3, metalness: 0.28 });
  const beaconMat = std(hazardColor, 0.18, 0.2, hazardColor, 0.72);

  // Rounded futuristic transit cargo pod with beveled bumper rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.26, 1.76), darkMat);
  chassis.position.y = 0.13;
  g.add(chassis);
  const pod = new THREE.Mesh(rounded(1.88, 1.86, 1.54, 0.19), shellMat);
  pod.position.y = 1.18;
  pod.castShadow = true;
  g.add(pod);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.34, 8), darkMat);
  cap.rotation.y = Math.PI / 8;
  cap.position.y = 2.24;
  g.add(cap);
  const stripe = new THREE.Mesh(rounded(1.94, 0.38, 1.62, 0.12), hazardMat);
  stripe.position.y = 1.12;
  g.add(stripe);
  for (const x of [-.65,.65]) {
    const latch=new THREE.Mesh(rounded(.2,.43,.08,.035),darkMat);
    latch.position.set(x,1.12,.85);g.add(latch);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), beaconMat);
  lamp.position.y = 2.48;
  g.add(lamp);
  return g;
}

export function buildDeliveryDrone(accentHex: string): { group: THREE.Group; rotors: THREE.Object3D[] } {
  const g = new THREE.Group();
  const shellMat = std('#f4f7fb', 0.28, 0.4);
  const darkMat = std('#1e293b', 0.38, 0.65);
  const accentMat = std(accentHex, 0.22, 0.28, accentHex, 0.65);

  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), shellMat);
  hull.scale.set(1.36, 0.56, 1.12);
  hull.castShadow = true;
  g.add(hull);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.16), accentMat);
  visor.position.set(0, -0.02, 0.45);
  g.add(visor);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.52), std('#e07b24', 0.48, 0.18));
  crate.position.y = -0.4;
  g.add(crate);

  const rotors: THREE.Object3D[] = [];
  for (const [ax, az] of [[-0.76, -0.48], [0.76, -0.48], [-0.76, 0.48], [0.76, 0.48]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.08), darkMat);
    arm.position.set(ax * 0.5, 0.08, az * 0.5);
    arm.rotation.y = Math.atan2(ax, az);
    g.add(arm);
    const duct = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 8, 16), darkMat);
    duct.rotation.x = Math.PI * 0.5;
    duct.position.set(ax, 0.1, az);
    g.add(duct);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.07), accentMat);
    blade.position.set(ax, 0.11, az);
    g.add(blade);
    rotors.push(blade);
  }
  return { group: g, rotors };
}

export function buildWindTurbine(): { group: THREE.Group; hub: THREE.Group } {
  const g = new THREE.Group();
  const whiteMat = std('#f4f7fb', 0.32, 0.25);
  const accentMat = std('#f59e0b', 0.32, 0.28);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.78, 20, 12), whiteMat);
  mast.position.y = 10;
  g.add(mast);
  const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 1.5, 6, 12), whiteMat);
  pod.rotation.x = Math.PI * 0.5;
  pod.position.set(0, 20.2, 0.2);
  g.add(pod);
  const hub = new THREE.Group();
  hub.position.set(0, 20.2, 1.75);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.95, 10), accentMat);
  nose.rotation.x = Math.PI * 0.5;
  hub.add(nose);
  for (let i = 0; i < 3; i++) {
    const pv = new THREE.Group();
    pv.rotation.z = (i * Math.PI * 2) / 3;
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.54, 8.2, 0.12), whiteMat);
    bl.position.y = 4.1;
    pv.add(bl);
    hub.add(pv);
  }
  g.add(hub);
  return { group: g, hub };
}

/* ==================== DISTINCT ARCHITECTURE PER BIOME ==================== */
export function buildDistrictLandmark(
  biome: 'sky_gardens' | 'neon_district' | 'solar_canyon' | 'frozen_heights',
  side: -1 | 1,
  buildingMap: THREE.CanvasTexture,
  holoMap: THREE.CanvasTexture,
  waterfallTex: THREE.CanvasTexture,
  solarTex: THREE.CanvasTexture,
  awningTex: THREE.CanvasTexture,
): { group: THREE.Group; animators: { obj: THREE.Object3D; type: 'turbine' | 'drone' | 'water' }[] } {
  const g = new THREE.Group();
  const animators: { obj: THREE.Object3D; type: 'turbine' | 'drone' | 'water' }[] = [];

  if (biome === 'sky_gardens') {
    // Stepped white limestone garden terrace with domed pavilion, flower balcony, and waterfall!
    const stone = std('#eae7de', 0.62, 0.06);
    const domeMat = std('#2b9d96', 0.3, 0.32);
    const flowerMat = std('#f472b6', 0.68, 0.02);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 7.2, 24, 10), stone);
    base.position.y = -13;
    g.add(base);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.2, 1.4, 10), stone);
    deck.position.y = -0.7;
    g.add(deck);
    const pavilion = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 3.6, 8), std('#f5f3ec', 0.55, 0.05));
    pavilion.position.set(0, 1.8, 0);
    g.add(pavilion);
    const frameMat = std('#c3a66a', .58, .27);
    const glassMat = std('#28596a', .25, .22, '#0b3c50', .12);
    const paneShape = new THREE.Shape();
    paneShape.moveTo(-.46,0); paneShape.lineTo(.46,0); paneShape.lineTo(.46,1.55);
    paneShape.absarc(0,1.55,.46,0,Math.PI,false); paneShape.lineTo(-.46,0);
    const paneGeo = new THREE.ShapeGeometry(paneShape,12);
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      const pane = new THREE.Mesh(paneGeo.clone(), glassMat);
      pane.position.set(Math.sin(angle)*2.83,.65,Math.cos(angle)*2.83);
      pane.rotation.y=angle; g.add(pane);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(.065,1.93,.06), frameMat);
      mullion.position.copy(pane.position); mullion.position.y += .96;
      mullion.rotation.y=angle; g.add(mullion);
    }
    const cornice = new THREE.Mesh(new THREE.CylinderGeometry(2.84,2.84,.17,24),frameMat);
    cornice.position.y=3.55; g.add(cornice);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
    dome.position.set(0, 3.6, 0);
    g.add(dome);
    for(let i=0;i<6;i++){
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.76,.038,5,18,Math.PI),frameMat);
      rib.rotation.y=i*Math.PI/6; rib.position.y=3.6; g.add(rib);
    }
    const finial = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0,0),new THREE.Vector2(.15,0),new THREE.Vector2(.13,.12),new THREE.Vector2(.08,.29),new THREE.Vector2(0,.46)],12),frameMat);
    finial.position.y=6.30; g.add(finial);
    // Lush flower planters lining balcony edge
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), i % 2 === 0 ? flowerMat : std('#42a362', 0.72, 0));
      pot.position.set(Math.cos(a) * 5.6, 0.35, Math.sin(a) * 5.6);
      g.add(pot);
    }
    const tree = buildStylizedTree('garden');
    tree.position.set(-side * 2.4, 0, 2.8);
    tree.scale.setScalar(0.95);
    g.add(tree);
    // Cascading waterfall ribbon pouring into the clouds!
    const fallMat = new THREE.MeshBasicMaterial({ map: waterfallTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 22), fallMat);
    fall.position.set(-side * 6.4, -11.5, 0);
    fall.rotation.y = Math.PI * 0.5;
    g.add(fall);
    animators.push({ obj: fall, type: 'water' });
  } else if (biome === 'neon_district') {
    // Layered cyber-pagoda skyscraper with night-market awning stall & glowing billboards
    const towerMat = new THREE.MeshStandardMaterial({ map: buildingMap, roughness: 0.45, metalness: 0.35 });
    const eaveMat = std('#13223b', 0.32, 0.65, '#22d3ee', 0.18);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(8.5, 36, 9.5), towerMat);
    tower.position.y = -6;
    g.add(tower);
    for (let tier = 0; tier < 2; tier++) {
      const eave = new THREE.Mesh(new THREE.BoxGeometry(10.8 - tier * 1.4, 0.45, 11.4 - tier * 1.4), eaveMat);
      eave.position.y = 4.5 + tier * 5.6;
      g.add(eave);
    }
    // Night market stall awning overlooking the sky deck
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.2, 6.2),
      new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.62 }),
    );
    awning.position.set(-side * 5.2, 2.3, 0);
    awning.rotation.z = side * 0.22;
    g.add(awning);
    // Floating vertical holographic billboard
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 6.5, 4.2),
      new THREE.MeshStandardMaterial({ map: holoMap, emissive: '#22d3ee', emissiveIntensity: 0.52, roughness: 0.2 }),
    );
    sign.position.set(-side * 5.4, 6.2, -1.6);
    g.add(sign);
    // Hovering ambient neon delivery drone
    const dr = buildDeliveryDrone('#f59e0b');
    dr.group.position.set(-side * 4.5, 9.2, 2.2);
    g.add(dr.group);
    animators.push({ obj: dr.group, type: 'drone' });
  } else if (biome === 'solar_canyon') {
    // Stepped sandstone mesa cliff topped with tilted solar collector array + wind turbine!
    const rockMat = std('#ba6d42', 0.9, 0.03);
    const rockTop = std('#d48959', 0.86, 0.03);
    const mesa1 = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 12.5, 22, 7), rockMat);
    mesa1.position.y = -13;
    g.add(mesa1);
    const mesa2 = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, 3.2, 7), rockTop);
    mesa2.position.y = -1.6;
    g.add(mesa2);
    const panelMat = new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.18, metalness: 0.62 });
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 2.6), panelMat);
      p.position.set((i - 0.5) * 4.8, 1.35, -1.5);
      p.rotation.x = 0.42;
      g.add(p);
    }
    const turb = buildWindTurbine();
    turb.group.position.set(side * 2.2, 0, 2.6);
    turb.group.rotation.y = side * 0.4;
    g.add(turb.group);
    animators.push({ obj: turb.hub, type: 'turbine' });
  } else {
    // Frozen Heights: Jagged glacier peak + warm lit alpine chalet + pine grove
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xaed4f2,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    const peak = new THREE.Mesh(new THREE.ConeGeometry(8.8, 28, 6), std('#58718d', 0.78, 0.05));
    peak.position.set(side * 3.5, -12, -2);
    g.add(peak);
    const spire = new THREE.Mesh(new THREE.OctahedronGeometry(2.8, 0), iceMat);
    spire.scale.set(0.85, 2.4, 0.85);
    spire.position.set(-side * 2.5, 1.6, -2.5);
    g.add(spire);
    // Warm timber alpine chalet cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 5.2), std('#6a4e3b', 0.82, 0.04));
    cabin.position.set(0, 1.8, 1.8);
    g.add(cabin);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.4, 4), std('#eef6fc', 0.62, 0.04));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, 4.8, 1.8);
    g.add(roof);
    const winGlow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.15), std('#fbbf24', 0.2, 0, '#f59e0b', 0.95));
    winGlow.position.set(-side * 2.8, 1.8, 1.8);
    winGlow.rotation.y = Math.PI * 0.5;
    g.add(winGlow);
    const timber = std('#3f302b',.86,.03);
    for(const z of [.9,1.8,2.7]){
      const upright = new THREE.Mesh(new THREE.BoxGeometry(.12,1.25,.09), timber);
      upright.position.set(-side*2.91,1.8,z); g.add(upright);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(.18,.12,2.5),timber);
    sill.position.set(-side*2.94,1.12,1.8); g.add(sill);
    const chimney = new THREE.Mesh(rounded(.62,1.65,.62,.07),timber);
    chimney.position.set(1.45,5.05,2.3); g.add(chimney);
    const pine = buildStylizedTree('pine');
    pine.position.set(-side * 4.2, 0, -1.8);
    g.add(pine);
  }

  return { group: g, animators };
}

/** Original beveled, six-sided lapidary cut. Explicit facets catch light during spin. */
function cutCrystal(radius: number, height: number) {
  const verts: number[] = [];
  const rings = [[0, -height*.50], [radius*.70,-height*.27], [radius,height*.06], [radius*.66,height*.36], [0,height*.50]];
  const point = (j:number,i:number) => {
    const [r,y] = rings[j]; const a = i*Math.PI/3;
    return [Math.cos(a)*r, y, Math.sin(a)*r];
  };
  const tri = (a:number[],b:number[],c:number[]) => verts.push(...a,...b,...c);
  for (let j=0;j<4;j++) for(let i=0;i<6;i++){
    const a=point(j,i), b=point(j,i+1), c=point(j+1,i), d=point(j+1,i+1);
    if(j>0) tri(a,c,b);
    if(j<3) tri(b,c,d);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3)); g.computeVertexNormals();
  return g;
}
export function buildCrystalMesh(isCore = false): THREE.Group {
  const g = new THREE.Group();
  const color = isCore ? 0xffbd48 : 0x19cdbc;
  const gem = new THREE.Mesh(cutCrystal(isCore ? .43 : .27, isCore ? .91 : .78),
    new THREE.MeshPhysicalMaterial({color, emissive: color, emissiveIntensity: .17,
      roughness: .19, metalness: .30, clearcoat: .8, flatShading: true}));
  g.add(gem);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(isCore ? .60 : .38, isCore ? .043 : .022, 6, 32),
    new THREE.MeshBasicMaterial({color: isCore ? 0xffedac : 0x9affea, transparent:true, opacity:.85}));
  collar.rotation.x=Math.PI/2; g.add(collar);
  if(isCore){
    const rim=collar.clone(); rim.rotation.set(.3, .2, .52); g.add(rim);
  }
  return g;
}

export function buildPowerUpMesh(colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.7,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
  });
  g.add(new THREE.Mesh(cutCrystal(.37,.76), mat));
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.64, 0.042, 8, 22),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = Math.PI * 0.35;
  g.add(ring);
  return g;
}
