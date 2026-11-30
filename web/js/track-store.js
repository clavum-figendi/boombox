import { normalizeTrack, verifyAssets } from './track-format.js';
const DB='boombox.tracks.v1', STORE='tracks', MAX_TRACKS=20;
const unavailable=()=>new Error('Track library storage is unavailable. Enable browser storage or export a track bundle as a backup.');
function idValue(id) { if(typeof id!=='string'||!id||id.length>180) throw new Error('Invalid library track ID'); return id; }
function newId() { const b=new Uint8Array(16); globalThis.crypto.getRandomValues(b); b[6]=(b[6]&15)|64; b[8]=(b[8]&63)|128; const h=Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`; }
export class TrackStore {
  constructor() { this.db=null; this.opening=null; this.closed=false; }
  async _open() {
    if(this.closed) throw unavailable(); if(this.db) return this.db; if(this.opening) return this.opening;
    if(!globalThis.indexedDB) throw unavailable();
    this.opening=new Promise((resolve,reject)=>{
      let request; try { request=globalThis.indexedDB.open(DB,1); } catch { reject(unavailable()); return; }
      request.onupgradeneeded=()=>{ if(!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE,{keyPath:'id'}); };
      request.onerror=()=>reject(unavailable()); request.onblocked=()=>reject(new Error('Track library upgrade is blocked. Close other Boombox tabs and retry.'));
      request.onsuccess=()=>{ const db=request.result; if(this.closed) {db.close();reject(unavailable());return;} this.db=db; db.onversionchange=()=>{db.close();this.db=null;this.opening=null;}; resolve(db); };
    });
    try { return await this.opening; } catch(e) { this.opening=null; throw e; }
  }
  async _transaction(mode, work) {
    const db=await this._open();
    return new Promise((resolve,reject)=>{
      let tx, result, error;
      try { tx=db.transaction(STORE,mode); } catch { reject(unavailable());return; }
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(error||tx.error||new Error('Track save was aborted. Existing tracks are unchanged; export a bundle or free storage and retry.'));
      tx.onerror=()=>{ /* Default IndexedDB behavior aborts the whole transaction. */ };
      const set=value=>{result=value;};
      const abort=e=>{error=e;try{tx.abort();}catch{reject(e);}};
      try {work(tx.objectStore(STORE),set,abort);} catch(e) {abort(e);}
    });
  }
  async list() {
    const rows=await this._transaction('readonly',(store,set)=>{ const r=store.getAll();r.onsuccess=()=>set(r.result); });
    return rows.map(r=>({id:r.id,title:r.track.title,createdAt:r.createdAt,updatedAt:r.updatedAt,bytes:r.bytes,missingAssets:r.track.assets.filter(a=>!r.assets.some(f=>f.id===a.id)).map(a=>a.id)})).sort((a,b)=>b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
  }
  async save(input, assets, {id}={}) {
    const track=normalizeTrack(input), selected=await verifyAssets(track,assets,{allowMissing:true});
    id=id===undefined?newId():idValue(id);
    const files=Array.from(selected,([id,blob])=>({id,blob}));
    const bytes=new TextEncoder().encode(JSON.stringify(track)).length+files.reduce((s,f)=>s+f.blob.size,0);
    return this._transaction('readwrite',(store,set,abort)=>{
      const get=store.get(id); get.onsuccess=()=>{
        const old=get.result, count=store.count();
        count.onsuccess=()=>{
          if(!old&&count.result>=MAX_TRACKS) {abort(new Error('The library holds at most 20 tracks. Export and remove a track before saving another.'));return;}
          const now=Date.now(), updatedAt=Math.max(now,(old?.updatedAt||0)+1);
          try { store.put({id,track,assets:files,createdAt:old?.createdAt??now,updatedAt,bytes}); set(id); }
          catch(e) { abort(e); }
        };
      };
    });
  }
  async load(id) {
    idValue(id); const row=await this._transaction('readonly',(store,set)=>{ const r=store.get(id);r.onsuccess=()=>set(r.result); });
    if(!row) throw new Error('Track not found in this library.');
    const track=normalizeTrack(row.track), assets=new Map(row.assets.map(f=>[f.id,f.blob]));
    return {id:row.id,track,assets:await verifyAssets(track,assets,{allowMissing:true})};
  }
  async remove(id) {idValue(id);await this._transaction('readwrite',store=>{store.delete(id);});}
  close() {this.closed=true;this.db?.close();this.db=null;}
}
