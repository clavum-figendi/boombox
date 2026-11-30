import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { TrackStore } from '../web/js/track-store.js';
import { defaultSettings } from '../web/js/engine.js';
const track=()=>({format:'boombox-track',version:1,title:'Offline track',settings:defaultSettings(),code:'',parts:{groove:true,code:false,decks:[false,false]},decks:[null,null],crossfade:0,assets:[]});
test('library reports unavailable storage, never claims memory durability',async()=>{
  const store=new TrackStore();await assert.rejects(store.list(),/storage is unavailable.*export/i);await assert.rejects(store.save(track(),new Map()),/storage is unavailable/i);store.close();await assert.rejects(store.load('x'),/unavailable/);
});
test('library validates data and Map contract before storage',async()=>{
  const store=new TrackStore();await assert.rejects(store.save(track(),{}),/Map/);await assert.rejects(store.save({...track(),version:2},new Map()),/format/);await assert.rejects(store.remove(''),/ID/);
});
// Opt in with TRACK_BROWSER_PYTHON=/path/to/playwright/python; no npm dependencies.
test('real IndexedDB: atomic quota abort, readback, ordering, bounds and exact delete',{skip:!process.env.TRACK_BROWSER_PYTHON},()=>{
  const script=String.raw`
import json, os, threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='web'))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
    context=browser.new_context(service_workers='block')
    page=context.new_page()
    page.goto('http://127.0.0.1:%d/js/track-store.js'%server.server_port)
    result=page.evaluate(r'''async()=>{
      const {TrackStore}=await import('/js/track-store.js');
      const {assetId,encodeLink,decodeLink}=await import('/js/track-format.js');
      const {defaultSettings}=await import('/js/engine.js');
      const check=(x,m)=>{if(!x)throw Error(m);};
      const track={format:'boombox-track',version:1,title:'IndexedDB 🎵',settings:defaultSettings(),code:'not compiled',parts:{groove:true,code:false,decks:[false,false]},decks:[null,null],crossfade:0,assets:[]};
      // A real one-second WAV, 8 kHz mono, 16-bit.
      const wav=new Uint8Array(16044), dv=new DataView(wav.buffer);
      wav.set(new TextEncoder().encode('RIFF'));dv.setUint32(4,16036,true);wav.set(new TextEncoder().encode('WAVEfmt '),8);dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,8000,true);dv.setUint32(28,16000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);wav.set(new TextEncoder().encode('data'),36);dv.setUint32(40,16000,true);
      for(let i=0;i<8000;i++)dv.setInt16(44+2*i,Math.round(Math.sin(2*Math.PI*220*i/8000)*8000),true);
      const blob=new Blob([wav],{type:'audio/wav'}), hash=await assetId(blob);
      track.assets=[{id:hash,name:'one second.wav',type:'audio/wav',size:blob.size}];
      window.CompressionStream=undefined;window.DecompressionStream=undefined;Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true});
      const assets=new Map([[hash,blob]]), store=new TrackStore();
      const a=await store.save(track,assets), b=await store.save({...track,title:'Keep me'},new Map());
      let rows=await store.list();check(rows.length===2,'two records');check(rows.find(r=>r.id===b).missingAssets[0]===hash,'missing asset listed');
      let loaded=await store.load(a);check(await assetId(loaded.assets.get(hash))===hash,'blob hash readback');
      check(new DataView(await loaded.assets.get(hash).arrayBuffer()).getInt16(46,true)!==0,'sample PCM readback');
      store.close();const again=new TrackStore();loaded=await again.load(a);check(loaded.track.title===track.title,'reopen durability');
      const before=JSON.stringify(await again.list()), real=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value){const request=real.call(this,value);this.transaction.abort();return request;};
      let failed=false;try{await again.save({...track,title:'SHOULD NOT SAVE'},assets,{id:a});}catch{failed=true;}finally{IDBObjectStore.prototype.put=real;}
      check(failed,'injected quota-style transaction abort rejects');check(JSON.stringify(await again.list())===before,'abort preserved all records');check((await again.load(a)).track.title===track.title,'abort preserved exact target');
      // Simulate the browser's synchronous quota failure on a real transaction.
      IDBObjectStore.prototype.put=function(){throw new DOMException('Test storage quota exhausted','QuotaExceededError');};
      failed=false;try{await again.save({...track,title:'No quota'},assets,{id:a});}catch(e){failed=e.name==='QuotaExceededError';}finally{IDBObjectStore.prototype.put=real;}
      check(failed,'quota error rejected');check((await again.load(a)).track.title===track.title,'quota preserved target');
      await again.save({...track,title:'Updated'},assets,{id:a});rows=await again.list();check(rows[0].id===a,'updated descending');
      const link=await encodeLink(track,assets);check((await decodeLink(link.url)).assets.size===1,'browser link fallback');
      await again.remove(a);rows=await again.list();check(rows.length===1&&rows[0].id===b,'exact target delete');
      for(let i=0;i<19;i++)await again.save({...track,title:'Track '+i},new Map());
      failed=false;try{await again.save(track,new Map());}catch(e){failed=/20 tracks/.test(e.message);}check(failed,'20 track limit');check((await again.list()).length===20,'bound preserved');
      again.close();return {atomic:true,quota:true,blobBytes:blob.size,tracks:20,linkChars:link.length};
    }''')
    print(json.dumps(result))
    browser.close()
server.shutdown()
`;
  const result=spawnSync(process.env.TRACK_BROWSER_PYTHON,['-c',script],{cwd:new URL('..',import.meta.url),encoding:'utf8',timeout:120000});
  assert.equal(result.status,0,result.stdout+'\n'+result.stderr);console.log(result.stdout.trim());
});
