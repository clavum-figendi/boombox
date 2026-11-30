import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { defaultSettings, randomizePreset, STYLES } from '../web/js/engine.js';
import { normalizeSettings,normalizeTrack,assetId,encodeBundle,decodeBundle,encodeLink,decodeLink,LIMITS,MAX_LINK_RAW } from '../web/js/track-format.js';
import { gzipSync } from '../web/vendor/fflate.js';
const track=()=>({format:'boombox-track',version:1,title:'低音 🎵 café',settings:defaultSettings(),code:'not compiled yet { ☃',parts:{groove:true,code:false,decks:[true,false]},decks:[null,null],crossfade:0,assets:[]});
async function sample() {
  const t=track(); const blob=new Blob([new Uint8Array([82,73,70,70,4,0,0,0,87,65,86,69])],{type:'audio/wav'}); const id=await assetId(blob);
  t.assets=[{id,name:'sample 🎵.wav',type:'audio/wav',size:blob.size}];
  t.decks[0]={assetId:id,gain:0,rate:1,cutoff:20000,low:0,mid:0,high:0,start:0,end:1,reverse:false};
  return {t,blob,id,assets:new Map([[id,blob]])};
}
const fragment=raw=>'#bbx=1.'+Buffer.from(gzipSync(raw,{mtime:0})).toString('base64url');
test('settings exactly preserve current conventions, mute zero, classic legacy instruments',()=>{
  const x=normalizeSettings({style:'techno',bpm:300.5,master:0,channels:{kick:{gain:0,decay:.001}},autoplay:true,freshVisits:true});
  assert.equal(x.bpm,240);assert.equal(x.master,0);assert.equal(x.channels.kick.gain,0);assert.equal(x.channels.kick.decay,.03);assert.equal(x.channels.kick.instrument,'classic');assert.equal(x.autoplay,undefined);
  assert.deepEqual(normalizeSettings(x),x);
});
test('normalization whitelists fields, deep copies and rejects prototypes/cycles/exotics',()=>{
  const t=track(); t.autoplay=true;t.settings.freshVisits=true;t.permissions={microphone:true};
  const n=normalizeTrack(t);assert.equal(n.permissions,undefined);assert.equal(n.settings.freshVisits,undefined);n.settings.patterns.kick[0]=!t.settings.patterns.kick[0];assert.notDeepEqual(n.settings.patterns.kick,t.settings.patterns.kick);
  const p=JSON.parse(JSON.stringify(t).replace('"version":1','"version":1,"__proto__":{"polluted":true}'));assert.equal(normalizeTrack(p).polluted,undefined);assert.equal({}.polluted,undefined);
  t.loop=t;assert.throws(()=>normalizeTrack(t),/acyclic/);delete t.loop;
  for(const v of [new Date(),Object.create({evil:true}),Object.setPrototypeOf([],null)]) {t.extra=v;assert.throws(()=>normalizeTrack(t));}
  delete t.extra;Object.defineProperty(t,'getter',{get(){throw new Error('getter executed');},enumerable:true});assert.throws(()=>normalizeTrack(t),/Accessors/);
});
test('strict schema and reference validation',async()=>{
  const {t}=await sample();
  for(const mutate of [x=>x.title='x'.repeat(101),x=>x.code='x'.repeat(64001),x=>x.version=2,x=>x.crossfade=Infinity,x=>x.decks[0].gain=NaN,x=>x.decks[0].end=.001,x=>x.decks[0].assetId='f'.repeat(64),x=>x.assets.push(x.assets[0]),x=>x.assets[0].type='text/html',x=>x.assets[0].size=40*1024*1024+1]) {const x=structuredClone(t);mutate(x);assert.throws(()=>normalizeTrack(x));}
});
test('bundle roundtrip with actual SHA-256 bytes and Unicode',async()=>{
  const {t,blob,id,assets}=await sample();assert.equal(id,createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex'));
  const bundle=await encodeBundle(t,assets);assert.equal(bundle.type,'application/octet-stream');assert.equal(await bundle.slice(0,5).text(),'BBX1\n');
  const decoded=await decodeBundle(bundle);assert.deepEqual(decoded.track,normalizeTrack(t));assert(decoded.assets instanceof Map);assert.equal(await assetId(decoded.assets.get(id)),id);
  await assert.rejects(encodeBundle(t,new Map()),/Missing/);await assert.rejects(encodeBundle(t,new Map([[id,new Blob(['bad'])]])),/size/);
  await assert.rejects(encodeBundle(t,new Map([[id,new Blob([new Uint8Array(blob.size)])]])),/hash/);
  await assert.rejects(encodeBundle(t,{}),/Map/);
  for(const b of [bundle.slice(0,8),bundle.slice(0,bundle.size-1),new Blob([bundle,'extra']),new Blob(['WRONG\n'])]) await assert.rejects(decodeBundle(b));
});
test('bundle metadata length/count/size preflight prevents large reads',async()=>{
  const header=new Uint8Array(9);header.set(new TextEncoder().encode('BBX1\n'));new DataView(header.buffer).setUint32(5,0xffffffff,true);await assert.rejects(decodeBundle(new Blob([header])));
  class Huge extends Blob { get size(){return LIMITS.maxBundleBytes+1;} arrayBuffer(){throw new Error('read forbidden');} }
  await assert.rejects(decodeBundle(new Huge()),/size/);
  const {t,id}=await sample();t.assets[0].size=1;const m=new TextEncoder().encode(JSON.stringify({track:t,files:[{id,size:1},{id,size:1}]}));new DataView(header.buffer).setUint32(5,m.length,true);await assert.rejects(decodeBundle(new Blob([header,m,'aa'])),/Repeated|manifest/);
});
test('deterministic links roundtrip without compression browser APIs',async()=>{
  const {t,assets,id}=await sample(); const a=await encodeLink(t,assets),b=await encodeLink(t,assets);assert.equal(a.url,b.url);assert(a.includesAudio);assert.equal(a.length,a.url.length);assert(a.url.includes('#bbx=1.'));assert(!a.url.includes('?'));
  const r=await decodeLink(a.url);assert.deepEqual(r.track,normalizeTrack(t));assert.equal(await assetId(r.assets.get(id)),id);
  const bare=await encodeLink(t,new Map(),{includeAudio:false});assert.deepEqual(bare.missing,[id]);assert(!bare.includesAudio);const missing=await decodeLink(new URL(bare.url).hash);assert.equal(missing.assets.size,0);assert.deepEqual(missing.track.assets,t.assets);
  await assert.rejects(encodeLink(t,new Map()),e=>e.code==='TOO_LARGE');
});
test('recipe links roundtrip when the gzip trailer crosses a streaming boundary',async()=>{
  // These app-generated recipes end DEFLATE before the final 64-byte input push.
  for(const [seed,style] of [[11,'psytrance'],[18,'dnb'],[21,'hardcore'],[36,'breakbeat']]) {
    const t=track();t.title='Track '+seed;t.code='';t.parts.decks=[false,false];
    randomizePreset(t.settings,style,seed);
    const link=await encodeLink(t,new Map());
    assert.deepEqual((await decodeLink(link.url)).track,normalizeTrack(t));
  }
});
test('seeded recipe links exercise all gzip input boundary residues',async()=>{
  const residues=new Set(),styles=Object.keys(STYLES);
  for(let seed=1;seed<=512;seed++) {
    const t=track();t.title='Track '+seed;
    t.code=Array.from({length:seed%256},(_,i)=>String.fromCharCode(33+(Math.imul(seed,i+1)>>>0)%90)).join('');
    randomizePreset(t.settings,styles[seed%styles.length],seed);
    const link=await encodeLink(t,new Map());
    residues.add(Buffer.from(new URL(link.url).hash.slice(7),'base64url').length%64);
    assert.deepEqual((await decodeLink(link.url)).track,normalizeTrack(t));
  }
  assert.equal(residues.size,64);
});
test('too-large links never silently omit required audio',async()=>{
  const t=track(); const blob=new Blob([new Uint8Array(LIMITS.maxInlineAudioBytes+1)]);const id=await assetId(blob);t.assets=[{id,name:'big',type:'application/octet-stream',size:blob.size}];
  await assert.rejects(encodeLink(t,new Map([[id,blob]])),e=>e.code==='TOO_LARGE');
  assert.equal((await encodeLink(t,new Map(),{includeAudio:false})).includesAudio,false);
});
test('full URL limit rejects incompressible code and invalid share base URLs',async()=>{
  const t=track();let seed=123456789;const bytes=new Uint8Array(30000);for(let i=0;i<bytes.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;bytes[i]=seed&255;}t.code=Buffer.from(bytes).toString('base64');
  await assert.rejects(encodeLink(t,new Map()),e=>e.code==='TOO_LARGE');
  for(const baseURL of ['javascript:alert(1)','https://example.test/?track=private']) await assert.rejects(encodeLink(track(),new Map(),{baseURL}));
});
test('malformed link headers/base64/checksums/truncation/bombs rejected',async()=>{
  const a=await encodeLink(track(),new Map());const hash=new URL(a.url).hash;const zipped=Buffer.from(hash.slice(7),'base64url');
  const corrupt=Buffer.from(zipped);corrupt[corrupt.length-8]^=1;
  const bomb=gzipSync(new Uint8Array(MAX_LINK_RAW+200000),{mtime:0});new DataView(bomb.buffer).setUint32(bomb.length-4,100,true);
  for(const s of ['#other=hi','#bbx=2.a','#bbx=1.!','#bbx=1.a','#bbx=1.AA',hash.slice(0,-4),'#bbx=1.'+corrupt.toString('base64url'),'#bbx=1.'+Buffer.from(bomb).toString('base64url'),fragment(new Uint8Array(MAX_LINK_RAW+1)),'x'.repeat(32001)]) await assert.rejects(decodeLink(s));
  const repeated=Buffer.concat([zipped,zipped]);await assert.rejects(decodeLink('#bbx=1.'+repeated.toString('base64url')));
  for(let n=1;n<70;n++) { const trailing=Buffer.concat([zipped,Buffer.alloc(n)]); await assert.rejects(decodeLink('#bbx=1.'+trailing.toString('base64url'))); }
  const sameTrailer=Buffer.concat([zipped,zipped.subarray(-8)]);await assert.rejects(decodeLink('#bbx=1.'+sameTrailer.toString('base64url')));
});
