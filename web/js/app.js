import { STYLES, SCALES, INSTRUMENTS, defaultSettings, applyStyle, randomizePreset, Engine } from './engine.js';
import { compile, EXAMPLES } from './code.js';
import { VariationClock } from './variation.js';
import { normalizeSettings as safeSettings, assetId } from './track-format.js';
import { setupTracks } from './tracks-ui.js';
import { History } from './history.js';
import { Surface } from './canvas.js';
import { shiftPattern, euclidPattern, randomPattern } from './pattern-tools.js';
let tracksUI;
let playbackGeneration=0, trackPlaybackTask=Promise.resolve();
let replacementGeneration=0;
const deckUploadGenerations=[0,0];
const pendingTrackLink = location.hash.startsWith('#bbx=');

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
// Writing an unchanged value still costs a style pass, so these compare first.
const setText = (node,text) => { if(node.textContent!==text)node.textContent=text; };
const setAttribute = (element,name,value) => { value=String(value);if(element.getAttribute(name)!==value)element.setAttribute(name,value); };
const LANES = ['kick', 'snare', 'hat', 'bass', 'lead', 'pad'];
const STORE = 'boombox.project.v1', LOOK = 'boombox.look.v1';
const VISITS = 'boombox.freshVisits.v1', WELCOME = 'boombox.welcome.v1';
let freshVisits = true;
function freshSound(key = settings.style) {
  tracksUI?.invalidate();
  console.info('[boombox-init] generating preset');
  const words = new Uint32Array(1), master = settings.master;
  // A variation of the same genre must be audibly new: never the same seed or the same step pattern.
  const previous = settings.style === key ? JSON.stringify(settings.patterns) : null;
  let seed, first = true;
  do {
    do { crypto.getRandomValues(words); seed = words[0] & 0x7fffffff; if(first){console.info('[boombox-init] entropy seed '+seed);first=false;} } while (!seed || seed === settings.seed);
    randomizePreset(settings,key,seed);
  } while (JSON.stringify(settings.patterns) === previous);
  settings.master = master;
  console.info('[boombox-init] preset generated');
}
const LIMITS = { bpm:[40,240], seed:[1,2147483647], root:[0,11], swing:[0,.45], density:[0,1], master:[0,1], cutoff:[40,20000], resonance:[0,18], drive:[0,1], delay:[0,.8], reverb:[0,1] };

const WAVES = ['sine','triangle','sawtooth','square'];
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
let settings = defaultSettings();
let code = Object.values(EXAMPLES)[0] || '';
function safeCode(value) {
  if (typeof value !== 'string' || value.length > 64000) throw new Error('Invalid project code: expected a string of at most 64000 characters.');
  return value;
}
let look = { theme:'amber', textSize:'normal', motion:true, awake:true };
let elapsed = 0, timer = 0, recording = false, registration;
const CADENCE = 'boombox.variation.v1';
const variationClock = new VariationClock();
try {
  const saved = JSON.parse(localStorage.getItem(CADENCE) || 'null');
  if (saved) variationClock.configure({minutes:saved.minutes, enabled:saved.enabled});
} catch { /* Invalid local preferences leave automatic variation off. */ }
let cadenceTimer = null, audioTick = null, cadenceEpoch = null;
let raf = 0, visualTimer = 0, lastStep = -1, started = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const decks = [{loaded:false,playing:false,duration:0,peaks:[]},{loaded:false,playing:false,duration:0,peaks:[]}];
function announce(message, target = '#status') { $(target).textContent = message; }
function errorMessage(error) { return error instanceof Error ? error.message : String(error); }
function diagnosticError(error) {
  // Error messages may contain user code, file names or URLs. Share only a category.
  const names=['Error','TypeError','SyntaxError','NotAllowedError','NotSupportedError','InvalidStateError','AbortError'];
  return names.includes(error?.name) ? `${error.name}: action failed (details stay in the on-screen status)` : 'Action failed';
}
let lastAudioError = '';
function renderDiagnostics() {
  const output=$('#audioDiagnostics');
  if(!output)return;
  output.textContent=[
    `Browser: ${navigator.userAgent}`,
    `Audio context: ${engine.context?.state || 'not initialized'}`,
    `Audio enabled: ${started && engine.context?.state==='running'}`,
    `Secure context: ${window.isSecureContext}`,
    `Startup error: ${window.boomboxBootError || 'none'}`,
    `Last audio/action error: ${lastAudioError || 'none'}`
  ].join('\n');
}
function guarded(fn, target='#status') { return async event => { try { await fn(event); } catch(error) { lastAudioError=diagnosticError(error);announce(errorMessage(error),target);syncPlay();renderDiagnostics(); } }; }

