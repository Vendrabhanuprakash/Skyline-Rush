import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterRig } from './models';
import type { AnimState, RigSkinId } from './types';
import { RIG_SKINS } from './data';

// Grab3D Cozy Villager Kid, CC0. Use the artist's mesh, weights and animation
// clips directly. No procedural skin reconstruction or geometry placeholders.
let template: {scene: THREE.Object3D;clips: THREE.AnimationClip[]} | undefined;
let loading: Promise<void> | undefined;
const HEIGHT = 1.72;
const MODEL_HEIGHT = 1.1782828569412231;
const SCALE = HEIGHT / MODEL_HEIGHT;

export const preloadNova = () => loading ??= new GLTFLoader().loadAsync(
  new URL('models/nova-courier.glb', new URL(import.meta.env.BASE_URL, document.baseURI)).href
).then(({scene,animations}) => prepareNova(scene, animations)).catch(e=>{
  console.warn('Nova asset unavailable; using existing courier',e);
  loading=undefined;
});

export function prepareNova(scene: THREE.Object3D, animations: readonly THREE.AnimationClip[]) {
  const names = new Set(animations.map(c=>c.name.toLowerCase()));
  let skinned = false;
  scene.traverse(o=>{ if(o instanceof THREE.SkinnedMesh && o.skeleton.bones.length===19) skinned=true; });
  if(!skinned || !['idle','run','jump','wave'].every(n=>names.has(n)))
    throw new Error('Nova rig or animation clips incomplete');
  // Keep local hip bob for running but remove all horizontal root travel.
  // The gameplay controller owns world motion, including jump elevation.
  const clips=animations.map(source=>{
    const clip=source.clone();
    for(const track of clip.tracks){
      if(!/^hips\.position$/i.test(track.name)) continue;
      const baseY=track.values[1];
      for(let i=0;i<track.values.length;i+=3){
        track.values[i]=0; track.values[i+2]=0;
        if(clip.name.toLowerCase()==='jump') track.values[i+1]=baseY + THREE.MathUtils.clamp(track.values[i+1]-baseY,-.035,.035);
      }
    }
    return clip;
  });
  template={scene,clips};
}

export interface NovaVisual {
  root: THREE.Group; bones: THREE.Bone[]; mixer: THREE.AnimationMixer;
  actions: Map<string,THREE.AnimationAction>; current?: THREE.AnimationAction;
  state?: AnimState; model: THREE.Object3D;
}

export function attachNova(rig:CharacterRig, skin:RigSkinId):NovaVisual|undefined {
  if(!template) return;
  const root=new THREE.Group();
  root.name='CozyNova'; root.rotation.y=Math.PI;
  const model=cloneSkeleton(template.scene);
  model.scale.setScalar(SCALE);
  root.add(model);
  const finish=RIG_SKINS.find(x=>x.id===skin);
  let bones:THREE.Bone[]=[];
  model.traverse(o=>{
    if(!(o instanceof THREE.SkinnedMesh))return;
    bones=o.skeleton.bones;
    o.geometry=o.geometry.clone();
    const recolor=(source:THREE.Material)=>{
      const mat=source.clone() as THREE.MeshStandardMaterial;
      if(skin==='standard' && mat.name==='top_primary')mat.color.set('#ffc338');
      if(skin!=='standard' && finish){
        if(mat.name==='top_primary')mat.color.set(finish.primaryColor);
        if(['body_secondary','shoes_primary','hair_accent'].includes(mat.name))mat.color.set(finish.accentColor);
      }
      return mat;
    };
    o.material=Array.isArray(o.material)?o.material.map(recolor):recolor(o.material);
    o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
  });
  const mixer=new THREE.AnimationMixer(model);
  const actions=new Map<string,THREE.AnimationAction>();
  for(const clip of template.clips) actions.set(clip.name.toLowerCase(),mixer.clipAction(clip));
  // Retain existing gameplay effects; replace only character surfaces.
  const visibleFX=new Set<THREE.Object3D>();
  for(const e of [rig.leftWing,rig.rightWing,rig.leftBootGlow,rig.rightBootGlow,rig.overdriveJets,rig.shieldDome,rig.magnetRing])
    e.traverse(o=>visibleFX.add(o));
  const obsolete:THREE.Mesh[]=[];
  rig.bodyPivot.traverse(o=>{if(o instanceof THREE.Mesh&&!visibleFX.has(o))obsolete.push(o);});
  for(const mesh of obsolete){mesh.removeFromParent();mesh.geometry.dispose();}
  rig.limbSurfaces.length=0;
  rig.root.add(root);
  // Anchor wings and overdrive to the real backpack rather than the previous torso.
  const chest=bones.find(b=>b.name==='chest');
  if(chest){
    chest.add(rig.pack);
    rig.pack.position.set(0,.0,-.24);
    rig.pack.rotation.set(0,Math.PI,0);
    rig.pack.scale.setScalar(1/SCALE);
  }
  for(const [side,glow] of [['L',rig.leftBootGlow],['R',rig.rightBootGlow]] as const){
    const ankle=bones.find(b=>b.name===`foot${side}` || b.name===`foot.${side}`);
    if(ankle){ankle.add(glow);glow.position.set(0,.018,0);glow.scale.setScalar(1/SCALE);}
  }
  const visual:NovaVisual={root,bones,mixer,actions,model};
  poseNova(visual,rig,'idle',0,0);
  return visual;
}

