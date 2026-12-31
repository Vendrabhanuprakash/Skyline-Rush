import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterRig } from './models';
import type { AnimState, RigSkinId } from './types';
import { RIG_SKINS } from './data';

// Grab3D Hoodie Teen, CC0; original textured, skinned mesh and walk/run
// animations, decimated to a browser-friendly 27k triangle LOD.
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
}

// Preserve skin, hair and the fabric texture; tint only green hoodie and blue denim.
function finishMaterial(source:THREE.Material, skin:RigSkinId){
  const mat=source.clone() as THREE.MeshStandardMaterial;
  mat.roughness=.88;mat.metalness=0;mat.normalScale.setScalar(.55);
  const finish=RIG_SKINS.find(x=>x.id===skin);
  if(skin!=='standard' && finish){
    const primary=new THREE.Color(finish.primaryColor),accent=new THREE.Color(finish.accentColor);
    mat.onBeforeCompile=shader=>{
      shader.uniforms.novaPrimary={value:primary};shader.uniforms.novaAccent={value:accent};
      shader.fragmentShader='uniform vec3 novaPrimary; uniform vec3 novaAccent;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float greenMask = smoothstep(0.015, 0.09, diffuseColor.g-diffuseColor.r) * smoothstep(-0.025,0.055,diffuseColor.g-diffuseColor.b);
        float blueMask = smoothstep(0.015,0.09,diffuseColor.b-diffuseColor.r) * smoothstep(0.0,0.07,diffuseColor.b-diffuseColor.g);
        float lum=dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
        diffuseColor.rgb=mix(diffuseColor.rgb,novaPrimary*(0.35+1.1*lum),greenMask);
        diffuseColor.rgb=mix(diffuseColor.rgb,novaAccent*(0.35+1.1*lum),blueMask*0.8);`);
    };
    mat.customProgramCacheKey=()=>skin;
  }
  return mat;
}

const bone=(v:NovaVisual,name:string)=>v.bones.find(b=>b.name===name);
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
  const visual:NovaVisual={root,bones,mixer,actions,model,meshes,samples};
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

export function poseNova(v:NovaVisual,rig:CharacterRig,state:AnimState,dt:number,speed:number){
  const stride=state==='run'||state==='sprint'||state.startsWith('wallrun');
  const action=v.actions.get(stride?'run':'neutral')!;
  if(v.current!==action){
    v.current?.stop();action.reset().setEffectiveWeight(1).play();v.current=action;
  }
  // The source run loop lasts 0.625s. Keep believable cadence instead of fast-forwarding it.
  action.timeScale=stride?(state==='sprint'?1.24:1.02)+speed*.18:1;
  v.mixer.update(Math.max(0,dt));
  v.state=state;
  v.root.position.set(0,0,0);v.root.rotation.set(0,Math.PI,0);v.root.scale.setScalar(1);
  if(stride){
    v.root.rotation.z=-rig.bodyPivot.rotation.z;
  }else{
    // Neutral clip is evaluated afresh each frame. Pose directions refer to
    // the actual imported bones, not the removed primitive mannequin.
    const t=rig.stateTime;
    const stance = (side:string,thigh:number[],shin:number[],arm:number[],fore:number[])=>{
      aim(v,side+'UpLeg',side+'Leg',...thigh as [number,number,number]);
      aim(v,side+'Leg',side+'Foot',...shin as [number,number,number]);
      aim(v,side+'Arm',side+'ForeArm',...arm as [number,number,number]);
      aim(v,side+'ForeArm',side+'Hand',...fore as [number,number,number]);
    };
    const breathe=Math.sin(t*2.4)*.03;
    if(state==='slide'){
      aim(v,'Hips','Spine',0,.25,-.97);
      stance('Left',[.07,-.18,.98],[0,-.08,1],[.30,-.65,.6],[.02,.15,.98]);
      stance('Right',[-.13,.34,.9],[0,-.93,.36],[-.36,-.55,.5],[-.05,.15,.98]);
    }else if(state==='jump'||state==='fall'||state==='land'){
      const land=state==='land';
      aim(v,'Hips','Spine',0,1,land?.33:.10);
      stance('Left',[.05,land?-.5:-.60,.8],[0,-.8,-.6],[.28,-.35,.84],[0,.48,.88]);
      stance('Right',[-.05,land?-.5:-.85,land?.8:-.35],[0,-.85,-.5],[-.28,-.37,.84],[0,.5,.85]);
    }else if(state==='glide'){
      aim(v,'Hips','Spine',0,.75,.75);
      stance('Left',[.08,-.85,-.5],[0,-1,0],[.98,-.12,.05],[.98,-.08,.05]);
      stance('Right',[-.08,-.85,-.5],[0,-1,0],[-.98,-.12,.05],[-.98,-.08,.05]);
    }else{
      const stagger=state==='damage'?.16*Math.sin(t*10)*Math.exp(-t*4):0;
      aim(v,'Hips','Spine',stagger,1,state==='damage'?.14:breathe);
      stance('Left',[.12,-1,.03],[.02,-1,0],[.18,-1,breathe],[.05,-1,.12]);
      stance('Right',[-.12,-1,-.03],[-.02,-1,0],[-.18,-1,-breathe],[-.05,-1,.12]);
      if(state==='damage'){
        // A short recoil settles into a disappointed, relaxed head-down stance.
        aim(v,'Head','head_end',0,.94,.28);
        aim(v,'LeftForeArm','LeftHand',.06,-.95,.25);
        aim(v,'RightForeArm','RightHand',-.06,-.95,.25);
      }else if(state==='victory'){
        aim(v,'RightArm','RightForeArm',-.82,.30,.20);aim(v,'RightForeArm','RightHand',-.27+.13*Math.sin(t*5),.95,.16);
      }
    }
  }
  ground(v,state==='jump'||state==='fall'?.025:0);
}
