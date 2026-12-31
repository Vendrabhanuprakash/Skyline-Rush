import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterRig } from './models';
import type { AnimState, RigSkinId } from './types';
import { RIG_SKINS } from './data';

// Grab3D Hoodie Teen, CC0; original textured, skinned mesh and walk/run
// animations, decimated to a browser-friendly 27k triangle LOD.
interface BonePose { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3; }
let template: {scene: THREE.Object3D; clips: THREE.AnimationClip[]} | undefined;
let loading: Promise<void> | undefined;
const SCALE = 1.72 / 1.70073235;
export const preloadNova = () => loading ??= new GLTFLoader().loadAsync(
  new URL('models/nova-courier.glb', new URL(import.meta.env.BASE_URL, document.baseURI)).href
).then(({scene,animations}) => prepareNova(scene, animations)).catch(e=>{
  console.warn('Nova asset unavailable; using existing courier',e);loading=undefined;
});

export function prepareNova(scene: THREE.Object3D, animations: readonly THREE.AnimationClip[]) {
  let skinned=false;
  scene.traverse(o=>{if(o instanceof THREE.SkinnedMesh && o.skeleton.bones.length===24)skinned=true;});
  if(!skinned || !['run','walk'].every(n=>animations.some(c=>c.name.toLowerCase()===n)))
    throw new Error('Nova humanoid rig or locomotion clips incomplete');
  const hips=scene.getObjectByName('Hips')!;
  const clips=animations.map(source=>{
    const clip=source.clone();
    for(const track of clip.tracks) if(track.name==='Hips.position'){
      for(let i=0;i<track.values.length;i+=3){
        track.values[i]=hips.position.x;track.values[i+2]=hips.position.z;
      }
    }
    return clip;
  });
  // A neutral pose based on the average of the original walk cycle.
  // No imported jump/slide clips are claimed; those are rig poses below.
  const walk=clips.find(c=>c.name==='walk')!;
  const idleTracks=walk.tracks.map(track=>{
    const size=track.getValueSize();
    const vals=new Float32Array(size);
    if(size===4){
      const q=new THREE.Quaternion(),acc=new THREE.Quaternion();
      for(let i=0;i<track.times.length;i++){
        q.fromArray(track.values,i*4);
        if(i===0)acc.copy(q);else acc.slerp(q,1/(i+1));
      }
      acc.toArray(vals);
    }else{
      for(let i=0;i<track.times.length;i++)for(let j=0;j<size;j++)vals[j]+=track.values[i*size+j]/track.times.length;
    }
    const values=new Float32Array(size*2);values.set(vals);values.set(vals,size);
    const copy=track.clone();copy.times=new Float32Array([0,1]);copy.values=values;return copy;
  });
  clips.push(new THREE.AnimationClip('neutral',1,idleTracks));
  template={scene,clips};
}

export interface NovaVisual {
  root: THREE.Group; bones: THREE.Bone[]; mixer: THREE.AnimationMixer;
  actions: Map<string,THREE.AnimationAction>; current?: THREE.AnimationAction;
  state?: AnimState; model: THREE.Object3D; meshes: THREE.SkinnedMesh[];
  samples: number[][];
  bonesByName: Map<string,THREE.Bone>; neutral?: BonePose[]; previous?: BonePose[]; blendTime:number; blendDuration:number;
}