try {
  const saved = localStorage.getItem(STORE);
  if(saved) {
    const parsed = JSON.parse(saved);
    if(parsed?.version === 1 && parsed.settings) {
      const restored = safeSettings(parsed.settings);
      const restoredCode = Object.prototype.hasOwnProperty.call(parsed,'code') ? safeCode(parsed.code) : code;
      settings = restored; code = restoredCode;
    } else settings = safeSettings(parsed);
  }
  const savedLook = JSON.parse(localStorage.getItem(LOOK) || 'null');
  if(savedLook) {
    if(['amber','mint','light','system'].includes(savedLook.theme)) look.theme=savedLook.theme;
    if(['normal','large'].includes(savedLook.textSize)) look.textSize=savedLook.textSize;
    for(const key of ['motion','awake']) if(typeof savedLook[key]==='boolean') look[key]=savedLook[key];
  }
} catch { announce('Stored project could not be read. Starting fresh; export JSON to keep a backup.'); }
try { freshVisits = localStorage.getItem(VISITS) !== 'false'; } catch { /* Local preferences are optional. */ }
console.info('[boombox-init] preferences loaded');
if (freshVisits && !pendingTrackLink) freshSound();
const engine = new Engine(settings);
const history = new History();
history.reset(JSON.stringify(settings));
window.boombox = { engine, variationClock, variationTick, get settings() { return settings; } };
function compositionChanged() { tracksUI?.invalidate(); }
let unsaved=0, storageFailed=false;
function save() {
  clearTimeout(unsaved);unsaved=0;
  try { localStorage.setItem(STORE,JSON.stringify({version:1,settings,code}));storageFailed=false; }
  catch { if(!storageFailed)announce('Changes work for this visit, but browser storage is unavailable. Export JSON for a backup.');storageFailed=true; }
}
/** Save after a short pause, so that a drag does not serialize the project at every step. Leaving the page saves at once. */
function persist() {
  compositionChanged();
  if(pendingTrackLink && !tracksUI)return;
  clearTimeout(unsaved);unsaved=setTimeout(save,300);
}
function saveUnsaved() { if(unsaved)save(); }
window.addEventListener('pagehide',saveUnsaved);
/** Apply edited settings. `discrete` marks a single action (a click) rather than part of a slider drag, for undo. */
function updateSound(discrete=false) { engine.update(settings); history.record(JSON.stringify(settings),performance.now(),!discrete); persist(); syncReadouts(); drawScore(); }
function timeTravel(state,message) {
  if(state===null)return;
  settings=JSON.parse(state);engine.update(settings);persist();renderSettings();
  if($('#tourSheet').open)renderTour();
  announce(message);
}
let palette=null;
/** Theme colors for canvas drawing, read once per theme instead of once per frame. */
function colors() {
  if(!palette) { const css=getComputedStyle(document.documentElement);palette=Object.fromEntries(['accent','lime','line','ink','bg'].map(name=>[name,css.getPropertyValue(`--${name}`).trim()])); }
  return palette;
}
function saveLook() {
  document.documentElement.dataset.theme = look.theme;
  document.documentElement.dataset.text = look.textSize;
  $('#theme').value=look.theme; $('#textSize').value=look.textSize; $('#motion').checked=look.motion; $('#keepAwake').checked=look.awake;
  palette=null; $('meta[name="theme-color"]').content=colors().bg;
  try { localStorage.setItem(LOOK,JSON.stringify(look)); }
  catch { announce('Appearance applied for this visit; browser storage is unavailable.','#settingsStatus'); }
  drawScore(); decks.forEach((_,i)=>drawWave(i)); scheduleVisuals();
}
function make(tag,className,text) { const el=document.createElement(tag); if(className)el.className=className; if(text!==undefined)el.textContent=text; return el; }
/** A labelled slider. Its `refresh` shows the value that `read` returns now. */
function rangeControl(title,read,min,max,step,onInput,format=n=>`${Math.round(n*100)}%`) {
  const label=make('label','control',title), output=make('output'), input=make('input');
  input.type='range'; input.min=min; input.max=max; input.step=step; input.setAttribute('aria-label',title);
  label.refresh=()=>{const value=read();input.value=value;setText(output,format(value));};
  label.append(output,input); input.addEventListener('input',()=>{const value=Number(input.value);setText(output,format(value));onInput(value);}); label.refresh(); return label;
}
/** A labelled menu of [value, text, title] entries. */
function selectControl(title,name,options,onChange) {
  const label=make('label','control',title), select=make('select');select.setAttribute('aria-label',name);
  for(const [value,text,hint] of options) { const option=make('option','',text);option.value=value;if(hint)option.title=hint;select.append(option); }
  select.addEventListener('change',()=>onChange(select.value));label.append(select);return {label,select};
}
const genreMarks = {techno:'╎╎╎╎',house:'⌁⌁',dnb:'╱╲╱',psytrance:'⋰⋱',breakbeat:'╎╎·╎',hardcore:'╱╱╱',acid:'∿∿',dub:'◦◯',trance:'⋀⋀⋀',garage:'╎·╎·',electro:'▚▚',synthwave:'≋≋'};
const voiceHints = {
  kick:'The low drum thump marks the pulse; gain balances its punch.',
  bass:'Pitched low notes add movement beneath the kick. Leave room for both.',
  snare:'The crisp backbeat gives the rhythm its snap.',
  hat:'Bright noise ticks subdivide the beat and add pace.',
  lead:'The foreground melody. Gain brings it forward; steps place notes and Density adds activity.',
  pad:'A sustained chord bed behind the melody. Longer decay lets chords overlap.'
};
const toneHints = {wave:'Wave changes tone: sine is round, triangle soft, saw bright, square hollow. Percussion has its own voice shaping.',decay:'Decay is how long a voice rings after each hit, in seconds.'};
const genreButtons = {};
const effectHints = {cutoff:'Cutoff removes brightness above this frequency. Lower it for a darker mix.',resonance:'Resonance emphasizes the filter edge. High values can become piercing; start gently.',drive:'Drive adds grit and harmonics to the mix.',delay:'Delay adds rhythmic echoes.',reverb:'Reverb adds a room-like tail and space.'};
for(const [key,style] of Object.entries(STYLES)) {
  const b=make('button','genre'); b.type='button'; b.dataset.genre=key; b.setAttribute('aria-pressed',String(key===settings.style));
  b.append(make('span','genre-mark',genreMarks[key]||'∿'),make('span','genre-name',style.name),make('small','',String(style.bpm)));
  b.title=style.description; b.addEventListener('click',()=>{resetCadence();freshSound(key);updateSound(true);renderSettings();announce(`${style.name} variation loaded. Make it yours.`);}); genreButtons[key]=b;
}
$('#genres').append(...Object.values(genreButtons));
for (const [id,scale] of Object.entries(SCALES)) { const option=make('option','',scale.name);option.value=id;$('#scale').append(option); }
['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'].forEach((note,i)=>{const o=make('option','',note);o.value=i;$('#root').append(o);});
const laneLabels={}, laneSteps={}, stepColumns=Array.from({length:16},()=>[]);
{
  const cells=[make('span'),...stepColumns.map((_,i)=>make('span',`step-number${i%4===0?' beat':''}`,String(i+1).padStart(2,'0')))];
  LANES.forEach((lane,row)=>{
    const label=laneLabels[lane]=make('button','lane-label');label.type='button';label.dataset.muteLane=lane;label.setAttribute('aria-label',`Mute ${lane} lane`);label.title='Mute or unmute this lane';
    label.append(make('small','',String(row+1).padStart(2,'0')),document.createTextNode(lane.toUpperCase()));
    laneSteps[lane]=stepColumns.map((column,i)=>{
      const b=make('button',`step${row>=3?' synth':''}${i%4===0?' quarter':''}`);b.type='button';b.dataset.lane=lane;b.dataset.step=i;
      b.setAttribute('aria-label',`${lane} step ${i+1}`);column.push(b);return b;
    });
    cells.push(label,...laneSteps[lane]);
  });
  $('#sequencer').append(...cells);
}
function syncSequencer() {
  for(const lane of LANES) {
    setAttribute(laneLabels[lane],'aria-pressed',settings.channels[lane].mute);
    laneSteps[lane].forEach((button,i)=>setAttribute(button,'aria-pressed',settings.patterns[lane][i]));
  }
}
// One delegated listener set serves all 96 steps: click/tap toggles, a mouse or pen drag paints along a lane.
{
  const grid=$('#sequencer'), stepAt=target=>target.closest?.('button.step');
  let paint=null, pointerHandled=false;
  const setStep=(button,value)=>{
    const {lane,step}=button.dataset;
    if(settings.patterns[lane][step]===value)return false;
    settings.patterns[lane][step]=value;button.setAttribute('aria-pressed',String(value));return true;
  };
  grid.addEventListener('pointerdown',e=>{
    const b=stepAt(e.target);
    // Touch keeps tap-to-toggle so swiping can still scroll the grid.
    if(!b||e.button!==0||e.pointerType==='touch')return;
    pointerHandled=true;paint={lane:b.dataset.lane,value:!settings.patterns[b.dataset.lane][b.dataset.step]};
    setStep(b,paint.value);updateSound(true);
  });
  grid.addEventListener('pointerover',e=>{const b=paint&&stepAt(e.target);if(b&&b.dataset.lane===paint.lane&&setStep(b,paint.value))updateSound();});
  // The click that follows pointerup is dispatched before this timeout clears the flag.
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{paint=null;setTimeout(()=>{pointerHandled=false;});});
  grid.addEventListener('click',e=>{
    const mute=e.target.closest('[data-mute-lane]'), b=stepAt(e.target);
    if(mute) { const channel=settings.channels[mute.dataset.muteLane];channel.mute=!channel.mute;updateSound(true);syncControls(); }
    else if(b&&!pointerHandled) { setStep(b,!settings.patterns[b.dataset.lane][b.dataset.step]);updateSound(true); }
  });
  grid.addEventListener('keydown',e=>{
    const b=stepAt(e.target), move={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[e.key];
    if(!b||!move||e.ctrlKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    const lane=LANES[clamp(LANES.indexOf(b.dataset.lane)+move[0],0,LANES.length-1)], step=(Number(b.dataset.step)+move[1]+16)%16;
    laneSteps[lane][step].focus();
  });
}
for(const lane of LANES) { const option=make('option','',lane[0].toUpperCase()+lane.slice(1));option.value=lane;$('#toolLane').append(option); }
const entropy=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
function transformLanes(transform,message) {
  for(const lane of $('#toolLane').value==='all'?LANES:[$('#toolLane').value])settings.patterns[lane]=transform(settings.patterns[lane],lane);
  updateSound(true);syncSequencer();announce(message);
}
$('#laneShiftLeft').addEventListener('click',()=>transformLanes(pattern=>shiftPattern(pattern,-1),'Pattern shifted one step earlier.'));
$('#laneShiftRight').addEventListener('click',()=>transformLanes(pattern=>shiftPattern(pattern,1),'Pattern shifted one step later.'));
$('#laneClear').addEventListener('click',()=>transformLanes(pattern=>pattern.map(()=>false),'Pattern cleared. Undo brings it back.'));
$('#laneRandom').addEventListener('click',()=>transformLanes((_,lane)=>randomPattern(lane,entropy),'Fresh random pattern. Undo brings the old one back.'));
$('#laneSpread').addEventListener('click',guarded(()=>{
  const hits=$('#toolHits').value===''?NaN:Number($('#toolHits').value), pattern=euclidPattern(hits);
  transformLanes(()=>pattern.slice(),`${hits} hit${hits===1?'':'s'} spread evenly across the bar.`);
}));
const taps=[];
$('#tapTempo').addEventListener('click',()=>{
  const now=performance.now();
  if(taps.length&&now-taps[taps.length-1]>2000)taps.length=0;
  taps.push(now);if(taps.length>8)taps.shift();
  if(taps.length<2) { announce('Keep tapping the beat…');return; }
  settings.bpm=clamp(Math.round(60000*(taps.length-1)/(now-taps[0])),...LIMITS.bpm);$('#bpm').value=settings.bpm;
  updateSound();announce(`Tempo set to ${settings.bpm} BPM.`);
});
$('#undo').addEventListener('click',()=>timeTravel(history.undo(),'Undid the last sound change.'));
$('#redo').addEventListener('click',()=>timeTravel(history.redo(),'Redid the sound change.'));
const strips={}, effectControls={}, mixerRefreshers=[];
function buildStrip(lane) {
  const channel=()=>settings.channels[lane], strip=strips[lane]=make('section','channel'), switches=make('div','mute-solo');strip.dataset.channel=lane;strip.title=voiceHints[lane];
  for(const [key,letter,hint] of [['mute','M','Mute silences this voice.'],['solo','S','Solo isolates this voice; multiple solos can play together.']]) {
    const b=make('button','',letter);b.title=hint;b.setAttribute('aria-label',`${key} ${lane}`);switches.append(b);
    b.addEventListener('click',()=>{channel()[key]=!channel()[key];updateSound(true);syncControls();});
    mixerRefreshers.push(()=>setAttribute(b,'aria-pressed',channel()[key]));
  }
  const patches=Object.entries(INSTRUMENTS).filter(([,patch])=>patch.lanes.includes(lane)).map(([id,patch])=>[id,patch.name,patch.description]);
  const instrument=selectControl('Instrument',`${lane} instrument`,patches,value=>{channel().instrument=value;showTone();updateSound(true);});
  const wave=selectControl('Wave',`${lane} waveform`,WAVES.map(w=>[w,w.replace('sawtooth','saw')]),value=>{channel().wave=value;updateSound(true);});wave.select.title=toneHints.wave;
  const showTone=()=>{const patch=INSTRUMENTS[instrument.select.value=channel().instrument||'classic'];instrument.select.title=patch.description;wave.select.value=channel().wave;wave.label.hidden=patch.wave===false;};
  const gain=rangeControl(`${lane} gain`,()=>channel().gain,0,1,.01,value=>{channel().gain=value;updateSound();});
  const decay=rangeControl(`${lane} decay`,()=>channel().decay,.03,4,.01,value=>{channel().decay=value;updateSound();},n=>`${n.toFixed(2)}s`);decay.title=toneHints.decay;
  mixerRefreshers.push(gain.refresh,showTone,decay.refresh);
  strip.append(make('h3','',lane),make('p','fine',voiceHints[lane]),switches,gain,instrument.label,wave.label,decay,make('p','fine','Wave = tone · Decay = ring length'));
}
const EFFECTS=[['cutoff','Cutoff',40,20000,10,n=>`${Math.round(n)} Hz`],['resonance','Resonance',0,18,.1,n=>n.toFixed(1)],['drive','Drive',0,1,.01],['reverb','Reverb',0,1,.01],['delay','Delay',0,.8,.01]];
function refreshMixer() { for(const refresh of mixerRefreshers)refresh(); }
/** Put every strip and effect in the mixer, whose first opening builds them; the tour borrows some. */
function placeMixer() {
  if(!mixerRefreshers.length) {
    LANES.forEach(buildStrip);
    for(const [key,title,min,max,step,format] of EFFECTS) {
      const control=effectControls[key]=rangeControl(title,()=>settings[key],min,max,step,value=>{settings[key]=value;updateSound();},format);
      control.dataset.effect=key;control.title=effectHints[key];control.append(make('span','fine',effectHints[key]));mixerRefreshers.push(control.refresh);
    }
  }
  $('#mixer').append(...Object.values(strips));$('#effects').append(...Object.values(effectControls));refreshMixer();
}
const settingInputs=$$('[data-setting]');
/** Show the current settings in every control. */
function syncControls() { for(const input of settingInputs)input.value=settings[input.dataset.setting];syncSequencer();refreshMixer(); }
function syncReadouts() {
  const style=STYLES[settings.style]; setText($('#styleTitle').firstChild,style.name);
  setText($('#styleDescription'),style.description);setText($('#transportStyle'),style.name.toUpperCase());setText($('#transportBpm'),`${settings.bpm} BPM`);
  setText($('#swingValue'),`${Math.round(settings.swing*100)}%`);setText($('#densityValue'),`${Math.round(settings.density*100)}%`);
  for(const [key,button] of Object.entries(genreButtons))setAttribute(button,'aria-pressed',key===settings.style);
  $('#undo').disabled=!history.canUndo;$('#redo').disabled=!history.canRedo;
}
function renderSettings() { syncControls();syncReadouts();drawScore(); }
settingInputs.forEach(input=>{
  input.addEventListener('input',()=>{
    const key=input.dataset.setting;
    if(key==='scale')settings.scale=input.value;
    else {const n=Number(input.value),limits=LIMITS[key];if(!Number.isFinite(n)||input.value==='')return;settings[key]=clamp(n,...limits);if(['seed','root','bpm'].includes(key))settings[key]=Math.round(settings[key]);}
    updateSound(input.tagName==='SELECT');
  });
  // A typed number may have been clamped or left incomplete: show the value actually in use.
  if(input.type==='number')input.addEventListener('change',()=>{input.value=settings[input.dataset.setting];});
});
$('#variation').addEventListener('click',()=>{
  resetCadence();
  freshSound();
  updateSound(true);renderSettings();announce(`New genre variation · seed ${settings.seed}. Master volume preserved.`);
});
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>{
  $$('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  ['groove','remix','code'].forEach(v=>$(`#${v}View`).hidden=v!==b.dataset.view);
}));
let opener;
$$('[data-open]').forEach(b=>b.addEventListener('click',()=>{opener=b;if(b.dataset.open==='mixerSheet')placeMixer();$('#'+b.dataset.open).showModal();}));
$$('dialog').forEach(dialog=>{
  dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{if(dialog.id!=='tourSheet')opener?.focus();});
  dialog.addEventListener('keydown',e=>{
    if(e.key!=='Tab')return;
    const controls=[...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
    const first=controls[0],last=controls[controls.length-1];
    if(!first)return;
    if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
});
const tourSteps = [
  {title:'Kick vs bass',text:'Kick is a short drum thump; bass plays pitched low notes. Try lowering kick gain a little, then compare the bass level. Keep master low when you listen.',voices:['kick','bass']},
  {title:'Hats & snare',text:'Hats are bright timekeeping ticks; snare adds the backbeat. Short hat decay is tight, longer decay adds a wash. Try muting one voice to hear what it contributes.',voices:['hat','snare']},
  {title:'Lead: your melody',text:'Lead carries the tune. Gain brings it forward, lit steps decide when notes play, and Density controls generated activity. Try toggling a lead step or lowering Density for more space.',voices:['lead'],melody:true},
  {title:'Pad, wave & decay',text:'Pad fills the space behind the lead with chords. Wave chooses the tone: sine is round, saw is bright, square is hollow. Decay chooses how long a note rings. Try a softer wave or shorter decay.',voices:['pad']},
  {title:'Filter & resonance',text:'Cutoff darkens or opens the shared mix. Resonance accents the filter edge. Try lowering cutoff, then gently adding resonance; high resonance can be sharp.',effects:['cutoff','resonance']},
  {title:'Drive, delay & reverb',text:'Drive adds grit, delay repeats echoes, reverb adds space. Try reducing one effect to hear a drier, clearer groove. These affect every voice together.',effects:['drive','delay','reverb']},
  {title:'Mute, solo & master',text:'M mutes a voice; S solos it. Multiple soloed voices play together. Master controls overall listening level, not the balance between instruments. Nothing here starts audio: finish, then press Play when ready.',voices:['lead'],master:true}
];
let tourIndex=0, tourOpener;
function dismissWelcome() {
  $('#welcome').hidden=true;
  try { localStorage.setItem(WELCOME,'seen'); } catch { /* Dismissal still works for this visit. */ }
}
$('#dismissWelcome').addEventListener('click',()=>{dismissWelcome();$('#play').focus();});
function renderTour() {
  const step=tourSteps[tourIndex], controls=$('#tourControls');
  placeMixer();controls.replaceChildren();
  $('#tourTitle').textContent=step.title;$('#tourText').textContent=step.text;
  $('#tourProgress').textContent=`INSTRUMENT TOUR / ${tourIndex+1} OF ${tourSteps.length}`;
  controls.append(...(step.voices||[]).map(lane=>strips[lane]),...(step.effects||[]).map(effect=>effectControls[effect]));
  if(step.melody) {
    controls.append(rangeControl('Melody density',()=>settings.density,0,1,.01,value=>{settings.density=value;$('#density').value=value;updateSound();}));
    const steps=make('div','tour-steps');steps.setAttribute('aria-label','Lead melody steps');
    for(let i=0;i<16;i++) {
      const b=make('button','',String(i+1));b.setAttribute('aria-label',`Tour lead step ${i+1}`);b.setAttribute('aria-pressed',String(settings.patterns.lead[i]));
      b.addEventListener('click',()=>{settings.patterns.lead[i]=!settings.patterns.lead[i];b.setAttribute('aria-pressed',String(settings.patterns.lead[i]));updateSound(true);syncSequencer();});steps.append(b);
    }
    controls.append(steps);
  }
  if(step.master)controls.append(rangeControl('Tour master volume',()=>settings.master,0,1,.01,value=>{settings.master=value;$('#master').value=value;updateSound();}));
  $('#tourBack').disabled=tourIndex===0;$('#tourNext').textContent=tourIndex===tourSteps.length-1?'Done':'Next';
  $('#tourSheet').scrollTop=0;$('#tourTitle').focus();
}
function openTour(button,index=0) {
  tourOpener=button;tourIndex=index;
  // Keep the inline welcome until closing so focus can return to its launch button.
  try { localStorage.setItem(WELCOME,'seen'); } catch { /* The tour also works without storage. */ }
  $('#tourSheet').showModal();renderTour();
}
$$('[data-tour]').forEach(button=>button.addEventListener('click',()=>openTour(button)));
$('#melodyQuick').addEventListener('click',e=>openTour(e.currentTarget,2));
$('#tourNext').addEventListener('click',()=>{if(tourIndex===tourSteps.length-1)$('#tourSheet').close();else {tourIndex++;renderTour();}});
$('#tourBack').addEventListener('click',()=>{if(tourIndex>0){tourIndex--;renderTour();}});
$('#tourSkip').addEventListener('click',()=>$('#tourSheet').close());
$('#tourSheet').addEventListener('close',()=>{placeMixer();renderSettings();tourOpener?.focus();});
$('#theme').addEventListener('change',e=>{look.theme=e.target.value;saveLook();});
$('#textSize').addEventListener('change',e=>{look.textSize=e.target.value;saveLook();});
$('#motion').addEventListener('change',e=>{look.motion=e.target.checked;saveLook();});
$('#keepAwake').addEventListener('change',e=>{look.awake=e.target.checked;saveLook();});
if(!navigator.wakeLock) { $('#keepAwake').disabled=true;$('#awakeHint').textContent='This browser has no screen wake lock, so the screen follows your device settings.'; }
$('#freshVisits').checked=freshVisits;
$('#freshVisits').addEventListener('change',e=>{
  freshVisits=e.target.checked;
  try { localStorage.setItem(VISITS,String(freshVisits)); }
  catch { announce('Visit preference applies now, but browser storage is unavailable.','#settingsStatus'); }
});
function syncPlay() {
  const playing=engine.playing && engine.context?.state==='running';
  document.body.classList.toggle('is-playing',playing);setText($('#play').firstChild,playing?'Ⅱ ':'▶ ');setText($('#play span'),playing?'Pause':'Play');
  setAttribute($('#play'),'aria-label',playing?'Pause groovebox':'Play groovebox');setText($('#playState'),playing?'PLAYING':'STANDBY');scheduleVisuals();drawScore();
}
const observedContexts = new WeakSet();
function subscribeAudioContext() {
  const context=engine.context;
  if(!context || observedContexts.has(context))return;
  observedContexts.add(context);
  context.addEventListener('statechange',()=>{
    if(context!==engine.context)return;
    syncPlay();renderVariationStatus();renderDiagnostics();
    if(context.state!=='running')announce('Audio interrupted/paused by device. Tap Play or Run code to resume.');
  });
}
async function initAudio() {
  // Invoke init/resume in the original user gesture, before the first await.
  const pending=engine.init();
  subscribeAudioContext();
  try {await pending;started=true;}
  catch(error) {lastAudioError=diagnosticError(error);throw error;}
  finally {syncPlay();renderDiagnostics();}
}
async function togglePlay() {
  const running=engine.context?.state==='running';
  if(engine.playing && running) { variationTick();engine.pause();clearCadenceTimer(); }
  else {
    if(engine.playing) {engine.pause();clearCadenceTimer();}
    await initAudio();await engine.play();audioTick=engine.context.currentTime;if(cadenceTimer===null)cadenceTimer=setInterval(variationTick,250);
  }
  syncPlay();renderVariationStatus();announce(engine.playing?'Groovebox playing.':'Groovebox paused.');
}
function stopAll() {
  playbackGeneration++;
  clearCadenceTimer();variationClock.reset();
  engine.stop();decks.forEach((d,i)=>setDeckPlaying(i,false));
  elapsed=0;syncPlay();updateClock();renderVariationStatus();announce('All audio stopped.');
}
$('#play').addEventListener('click',guarded(togglePlay));$('#stop').addEventListener('click',guarded(stopAll));
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&!e.repeat&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!$('dialog[open]')&&!e.target.closest('input,textarea,select,button,a,summary,[contenteditable]')) {e.preventDefault();guarded(togglePlay)();}
  // Text fields keep their own native undo.
  const key=e.key?.toLowerCase();
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&(key==='z'||key==='y')&&!e.target.closest('textarea,input:not([type=range]):not([type=checkbox]),[contenteditable]')) {e.preventDefault();$(key==='y'||e.shiftKey?'#redo':'#undo').click();}
});
function updateClock() {const seconds=Math.floor(elapsed);setText($('#elapsed'),`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`);}
function clearCadenceTimer() { clearInterval(cadenceTimer);cadenceTimer=null;audioTick=null;cadenceEpoch=null; }
function renderVariationStatus() {
  const seconds=Math.ceil(variationClock.remaining), remaining=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  setText($('#variationStatus'),variationClock.enabled ? `Auto variation · ${remaining} ${engine.playing ? 'remaining' : 'on Play / paused'}` : 'Auto variation off');
}
function markCadenceStart() { const now=engine.context?.currentTime;cadenceEpoch=Number.isFinite(now)?now:null; }
function resetCadence() { variationClock.reset();markCadenceStart();renderVariationStatus(); }
function variationTick() {
  const context=engine.context;
  const now=context?.currentTime;
  const delta=audioTick===null || !Number.isFinite(now) ? 0 : Math.max(0,now-audioTick);
  const cadenceDelta=cadenceEpoch===null ? delta : Math.min(delta,Math.max(0,now-cadenceEpoch));
  audioTick=Number.isFinite(now) ? now : null;
  const playing=engine.playing && context?.state==='running';
  if(playing) {
    elapsed+=delta;updateClock();
    // Session stop has priority: never generate a fresh sound at its deadline.
    if(timer && elapsed>=timer*60) {stopAll();announce('Session complete. All audio stopped.');return;}
    if(variationClock.advance(cadenceDelta,true)) {
      freshSound();updateSound(true);renderSettings();announce(`Automatic genre variation · seed ${settings.seed}. Master volume preserved.`);
      if($('#tourSheet').open)renderTour();
    }
  }
  renderVariationStatus();
}
$('#autoVariation').checked=variationClock.enabled;
$('#variationMinutes').value=variationClock.minutes;
renderVariationStatus();
function configureVariation() {
  const input=$('#variationMinutes'), toggle=$('#autoVariation'), minutes=Number(input.value);
  const valid=!!input.value && Number.isFinite(minutes) && minutes>=.1 && minutes<=120;
  input.setCustomValidity(valid ? '' : 'Choose 0.1 to 120 minutes.');
  // Turning off must always work, even while the interval field is incomplete.
  const previousMinutes=variationClock.minutes,previousEnabled=variationClock.enabled;
  variationClock.configure({minutes:valid ? minutes : variationClock.minutes,enabled:toggle.checked && (valid || variationClock.enabled)});
  if(previousMinutes!==variationClock.minutes || previousEnabled!==variationClock.enabled)markCadenceStart();
  toggle.checked=variationClock.enabled;renderVariationStatus();
  if(!valid)input.reportValidity();
  try {localStorage.setItem(CADENCE,JSON.stringify({minutes:variationClock.minutes,enabled:variationClock.enabled}));}
  catch {announce('Automatic variation works for this visit; browser storage is unavailable.');}
}
$('#autoVariation').addEventListener('change',configureVariation);
$('#variationMinutes').addEventListener('input',configureVariation);
$('#timer').addEventListener('change',e=>{timer=Number(e.target.value);elapsed=0;updateClock();$('#timerLabel').textContent=timer?`${timer} min`:'No timer';announce(timer?`Timer set for ${timer} minutes of playback.`:'Session timer off.');});
/** Mark the step that sounds now. */
function updateStep() {
  const step=engine.playing?((Number(engine.step)||0)%16+16)%16:-1;if(step===lastStep)return;
  if(lastStep>=0)for(const b of stepColumns[lastStep])b.removeAttribute('aria-current');
  if(step>=0)for(const b of stepColumns[step])b.setAttribute('aria-current','true');
  lastStep=step;setText($('#beatReadout'),step>=0?`${String(Math.floor(step/4)+1).padStart(2,'0')} : ${String(step%4+1).padStart(2,'0')}`:'01 : 01');
  drawScore();
}
/** True while any layer (groovebox, live code or a deck) is sounding. */
const audioActive=()=>engine.context?.state==='running'&&(engine.playing||!!engine.code||decks.some(d=>d.playing));
const motionOn=()=>look.motion&&!reduced.matches&&!document.hidden;
const animating=()=>audioActive()&&motionOn();
// What moves has a canvas of its own, so that a frame never repaints what stands still.
const score=new Surface($('#score'),drawScore), spectrum=new Surface($('#spectrum'),()=>{},.25), meter=new Surface($('#meter'),()=>{});
const bins=new Uint8Array(512), levels=new Float32Array(1024);
/** Lanes and notes; during playback the sounding step stands out. */
function drawScore() {
  const palette=colors(),step=engine.playing&&motionOn()?lastStep:-1,patterns=LANES.map(lane=>settings.patterns[lane].reduce((bits,on,i)=>on?bits|1<<i:bits,0));
  score.draw([palette,step,...patterns],(ctx,w,h)=>{
    const left=20,top=65,cw=(w-25)/16,rh=(h-110)/6;
    ctx.globalAlpha=.6;ctx.strokeStyle=palette.line;ctx.lineWidth=.6;ctx.beginPath();
    LANES.forEach((_,row)=>{const y=top+(row+.5)*rh;ctx.moveTo(left,y);ctx.lineTo(left+16*cw,y);});ctx.stroke();
    LANES.forEach((lane,row)=>{
      ctx.fillStyle=row<3?palette.accent:palette.lime;
      settings.patterns[lane].forEach((on,i)=>{if(on) { ctx.globalAlpha=i===step?1:.6;ctx.fillRect(left+i*cw+3,top+(row+.25)*rh,Math.max(2,cw-9),rh*.5); }});
    });
    if(step>=0) { ctx.fillStyle=palette.lime;ctx.globalAlpha=.12;ctx.fillRect(left+step*cw,top-8,cw,6*rh+15); }
    ctx.globalAlpha=1;
  });
}
/** Spectrum of the limited master output at this moment, low bins with more room; nothing without a time. */
function drawSpectrum(now) {
  spectrum.draw([now],(ctx,w,h)=>{
    if(now===undefined)return;
    engine.analyser.getByteFrequencyData(bins);
    const bars=48,bw=(w-25)/bars;ctx.fillStyle=colors().accent;ctx.globalAlpha=.16;
    for(let i=0;i<bars;i++) { const level=bins[1+Math.floor((i/bars)**2*400)]/255*(h-90);ctx.fillRect(21+i*bw,h-33-level,bw-2,level); }
  });
}
/** Peak level of the master output on the transport meter; pass 0 to clear it. */
function drawMeter(level) {
  if(level===undefined) { engine.analyser.getFloatTimeDomainData(levels);level=0;for(let i=0;i<levels.length;i++)level=Math.max(level,Math.abs(levels[i])); }
  const {lime}=colors();level=Math.round(Math.min(1,level)*200)/200;
  meter.draw([lime,level],(ctx,w,h)=>{ctx.fillStyle=lime;ctx.fillRect(0,0,w*level,h);});
}
let wakeLock=null, wakeRequest=null;
/** Hold a screen wake lock exactly while sound plays in a visible page and the preference allows it. */
async function syncWakeLock() {
  const wanted=()=>look.awake&&audioActive()&&!document.hidden;
  if(!navigator.wakeLock||wakeRequest)return;
  if(!wanted()) { const lock=wakeLock;wakeLock=null;lock?.release().catch(()=>{});return; }
  if(wakeLock)return;
  try {
    wakeRequest=navigator.wakeLock.request('screen');
    const lock=await wakeRequest;
    lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;});
    wakeLock=lock;
  } catch { /* Denied (battery saver, hidden page): playback continues without it. */ }
  finally { wakeRequest=null; }
  // The state may have changed while the request was pending.
  if(!wanted())syncWakeLock();
}
function frame(now) {
  if(!animating()) { scheduleVisuals();drawScore();return; }
  updateStep();drawSpectrum(now);drawMeter();
  if(!$('#remixView').hidden)decks.forEach((d,i)=>{if(d.playing)drawWave(i);});
  // 30 frames a second are plenty here; the page sleeps in between.
  visualTimer=setTimeout(()=>{raf=requestAnimationFrame(frame);},25);
}
/** Follow the audio: in frames while the score moves, just the step marks without motion, nothing at rest. Call after every play-state change. */
function scheduleVisuals() {
  cancelAnimationFrame(raf);clearTimeout(visualTimer);syncWakeLock();updateStep();
  if(animating()) { raf=requestAnimationFrame(frame);return; }
  drawSpectrum();drawMeter(0);
  if(engine.playing&&!document.hidden)visualTimer=setInterval(updateStep,70);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveUnsaved();scheduleVisuals();});reduced.addEventListener?.('change',()=>{scheduleVisuals();drawScore();});
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',()=>{palette=null;drawScore();decks.forEach((d,i)=>drawWave(i));});
const decibels=n=>`${n>0?'+':''}${n} dB`;
// [key, title, min, max, step, readout]
const DECK_CONTROLS=[['gain','Gain',0,1,.01],['rate','Rate',.5,2,.01,n=>`${n.toFixed(2)}×`],['cutoff','Cutoff',40,20000,10,n=>`${Math.round(n)} Hz`],['low','Low EQ',-24,12,.5,decibels],['mid','Mid EQ',-24,12,.5,decibels],['high','High EQ',-24,12,.5,decibels]];
const waves=[], playheads=[];
function setDeckPlaying(index,playing) {
  decks[index].playing=playing;
  const button=$(`#deckPlay${index}`);button.textContent=playing?'Ⅱ Pause':'▶ Play';button.setAttribute('aria-pressed',String(playing));
  drawWave(index);scheduleVisuals();
}
function buildDeck(index) {
  const deck=make('section','deck'),heading=make('div','deck-heading'),name=make('p','deck-name','No audio loaded'),wave=make('canvas','waveform'),playhead=make('canvas','playhead'),waveBox=make('div','wave-box');waveBox.append(wave,playhead);name.id=`deckName${index}`;wave.id=`wave${index}`;wave.setAttribute('aria-label',`Deck ${index?'B':'A'} waveform with loop region and playhead`);wave.title='Click to move the playhead within the loop';
  const upload=make('label','file-button','Load local audio ↑'),file=make('input');file.type='file';file.accept='audio/*';file.setAttribute('aria-label',`Load deck ${index?'B':'A'}`);upload.append(file);heading.append(make('h3','',index?'B /':'A /'),upload);deck.append(heading,name,waveBox);
  const controls=make('div','inline'),play=make('button','','▶ Play'),stop=make('button','','■ Stop'),reverse=make('button','','Reverse');play.id=`deckPlay${index}`;play.setAttribute('aria-pressed','false');reverse.setAttribute('aria-pressed','false');controls.append(play,stop,reverse);deck.append(controls);
  const sliders=make('div','deck-controls');deck.dataset.deckIndex=index;reverse.id=`deckReverse${index}`;
  decks[index].controls=DECK_CONTROLS.map(([key,title,min,max,step,format])=>{const c=rangeControl(title,()=>engine.decks[index][key],min,max,step,value=>{decks[index][key]=value;if(decks[index].loaded)engine.deck(index,{[key]:value});compositionChanged();},format);c.dataset.deckControl=key;return c;});sliders.append(...decks[index].controls);deck.append(sliders);
  const loops=make('div','loop-inputs');['start','end'].forEach(key=>{const label=make('label','',key==='start'?'LOOP IN / seconds':'LOOP OUT / seconds'),input=make('input');input.type='number';input.min=0;input.max=0;input.step=.01;input.value=0;input.id=`deck${index}${key}`;input.setAttribute('aria-label',`Deck ${index?'B':'A'} loop ${key}`);input.addEventListener('change',guarded(()=>{
    if(!decks[index].loaded)return;const a=Number($(`#deck${index}start`).value),b=Number($(`#deck${index}end`).value);
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>decks[index].duration||b-a<.05)throw new Error('Loop out must be later than loop in, within the track duration.');
    engine.deck(index,{start:a/decks[index].duration,end:b/decks[index].duration});compositionChanged();drawWave(index);announce('Loop points updated.');
  }));label.append(input);loops.append(label);});deck.append(loops);$('#decks').append(deck);
  const redraw=()=>drawWave(index);waves[index]=new Surface(wave,redraw);playheads[index]=new Surface(playhead,redraw,.01);
  const load=guarded(async selected=>{
    if(!selected)return;if(selected.size>40*1024*1024)throw new Error('Choose a track smaller than 40 MB.');
    tracksUI?.invalidate();
    const token=++deckUploadGenerations[index], replacement=replacementGeneration;
    const current=()=>token===deckUploadGenerations[index]&&replacement===replacementGeneration;
    const original=decks[index], expected=original.expectedAssetId, previousName=name.textContent;
    const decodingName=`Decoding ${selected.name}…`;
    const restoreName=()=>{if(name.textContent===decodingName)name.textContent=previousName;};
    name.textContent=decodingName;file.disabled=true;
    try {
      const bytes=await selected.arrayBuffer(), id=await assetId(selected,bytes);
      if(expected&&id!==expected)throw new Error('This is not the matching original audio file. Load another full track to replace the recipe.');
      const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      if(!Offline)throw new Error('Offline audio decoding is unavailable.');
      const buffer=await new Offline(1,1,44100).decodeAudioData(bytes);
      if(buffer.duration>300||buffer.length*buffer.numberOfChannels>28000000)throw new Error('Audio limit: 5 minutes / 28 million decoded samples.');
      if(!current()){restoreName();return;}
      const controls=expected?{assetId:id,...Object.fromEntries(['gain','rate','cutoff','low','mid','high','start','end','reverse'].map(k=>[k,engine.decks[index][k]]))}:null;
      installDeck(index,buffer,selected,controls,{id,name:selected.name,type:selected.type,size:selected.size});announce(`Deck ${index?'B':'A'} ready. ${selected.name}`);
    } catch(error) {if(!current()){restoreName();return;}name.textContent=decks[index].loaded?'Previous audio remains loaded.':'Missing or undecodable audio. Reattach the matching original.';throw error;} finally {if(token===deckUploadGenerations[index]){file.disabled=false;file.value='';}}
  });
  file.addEventListener('change',()=>load(file.files[0]));
  // Dropping a file anywhere on the deck loads it, like the Load button.
  deck.addEventListener('dragover',e=>{if(!e.dataTransfer?.types.includes('Files')||file.disabled)return;e.preventDefault();e.dataTransfer.dropEffect='copy';deck.classList.add('dropping');});
  deck.addEventListener('dragleave',e=>{if(!deck.contains(e.relatedTarget))deck.classList.remove('dropping');});
  deck.addEventListener('drop',e=>{deck.classList.remove('dropping');if(!e.dataTransfer?.files.length||file.disabled)return;e.preventDefault();load(e.dataTransfer.files[0]);});
  wave.addEventListener('pointerdown',e=>{if(!decks[index].loaded||e.button!==0)return;const r=wave.getBoundingClientRect();engine.seekDeck(index,(e.clientX-r.left)/r.width);drawWave(index);});
  play.addEventListener('click',guarded(async()=>{if(!decks[index].loaded)throw new Error('Load a local audio file first.');const playing=!decks[index].playing || engine.context?.state!=='running';if(playing && decks[index].playing)engine.deck(index,{playing:false});await initAudio();engine.deck(index,{playing});setDeckPlaying(index,playing);announce(`Deck ${index?'B':'A'} ${playing?'playing':'paused. Play continues from here; Stop returns to the loop start'}.`);}));
  stop.addEventListener('click',guarded(()=>{if(decks[index].loaded){engine.deck(index,{playing:false});engine.rewindDeck(index);}setDeckPlaying(index,false);}));
  reverse.addEventListener('click',guarded(()=>{if(!decks[index].loaded)throw new Error('Load audio before reversing it.');const reversed=reverse.getAttribute('aria-pressed')!=='true';engine.deck(index,{reverse:reversed});compositionChanged();reverse.setAttribute('aria-pressed',String(reversed));}));
}
/** Loop region and peaks; the playhead lies on a canvas above them. */
function drawWave(index) {
  const palette=colors(),{accent,lime,ink}=palette,{peaks}=decks[index],{start,end}=engine.decks[index],progress=engine.deckProgress(index);
  waves[index].draw([palette,peaks,start,end],(ctx,w,h)=>{
    ctx.strokeStyle=accent;ctx.lineWidth=1.5;ctx.beginPath();
    if(!peaks.length) { ctx.globalAlpha=.3;ctx.moveTo(10,h/2);ctx.lineTo(w-10,h/2);ctx.stroke();ctx.globalAlpha=1;return; }
    ctx.fillStyle=lime;ctx.globalAlpha=.12;ctx.fillRect(start*w,0,(end-start)*w,h);ctx.globalAlpha=1;
    peaks.forEach((peak,i)=>{const x=i/peaks.length*w,a=Math.min(1,peak)*h*.43;ctx.moveTo(x,h/2-a);ctx.lineTo(x,h/2+a);});ctx.stroke();
  });
  playheads[index].draw([ink,progress],(ctx,w,h)=>{if(progress!==null) { ctx.fillStyle=ink;ctx.fillRect(clamp(progress*w-1,0,w-2),0,2,h); }});
}
buildDeck(0);buildDeck(1);
$('#crossfader').addEventListener('input',guarded(e=>{engine.crossfade(Number(e.target.value));compositionChanged();}));
for(const name of Object.keys(EXAMPLES)){const o=make('option','',name);o.value=name;$('#codeExample').append(o);}
$('#codeEditor').value=code;
$('#codeEditor').maxLength=64000;
$('#codeHint').append(make('p','','One global code tempo: the final use_bpm applies to every code loop, independently of the groovebox. Sleep and attack/sustain/release values are in beats. Synths: sine, saw, square, tri, triangle, bass, prophet, beep, sub, reese, acid, fm_bell, pluck, supersaw, organ, glass_pad. Synthesized percussion samples: bd_haus, bd_tek, sn_dub, drum_snare_hard, drum_cymbal_closed, drum_cymbal_open, bd_808, bd_909, bd_industrial, sn_909, drum_clap, perc_snap, rim, hat_closed, hat_open, hat_metallic. Repeat a phrase with 4.times do … end. Play notes together with play [:c3, :e3, :g3] or play chord(:e3, :minor7) — chords: major, minor, dim, aug, sus2, sus4, major7, minor7, dom7. Step through notes with play_pattern_timed [:c4, :r, :g4], 0.25 (one duration or a [list]; :r is a rest) or play_pattern for one beat each. use_transpose 7 and use_octave -1 shift every following note. Ctrl/⌘+Enter runs the code. Use the commands listed here and the included examples to build your loops.'));
$('#codeEditor').addEventListener('input',()=>{code=$('#codeEditor').value;persist();});
$('#codeExample').addEventListener('change',e=>{code=EXAMPLES[e.target.value];$('#codeEditor').value=code;persist();announce('Example loaded. Run it to hear the changes.','#codeStatus');});
/** Compile the editor; a syntax error selects its source line so it is easy to find. */
function compileEditor() {
  const editor=$('#codeEditor');
  try { return compile(editor.value); }
  catch(error) {
    const line=Number(/^Line (\d+):/.exec(error.message)?.[1]), lines=editor.value.split('\n');
    if(line>=1&&line<=lines.length) { const start=lines.slice(0,line-1).reduce((sum,text)=>sum+text.length+1,0);editor.focus();editor.setSelectionRange(start,start+lines[line-1].length); }
    throw error;
  }
}
$('#runCode').addEventListener('click',guarded(async()=>{const program=compileEditor();await initAudio();await engine.runCode(program);scheduleVisuals();announce('Code running locally. Stop code silences this part only.','#codeStatus');},'#codeStatus'));
$('#stopCode').addEventListener('click',guarded(()=>{engine.stopCode();scheduleVisuals();announce('Code stopped.','#codeStatus');},'#codeStatus'));
$('#codeEditor').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();$('#runCode').click();}});
async function download(blob,name) {
  if(window.BoomboxAndroid?.saveFile) {
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Could not prepare file for Android.'));reader.readAsDataURL(blob);});
    window.BoomboxAndroid.saveFile(name,blob.type||'application/octet-stream',data);return;
  }
  const url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
$('#exportCode').addEventListener('click',guarded(()=>download(new Blob([$('#codeEditor').value],{type:'text/plain'}),'boombox-live.rb'),'#codeStatus'));
$('#exportProject').addEventListener('click',guarded(async()=>{await download(new Blob([JSON.stringify({version:1,settings,code},null,2)],{type:'application/json'}),'boombox-project.json');announce('Project export opened. Choose a location to save.','#settingsStatus');},'#settingsStatus'));
$('#importProject').addEventListener('change',guarded(async e=>{
  const file=e.target.files[0];if(!file)return;
  const token=tracksUI?.invalidate();replacementGeneration++;playbackGeneration++;
  try {if(file.size>256000)throw new Error('Project JSON must be smaller than 256 KB.');const parsed=JSON.parse(await file.text());if(parsed.version!==1||!parsed.settings)throw new Error('Unsupported project. Expected Boombox project version 1.');const imported=safeSettings(parsed.settings);const importedCode=Object.prototype.hasOwnProperty.call(parsed,'code')?safeCode(parsed.code):code;if(tracksUI&&!tracksUI.isCurrent(token))return;stopAll();settings=imported;code=importedCode;$('#codeEditor').value=code;history.reset(JSON.stringify(settings));updateSound();renderSettings();announce('Project imported. Audio files are not part of JSON projects.','#settingsStatus');}finally{e.target.value='';}
},'#settingsStatus'));
$('#exportWav').addEventListener('click',guarded(async()=>{const button=$('#exportWav');button.disabled=true;announce('Rendering the groovebox…','#exportStatus');try{await initAudio();const seconds=Number($('#exportLength').value),blob=await engine.exportWav(seconds);await download(blob,`boombox-${seconds}s.wav`);announce('WAV export opened. Choose a location to save.','#exportStatus');}finally{button.disabled=false;}},'#exportStatus'));
if(typeof engine.startRecording==='function'&&typeof engine.stopRecording==='function') {
  $('#recordMix').hidden=false;$('#recordMix').addEventListener('click',guarded(async()=>{await initAudio();if(recording){const blob=await engine.stopRecording();recording=false;await download(blob,`boombox-live.${blob.type?.includes('ogg')?'ogg':blob.type?.includes('wav')?'wav':'webm'}`);$('#recordMix').textContent='● Record live mix';announce('Recording export opened.','#exportStatus');}else{await engine.startRecording();recording=true;$('#recordMix').textContent='■ Finish recording';announce('Recording live output. Keep the app in the foreground.','#exportStatus');}},'#exportStatus'));
}
$('#resetProject').addEventListener('click',()=>{if(!confirm('Reset sound and pattern? Your appearance preferences will stay.'))return;tracksUI?.invalidate();replacementGeneration++;stopAll();settings=defaultSettings();updateSound(true);renderSettings();announce('Sound reset. Undo restores the previous sound.','#settingsStatus');});
async function offlineRequest(type) {
  if(!('serviceWorker' in navigator))throw new Error('Offline caching requires a supported browser and HTTPS or localhost.');
  let deadline;
  try {
    registration=await Promise.race([
      (async()=>{const r=await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;return r;})(),
      new Promise((_,reject)=>{deadline=setTimeout(()=>reject(new Error('Offline installation did not finish. Check your connection, then Save offline to retry.')),10000);})
    ]);
  } finally {clearTimeout(deadline);}
  const worker=registration.active||navigator.serviceWorker.controller;if(!worker)throw new Error('Offline worker is installing. Try again in a moment.');
  return new Promise((resolve,reject)=>{const channel=new MessageChannel(),timeout=setTimeout(()=>{channel.port1.close();reject(new Error('Offline check timed out. Reload and try again.'));},20000);channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data);};worker.postMessage({type},[channel.port2]);});
}
function showOffline(result) { if(result.error)throw new Error(result.error);$('#offlineStatus').textContent=result.ready?`Ready offline · ${result.total} assets`:`Not ready · ${Array.isArray(result.missing)?result.missing.length:result.missing} missing of ${result.total}`; }
$('#saveOffline').addEventListener('click',guarded(async()=>{const b=$('#saveOffline');b.disabled=true;$('#offlineStatus').textContent='Saving local assets…';try{showOffline(await offlineRequest('SAVE_OFFLINE'));}finally{b.disabled=false;}},'#offlineStatus'));
if(window.BoomboxAndroid&&location.origin==='https://boombox.local') {
  $('#offlineStatus').textContent='Bundled offline · no download needed';$('#saveOffline').disabled=true;
} else if('serviceWorker' in navigator)offlineRequest('CHECK_OFFLINE').then(showOffline).catch(error=>{$('#offlineStatus').textContent=errorMessage(error);});
if('serviceWorker' in navigator) {
  const updating=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(updating)announce('Boombox was updated in the background. Reload when convenient to use the new version.');});
}
// Keep the focused control clear of the fixed transport without scrolling the whole page sideways.
document.addEventListener('focusin',e=>{if(e.target.closest('dialog,.transport')||!e.target.getBoundingClientRect)return;requestAnimationFrame(()=>{const bottom=e.target.getBoundingClientRect().bottom,top=$('.transport').getBoundingClientRect().top;if(bottom>top-12)window.scrollBy(0,bottom-top+20);});});
function deckPeaks(buffer) {
  const data=buffer.getChannelData(0);return Array.from({length:160},(_,i)=>{let peak=0;for(let j=Math.floor(i*data.length/160);j<Math.floor((i+1)*data.length/160);j++)peak=Math.max(peak,Math.abs(data[j]));return peak;});
}
function installDeck(i,buffer,file,metadata,manifest) {
  const controls=metadata||{gain:.8,rate:1,cutoff:20000,low:0,mid:0,high:0,start:0,end:1,reverse:false};
  engine.deck(i,{playing:false});Object.assign(engine.decks[i],{buffer:buffer||null,reversed:false,offset:null,...controls,playing:false});
  const d=decks[i];Object.assign(d,controls,{file:file||null,expectedAssetId:!buffer?metadata?.assetId||null:null,manifest,loaded:!!buffer,playing:false,duration:buffer?.duration||0,peaks:buffer?deckPeaks(buffer):[]});
  $(`#deckName${i}`).textContent=buffer?`${manifest?.name||file?.name||'Local audio'} · ${buffer.duration.toFixed(1)}s`:metadata?'Missing audio · reattach the matching original file':'No audio loaded';
  $(`#deckReverse${i}`).setAttribute('aria-pressed',String(controls.reverse));
  for(const control of d.controls)control.refresh();
  // Whole centiseconds read cleanly; never round past the end of the audio.
  for(const key of ['start','end']){const input=$(`#deck${i}${key}`);input.max=d.duration;input.value=Math.min(d.duration,Math.round(controls[key]*d.duration*100)/100);}
  setDeckPlaying(i,false);compositionChanged();
}
tracksUI=setupTracks({
  download,
  beforeReplace:()=>{replacementGeneration++;playbackGeneration++;},
  activeParts:()=>({groove:engine.playing,code:!!engine.code,decks:engine.decks.map(d=>!!d.playing)}),
  snapshot:()=>({settings:JSON.parse(JSON.stringify(engine.settings)),code:$('#codeEditor').value,crossfade:engine.fade,decks:decks.map((d,i)=>({file:d.file,expectedAssetId:d.expectedAssetId,manifest:d.manifest,controls:Object.fromEntries(['gain','rate','cutoff','low','mid','high','start','end','reverse'].map(k=>[k,engine.decks[i][k]]))}))}),
  apply:({track,assets,buffers})=>{stopAll();settings=track.settings;code=track.code;$('#codeEditor').value=code;history.reset(JSON.stringify(settings));engine.update(settings);for(let i=0;i<2;i++){const metadata=track.decks[i],manifest=track.assets.find(a=>a.id===metadata?.assetId);installDeck(i,buffers.get(metadata?.assetId),assets.get(metadata?.assetId),metadata,manifest);}engine.crossfade(track.crossfade);$('#crossfader').value=track.crossfade;persist();renderSettings();},
  play:p=>{
    // Everything that can fail synchronously is checked before creating/resuming audio.
    for(let i=0;i<2;i++)if(p.decks[i]&&!decks[i].loaded)throw new Error(`Deck ${i?'B':'A'} is missing audio. Reattach its matching original in Remix.`);
    const program=p.code?compile($('#codeEditor').value):null;
    stopAll();
    const token=playbackGeneration, current=()=>token===playbackGeneration;
    // Resume in this gesture; serialize starts so stale cleanup cannot stop a newer track.
    const ready=initAudio();
    ready.catch(()=>{}); // The queued task below reports errors to the track UI.
    trackPlaybackTask=trackPlaybackTask.catch(()=>{}).then(async()=>{
      await ready;if(!current())return;
      if(p.groove){
        await engine.play();
        if(!current()){engine.pause();syncPlay();return;}
        audioTick=engine.context.currentTime;cadenceTimer=setInterval(variationTick,250);
      }
      if(program){
        await engine.runCode(program);
        if(!current()){engine.stopCode();syncPlay();return;}
      }
      for(let i=0;i<2;i++)if(p.decks[i]){engine.deck(i,{playing:true});setDeckPlaying(i,true);}
      syncPlay();announce('Selected track layers playing.');
    });
    return trackPlaybackTask;
  }
});
window.boombox.tracks=tracksUI;
console.info('[boombox-init] rendering controls');
renderSettings();if(!pendingTrackLink)save();saveLook();syncPlay();
console.info('[boombox-init] controls rendered');
const chromium=/Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent);
if(chromium&&Number(chromium[1])<90)announce('Please update Android System WebView / Chrome to Chromium 90 or newer. This instrument requires a modern browser.');
$('#helpSheet').append(make('p','fine','Browser and Android playback are foreground-only; the OS may suspend audio in the background. Android requires an updated System WebView (Chromium 90 or newer).'));
$('#copyDiagnostics').addEventListener('click',async()=>{
  renderDiagnostics();
  try {
    if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText($('#audioDiagnostics').textContent);
    $('#diagnosticsStatus').textContent='Diagnostics copied. Nothing was uploaded.';
  } catch {
    const selection=window.getSelection(),range=document.createRange();
    range.selectNodeContents($('#audioDiagnostics'));selection?.removeAllRanges();selection?.addRange(range);
    $('#diagnosticsStatus').textContent='Copy is unavailable here. Select and copy the diagnostics below, or take a screenshot. Nothing was uploaded.';
  }
});
$$('[data-open="helpSheet"]').forEach(button=>button.addEventListener('click',renderDiagnostics));
renderDiagnostics();
await tracksUI.initialize();
document.documentElement.dataset.ready='true';
