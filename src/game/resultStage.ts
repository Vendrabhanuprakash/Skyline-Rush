import { DECK_WIDTH, LANE_WIDTH } from './data';
import type { GeneratedChunk } from './types';

/** A result-screen-only location; never used for collision or player movement. */
export interface ResultStage {
  x: number;
  z: number;
  obscurers: number[];
}
export interface ResultBlocker { minX:number; maxX:number; minZ:number; maxZ:number; }
const FOOT_MARGIN=.85;
const CAMERA_REACH=5.5;
const intersects = (a:ResultBlocker,b:ResultBlocker) =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

export function hasFlatResultDeck(chunks:readonly GeneratedChunk[],x:number,z:number) {
  if(Math.abs(x)+FOOT_MARGIN>DECK_WIDTH*.5-.45)return false;
  // Both sides of the feet must be over actual, contiguous flat bridge deck.
  for(const zz of [z-FOOT_MARGIN,z,z+FOOT_MARGIN]){
    const c=chunks.find(c=>zz<=c.worldZStart && zz>=c.worldZStart-c.length);
    if(!c)return false;
    const local=c.worldZStart-zz;
    if(c.deckGaps.some(g=>local>=g.zStart && local<=g.zEnd))return false;
  }
  return !chunks.some(c=>c.deckGaps.some(g=>z+FOOT_MARGIN>=c.worldZStart-g.zEnd && z-FOOT_MARGIN<=c.worldZStart-g.zStart));
}

export function resultCameraCorridor(x:number,z:number):ResultBlocker {
  return {minX:x-1.05,maxX:x+2.05,minZ:z-1.1,maxZ:z+CAMERA_REACH};
}

/**
 * Find a flat, supported deck patch with a clear camera corridor. Prefer a
 * nearby position behind the impact; allow another lane if that is clearer.
 * Only if all nearby flat patches are obstructed, hide the result-only
 * foreground blockers, without altering any obstacle data or hit state.
 */
export function chooseResultStage(chunks:readonly GeneratedChunk[],blockers:readonly ResultBlocker[],playerX:number,playerZ:number):ResultStage | undefined {
  const ramps:ResultBlocker[]=chunks.flatMap(c=>c.ramps.map(r=>({
    minX:r.lane*LANE_WIDTH-1.35,maxX:r.lane*LANE_WIDTH+1.35,
    minZ:c.worldZStart-r.z-r.length-.3,maxZ:c.worldZStart-r.z+.3
  })));
  const candidates: {stage:ResultStage;cost:number}[]=[];
  // Dense search spanning the immediate crash area (including all lanes).
  // In the rare case of a large gap, the loaded chunks provide additional candidates.
  const zs=new Set<number>();
  for(let d=2;d<=22;d+=.75){zs.add(playerZ+d);zs.add(playerZ-d);}
  for(const c of chunks){
    for(let offset=2;offset<c.length-1;offset+=2)zs.add(c.worldZStart-offset);
  }
  for(const z of zs){
    for(const x of [-LANE_WIDTH,0,LANE_WIDTH]){
      if(!hasFlatResultDeck(chunks,x,z))continue;
      const corridor=resultCameraCorridor(x,z);
      if(ramps.some(r=>intersects(r,corridor)))continue;
      const obscurers:number[]=[];
      blockers.forEach((b,i)=>{if(intersects(b,corridor))obscurers.push(i);});
      const cost=Math.abs(z-playerZ)+Math.abs(x-playerX)*.7+(z<playerZ?4:0)+obscurers.length*18;
      candidates.push({stage:{x,z,obscurers},cost});
    }
  }
  candidates.sort((a,b)=>a.cost-b.cost);
  return candidates[0]?.stage;
}
