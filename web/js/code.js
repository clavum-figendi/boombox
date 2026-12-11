// Deliberately a parser, not a Ruby interpreter. No source is ever executed.
import {INSTRUMENTS} from './engine.js';
const SYNTHS = {sine:'sine', saw:'sawtooth', square:'square', tri:'triangle', triangle:'triangle', bass:'sawtooth', prophet:'sawtooth', beep:'sine'};
// Familiar Sonic Pi synth names mapped onto the closest Boombox patch.
const SYNTH_VOICES = {tb303:'acid', dsaw:'supersaw', blade:'supersaw', fm:'fm_bell', pretty_bell:'fm_bell', hollow:'glass_pad'};
const CHORDS = {major:[0,4,7], minor:[0,3,7], m:[0,3,7], dim:[0,3,6], aug:[0,4,8], sus2:[0,2,7], sus4:[0,5,7], major7:[0,4,7,11], maj7:[0,4,7,11], minor7:[0,3,7,10], m7:[0,3,7,10], dom7:[0,4,7,10], 7:[0,4,7,10]};
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const SAMPLES = {bd_haus:'kick', bd_tek:'kick', sn_dub:'snare', drum_snare_hard:'snare', drum_cymbal_closed:'hat', drum_cymbal_open:'hat'};
// Synthesized analogues only: these names never fetch or decode a recording.
const SAMPLE_VOICES={...Object.fromEntries(Object.entries(INSTRUMENTS).filter(([id,p])=>id!=='classic'&&p.lanes.some(lane=>['kick','snare','hat'].includes(lane))).map(([id])=>[id,id])),bd_808:'kick_808',bd_909:'kick_909',bd_industrial:'kick_industrial',sn_909:'snare',drum_clap:'clap',perc_snap:'rim',rim:'rim',hat_closed:'hat_closed',hat_open:'hat_open',hat_metallic:'hat_metallic'};
const fail = (line, message) => { throw new SyntaxError(`Line ${line}: ${message}`); };
function number(text, line, min, max) {
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text || '')) fail(line,'Expected a number');
  const value = Number(text);
  if (!Number.isFinite(value) || value < min || value > max) fail(line,`Number must be between ${min} and ${max}`);
  return value;
}
/** MIDI number for a note token; null for the rests :r and :rest. */
function note(text,line) {
  if (/^:(r|rest)$/.test(text)) return null;
  if (/^\d+$/.test(text)) return number(text,line,0,127);
  const m = /^:([a-g])(s|f|#|b)?(-?\d)$/.exec(text);
  if (!m) fail(line,'Expected MIDI number or note such as :e3');
  const n = (Number(m[3])+1)*12 + {c:0,d:2,e:4,f:5,g:7,a:9,b:11}[m[1]] + ({s:1,'#':1,f:-1,b:-1}[m[2]] || 0);
  if (n<0 || n>127) fail(line,'Note outside MIDI range');
  return n;
}
/** Leading note, [list] or chord(...) of a play argument: transposed MIDI values (null = rest) plus the unparsed rest. */
function target(text,line,shift) {
  let m, values;
  if ((m=/^\[([^\]]*)\]/.exec(text))) values=m[1].split(',').map(item=>note(item.trim(),line));
  else if ((m=/^chord\(\s*([^,\s)]+)\s*(?:,\s*[:']?(\w+)'?\s*)?\)/.exec(text))) {
    const root=note(m[1],line), type=m[2]||'major';
    if (root===null) fail(line,'A chord needs a root note');
    if (!own(CHORDS,type)) fail(line,'Unsupported chord');
    values=CHORDS[type].map(interval=>root+interval);
  }
  else if ((m=/^[^,\s]+/.exec(text))) values=[note(m[0],line)];
  else fail(line,'Expected a note');
  values=values.map(value=>value===null?null:value+shift);
  if (values.some(value=>value!==null&&(value<0||value>127))) fail(line,'Note outside MIDI range');
  return {values,rest:text.slice(m[0].length).trim()};
}
/** Step durations of play_pattern_timed: one number or a [list], cycled across the notes. */
function durations(text,line) {
  const m=/^,\s*(\[[^\]]*\]|[^,\s]+)/.exec(text);
  if (!m) fail(line,'Expected a duration or [durations] after the notes');
  const values=(m[1].startsWith('[')?m[1].slice(1,-1).split(','):[m[1]]).map(item=>number(item.trim(),line,.001,64));
  return {values,rest:text.slice(m[0].length).trim()};
}
/** Trailing `, amp: 1, release: 0.2` options as event fields. */
function options(text,line) {
  if (!text) return {};
  if (!text.startsWith(',')) fail(line,'Expected comma before options');
  const fields={attack:0,sustain:0,release:.25};
  for (const option of text.slice(1).split(',')) {
    const opt=/^\s*(amp|release|sustain|attack)\s*:\s*(\S+)\s*$/.exec(option);
    if (!opt) fail(line,'Unsupported or malformed option');
    fields[opt[1]]=number(opt[2],line,0,opt[1]==='amp'?2:16);
  }
  return fields;
}
export function compile(source) {
  if (typeof source !== 'string' || source.length>64000) throw new SyntaxError('Line 1: Source must be text under 64 KB');
  const lines = source.split(/\r?\n/).map((text,i)=>({text:text.replace(/\s+#.*$|^#.*$/,'').trim(),line:i+1})).filter(x=>x.text);
  let cursor=0, bpm=132, wave='sine', voice='classic', expanded=0, transpose=0, octave=0;
  const loops=[], names=new Set();
  function block(nested=false, depth=0) {
    if(depth>8) fail(lines[cursor]?.line || 1,'Nesting is limited to 8');
    const events=[]; let beats=0;
    while(cursor<lines.length) {
      const {text,line}=lines[cursor++]; let m;
      if(text==='end') { if(!nested) fail(line,'Unexpected end'); return {events,beats}; }
      if((m=/^use_bpm\s+(.+)$/.exec(text))) { bpm=number(m[1],line,30,300); continue; }
      if((m=/^use_synth\s+:(\w+)$/.exec(text))) {
        const id=own(SYNTH_VOICES,m[1])?SYNTH_VOICES[m[1]]:m[1];
        if(own(SYNTHS,id)){wave=SYNTHS[id];voice='classic';}
        else if(own(INSTRUMENTS,id)&&INSTRUMENTS[id].lanes.includes('lead')){voice=id;wave=['sub','fm_bell','organ','glass_pad'].includes(id)?'sine':'sawtooth';}
        else fail(line,'Unsupported synth');
        continue;
      }
      if((m=/^use_(transpose|octave)\s+(.+)$/.exec(text))) {
        if(m[1]==='octave') octave=number(m[2],line,-4,4); else transpose=number(m[2],line,-24,24);
        if(!Number.isInteger(transpose)||!Number.isInteger(octave)) fail(line,'Expected a whole number');
        continue;
      }
      if((m=/^live_loop\s+:(\w+)\s+do$/.exec(text))) {
        if(nested) fail(line,'live_loop must be top-level');
        if(names.has(m[1])) fail(line,'Duplicate loop name'); names.add(m[1]);
        const loop=block(true,depth+1);
        if(!loop.events.length) fail(line,'Loop must contain notes or samples');
        if(loop.beats<=0) fail(line,'Loop must sleep for a positive duration');
        loops.push({name:m[1],...loop}); continue;
      }
      if((m=/^(\d+)\.times\s+do$/.exec(text))) {
        const count=number(m[1],line,1,64), child=block(true,depth+1);
        if(expanded+child.events.length*count>4096) fail(line,'Too many expanded events');
        for(let i=0;i<count;i++) for(const e of child.events) events.push({...e,beat:beats+i*child.beats+e.beat});
        expanded+=child.events.length*count; beats+=count*child.beats; continue;
      }
      if((m=/^sleep\s+(.+)$/.exec(text))) { beats+=number(m[1],line,.001,64); if(beats>4096) fail(line,'Loop too long'); continue; }
      if((m=/^sample\s+:?([^,\s]+)(.*)$/.exec(text))) {
        const sampleVoice=own(SAMPLE_VOICES,m[1])?SAMPLE_VOICES[m[1]]:null;
        const lane=sampleVoice?INSTRUMENTS[sampleVoice].lanes[0]:own(SAMPLES,m[1])?SAMPLES[m[1]]:null;
        if(!lane) fail(line,'Unsupported sample');
        if(++expanded>4096) fail(line,'Too many events');
        events.push({beat:beats,instrument:lane,voice:sampleVoice||'classic',amp:.5,duration:.25,wave,...options(m[2].trim(),line)}); continue;
      }
      if((m=/^(play_pattern_timed|play_pattern|play)\s+(.+)$/.exec(text))) {
        const notes=target(m[2],line,transpose+12*octave);
        // play sounds every note together; the pattern forms step through them.
        const steps=m[1]==='play'?null:m[1]==='play_pattern'?{values:[1],rest:notes.rest}:durations(notes.rest,line);
        const fields={instrument:'lead',voice,amp:.5,duration:.25,wave,...options(steps?steps.rest:notes.rest,line)};
        notes.values.forEach((value,i)=>{
          if(value!==null) { if(++expanded>4096) fail(line,'Too many events'); events.push({beat:beats,note:value,...fields}); }
          if(steps) beats+=steps.values[i%steps.values.length];
        });
        if(beats>4096) fail(line,'Loop too long'); continue;
      }
      fail(line,`Unsupported syntax: ${text}`);
    }
    if(nested) fail(lines[lines.length-1]?.line || 1,'Missing end');
    return {events,beats};
  }
  const top=block();
  if(top.events.length) { if(!top.beats) fail(1,'Events need sleep'); loops.unshift({name:'main',...top}); }
  if(!loops.length) fail(1,'Add a live_loop with notes or samples');
  // This subset has one global BPM; envelopes use beats like sleep, then
  // become seconds at the compiler/engine boundary.
  for(const loop of loops) for(const event of loop.events) {
    event.attack=(event.attack??0)*60/bpm;
    event.sustain=(event.sustain??0)*60/bpm;
    event.release=(event.release??.25)*60/bpm;
    event.duration=Math.max(.01,event.attack+event.sustain+event.release);
  }
  return {bpm,loops};
}
export const EXAMPLES = {
  'Acid machine': `use_bpm 132\nuse_synth :saw\nlive_loop :kick do\n  sample :bd_haus, amp: 0.8\n  sleep 1\nend\nlive_loop :acid do\n  play :e2, release: 0.12, amp: 0.45\n  sleep 0.5\n  play :g2, release: 0.18\n  sleep 0.5\n  play :b2, release: 0.1\n  sleep 0.5\n  play :d3, release: 0.2\n  sleep 0.5\nend`,
  'Broken circuit': `use_bpm 170\nuse_synth :square\nlive_loop :break do\n  sample :bd_haus\n  sleep 1\n  sample :sn_dub\n  sleep 0.75\n  sample :bd_haus\n  sleep 1.25\n  sample :sn_dub\n  sleep 1\nend\nlive_loop :hats do\n  8.times do\n    sample :drum_cymbal_closed, amp: 0.2\n    sleep 0.5\n  end\nend`,
  'Chord drift': `use_bpm 96\nuse_synth :glass_pad\nlive_loop :chords do\n  play chord(:a3, :minor7), sustain: 2, release: 2, amp: 0.3\n  sleep 4\n  play chord(:f3, :major7), sustain: 2, release: 2, amp: 0.3\n  sleep 4\nend\nuse_synth :pluck\nlive_loop :arp do\n  play_pattern_timed [:a4, :c5, :e5, :g5, :e5, :c5, :r, :a4], 0.5, release: 0.4, amp: 0.35\nend\nuse_synth :sub\nlive_loop :low do\n  play :a1, sustain: 3, release: 1\n  sleep 4\n  play :f1, sustain: 3, release: 1\n  sleep 4\nend`,
  'Dub space': `use_bpm 72\nuse_synth :sine\nlive_loop :sub do\n  play :c2, release: 0.8\n  sleep 2\n  play :g1, release: 0.6\n  sleep 2\nend\nlive_loop :rim do\n  sleep 2\n  sample :sn_dub, amp: 0.35\n  sleep 2\nend`
};
