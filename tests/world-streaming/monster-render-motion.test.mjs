import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
import test from 'node:test';import assert from 'node:assert/strict';
import {observeMonsterRenderMotion} from '../../src/game/monsters/monsterRenderMotion.js';
test('every monster follows actual four-direction steps even if facing/server direction changes',()=>{
 for(let buildingId=70001;buildingId<=70010;buildingId++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
 let m=observeMonsterRenderMotion(null,{x:5,y:5,lastMoveTime:900,buildingId},1000,false);assert.equal(m.startedAt,0);
 m=observeMonsterRenderMotion(m,{x:5+dx,y:5+dy,lastMoveTime:1100,direction:{dx:0,dy:-1}},1100,false);assert.deepEqual(m.direction,{dx,dy});assert.equal(m.startedAt,1100);
 const stable=observeMonsterRenderMotion(m,{x:5+dx,y:5+dy,lastMoveTime:1200,direction:{dx:-dx,dy:-dy},lastAttackTime:1200},1300,false);assert.deepEqual(stable.direction,{dx,dy});assert.equal(stable.startedAt,1100);assert.equal(stable,m);
 }
});
test('wrap seam is one step, teleports/initial snapshots never animate a false step',()=>{
 const a=observeMonsterRenderMotion(null,{x:999,y:8},1000,true);const b=observeMonsterRenderMotion(a,{x:0,y:8,lastMoveTime:1100},1100,true);assert.deepEqual(b.direction,{dx:1,dy:0});assert.equal(b.startedAt,1100);
 const c=observeMonsterRenderMotion(b,{x:50,y:50,lastMoveTime:1200},1200,true);assert.equal(c.startedAt,0);
});

test('all seven renderer branches select walk clips independently of attack-facing changes',()=>{
 const s=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');const starts=[...s.matchAll(/const walkDir = renderMonsterMotion\?\.direction;/g)];assert.equal(starts.length,7);
 for(const hit of starts){
  const sentinel = s.slice(hit.index, hit.index + 240).includes('walkStart')
   ? '                        if (!santaWalk && lastAttackTime'
   : '                        let frameIndex';
  const end=s.indexOf(sentinel,hit.index);assert.ok(end>hit.index);const code=s.slice(hit.index,end);assert.doesNotMatch(code,/\blastDir\b/);
  for(const direction of [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}]){
   let previous;for(const facing of [{dx:1,dy:0},{dx:0,dy:-1}]){const c={renderMonsterMotion:{direction,startedAt:1000},santaWalk:null,santaFrameUrl:null,getPlaybackFrameIndex:()=>0,lastDir:facing,playOnce:false,lastMoveTime:1000,lastAttackTime:1020,now:1050,animStartTime:0,playbackMultiplier:1,frames:[],MONSTER_WALK_DURATION_MULTIPLIER:1.5,SANTA_FPS:30,getPlaybackDurationMs:()=>3000,isBronekurWalking:false,bronekurSelectedWalkFrames:null};
    for(const id of code.matchAll(/\b([A-Za-z]+Walk[A-Za-z]+Frames)\b/g))c[id[1]]=[id[1]];
    c.customSpec={fps:25,walkRightFrames:['right'],walkLeftFrames:['left'],walkTopFrames:['top'],walkBottomFrames:['bottom']};
    vm.runInNewContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);if (sentinel.includes('santaWalk')) {
     assert.deepEqual(c.santaWalk.direction,direction);
     assert.ok(c.santaFrameUrl);
     if(previous)assert.equal(c.santaFrameUrl,previous);
     previous=c.santaFrameUrl;
    } else {
     assert.equal(c.playOnce,true);assert.equal(c.animStartTime,1000);if(previous)assert.equal(c.frames[0],previous);previous=c.frames[0];
    }
   }
  }
 }
});

test('a delayed Bone Steward patrol update still plays one full visible step', () => {
    const before = observeMonsterRenderMotion(null, { x: 5, y: 5 }, 1000, false, true);
    const update = { x: 5, y: 6, lastMoveTime: 1200 };
    const motion = observeMonsterRenderMotion(before, update, 2300, false, true);
    assert.deepEqual(motion.direction, { dx: 0, dy: 1 });
    assert.equal(motion.startedAt, 2300);
    assert.equal(observeMonsterRenderMotion(motion, update, 2400, false, true), motion);
});
