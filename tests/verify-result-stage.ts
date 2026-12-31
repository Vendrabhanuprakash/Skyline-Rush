import assert from 'node:assert/strict';
import {chooseResultStage,hasFlatResultDeck,resultCameraCorridor,type ResultBlocker} from '../src/game/resultStage';
import {generateChunk,resetEntityIds} from '../src/game/procedural';
import {SeededRng} from '../src/game/rng';
import {LANE_WIDTH} from '../src/game/data';
import type {GeneratedChunk} from '../src/game/types';

let checked=0,hidden=0,furthest=0;
for(let seed=1;seed<=12;seed++){
  resetEntityIds();
  const rng=new SeededRng(seed*877);
  const chunks:GeneratedChunk[]=[];
  let worldZ=14,safe=0;
  for(let i=0;i<45;i++){
    const c=generateChunk(i,worldZ,'sky_gardens',rng,safe,false);
    worldZ-=c.length;safe=c.safePathLanes.at(-1)??0;chunks.push(c);
  }
  for(let i=0;i<chunks.length;i++){
    const loaded=chunks.slice(Math.max(0,i-1),i+5);
    const blockers:ResultBlocker[]=loaded.flatMap(c=>c.obstacles.map(o=>({
      minX:o.lane*LANE_WIDTH-o.width*.5-(o.moveAmp??0),maxX:o.lane*LANE_WIDTH+o.width*.5+(o.moveAmp??0),
      minZ:c.worldZStart-o.z-o.length*.5,maxZ:c.worldZStart-o.z+o.length*.5
    })));
    const c=chunks[i];
    const impactPoints=[...c.obstacles.map(o=>({x:o.lane*LANE_WIDTH,z:c.worldZStart-o.z})),...c.deckGaps.map(g=>({x:0,z:c.worldZStart-(g.zStart+g.zEnd)*.5})),
      ...c.ramps.map(r=>({x:r.lane*LANE_WIDTH,z:c.worldZStart-r.z-r.length*.5})),
      {x:-4.55,z:c.worldZStart-c.length*.5},{x:4.55,z:c.worldZStart-c.length*.5}];
    for(const impact of impactPoints){
      const stage=chooseResultStage(loaded,blockers,impact.x,impact.z);
      assert(stage,'A flat results stage must be available');
      assert(hasFlatResultDeck(loaded,stage.x,stage.z),'Stage may not stand over a gap or unloaded terrain');
      const view=resultCameraCorridor(stage.x,stage.z);
      for(const [i,b] of blockers.entries()){
        const overlaps=b.minX<view.maxX&&b.maxX>view.minX&&b.minZ<view.maxZ&&b.maxZ>view.minZ;
        assert(!overlaps||stage.obscurers.includes(i),'No surviving blocker may cross the result camera corridor');
      }
      for(const chunk of loaded)for(const r of chunk.ramps){
        const minX=r.lane*LANE_WIDTH-1.35,maxX=r.lane*LANE_WIDTH+1.35;
        const minZ=chunk.worldZStart-r.z-r.length-.3,maxZ=chunk.worldZStart-r.z+.3;
        assert(!(minX<view.maxX&&maxX>view.minX&&minZ<view.maxZ&&maxZ>view.minZ),'Result camera corridor must be clear of ramps');
      }
      checked++;hidden+=stage.obscurers.length;furthest=Math.max(furthest,Math.abs(stage.z-impact.z));
    }
  }
}
console.log({checked,hidden,furthest,passed:true});
