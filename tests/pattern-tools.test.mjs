import test from 'node:test';
import assert from 'node:assert/strict';
import {shiftPattern,euclidPattern,randomPattern,STEPS} from '../web/js/pattern-tools.js';

const steps=pattern=>pattern.flatMap((on,i)=>on?[i]:[]);
const from=list=>Array.from({length:STEPS},(_,i)=>list.includes(i));

test('shifting rotates around the bar without mutating or losing hits',()=>{
 const pattern=from([0,5,15]),copy=pattern.slice();
 assert.deepEqual(steps(shiftPattern(pattern,1)),[0,1,6]);
 assert.deepEqual(steps(shiftPattern(pattern,-1)),[4,14,15]);
 assert.deepEqual(shiftPattern(shiftPattern(pattern,7),-7),pattern);
 assert.deepEqual(shiftPattern(pattern,16),pattern);assert.deepEqual(shiftPattern(pattern,-35),shiftPattern(pattern,-3));
 assert.deepEqual(pattern,copy);
});

test('even spreading yields exactly the requested hits, starting on the downbeat',()=>{
 assert.deepEqual(steps(euclidPattern(4)),[0,4,8,12]);
 assert.deepEqual(steps(euclidPattern(8)),[0,2,4,6,8,10,12,14]);
 assert.deepEqual(steps(euclidPattern(3)),[0,6,11]);
 assert.deepEqual(steps(euclidPattern(0)),[]);
 for(let hits=0;hits<=STEPS;hits++){
  const pattern=euclidPattern(hits),on=steps(pattern);
  assert.equal(pattern.length,STEPS);assert.equal(on.length,hits);
  // Maximally even: gaps between neighbouring hits differ by at most one step.
  const gaps=on.map((step,i)=>(on[(i+1)%on.length]-step+STEPS)%STEPS||STEPS);
  if(hits)assert(Math.max(...gaps)-Math.min(...gaps)<=1,`${hits}: ${gaps}`);
 }
 for(const bad of [-1,17,1.5,NaN,'4',undefined])assert.throws(()=>euclidPattern(bad),/Hits must be/);
});

test('random patterns are lane-shaped booleans driven only by the supplied source',()=>{
 const sequence=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 for(const lane of ['kick','snare','hat','bass','lead','pad']){
  const pattern=randomPattern(lane,sequence(7));
  assert.equal(pattern.length,STEPS);assert(pattern.every(x=>typeof x==='boolean'));
  assert.deepEqual(pattern,randomPattern(lane,sequence(7)));
  assert.deepEqual(steps(randomPattern(lane,()=>.999)),[]);
 }
 assert.deepEqual(steps(randomPattern('kick',()=>.5)),[0,4,8,12]);
 assert.deepEqual(steps(randomPattern('snare',()=>.5)),[4,12]);
 assert.deepEqual(steps(randomPattern('pad',()=>0)),[0,4,8,12]);
 for(const lane of ['constructor','__proto__','cowbell'])assert.throws(()=>randomPattern(lane),/Unknown lane/);
});
