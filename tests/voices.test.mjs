import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,INSTRUMENTS,STYLES,defaultSettings,patternEvents,randomizePreset} from '../web/js/engine.js';

/** Just enough Web Audio to follow which nodes and buffers the voices create and release. */
function recorder(){
 const nodes=[],buffers=[],schedule=()=>{},param=()=>({value:0,setValueAtTime:schedule,setTargetAtTime:schedule,linearRampToValueAtTime:schedule,exponentialRampToValueAtTime:schedule});
 const node=()=>{const made={gain:param(),frequency:param(),detune:param(),Q:param(),playbackRate:param(),links:0,connect(){this.links++;},disconnect(){this.links=0;},start(...at){this.started=at;},stop(){},setPeriodicWave(){}};nodes.push(made);return made;};
 return {nodes,buffers,currentTime:0,sampleRate:44100,createGain:node,createBiquadFilter:node,createOscillator:node,createBufferSource:node,createWaveShaper:node,createPeriodicWave:()=>({}),
  createBuffer(numberOfChannels,length,sampleRate){const data=Array.from({length:numberOfChannels},()=>new Float32Array(length)),buffer={numberOfChannels,length,sampleRate,duration:length/sampleRate,getChannelData:ch=>data[ch]};buffers.push(buffer);return buffer;}};
}

test('one step yields exactly its part of the bar',()=>{
 const settings=defaultSettings();
 for(const style of Object.keys(STYLES))for(const seed of [1,42,98765]){
  randomizePreset(settings,style,seed);
  for(let bar=0;bar<4;bar++){
   const events=patternEvents(settings,bar);
   for(let step=0;step<16;step++)assert.deepEqual(patternEvents(settings,bar,step),events.filter(event=>event.step===step));
  }
 }
});

test('every patch reuses one noise loop and lets go of all its nodes when the note ends',()=>{
 const context=recorder(),engine=new Engine(),lanes=INSTRUMENTS.classic.lanes;
 engine.context=context;engine.graph={channels:Object.fromEntries(lanes.map(lane=>[lane,{}]))};
 for(const [voice,{lanes}] of Object.entries(INSTRUMENTS))for(const instrument of lanes)for(let hit=0;hit<3;hit++)engine.trigger({instrument,voice,duration:.3},hit*.01);
 assert.equal(context.buffers.length,1);
 const noises=context.nodes.filter(node=>node.buffer);
 assert(noises.length>20&&noises.every(({buffer,loop,started:[,offset]})=>loop&&buffer===context.buffers[0]&&offset>=0&&offset<buffer.duration&&Math.abs(offset*44100-Math.round(offset*44100))<1e-6));
 assert.equal(new Set(noises.map(({started:[,offset]})=>offset)).size,3,'hits at different times sound different, simultaneous renders repeat');
 for(const {sources} of [...engine.active])sources.find(source=>source.onended).onended();
 assert.equal(engine.active.size,0);assert(context.nodes.every(node=>node.links===0));
});

test('reverse turns the decoded audio around in place and copies only what the other deck also plays',()=>{
 const context=recorder(),engine=new Engine(),[a,b]=engine.decks,audio=context.createBuffer(2,1000,1000),forward=Float32Array.from({length:1000},(_,i)=>i),backward=forward.slice().reverse();
 for(let ch=0;ch<2;ch++)audio.getChannelData(ch).set(forward);
 engine.context=context;engine.graph={input:{}};a.buffer=b.buffer=audio;
 engine.deck(0,{playing:true,reverse:true});engine.deck(1,{playing:true});
 assert.equal(context.buffers.length,2);
 for(let ch=0;ch<2;ch++){assert.deepEqual(a.source.buffer.getChannelData(ch),backward);assert.deepEqual(b.source.buffer.getChannelData(ch),forward);}
 for(let i=0;i<3;i++){engine.deck(1,{reverse:true});assert.deepEqual(b.source.buffer.getChannelData(1),backward);engine.deck(1,{reverse:false});assert.deepEqual(b.source.buffer.getChannelData(1),forward);}
 engine.deck(0,{reverse:false});assert.deepEqual(a.source.buffer.getChannelData(0),forward);
 assert.equal(context.buffers.length,2,'turning back and forth allocates nothing');
});
