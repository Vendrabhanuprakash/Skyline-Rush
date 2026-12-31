import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareNova} from '../src/game/novaCharacter';
import {buildCharacterRig, updateCharacterAnimation} from '../src/game/models';
import type {AnimState,PowerUpId,RigSkinId} from '../src/game/types';
const data=readFileSync(new URL('../public/models/nova-runner.glb',import.meta.url));
const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
prepareNova(gltf.scene);
const states:AnimState[]=['idle','run','sprint','jump','fall','land','slide','wallrun_left','wallrun_right','glide','damage','victory'];
const skins:RigSkinId[]=['standard','cobalt_carbon','solar_brass','alpine_ceramic'];
for(const skin of skins) {
 const rig=buildCharacterRig('nova',skin);assert(rig.novaVisual,'Asset must not silently fall back');
 const meshes:THREE.SkinnedMesh[]=[];rig.novaVisual.root.traverse(o=>{if(o instanceof THREE.SkinnedMesh)meshes.push(o);});
 assert(meshes.length>4);assert.equal(rig.novaVisual.bones.length,11);
 let triangles=0;
 for(const mesh of meshes){
  const g=mesh.geometry,w=g.attributes.skinWeight,i=g.attributes.skinIndex;
  triangles+=(g.index?.count??g.attributes.position.count)/3;
  for(let v=0;v<w.count;v++){assert(Math.abs(w.getX(v)+w.getY(v)+w.getZ(v)+w.getW(v)-1)<1e-5);assert(i.getX(v)<11&&i.getY(v)<11&&i.getZ(v)<11&&i.getW(v)<11);}
 }
 assert(triangles<30000 && triangles>10000);
 const effects=new Set<PowerUpId>(['aero_wings','phase_shield','overdrive','flux_boots','crystal_pulse']);
 for(const state of states){
   for(let f=0;f<25;f++)updateCharacterAnimation(rig,state,1/60,.7,effects,f/60);
   rig.root.updateMatrixWorld(true);
   for(const mesh of meshes){
     mesh.skeleton.update(); const p=mesh.geometry.attributes.position;
     for(let i=0;i<p.count;i+=5){
       const v=mesh.getVertexPosition(i,new THREE.Vector3());
       assert(v.toArray().every(Number.isFinite),'Skin deformation must be finite');
       assert(v.length()<3,'Vertex escaped the character bounds');
     }
   }
   assert(rig.shieldDome.visible&&rig.overdriveJets.visible&&rig.magnetRing.visible);
 }
 console.log(skin,triangles,'triangles; 12 poses verified');
}