// Preserve skin, hair and the fabric texture; tint only green hoodie and blue denim.
function finishMaterial(source:THREE.Material, skin:RigSkinId){
  const mat=source.clone() as THREE.MeshStandardMaterial;
  mat.roughness=.88;mat.metalness=0;mat.normalScale.setScalar(.55);
  const finish=RIG_SKINS.find(x=>x.id===skin);
  if(finish){
    const primary=new THREE.Color(skin==='standard'?'#cc6137':finish.primaryColor),accent=new THREE.Color(skin==='standard'?'#456b91':finish.accentColor);
    mat.onBeforeCompile=shader=>{
      shader.uniforms.novaPrimary={value:primary};shader.uniforms.novaAccent={value:accent};
      shader.fragmentShader='uniform vec3 novaPrimary; uniform vec3 novaAccent;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float greenMask = smoothstep(0.008, 0.055, diffuseColor.g-diffuseColor.r) * smoothstep(-0.012,0.035,diffuseColor.g-diffuseColor.b);
        float blueMask = smoothstep(0.015,0.09,diffuseColor.b-diffuseColor.r) * smoothstep(0.0,0.07,diffuseColor.b-diffuseColor.g);
        float lum=dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
        diffuseColor.rgb=mix(diffuseColor.rgb,novaPrimary*(0.55+0.95*lum),greenMask*.95);
        diffuseColor.rgb=mix(diffuseColor.rgb,novaAccent*(0.55+0.95*lum),blueMask*.85);`);
    };
    mat.customProgramCacheKey=()=>skin;
  }
  return mat;
}

const bone=(v:NovaVisual,name:string)=>v.bonesByName.get(name);
export function attachNova(rig:CharacterRig,skin:RigSkinId):NovaVisual|undefined{
  if(!template)return;
  const root=new THREE.Group();root.name='HoodieNova';root.rotation.y=Math.PI;
  const model=cloneSkeleton(template.scene);model.scale.setScalar(SCALE);root.add(model);
  let bones:THREE.Bone[]=[];
  const meshes:THREE.SkinnedMesh[]=[];const samples:number[][]=[];
  model.traverse(o=>{
    if(!(o instanceof THREE.SkinnedMesh))return;
    bones=o.skeleton.bones;o.geometry=o.geometry.clone();
    o.material=Array.isArray(o.material)?o.material.map(m=>finishMaterial(m,skin)):finishMaterial(o.material,skin);
    o.castShadow=true;o.receiveShadow=false;o.frustumCulled=false;meshes.push(o);
    const p=o.geometry.attributes.position;const indices:number[]=[];
    // Sample the shoes densely, plus the rest of the body to support low poses.
    for(let i=0;i<p.count;i++)if((p.getY(i)<.22 && i%7===0)||i%101===0)indices.push(i);
    samples.push(indices);
  });
  const mixer=new THREE.AnimationMixer(model);
  const actions=new Map<string,THREE.AnimationAction>();
  for(const clip of template.clips)actions.set(clip.name.toLowerCase(),mixer.clipAction(clip));
  const visibleFX=new Set<THREE.Object3D>();
  for(const e of [rig.leftWing,rig.rightWing,rig.leftBootGlow,rig.rightBootGlow,rig.overdriveJets,rig.shieldDome,rig.magnetRing])
    e.traverse(o=>visibleFX.add(o));
  const obsolete:THREE.Mesh[]=[];
  rig.bodyPivot.traverse(o=>{if(o instanceof THREE.Mesh&&!visibleFX.has(o))obsolete.push(o);});
  for(const mesh of obsolete){mesh.removeFromParent();mesh.geometry.dispose();}
  rig.limbSurfaces.length=0;rig.root.add(root);
  const visual:NovaVisual={root,bones,mixer,actions,model,meshes,samples,bonesByName:new Map(bones.map(b=>[b.name,b])),blendTime:0,blendDuration:0};
  // Backpack is already part of the imported mesh; mount only the original FX.
  // Bone transforms use centimeters, so convert the effect anchors to bone local units.
  const chest=bone(visual,'Spine02');
  if(chest){
    chest.add(rig.pack);rig.pack.position.set(0,0,-25);rig.pack.rotation.set(0,Math.PI,0);
    rig.pack.scale.setScalar(100/SCALE);
  }
  for(const [side,glow] of [['Left',rig.leftBootGlow],['Right',rig.rightBootGlow]] as const){
    const ankle=bone(visual,side+'Foot');
    if(ankle){ankle.add(glow);glow.position.set(0,0,0);glow.scale.setScalar(100/SCALE);}
  }
  poseNova(visual,rig,'idle',0,0);
  return visual;
}

// Aim a limb in character-local space, independent of the source rig's bone axes.
function aim(v:NovaVisual,name:string,childName:string,x:number,y:number,z:number){
  const b=bone(v,name),child=bone(v,childName);if(!b||!child||!b.parent)return;
  const a=b.getWorldPosition(new THREE.Vector3()),c=child.getWorldPosition(new THREE.Vector3());
  const direction=c.sub(a).normalize();
  const target=new THREE.Vector3(x,y,z).normalize().applyQuaternion(v.root.getWorldQuaternion(new THREE.Quaternion()));
  const correction=new THREE.Quaternion().setFromUnitVectors(direction,target);
  const parentQ=b.parent.getWorldQuaternion(new THREE.Quaternion());
  b.quaternion.copy(parentQ.clone().invert().multiply(correction).multiply(parentQ).multiply(b.quaternion)).normalize();
  b.updateWorldMatrix(false,true);
}
function ground(v:NovaVisual, clearance=0){
  v.root.parent!.updateMatrixWorld(true);let lowest=Infinity;
  const p=new THREE.Vector3(),inv=v.root.parent!.matrixWorld.clone().invert();
  v.meshes.forEach((mesh,i)=>{
    mesh.skeleton.update();
    for(const idx of v.samples[i]){
      mesh.getVertexPosition(idx,p).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
      lowest=Math.min(lowest,p.y);
    }
  });
  if(Number.isFinite(lowest))v.root.position.y+=clearance-lowest;
}

const capturePose=(v:NovaVisual):BonePose[]=>v.bones.map(b=>({position:b.position.clone(),quaternion:b.quaternion.clone(),scale:b.scale.clone()}));
const restorePose=(v:NovaVisual,p:BonePose[])=>v.bones.forEach((b,i)=>{b.position.copy(p[i].position);b.quaternion.copy(p[i].quaternion);b.scale.copy(p[i].scale);});
const ease=(t:number)=>{const k=THREE.MathUtils.clamp(t,0,1);return k*k*(3-2*k);};
const mix=THREE.MathUtils.lerp;

// Direction-key choreography in the courier's local frame. It is built for
// this rig and doesn't rely on copied choreography or extra geometry.
type V3=[number,number,number];
type Stance=[V3,V3,V3,V3];
function poseSide(v:NovaVisual,side:string,dirs:Stance){
  aim(v,side+'UpLeg',side+'Leg',...dirs[0]);
  aim(v,side+'Leg',side+'Foot',...dirs[1]);
  aim(v,side+'Arm',side+'ForeArm',...dirs[2]);
  aim(v,side+'ForeArm',side+'Hand',...dirs[3]);
}
function lerpStance(a:Stance,b:Stance,t:number):Stance {
  return a.map((vec,i)=>vec.map((n,j)=>mix(n,b[i][j],t)) as V3) as Stance;
}
const relaxedL:Stance=[[.12,-1,.08],[.02,-1,0],[.19,-1,.04],[.04,-1,.15]];
const relaxedR:Stance=[[-.12,-1,-.08],[-.02,-1,0],[-.18,-1,-.04],[-.04,-1,.12]];
const takeoffL:Stance=[[.05,-.55,.82],[0,-.85,-.55],[.19,-.35,.92],[.06,.7,.75]];
const takeoffR:Stance=[[-.05,-.9,-.33],[0,-.62,-.80],[-.21,-.66,-.64],[-.03,.2,.98]];
const tuckL:Stance=[[.08,-.37,.94],[.02,-.70,-.71],[.32,-.10,.94],[.06,.68,.74]];
const tuckR:Stance=[[-.09,-.44,.90],[-.02,-.80,-.65],[-.28,-.20,.95],[-.05,.70,.68]];
const fallL:Stance=[[.12,-.86,.38],[.06,-.95,-.31],[.76,-.36,.45],[.40,.10,.90]];
const fallR:Stance=[[-.10,-.89,.26],[-.04,-.97,-.25],[-.75,-.35,.46],[-.39,.10,.91]];
const crouchL:Stance=[[.10,-.58,.82],[.03,-.83,-.56],[.24,-.50,.86],[.03,.10,.98]];
const crouchR:Stance=[[-.10,-.58,.82],[-.03,-.83,-.56],[-.24,-.50,.86],[-.03,.10,.98]];

export function poseNova(v:NovaVisual,rig:CharacterRig,state:AnimState,dt:number,speed:number){
  const stride=state==='run'||state==='sprint'||state.startsWith('wallrun');
  const action=v.actions.get(stride?'run':'neutral')!;
  if(v.state!==state){
    v.previous=v.state?capturePose(v):undefined;
    v.blendTime=0;
    // Slide needs immediate clearance; other actions ease through their poses.
    v.blendDuration=state==='slide'?0:state==='land'?.09:state==='jump'?.10:.17;
  }
  if(v.current!==action){
    v.current?.stop();action.reset().setEffectiveWeight(1).play();v.current=action;
  }
  action.timeScale=stride?(state==='sprint'?1.27:1.05)+speed*.22:1;
  v.mixer.update(Math.max(0,dt));
  if(!stride){
    if(!v.neutral)v.neutral=capturePose(v);
    else restorePose(v,v.neutral);
  }
  v.state=state;
  v.root.position.set(0,0,0);v.root.rotation.set(0,Math.PI,0);v.root.scale.setScalar(1);
  const t=rig.stateTime;
  if(stride){
    // Retain the authored run cycle. Add just enough banking to read the controls.
    v.root.rotation.z=-rig.bodyPivot.rotation.z;
    if(state==='sprint')aim(v,'Head','head_end',0,.99,.10);
  }else{
    const breathe=Math.sin(t*2.6);
    if(state==='slide'){
      const sway=Math.sin(t*9)*.035;
      aim(v,'Hips','Spine',sway,.22,-.98);
      poseSide(v,'Left',[[.07,-.18,.98],[0,-.08,1],[.30,-.65,.6],[.02,.15,.98]]);
      poseSide(v,'Right',[[-.13,.34,.9],[0,-.93,.36],[-.36,-.55,.5],[-.05,.15,.98]]);
      aim(v,'Head','head_end',0,.74,.67);
    }else if(state==='jump'){
      // Push-off, rising stride, then a compact knee tuck.
      const k=ease((t-.025)/.28);
      aim(v,'Hips','Spine',0,1,mix(.34,.05,k));
      poseSide(v,'Left',lerpStance(takeoffL,tuckL,k));
      poseSide(v,'Right',lerpStance(takeoffR,tuckR,k));
      aim(v,'Head','head_end',0,1,.05);
    }else if(state==='fall'){
      const k=ease(t/.24);
      aim(v,'Hips','Spine',0,1,mix(.05,.16,k));
      poseSide(v,'Left',lerpStance(tuckL,fallL,k));
      poseSide(v,'Right',lerpStance(tuckR,fallR,k));
      aim(v,'Head','head_end',0,.98,.16);
    }else if(state==='land'){
      const k=ease(t/.16);
      aim(v,'Hips','Spine',0,1,mix(.5,.03,k));
      poseSide(v,'Left',lerpStance(crouchL,relaxedL,k));
      poseSide(v,'Right',lerpStance(crouchR,relaxedR,k));
      aim(v,'Head','head_end',0,.98,mix(.18,.03,k));
    }else if(state==='glide'){
      const wave=Math.sin(t*4)*.08;
      aim(v,'Hips','Spine',wave,.75,.75);
      poseSide(v,'Left',[[.09,-.84,-.54],[.03,-.95,-.12],[.95,-.14+wave,.25],[.94,-.05,.2]]);
      poseSide(v,'Right',[[-.09,-.84,-.54],[-.03,-.95,-.12],[-.95,-.14-wave,.25],[-.94,-.05,.2]]);
      aim(v,'Head','head_end',0,.97,.22);
    }else if(state==='damage'){
      // Two stage reaction: recoil from impact, settle into a disappointed stance.
      const recoil=Math.exp(-t*4.5);
      const sway=.24*Math.sin(t*12)*recoil;
      aim(v,'Hips','Spine',sway,1,mix(.23,-.20,recoil));
      poseSide(v,'Left',lerpStance([[.17,-.9,.25],[.04,-1,0],[.67,-.32,.4],[.13,.35,.93]],relaxedL,1-recoil));
      poseSide(v,'Right',lerpStance([[-.14,-.9,-.22],[-.03,-1,0],[-.67,-.32,.4],[-.13,.35,.93]],relaxedR,1-recoil));
      aim(v,'Head','head_end',0,.97,mix(.29,-.09,recoil));
    }else if(state==='victory'){
      // A punch-up celebration, followed by a relaxed shoulder bounce.
      const raise=ease(t/.22), cheer=(.5+.5*Math.sin(t*7.0))*raise;
      aim(v,'Hips','Spine',.035*Math.sin(t*6),1,.04);
      poseSide(v,'Left',relaxedL);
      poseSide(v,'Right',lerpStance(relaxedR,[[-.13,-1,-.08],[-.02,-1,0],[-.72,.34+.44*cheer,.35],[-.26,.95,.18]],raise));
      aim(v,'Head','head_end',-.09*Math.sin(t*3),.99,-.04);
    }else{
      // Subtle weight transfer, asymmetric arms and a curious head glance.
      const weight=.12*Math.sin(t*1.5), glance=.13*Math.sin(t*.88);
      aim(v,'Hips','Spine',weight*.28,1,.025*breathe);
      poseSide(v,'Left',[[.12+weight*.15,-1,.08],[.02,-1,0],[.19,-1,.055*breathe],[.04,-1,.15]]);
      poseSide(v,'Right',[[-.12+weight*.15,-1,-.08],[-.02,-1,0],[-.18,-1,-.055*breathe],[-.04,-1,.12]]);
      aim(v,'Head','head_end',glance*.3,1,.025*breathe);
      const head=bone(v,'Head');head?.rotateY(glance);
    }
  }
  if(v.previous && v.blendDuration>0){
    v.blendTime+=Math.max(0,dt);
    const k=ease(v.blendTime/v.blendDuration);
    v.bones.forEach((b,i)=>{
      b.position.lerp(v.previous![i].position,1-k);
      b.quaternion.slerp(v.previous![i].quaternion,1-k);
      b.scale.lerp(v.previous![i].scale,1-k);
    });
    if(k>=1)v.previous=undefined;
  }else v.previous=undefined;
  // Keep foot contact without flattening the entire animation. Tiny suspension
  // during sprint is visual only; the physics controller owns actual jump height.
  const lift=state==='sprint'?.022*Math.pow(Math.sin(action.time/action.getClip().duration*Math.PI*2),2):0;
  ground(v,state==='jump'||state==='fall'?.025:lift);
}
