import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterRig } from './models';
import type { RigSkinId } from './types';
import { RIG_SKINS } from './data';

// Original Innerscene CC0 sculpt; mobile mesh prepared offline in Blender.
// The existing gameplay rig supplies the pose, never the collision geometry.
type Piece = {geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial};
let pieces: Piece[] | undefined;
let loading: Promise<void> | undefined;
export const preloadNova = () => loading ??= new GLTFLoader().loadAsync(
  new URL('models/nova-runner.glb', new URL(import.meta.env.BASE_URL, document.baseURI)).href
).then(({scene}) => prepareNova(scene)).catch(e=>{ console.warn('Nova asset unavailable; using existing courier',e); loading=undefined; });

export function prepareNova(scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const result: Piece[] = [];
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    result.push({geometry,material:o.material as THREE.MeshStandardMaterial});
  });
  if (!result.length) throw new Error('Nova asset has no mesh');
  pieces = result;
}

const spec: [string,number,number,number,number][] = [
  ['hips',-1,0,.88,0], ['spine',0,0,1.00,0], ['head',1,0,1.42,0],
  ['armL',1,.185,1.36,0],['elbowL',3,.34,1.17,.013],['armR',1,-.185,1.36,0],['elbowR',5,-.34,1.17,.013],
  ['legL',0,.108,.86,0],['kneeL',7,.13,.51,0],['legR',0,-.108,.86,0],['kneeR',9,-.13,.51,0],
];
const smooth = THREE.MathUtils.smoothstep;
function weights(x:number,y:number,_z:number): [number,number][] {
  const ax=Math.abs(x), left=x>=0;
  if (y>1.40) return [[2,smooth(y,1.40,1.48)],[1,1-smooth(y,1.40,1.48)]];
  // The A-pose has separate hands and sleeves; blend across the actual shoulder/elbow contours.
  const arm=smooth(ax,.17,.31) * (ax>.35 ? 1 : smooth(y,.98,1.16));
  if (arm>.001 && y<1.44 && y>.73) {
    const bend=smooth(ax,.285,.385);
    return [[left?3:5,arm*(1-bend)],[left?4:6,arm*bend],[1,1-arm]];
  }
  if(y<.94){
    const leg=1-smooth(y,.77,.94), shin=1-smooth(y,.44,.58);
    return [[left?7:9,leg*(1-shin)],[left?8:10,leg*shin],[0,1-leg]];
  }
  const spine=smooth(y,.88,1.12);
  return [[1,spine],[0,1-spine]];
}
export interface NovaVisual { root: THREE.Group; bones: THREE.Bone[] }
export function attachNova(rig: CharacterRig, skin: RigSkinId): NovaVisual | undefined {
  if (!pieces) return;
  const group=new THREE.Group();group.name='SculptedNova';
  const bones=spec.map(([name])=>{const b=new THREE.Bone();b.name=name;return b;});
  spec.forEach(([,parent,x,y,z],i)=>{
    const p=parent<0?[0,0,0]:spec[parent].slice(2);
    bones[i].position.set(x-Number(p[0]),y-Number(p[1]),z-Number(p[2]));
    (parent<0?group:bones[parent]).add(bones[i]);
  });
  group.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(bones);
  const finish=RIG_SKINS.find(x=>x.id===skin);
  for(const piece of pieces){
    const geo=piece.geometry.clone();
    const pos=geo.attributes.position, ids=new Uint16Array(pos.count*4), ws=new Float32Array(pos.count*4);
    for(let i=0;i<pos.count;i++){
      const w=weights(pos.getX(i),pos.getY(i),pos.getZ(i));const total=w.reduce((a,b)=>a+b[1],0)||1;
      w.forEach(([id,weight],j)=>{ids[4*i+j]=id;ws[4*i+j]=weight/total;});
    }
    geo.setAttribute('skinIndex',new THREE.BufferAttribute(ids,4));
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(ws,4));
    const mat=piece.material.clone();
    if(skin!=='standard'&&finish) {
      if(mat.name.includes('Hoodie, coral'))mat.color.set(finish.primaryColor);
      if(mat.name.includes('ribbing')||mat.name.includes('side bands'))mat.color.set(finish.accentColor);
    }
    const mesh=new THREE.SkinnedMesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    group.add(mesh);mesh.bind(skeleton);
  }
  // Keep all ability effects mounted on their existing transforms; only remove the mannequin surfaces.
  const visibleFX=new Set<THREE.Object3D>();
  for (const e of [rig.leftWing,rig.rightWing,rig.leftBootGlow,rig.rightBootGlow,rig.overdriveJets,rig.shieldDome,rig.magnetRing])
    e.traverse(o=>visibleFX.add(o));
  const obsolete: THREE.Mesh[] = [];
  rig.bodyPivot.traverse(o=>{if(o instanceof THREE.Mesh&&!visibleFX.has(o))obsolete.push(o);});
  // Remove hidden geometry instead of retaining its draw resources. Some legacy
  // materials are shared by retained effects, so dispose geometry only here.
  for(const mesh of obsolete){mesh.removeFromParent();mesh.geometry.dispose();}
  rig.limbSurfaces.length=0;
  group.rotation.y=Math.PI;
  rig.bodyPivot.add(group);
  const visual={root:group,bones};
  poseNova(visual,rig);
  return visual;
}
export function poseNova(visual:NovaVisual, rig:CharacterRig) {
  const b=visual.bones;
  b[0].position.y=.88+(rig.hips.position.y-.90);
  b[0].rotation.y=rig.hips.rotation.y;
  b[1].rotation.set(-rig.torso.rotation.x,rig.torso.rotation.y,0);
  b[2].rotation.set(-rig.head.rotation.x,rig.head.rotation.y,0);
  b[3].rotation.set(-rig.leftArm.rotation.x,0,-.54-rig.leftArm.rotation.z);
  b[5].rotation.set(-rig.rightArm.rotation.x,0,.54-rig.rightArm.rotation.z);
  b[4].rotation.x=-rig.leftForearm.rotation.x;b[6].rotation.x=-rig.rightForearm.rotation.x;
  b[7].rotation.x=-rig.leftLeg.rotation.x;b[9].rotation.x=-rig.rightLeg.rotation.x;
  b[8].rotation.x=-rig.leftShin.rotation.x;b[10].rotation.x=-rig.rightShin.rotation.x;
}
