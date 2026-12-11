import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,defaultSettings} from '../web/js/engine.js';

// Just enough Web Audio for deck transport: a manual clock and recorded source starts.
function rig(duration=10){
 const starts=[],param=()=>({setTargetAtTime(){},setValueAtTime(){},value:0});
 const node=()=>({connect(){},disconnect(){},gain:param(),frequency:param()});
 const context={currentTime:0,sampleRate:44100,state:'running',createGain:node,createBiquadFilter:node,
  createBufferSource(){const source={...node(),playbackRate:param(),stopped:false,start(_,offset){starts.push(offset);},stop(){this.stopped=true;}};return source;},
  createBuffer:(channels,length,rate)=>({numberOfChannels:channels,length,sampleRate:rate,duration:length/rate,getChannelData:()=>new Float32Array(length)})};
 const engine=new Engine(defaultSettings());engine.context=context;engine.graph={input:{}};
 engine.decks[0].buffer={duration,numberOfChannels:1,length:duration*100,sampleRate:100,getChannelData:()=>new Float32Array(duration*100)};
 return {engine,context,starts,deck:engine.decks[0]};
}
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-9,`${actual} ≠ ${expected}`);

test('pause keeps the playhead, play resumes there and stop rewinds to the loop start',()=>{
 const {engine,context,starts}=rig();
 assert.equal(new Engine(defaultSettings()).deckProgress(0),null);
 near(engine.deckProgress(0),0);
 engine.deck(0,{playing:true});context.currentTime=3;near(engine.deckProgress(0),.3);
 engine.deck(0,{playing:false});context.currentTime=50;near(engine.deckProgress(0),.3);
 engine.deck(0,{playing:true});assert.deepEqual(starts,[0,3]);
 context.currentTime=52;near(engine.deckProgress(0),.5);
 engine.deck(0,{playing:false});engine.rewindDeck(0);near(engine.deckProgress(0),0);
 engine.deck(0,{playing:true});assert.equal(starts.at(-1),0);
 context.currentTime=60;engine.stop();near(engine.deckProgress(0),0);assert.equal(engine.decks[0].source,null);
});

test('rate changes re-anchor the playhead and the loop wraps',()=>{
 const {engine,context,deck}=rig();
 engine.deck(0,{playing:true});context.currentTime=2;
 const source=deck.source;engine.deck(0,{rate:2});
 assert.equal(deck.source,source,'tone and rate edits must not restart the audio');
 context.currentTime=3;near(engine.deckProgress(0),.4);
 engine.deck(0,{rate:.5,gain:.3});context.currentTime=5;near(engine.deckProgress(0),.5);
 engine.deck(0,{rate:1});context.currentTime=12;near(engine.deckProgress(0),.2);
});

test('seeking stays inside the loop; moved loop points pull an outside playhead back',()=>{
 const {engine,context,starts,deck}=rig();
 engine.deck(0,{start:.2,end:.6});
 engine.seekDeck(0,.9);near(engine.deckProgress(0),.599);
 engine.seekDeck(0,0);near(engine.deckProgress(0),.2);
 engine.seekDeck(0,.5);assert.equal(deck.source,undefined,'seeking a paused deck must not start it');
 engine.deck(0,{playing:true});assert.equal(starts.at(-1),5);
 context.currentTime=2;near(engine.deckProgress(0),.3);                 // 5 → 6 wraps to 2, then 3
 const before=deck.source;engine.seekDeck(0,.4);
 assert.notEqual(deck.source,before);assert.equal(before.stopped,true);assert.equal(starts.at(-1),4);
 engine.deck(0,{start:.7,end:.9});assert.equal(starts.at(-1),7);near(engine.deckProgress(0),.7);
});

test('reverse continues from the mirrored position',()=>{
 const {engine,context,starts}=rig();
 engine.deck(0,{playing:true});context.currentTime=3;
 engine.deck(0,{reverse:true});
 near(starts.at(-1),7);near(engine.deckProgress(0),.3);
 context.currentTime=4;near(engine.deckProgress(0),.2);
 engine.deck(0,{playing:false});engine.deck(0,{reverse:false});near(engine.deckProgress(0),.2);
 engine.deck(0,{playing:true});near(starts.at(-1),2);
});
