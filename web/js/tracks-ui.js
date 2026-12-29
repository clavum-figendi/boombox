import {normalizeTrack,assetId,encodeBundle,decodeBundle,encodeLink,decodeLink} from './track-format.js';
import {TrackStore} from './track-store.js';

// Track operations stage every byte before committing any instrument state.
export function setupTracks(host) {
  const $=s=>document.querySelector(s), store=new TrackStore();
  let loadedParts=null, epoch=0, busy=false, prepared=null;
  const status=message=>{$('#tracksStatus').textContent=message;};
  const parts=()=>({groove:$('#trackGroove').checked,code:$('#trackCode').checked,decks:[$('#trackDeckA').checked,$('#trackDeckB').checked]});
  const setParts=p=>{let changed=false;for(const [id,v] of [['trackGroove',p.groove],['trackCode',p.code],['trackDeckA',p.decks[0]],['trackDeckB',p.decks[1]]]){const input=$('#'+id);changed ||= input.checked!==v;input.checked=v;}if(changed)invalidate();};
  function invalidate(){epoch++;if(prepared!==null){prepared=null;$('#preparedLink').value='';$('#copyTrackLink').disabled=true;$('#shareTrackLink').disabled=true;}return epoch;}
  function lock(value){busy=value;$('#tracksSheet').setAttribute('aria-busy',String(value));$('#tracksSheet').querySelectorAll('[data-track-work],#trackTitle,.track-parts input,#trackIncludeAudio,#importTrack,#pasteTrackLink').forEach(b=>b.disabled=value);}
  async function work(fn){if(busy)return;lock(true);const token=++epoch;try{await fn(token);}catch(e){status(e.message||String(e));}finally{lock(false);}}
  async function capture(){
    const state=host.snapshot(), assets=new Map(), manifest=[], ds=[];
    for(let i=0;i<2;i++){
      const d=state.decks[i];
      if(!d.file&&!d.expectedAssetId){ds.push(null);continue;}
      const id=d.file?await assetId(d.file):d.expectedAssetId;
      if(d.file){assets.set(id,d.file);if(!manifest.some(a=>a.id===id))manifest.push({id,name:(d.file.name||d.manifest?.name||'Local audio').slice(0,180),type:d.file.type||'application/octet-stream',size:d.file.size});}
      else if(!manifest.some(a=>a.id===id))manifest.push(d.manifest);
      ds.push({assetId:id,...d.controls});
    }
    const track=normalizeTrack({format:'boombox-track',version:1,title:$('#trackTitle').value.trim()||'Untitled track',settings:state.settings,code:state.code,parts:parts(),decks:ds,crossfade:state.crossfade,assets:manifest});
    return {track,assets};
  }
  async function stage(result){
    const track=normalizeTrack(result.track), assets=result.assets, buffers=new Map();
    for(const a of track.assets){const blob=assets.get(a.id);if(!blob)continue;if(await assetId(blob)!==a.id)throw new Error('Audio checksum does not match the track.');
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw new Error('Audio decoding is unavailable; the current track is unchanged.');
      const buffer=await new Offline(1,1,44100).decodeAudioData(await blob.arrayBuffer());
      if(buffer.duration>300||buffer.length*buffer.numberOfChannels>28000000)throw new Error('Audio exceeds the 5 minute / 28 million sample limit.');buffers.set(a.id,buffer);
    }
    return {track,assets,buffers};
  }
  async function apply(result,token){const staged=await stage(result);if(token!==epoch)return;host.apply(staged);loadedParts=staged.track.parts;setParts(loadedParts);$('#trackTitle').value=staged.track.title;invalidate();const missing=staged.track.assets.filter(a=>!staged.assets.has(a.id));status(missing.length?`Loaded recipe only · ${missing.length} missing audio file(s). Reattach matching originals in Remix before Play track.`:`Loaded “${staged.track.title}” · editable starting mix. Press Play track to listen.`);}
  async function replace(load,token){host.beforeReplace();return apply(await load(),token);}
  async function library(){const entries=await store.list(), list=$('#trackLibrary');list.replaceChildren();
    if(!entries.length){const p=document.createElement('p');p.textContent='No saved tracks yet. Save your starting mix above.';list.append(p);}
    for(const entry of entries){const row=document.createElement('section');row.className='track-entry';const title=document.createElement('strong');title.textContent=entry.title;const info=document.createElement('p');info.className='fine';info.textContent=`${(entry.bytes/1048576).toFixed(2)} MiB · ${Array.isArray(entry.missingAssets)?entry.missingAssets.length:(entry.missingAssets||0)} missing audio`;
      row.append(title,info);
      const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.dataset.trackWork='';b.addEventListener('click',()=>work(fn));row.append(b);};
      button('Load',async token=>replace(()=>store.load(entry.id),token));
      button('Rename',async()=>{const name=prompt('New track title',entry.title);if(name===null)return;if(!name.trim()||name.length>100)throw new Error('Use a title of 1–100 characters.');const saved=await store.load(entry.id);saved.track.title=name.trim();await store.save(saved.track,saved.assets,{id:entry.id});const check=await store.load(entry.id);if(check.track.title!==name.trim())throw new Error('Rename could not be verified.');await library();status('Track renamed.');});
      button('Delete',async()=>{if(!confirm(`Delete “${entry.title}” from this device?`))return;await store.remove(entry.id);if((await store.list()).some(x=>x.id===entry.id))throw new Error('Delete could not be verified.');await library();status(`Deleted “${entry.title}”.`);});list.append(row);
    }
  }
  $('#openTracks').addEventListener('click',()=>{const active=host.activeParts();setParts(active.groove||active.code||active.decks.some(Boolean)?active:loadedParts||{groove:true,code:false,decks:[false,false]});$('#tracksSheet').showModal();library().catch(e=>status(`Library unavailable: ${e.message}. Export files and links still work.`));});
  $('#saveTrack').addEventListener('click',()=>work(async()=>{const {track,assets}=await capture();const id=await store.save(track,assets);const check=await store.load(id);if(check.track.title!==track.title)throw new Error('Save could not be verified.');await library();status(`Saved “${track.title}” on this device.`);}));
  $('#exportTrack').addEventListener('click',()=>work(async()=>{const {track,assets}=await capture();await host.download(await encodeBundle(track,assets),`${track.title.replace(/[^a-z0-9_-]/gi,'_')}.bbx`);status('Full .bbx export opened, including required audio.');}));
  $('#importTrack').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)work(async token=>replace(()=>decodeBundle(file),token));});
  $('#prepareTrackLink').addEventListener('click',()=>work(async token=>{const {track,assets}=await capture();const link=await encodeLink(track,assets,{includeAudio:$('#trackIncludeAudio').checked,baseURL:'https://clavum-figendi.github.io/boombox/'});if(token!==epoch)return;prepared=link.url;$('#preparedLink').value=prepared;$('#copyTrackLink').disabled=false;$('#shareTrackLink').disabled=!navigator.share&&!window.BoomboxAndroid?.shareLink;status(link.includesAudio?`Link ready · ${link.length} characters, audio included.`:`Settings-only recipe link · ${link.missing.length} missing audio file(s); recipients must reattach matching originals. ${link.length} characters.`);}));
  $('#copyTrackLink').addEventListener('click',async()=>{if(!prepared)return;try{if(window.BoomboxAndroid?.copyLink){window.BoomboxAndroid.copyLink(prepared);status('Native copy requested.');return;}await navigator.clipboard.writeText(prepared);status('Track link copied.');}catch{$('#preparedLink').focus();$('#preparedLink').select();status('Clipboard unavailable. Select and copy the prepared link below.');}});
  // No asynchronous preparation precedes this gesture-gated native call.
  $('#shareTrackLink').addEventListener('click',()=>{if(!prepared)return;try{if(window.BoomboxAndroid?.shareLink){window.BoomboxAndroid.shareLink(prepared);status('Native share chooser opened.');return;}if(!navigator.share)return;navigator.share({title:$('#trackTitle').value,url:prepared}).catch(e=>status(e.name==='AbortError'?'Share cancelled.':`Share unavailable: ${e.message}. Copy the prepared link instead.`));}catch(e){status(`Share unavailable: ${e.message}. Copy the prepared link instead.`);}});
  $('#openTrackLink').addEventListener('click',()=>work(async token=>replace(()=>decodeLink($('#pasteTrackLink').value.trim()),token)));
  $('#clearTrackHash').addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search);status('Link removed from address bar. The loaded track is unchanged.');});
  for(const id of ['trackTitle','trackGroove','trackCode','trackDeckA','trackDeckB','trackIncludeAudio'])$('#'+id).addEventListener('input',invalidate);
  $('#playTrack').addEventListener('click',()=>{try{if(busy)throw new Error('Wait for the track operation to finish.');const p=parts();if(!p.groove&&!p.code&&!p.decks.some(Boolean))throw new Error('Select at least one track layer.');host.play(p).catch(e=>status(e.message));}catch(e){status(e.message);}});
  window.addEventListener('hashchange',()=>{invalidate();if(location.hash.startsWith('#bbx=')){status('A new track link is waiting. Open it below to replace the current composition.');$('#pasteTrackLink').value=location.href;$('#tracksSheet').showModal();}});
  document.addEventListener('input',e=>{if(!e.target.closest('#tracksSheet'))invalidate();});
  return {invalidate,isCurrent:token=>token===epoch,capture,stage,store,async initialize(){if(!location.hash.startsWith('#bbx='))return;await work(async token=>replace(()=>decodeLink(location.href),token));$('#tracksSheet').showModal();}};
}
