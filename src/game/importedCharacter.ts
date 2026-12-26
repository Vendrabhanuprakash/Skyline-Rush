import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const IMPORTED_CHARACTER_PATH = 'models/character.glb';

export interface ImportedCharacter {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  clips: readonly THREE.AnimationClip[];
  isSkinned: boolean;
  canAnimate: boolean;
  dispose(): void;
}

/**
 * Loads an asset from the Vite public directory. The caller owns the result.
 * Static assets are preview-only; the game must retain its existing articulated
 * courier until a skinned mesh with suitable locomotion clips is available.
 */
export async function loadImportedCharacter(
  relativePath = IMPORTED_CHARACTER_PATH,
  targetHeight = 1.8,
): Promise<ImportedCharacter> {
  if (!Number.isFinite(targetHeight) || targetHeight <= 0) {
    throw new Error('Character target height must be positive');
  }
  const assetUrl = new URL(relativePath, new URL(import.meta.env.BASE_URL, document.baseURI));
  const gltf = await new GLTFLoader().loadAsync(assetUrl.href);
  const model = gltf.scene;
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  let isSkinned = false;
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
    if (object instanceof THREE.SkinnedMesh && object.skeleton.bones.length > 0) {
      isSkinned = true;
    }
  });

  const root = new THREE.Group();
  root.name = 'ImportedCourier';
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    root.removeFromParent();
    textures.forEach((texture) => texture.dispose());
    materials.forEach((material) => material.dispose());
    geometries.forEach((geometry) => geometry.dispose());
  };

  try {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const dimensions = bounds.getSize(new THREE.Vector3());
    if (bounds.isEmpty() || !Number.isFinite(dimensions.y) || dimensions.y <= 1e-5) {
      throw new Error('Imported model has invalid or empty bounds');
    }
    const scale = targetHeight / dimensions.y;
    model.scale.multiplyScalar(scale);
    model.updateMatrixWorld(true);
    bounds.setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.y -= bounds.min.y;
    model.position.z -= center.z;
    model.updateMatrixWorld(true);
    return {
      root,
      mixer,
      clips: gltf.animations,
      isSkinned,
      canAnimate: isSkinned && gltf.animations.some((clip) => clip.duration > 0 && clip.tracks.length > 0),
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
