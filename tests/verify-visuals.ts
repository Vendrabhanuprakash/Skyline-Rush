import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCharacterRig, buildCrystalMesh, updateCharacterAnimation, buildLowBarrier, buildHighBarrier, buildBlockade, buildVentStack } from '../src/game/models';
import type { AnimState, CharacterId, PowerUpId } from '../src/game/types';

const chars: CharacterId[] = ['nova','atlas','iris','zephyr'];
const states: AnimState[] = ['idle','run','sprint','jump','fall','land','slide','wallrun_left','wallrun_right','glide','damage','victory'];
const powers = new Set<PowerUpId>(['crystal_pulse','phase_shield','aero_wings','overdrive','flux_boots']);
let meshes = 0;
function verify(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  group.traverse(obj => {
    assert(obj.matrixWorld.elements.every(Number.isFinite), 'Non-finite world transform');
    if (!(obj instanceof THREE.Mesh)) return;
    meshes++;
    const positions = obj.geometry.getAttribute('position');
    assert(positions && positions.count > 0, 'Missing mesh positions');
    for (let i=0; i<positions.count; i++) {
      assert(Number.isFinite(positions.getX(i)) && Number.isFinite(positions.getY(i)) && Number.isFinite(positions.getZ(i)), 'Non-finite mesh vertex');
    }
  });
}
for(const c of chars){
  const rig=buildCharacterRig(c);
  verify(rig.root);
  for(const state of states){
    for(let frame=0;frame<60;frame++) updateCharacterAnimation(rig,state,1/60,.65,powers,frame/60);
    verify(rig.root);
    assert(rig.shieldDome.visible && rig.magnetRing.visible && rig.overdriveJets.visible);
  }
  updateCharacterAnimation(rig,'idle',1/60,0,new Set(),0);
  assert(!rig.shieldDome.visible && !rig.magnetRing.visible && !rig.overdriveJets.visible);
}
for(const core of [false,true]){
  const gem=buildCrystalMesh(core);
  verify(gem);
  const first=gem.children[0] as THREE.Mesh;
  const pos=first.geometry.getAttribute('position');
  const normal=first.geometry.getAttribute('normal');
  for(let i=0;i<pos.count;i+=3){
    const center=new THREE.Vector3().fromBufferAttribute(pos,i).add(new THREE.Vector3().fromBufferAttribute(pos,i+1)).add(new THREE.Vector3().fromBufferAttribute(pos,i+2)).divideScalar(3);
    const n=new THREE.Vector3().fromBufferAttribute(normal,i);
    assert(center.dot(n)>0,'Crystal facet has inward or degenerate normal');
  }
}
const tex=new THREE.CanvasTexture({} as HTMLCanvasElement);
for (const group of [buildLowBarrier('#ffae32',tex),buildHighBarrier('#1fdbc9',tex),buildBlockade(0xffae32,tex),buildVentStack('#d0cacf','#1fdbc9').group]) verify(group);
console.log(`Visual geometry & animation: PASS — ${chars.length} couriers × ${states.length} states, both gems, obstacle models; ${meshes} mesh checks.`);
