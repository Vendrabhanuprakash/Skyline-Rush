import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareNova} from '../src/game/novaCharacter';
import {buildCharacterRig, updateCharacterAnimation} from '../src/game/models';
import type {AnimState,PowerUpId,RigSkinId} from '../src/game/types';
// Node structural tests don't decode textures; browser smoke test does.
Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:1024,height:1024,close(){}}),configurable:true});
const data=readFileSync(new URL('../public/models/nova-courier.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
prepareNova(gltf.scene,gltf.animations);
const states:AnimState[]=['idle','run','sprint','jump','fall','land','slide','wallrun_left','wallrun_right','glide','damage','victory'];
const skins:RigSkinId[]=['standard','cobalt_carbon','solar_brass','alpine_ceramic'];
for(const skin of skins) {
 const rig=buildCharacterRig('nova',skin);assert(rig.novaVisual,'Asset must not silently fall back');
 const meshes:THREE.SkinnedMesh[]=[];rig.novaVisual.root.traverse(o=>{if(o instanceof THREE.SkinnedMesh)meshes.push(o);});
 assert(meshes.length===1);assert.equal(rig.novaVisual.bones.length,24);
 let triangles=0;
 for(const mesh of meshes){
  const g=mesh.geometry,w=g.attributes.skinWeight,i=g.attributes.skinIndex;
  triangles+=(g.index?.count??g.attributes.position.count)/3;
  for(let v=0;v<w.count;v++){assert(Math.abs(w.getX(v)+w.getY(v)+w.getZ(v)+w.getW(v)-1)<1e-5);assert(i.getX(v)<24&&i.getY(v)<24&&i.getZ(v)<24&&i.getW(v)<24);}
 }
 assert.equal(triangles,26999);
 assert.equal(rig.novaVisual.actions.size,3);
 const effects=new Set<PowerUpId>(['aero_wings','phase_shield','overdrive','flux_boots','crystal_pulse']);
 for(const state of states){
   for(let f=0;f<25;f++)updateCharacterAnimation(rig,state,1/60,.7,effects,f/60);
   rig.root.updateMatrixWorld(true);
   let minY=Infinity,maxY=-Infinity;
   for(const mesh of meshes){
     mesh.skeleton.update(); const p=mesh.geometry.attributes.position;
     for(let i=0;i<p.count;i+=5){
       const v=mesh.getVertexPosition(i,new THREE.Vector3());
       assert(v.toArray().every(Number.isFinite),'Skin deformation must be finite');
       
       v.applyMatrix4(mesh.matrixWorld);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);
     }
   }
   if(state==='slide'){console.log('slide bounds',minY,maxY);assert(minY>-.08,'Slide clips through floor');assert(maxY<.82,'Slide visual exceeds collision clearance');} else {assert(minY>-.10,'Pose clips through floor');assert(maxY<2.2,'Pose exceeds character bounds');}
   assert(rig.shieldDome.visible&&rig.overdriveJets.visible&&rig.magnetRing.visible);
 }
 console.log(skin,triangles,'triangles; 12 poses, 2 imported clips + neutral pose and slide clearance verified');
}
