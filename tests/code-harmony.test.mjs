import test from 'node:test';
import assert from 'node:assert/strict';
import {compile} from '../web/js/code.js';

const events=source=>compile(source).loops[0].events;
const notes=source=>events(source).map(e=>[e.beat,e.note]);

test('lists and chords sound together on one beat',()=>{
 assert.deepEqual(notes('play [:c3, :e3, 55]\nsleep 1'),[[0,48],[0,52],[0,55]]);
 assert.deepEqual(notes('play chord(:e3, :minor)\nsleep 1'),[[0,52],[0,55],[0,59]]);
 assert.deepEqual(notes('play chord(:c4)\nsleep 1').map(n=>n[1]),[60,64,67]);
 assert.deepEqual(notes("play chord(60, '7'), amp: 0.2\nsleep 1").map(n=>n[1]),[60,64,67,70]);
 for(const [type,size] of [['major7',4],['m7',4],['dim',3],['aug',3],['sus2',3],['sus4',3],['dom7',4]])assert.equal(events(`play chord(:d3, :${type})\nsleep 1`).length,size);
 const chord=events('play chord(:a2, :minor7), amp: 0.3, release: 2\nsleep 4');
 assert(chord.every(e=>e.amp===.3&&e.instrument==='lead'));assert.equal(new Set(chord.map(e=>e.duration)).size,1);
});

test('timed patterns advance the clock, cycle durations and honour rests',()=>{
 const {loops:[loop]}=compile('play_pattern_timed [:c4, :r, :g4, :c5], [0.5, 0.25], release: 0.1');
 assert.deepEqual(loop.events.map(e=>[e.beat,e.note]),[[0,60],[.75,67],[1.25,72]]);assert.equal(loop.beats,1.5);
 assert.deepEqual(notes('play_pattern_timed chord(:c3, :major), 0.25\nplay :c2\nsleep 1'),[[0,48],[.25,52],[.5,55],[.75,36]]);
 const plain=compile('play_pattern [60, 62, :rest]').loops[0];
 assert.deepEqual(plain.events.map(e=>e.beat),[0,1]);assert.equal(plain.beats,3);
 const rest=compile('live_loop :gap do\n  play :r\n  sleep 1\n  play 60\n  sleep 1\nend').loops[0];
 assert.deepEqual(rest.events.map(e=>e.beat),[1]);
});

test('transpose and octave shift every following note and stay inside MIDI range',()=>{
 assert.deepEqual(notes('use_transpose 7\nplay :c3\nuse_octave -1\nplay [:c3, :e3]\nuse_transpose 0\nuse_octave 0\nplay 60\nsleep 1').map(n=>n[1]),[55,43,47,60]);
 assert.throws(()=>compile('use_octave 4\nplay :c8\nsleep 1'),/Line 2: Note outside MIDI range/);
 assert.throws(()=>compile('use_transpose -24\nplay 3\nsleep 1'),/Line 2: Note outside MIDI range/);
});

test('Sonic Pi synth names map to the nearest patch',()=>{
 for(const [alias,voice] of [['tb303','acid'],['dsaw','supersaw'],['blade','supersaw'],['fm','fm_bell'],['pretty_bell','fm_bell'],['hollow','glass_pad']])
  assert.equal(events(`use_synth :${alias}\nplay 60\nsleep 1`)[0].voice,voice);
});

test('malformed harmony is rejected with its source line and stays bounded',()=>{
 for(const source of ['play chord(:e3, :sevenish)\nsleep 1','play chord(:r, :minor)\nsleep 1','play chord(:e3, :constructor)\nsleep 1','play [:c3, bogus]\nsleep 1','play []\nsleep 1','play [:c3 :e3\nsleep 1',
  'play_pattern_timed [:c3, :e3]\nsleep 1','play_pattern_timed [:c3], 0\nsleep 1','play_pattern_timed [:c3], [0.5, x]\nsleep 1','play [:c3, :e3] amp: 1\nsleep 1','play chord(:c3), pan: 1\nsleep 1',
  'use_transpose 1.5\nplay 60\nsleep 1','use_octave 9\nplay 60\nsleep 1','use_transpose up\nplay 60\nsleep 1','play_pattern [:r, :r]'])
  assert.throws(()=>compile(source),/Line \d+:/,source);
 const big='[' + Array(64).fill(60).join(',') + ']';
 assert.throws(()=>compile(`live_loop :x do\n64.times do\nplay ${big}\nplay ${big}\nsleep 1\nend\nend`),/Too many/);
});
