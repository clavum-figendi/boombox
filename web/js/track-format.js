import { STYLES, SCALES, INSTRUMENTS, defaultSettings, applyStyle } from './engine.js';

// Only share links need compression, so they load it.
const compression = () => import('../vendor/fflate.js');

export const MAX_LINK_CHARS = 32000;
export const MAX_LINK_RAW = 512 * 1024;
const META = 256 * 1024, AUDIO = 48 * 1024 * 1024;
export const LIMITS = Object.freeze({maxLinkChars:MAX_LINK_CHARS,maxInlineAudioBytes:256*1024,maxTrackAudioBytes:AUDIO,maxBundleBytes:AUDIO+META});
const enc = new TextEncoder(), dec = new TextDecoder('utf-8',{fatal:true});
const lanes = ['kick','snare','hat','bass','lead','pad'];
const bounds = {bpm:[40,240],seed:[1,2147483647],root:[0,11],swing:[0,.45],density:[0,1],master:[0,1],cutoff:[40,20000],resonance:[0,18],drive:[0,1],delay:[0,.8],reverb:[0,1]};
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
function fail(message='Invalid track data') { throw new Error(message); }
function large() { const e = new Error('Track is too large for a share link. Export a bundle instead.'); e.code='TOO_LARGE'; throw e; }
function plain(o) { return !!o && typeof o==='object' && (Object.getPrototypeOf(o)===Object.prototype || Object.getPrototypeOf(o)===null); }
// Reject cycles, exotic objects, accessors and oversized object graphs before traversal.
function inspect(o, seen=new Set(), depth=0, budget={n:0}) {
  if (++budget.n>20000 || depth>24) fail('Track structure is too large');
  if (o===null || typeof o!=='object') { if (typeof o==='function' || typeof o==='symbol' || typeof o==='bigint') fail(); return; }
  if ((!Array.isArray(o) && !plain(o)) || (Array.isArray(o) && Object.getPrototypeOf(o)!==Array.prototype) || seen.has(o)) fail('Expected acyclic plain track data');
  if(Array.isArray(o)) { for(let i=0;i<o.length;i++) { if(i>20000||!own(o,i)) fail('Sparse or oversized arrays are not track data'); } }
  seen.add(o);
  for (const k of Reflect.ownKeys(o)) { if (typeof k!=='string') fail(); const d=Object.getOwnPropertyDescriptor(o,k); if (!own(d,'value')) fail('Accessors are not track data'); inspect(d.value,seen,depth+1,budget); }
  seen.delete(o);
}
const number = (v,a,b) => { if(typeof v!=='number'||!Number.isFinite(v)||v<a||v>b) fail('Invalid numeric track value'); return v; };
const bool = v => { if(typeof v!=='boolean') fail('Invalid track switch'); return v; };
const text = (v,n) => { if(typeof v!=='string'||v.length>n) fail('Invalid track text'); return v; };
const hash = v => { if(typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)) fail('Invalid asset SHA-256'); return v; };
export function normalizeSettings(input) {
  inspect(input); if(!plain(input)) fail('Invalid project: expected a settings object.');
  const result=defaultSettings();
  if(typeof input.style==='string'&&own(STYLES,input.style)) applyStyle(result,input.style);
  for(const [k,[a,b]] of Object.entries(bounds)) if(typeof input[k]==='number'&&Number.isFinite(input[k])) result[k]=Math.min(b,Math.max(a,input[k]));
  for(const k of ['seed','root','bpm']) result[k]=Math.round(result[k]);
  if(own(SCALES,input.scale)) result.scale=input.scale;
  for(const lane of lanes) {
    const ch=input.channels?.[lane];
    result.channels[lane].instrument=own(INSTRUMENTS,ch?.instrument)&&INSTRUMENTS[ch.instrument].lanes.includes(lane)?ch.instrument:'classic';
    if(ch&&typeof ch==='object') {
      for(const [k,a,b] of [['gain',0,1],['decay',.03,4]]) if(typeof ch[k]==='number'&&Number.isFinite(ch[k])) result.channels[lane][k]=Math.min(b,Math.max(a,ch[k]));
      for(const k of ['mute','solo']) if(typeof ch[k]==='boolean') result.channels[lane][k]=ch[k];
      if(['sine','triangle','sawtooth','square'].includes(ch.wave)) result.channels[lane].wave=ch.wave;
    }
    const p=input.patterns?.[lane];
    if(Array.isArray(p)&&p.length===16&&p.every(x=>typeof x==='boolean')) result.patterns[lane]=p.slice();
  }
  return result;
}
export function normalizeTrack(input) {
  inspect(input); if(!plain(input)||input.format!=='boombox-track'||input.version!==1) fail('Unsupported track format or version');
  if(!Array.isArray(input.assets)||input.assets.length>2) fail('A track supports at most two assets');
  const ids=new Set(); let total=0;
  const assets=input.assets.map(a=>{
    if(!plain(a)) fail(); const id=hash(a.id); if(ids.has(id)) fail('Repeated asset'); ids.add(id);
    const size=number(a.size,1,40*1024*1024); if(!Number.isInteger(size)) fail(); total+=size;
    const type=text(a.type,180); if(!/^(audio\/[a-zA-Z0-9!#$&^_.+\-]+|application\/octet-stream)$/.test(type)) fail('Invalid audio MIME type');
    return {id,name:text(a.name,180),type,size};
  });
  if(total>AUDIO) fail('Track audio exceeds 48 MiB');
  if(!plain(input.parts)||!Array.isArray(input.parts.decks)||input.parts.decks.length!==2||!Array.isArray(input.decks)||input.decks.length!==2) fail('Invalid track parts');
  const decks=input.decks.map(d=>{
    if(d===null) return null; if(!plain(d)) fail();
    const assetId=hash(d.assetId); if(!ids.has(assetId)) fail('Deck asset is missing from manifest');
    const start=number(d.start,0,.99), end=number(d.end,start+.01,1);
    return {assetId,gain:number(d.gain,0,1),rate:number(d.rate,.5,2),cutoff:number(d.cutoff,40,20000),low:number(d.low,-24,12),mid:number(d.mid,-24,12),high:number(d.high,-24,12),start,end,reverse:bool(d.reverse)};
  });
  return {format:'boombox-track',version:1,title:text(input.title,100),settings:normalizeSettings(input.settings),code:text(input.code,64000),parts:{groove:bool(input.parts.groove),code:bool(input.parts.code),decks:input.parts.decks.map(bool)},decks,crossfade:number(input.crossfade,-1,1),assets};
}
const assetIds=new WeakMap();
/** SHA-256 of the audio. A Blob never changes, so each is read and hashed once. Pass its `bytes` when they are at hand. */
export async function assetId(blob,bytes) {
  if(!(blob instanceof Blob)||blob.size>40*1024*1024) fail('Invalid audio Blob');
  let id=assetIds.get(blob);
  if(!id) {
    const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes||await blob.arrayBuffer());
    id=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');assetIds.set(blob,id);
  }
  return id;
}
export async function verifyAssets(track, assets, {allowMissing=false}={}) {
  if(!(assets instanceof Map)) fail('Assets must be a Map<string, Blob>');
  const selected=new Map();
  // Check every size before reading even one blob.
  for(const a of track.assets) { const b=assets.get(a.id); if(b===undefined) { if(!allowMissing) fail('Missing audio asset: '+a.id); continue; } if(!(b instanceof Blob)||b.size!==a.size) fail('Audio asset size mismatch'); selected.set(a.id,b); }
  for(const [id,b] of selected) if(await assetId(b)!==id) fail('Audio asset hash mismatch');
  return selected;
}
async function pack(track, assets, allowMissing) {
  track=normalizeTrack(track); assets=await verifyAssets(track,assets,{allowMissing});
  const files=track.assets.filter(a=>assets.has(a.id)).map(a=>({id:a.id,size:a.size}));
  const meta=enc.encode(JSON.stringify({track,files})); if(meta.length+9>META) fail('Track metadata is too large');
  const header=new Uint8Array(9); header.set(enc.encode('BBX1\n')); new DataView(header.buffer).setUint32(5,meta.length,true);
  return new Blob([header,meta,...files.map(f=>assets.get(f.id))],{type:'application/octet-stream'});
}
export async function encodeBundle(track,assets) { return pack(track,assets,false); }
async function unpack(blob, allowMissing) {
  if(!(blob instanceof Blob)||blob.size>LIMITS.maxBundleBytes||blob.size<9) fail('Invalid bundle size');
  const header=new Uint8Array(await blob.slice(0,9).arrayBuffer());
  if(dec.decode(header.subarray(0,5))!=='BBX1\n') fail('Unsupported bundle header');
  const length=new DataView(header.buffer).getUint32(5,true);
  if(length>META-9||length<2||9+length>blob.size) fail('Invalid manifest length');
  const manifest=JSON.parse(dec.decode(await blob.slice(9,9+length).arrayBuffer())); inspect(manifest);
  const track=normalizeTrack(manifest.track), files=manifest.files;
  if(!Array.isArray(files)||files.length>2||(!allowMissing&&files.length!==track.assets.length)) fail('Invalid bundle asset manifest');
  let offset=9+length; const seen=new Set();
  for(const f of files) { if(!plain(f)||seen.has(f.id)) fail('Repeated asset file'); seen.add(f.id); const a=track.assets.find(a=>a.id===f.id); if(!a||f.size!==a.size) fail('Invalid asset file'); offset+=f.size; }
  if(offset!==blob.size) fail('Truncated bundle or trailing bytes');
  offset=9+length; const assets=new Map();
  for(const f of files) { const a=track.assets.find(a=>a.id===f.id); assets.set(f.id,blob.slice(offset,offset+f.size,a.type)); offset+=f.size; }
  await verifyAssets(track,assets,{allowMissing}); return {track,assets};
}
export async function decodeBundle(blob) { return unpack(blob,false); }
function b64(bytes) { let s=''; for(let i=0;i<bytes.length;i+=8192) s+=String.fromCharCode(...bytes.subarray(i,i+8192)); return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function unb64(s) { if(!s||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1) fail('Invalid share base64'); const raw=atob(s.replace(/-/g,'+').replace(/_/g,'/')); const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)); if(b64(bytes)!==s) fail('Noncanonical share base64'); return bytes; }
const CRC=Int32Array.from({length:256},(_,c)=>{for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);return c;});
function crc32(bytes) { let c=-1; for(let i=0;i<bytes.length;i++) c=(c>>>8)^CRC[(c^bytes[i])&255]; return ~c>>>0; }
export async function encodeLink(track,assets,{includeAudio=true,baseURL='https://clavum-figendi.github.io/boombox/'}={}) {
  track=normalizeTrack(track); if(!(assets instanceof Map)) fail('Assets must be a Map<string, Blob>');
  if(includeAudio && track.assets.reduce((s,a)=>s+a.size,0)>LIMITS.maxInlineAudioBytes) large();
  if(includeAudio && track.assets.some(a=>!assets.has(a.id))) { const e=new Error('Missing audio: export a no-audio link explicitly.'); e.code='TOO_LARGE'; throw e; }
  await verifyAssets(track,assets,{allowMissing:!includeAudio});
  const blob=await pack(track,includeAudio?assets:new Map(),!includeAudio); if(blob.size>MAX_LINK_RAW) large();
  const {gzipSync}=await compression(), bytes=new Uint8Array(await blob.arrayBuffer()), zipped=gzipSync(bytes,{mtime:0});
  const base=new URL(baseURL); if(!['https:','http:'].includes(base.protocol)||base.search) fail('Share base URL must be HTTP(S), without a query');
  base.hash='bbx=1.'+b64(zipped); const url=base.href; if(url.length>MAX_LINK_CHARS) large();
  return {url,includesAudio:includeAudio,missing:includeAudio?[]:track.assets.map(a=>a.id),length:url.length};
}
export async function decodeLink(value) {
  if(typeof value!=='string'||value.length>MAX_LINK_CHARS) fail('Invalid share link length');
  const fragment=value.startsWith('#')?value:value.slice(value.indexOf('#'));
  if(!fragment.startsWith('#bbx=1.')) fail('Unsupported share fragment');
  const bytes=unb64(fragment.slice(7));
  // Accept one deterministic gzip member, no optional filename/header fields.
  if(bytes.length<18||bytes[0]!==31||bytes[1]!==139||bytes[2]!==8||bytes[3]!==0) fail('Invalid share gzip header');
  const view=new DataView(bytes.buffer), size=view.getUint32(bytes.length-4,true), checksum=view.getUint32(bytes.length-8,true);
  if(size>MAX_LINK_RAW||size<9) fail('Invalid share output length');
  const chunks=[]; let total=0, finalSeen=false;
  // The fixed header and trailer are validated here; inflate only the DEFLATE body.
  // Gunzip resets its member state if DEFLATE ends on a non-final push (e.g. a
  // trailer split across 64-byte chunks), losing the end position we must check.
  const body=bytes.subarray(10,-8);
  const {Inflate}=await compression(), stream=new Inflate((chunk,final)=>{ total+=chunk.length; if(total>MAX_LINK_RAW||total>size) fail('Share decompression limit exceeded'); chunks.push(chunk); if(final) finalSeen=true; });
  for(let i=0;i<body.length;i+=64) stream.push(body.subarray(i,i+64),i+64>=body.length);
  if(!finalSeen||total!==size) fail('Truncated share payload');
  // fflate validates DEFLATE, but deliberately permits unused trailing bytes.
  // Its pinned stream state points to the end of the raw DEFLATE bits.
  if(Math.ceil(stream.s.p/8)!==stream.p.length) fail('Trailing share gzip bytes');
  const raw=new Uint8Array(total); let at=0; for(const c of chunks) {raw.set(c,at);at+=c.length;}
  if(crc32(raw)!==checksum) fail('Share checksum mismatch');
  const result=await unpack(new Blob([raw]),true);
  if([...result.assets.values()].reduce((s,b)=>s+b.size,0)>LIMITS.maxInlineAudioBytes) fail('Too much inline audio');
  return result;
}
