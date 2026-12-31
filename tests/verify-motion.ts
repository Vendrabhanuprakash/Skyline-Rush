import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareNova} from '../src/game/novaCharacter';
import {buildCharacterRig,updateCharacterAnimation} from '../src/game/models';
import {SkylineEngine} from '../src/game/engine';
import {createDefaultSaveState} from '../src/game/data';
import type {AnimState,PowerUpId} from '../src/game/types';
Object.defineProperty(globalThis,'self',{value:globalThis,configurable:true});
Object.defineProperty(globalThis,'createImageBitmap',{value:async()=>({width:1024,height:1024,close(){}}),configurable:true});
const data=readFileSync(new URL('../public/models/nova-courier.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
prepareNova(gltf.scene,gltf.animations);
const rig=buildCharacterRig('nova','standard'),visual=rig.novaVisual!;
const effects=new Set<PowerUpId>();
let elapsed=0;
function advance(state:AnimState,frames:number){
 for(let i=0;i<frames;i++){elapsed+=1/60;updateCharacterAnimation(rig,state,1/60,.7,effects,elapsed);}
}
for(const state of ['run','jump','fall','land','glide','damage','victory','idle'] as const){
 advance('run',24);advance(state,5);
 const start=visual.bones.map(b=>b.quaternion.clone());
 advance(state,20);
 const motion=Math.max(...visual.bones.map((b,i)=>b.quaternion.angleTo(start[i])));
 assert(motion>.025,`${state} must have time-varying poses, motion: ${motion}`);
 console.log(state,'joint motion',motion.toFixed(3));
}
advance('run',20);
for(let f=0;f<42;f++){
 advance('slide',1);rig.root.updateMatrixWorld(true);
 for(const mesh of visual.meshes){
  mesh.skeleton.update();const p=mesh.geometry.attributes.position;
  let min=Infinity,max=-Infinity;
  for(let i=0;i<p.count;i+=5){
   const point=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
   min=Math.min(min,point.y);max=Math.max(max,point.y);
  }
  assert(min>-.08&&max<.82,`slide frame ${f}: ${min}…${max}`);
 }
}
// Regression from recorded long run: returning from results must rebuild
// the origin chunks, clear stale VFX and reposition the atmospheric objects.
const e:any=Object.create(SkylineEngine.prototype);
const root=new THREE.Group();
Object.assign(e,{mode:'gameover',playerX:2.8,playerY:2,playerZ:-1200,saveSnapshot:createDefaultSaveState(),
 resultHidden:new Set(),pedestal:new THREE.Mesh(),characterRig:{root},activePowerUps:new Map(),powerUpSet:new Set(),
 skyMesh:new THREE.Group(),cloudGroup:new THREE.Group(),ambientPoints:new THREE.Group(),sunLight:new THREE.DirectionalLight(),
 rimLight:new THREE.DirectionalLight(),particlePool:[new THREE.Sprite()],ringPool:[new THREE.Mesh()],
 particles:[{}],rings:[{}],playerShadow:new THREE.Mesh(),camera:new THREE.PerspectiveCamera(70,1.7,.2,290)});
e.skyMesh.position.z=-1200;e.cloudGroup.position.z=-1100;e.ambientPoints.position.z=-1218;
let rebuild=0;e.resetWorld=(biome:string,tutorial:boolean)=>{assert.equal(biome,e.saveSnapshot.settings.startingBiome);assert.equal(tutorial,false);rebuild++;};
e.setMode('menu');
assert.equal(rebuild,1);assert.equal(e.playerZ,0);assert.equal(e.skyMesh.position.z,0);
assert.equal(e.cloudGroup.position.z,0);assert.equal(e.ambientPoints.position.z,0);
assert.equal(e.particles.length,0);assert.equal(e.rings.length,0);
e.setMode('showcase');assert.equal(rebuild,1,'Opening showroom must not unnecessarily regenerate the world');
assert.equal(e.pedestal.visible,true);
console.log('Motion transitions, 42 slide frames and long-run origin reset: PASS');