const bone = (v:NovaVisual, name:string) => v.bones.find(b=>b.name.replace(/\./g,'')===name);
export function poseNova(v:NovaVisual, rig:CharacterRig, state:AnimState, dt:number, speed:number) {
  const stride=state==='run'||state==='sprint'||state.startsWith('wallrun');
  const air=state==='jump'||state==='fall'||state==='land'||state==='slide'||state==='glide';
  const name=stride?'run':air?'jump':state==='victory'?'wave':'idle';
  const action=v.actions.get(name)!;
  // No procedural stride: all main locomotion comes from the imported clip.
  if(v.current!==action || v.state!==state){
    const previous=v.current;
    if(previous!==action){
      // Stop previous after crossfade. Only one active action is needed for static poses.
      action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
      action.setLoop(air?THREE.LoopOnce:THREE.LoopRepeat,air?1:Infinity);
      action.clampWhenFinished=air;action.play();
      if(previous) previous.crossFadeTo(action,.10,false);
      v.current=action;
    }
    v.state=state;
  }
  action.timeScale=stride?(state==='sprint'?1.9:1.20)+speed*.40:1;
  // Use distinct phases of the source jump clip. Pause those phases for glide
  // and slide, so the model doesn't repeatedly jump inside an airborne state.
  if(air){
    const d=action.getClip().duration;
    const t=rig.stateTime;
    action.time=state==='jump'?Math.min(.44,t*1.65):state==='fall'?.55:
      state==='land'?Math.min(d-.001,.79+t*2.4):state==='slide'?.63:.47;
    action.paused=true;
  }else action.paused=false;
  v.mixer.update(Math.max(0,dt));

  // Special ability poses are additional visual offsets; collision state is unchanged.
  v.root.position.set(0,0,0);
  v.root.rotation.set(rig.bodyPivot.rotation.x,Math.PI,-rig.bodyPivot.rotation.z);
  v.root.scale.setScalar(1);
  if(state==='slide'){
    // Flatten the chibi silhouette to the original slide clearance.
    v.root.rotation.set(1.55,Math.PI,0);
    v.root.scale.setScalar(.87);
    v.root.position.y=.43;
  }else if(state==='glide'){
    const left=bone(v,'upperArmL'),right=bone(v,'upperArmR');
    left?.rotateZ(-.26);right?.rotateZ(.26);
    v.root.position.y=.11;
  }else if(state==='damage'){
    // Recoil during game over instead of a continuous, contorted dance.
    const chest=bone(v,'chest');
    chest?.rotateX(.15*Math.exp(-rig.stateTime*1.8));
    v.root.rotation.x=.12;
    v.root.position.y=.018;
  }
}
