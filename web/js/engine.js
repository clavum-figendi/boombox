const CHANNELS=['kick','snare','hat','bass','lead','pad'];
export const SCALES={
 minor:{name:'Natural minor',intervals:[0,2,3,5,7,8,10]},major:{name:'Major',intervals:[0,2,4,5,7,9,11]},
 dorian:{name:'Dorian',intervals:[0,2,3,5,7,9,10]},phrygian:{name:'Phrygian',intervals:[0,1,3,5,7,8,10]},
 pentatonic:{name:'Minor pentatonic (legacy)',intervals:[0,3,5,7,10]},minor_pentatonic:{name:'Minor pentatonic',intervals:[0,3,5,7,10]},
 lydian:{name:'Lydian',intervals:[0,2,4,6,7,9,11]},mixolydian:{name:'Mixolydian',intervals:[0,2,4,5,7,9,10]},locrian:{name:'Locrian',intervals:[0,1,3,5,6,8,10]},
 harmonic_minor:{name:'Harmonic minor',intervals:[0,2,3,5,7,8,11]},melodic_minor:{name:'Melodic minor (ascending)',intervals:[0,2,3,5,7,9,11]},
 major_pentatonic:{name:'Major pentatonic',intervals:[0,2,4,7,9]},blues:{name:'Minor blues',intervals:[0,3,5,6,7,10]},whole_tone:{name:'Whole tone',intervals:[0,2,4,6,8,10]},
 diminished:{name:'Diminished (whole–half)',intervals:[0,2,3,5,6,8,9,11]},hungarian_minor:{name:'Hungarian minor',intervals:[0,2,3,6,7,8,11]},phrygian_dominant:{name:'Phrygian dominant',intervals:[0,1,4,5,7,8,10]}
};
// Wave changes carrier shape where exposed; fixed metallic/FM/drum circuits hide it.
export const INSTRUMENTS={
 classic:{name:'Classic',lanes:CHANNELS.slice(),description:'Original lane synthesis; waveform changes the tonal oscillator.'},
 sub:{name:'Sub',lanes:['bass','lead'],description:'Rounded carrier with a quiet octave below; wave selects carrier shape.'},
 reese:{name:'Reese',lanes:['bass','lead'],description:'Detuned twin carriers and a low sub; wave selects the twin oscillators.'},
 acid:{name:'Acid',lanes:['bass','lead'],description:'Resonant descending low-pass envelope; wave selects its carrier.'},
 fm_bell:{name:'FM bell',lanes:['bass','lead','pad'],description:'Inharmonic sine FM with a decaying modulation index.',wave:false},
 pluck:{name:'Pluck',lanes:['bass','lead','pad'],description:'Fast falling brightness envelope; wave selects the plucked carrier.'},
 supersaw:{name:'Supersaw',lanes:['bass','lead','pad'],description:'Seven detuned carriers; wave selects the oscillator bank shape.'},
 organ:{name:'Organ',lanes:['bass','lead','pad'],description:'Sine drawbars at fundamental, octave and fifth.',wave:false},
 glass_pad:{name:'Glass pad',lanes:['lead','pad'],description:'Slow blooming, detuned glassy FM pair.',wave:false},
 kick_808:{name:'808 kick',lanes:['kick'],description:'Deep sine pitch-drop with a soft click.',wave:false},
 kick_909:{name:'909 kick',lanes:['kick'],description:'Punchy triangle pitch-drop and short noise attack.',wave:false},
 kick_industrial:{name:'Industrial kick',lanes:['kick'],description:'Saturated dual oscillator with a metallic attack.',wave:false},
 snare:{name:'Machine snare',lanes:['snare'],description:'Dual body oscillators and band-limited noise.',wave:false},
 clap:{name:'Clap',lanes:['snare'],description:'Three gated noise bursts followed by a diffuse tail.',wave:false},
 rim:{name:'Rim',lanes:['snare'],description:'Short resonant, non-harmonic wood-and-metal tones.',wave:false},
 hat_closed:{name:'Closed hat',lanes:['hat'],description:'Short filtered noise with six metallic square oscillators.',wave:false},
 hat_open:{name:'Open hat',lanes:['hat'],description:'Longer sizzling noise and a bright inharmonic oscillator pair.',wave:false},
 hat_metallic:{name:'Metallic hat',lanes:['hat'],description:'Six inharmonic square oscillators, no noise.',wave:false}
};
/** Missing, unknown and wrong-lane patch IDs always retain legacy synthesis. */
export function instrumentFor(lane,id){return Object.prototype.hasOwnProperty.call(INSTRUMENTS,id)&&INSTRUMENTS[id].lanes.includes(lane)?id:'classic';}
const STYLE_INSTRUMENTS={
 techno:['kick_808','rim','hat_closed','sub','pluck','glass_pad'],house:['kick_909','clap','hat_open','sub','organ','organ'],
 dnb:['kick_909','snare','hat_closed','reese','fm_bell','glass_pad'],psytrance:['kick_909','clap','hat_closed','acid','supersaw','glass_pad'],
 breakbeat:['kick_909','snare','hat_open','reese','pluck','glass_pad'],hardcore:['kick_industrial','snare','hat_metallic','reese','supersaw','glass_pad'],
 acid:['kick_808','clap','hat_closed','acid','pluck','glass_pad'],dub:['kick_808','rim','hat_open','sub','organ','glass_pad'],
 trance:['kick_909','clap','hat_open','sub','supersaw','glass_pad'],garage:['kick_909','rim','hat_closed','sub','organ','organ'],
 electro:['kick_808','clap','hat_closed','pluck','fm_bell','glass_pad'],synthwave:['kick_909','snare','hat_closed','sub','supersaw','glass_pad']
};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));
const rng=seed=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
export const STYLES={
 techno:{name:'Techno',bpm:126,description:'Deep rounded kicks, warm sub bass and restrained shadowy stabs.'},
 house:{name:'House',bpm:124,description:'Offbeat hats, warm chords and a rolling syncopated bass.'},
 dnb:{name:'Drum & bass',bpm:174,description:'Broken kicks, snapping backbeats and heavy sub bass.'},
 psytrance:{name:'Psytrance',bpm:145,description:'Relentless rolling sixteenths and hypnotic arpeggios.'},
 breakbeat:{name:'Breakbeat',bpm:136,description:'Syncopated drums and angular bass movement.'},
 hardcore:{name:'Hardcore',bpm:180,description:'Distorted kicks, rapid hats and sharp rave leads.'},
 acid:{name:'Acid',bpm:138,description:'Resonant squelch over a stripped machine rhythm.'},
 dub:{name:'Dub',bpm:72,description:'Spacious one-drop drums, deep bass and echo chords.'},
 trance:{name:'Trance',bpm:138,description:'Four-on-the-floor drive, offbeat bass and soaring arpeggios.'},
 garage:{name:'UK garage',bpm:132,description:'Skipping two-step kicks, shuffled hats and organ stabs.'},
 electro:{name:'Electro',bpm:128,description:'Syncopated 808 funk, robotic bass and crisp machine claps.'},
 synthwave:{name:'Synthwave',bpm:100,description:'A steady neon pulse, eighth-note bass and nostalgic leads.'}
};
const RHYTHMS={
 techno:['0,4,8,12','4,12','2,6,10,14','0,3,6,8,11,14','7,15','0'],
 house:['0,4,8,12','4,12','2,6,10,14','0,3,7,8,10,14','0,6,10','0,8'],
 dnb:['0,6,10','4,12','0,2,4,6,8,10,12,14','0,6,8,11','3,10,14','0'],
 psytrance:['0,4,8,12','4,12','2,6,10,14','1,2,3,5,6,7,9,10,11,13,14,15','0,3,6,9,12,15','0'],
 breakbeat:['0,3,8,10','4,12','0,2,5,6,8,10,13,14','0,3,6,10,13','2,5,11,14','0,10'],
 hardcore:['0,4,8,12','4,12','0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15','0,2,4,6,8,10,12,14','0,3,6,8,11,14','0,8'],
 acid:['0,4,8,12','4,12','2,6,10,14','0,1,3,4,6,7,8,10,12,13,15','3,11','0'],
 dub:['8','8','2,6,10,14','0,6,10','6,14','4,12'],
 trance:['0,4,8,12','4,12','2,6,10,14','2,6,10,14','0,3,6,8,11,14','0,8'],
 garage:['0,10','4,12','2,5,6,10,13,14','0,3,7,10','2,7,11','0,8'],
 electro:['0,6,10','4,12','0,2,4,6,8,10,12,14','0,3,6,7,10,13','2,9,14','0'],
 synthwave:['0,4,8,12','4,12','0,2,4,6,8,10,12,14','0,2,4,6,8,10,12,14','0,6,10,12','0,8']
};
const STYLE_FX={
 house:{swing:.16},breakbeat:{swing:.1},garage:{swing:.2},hardcore:{drive:.7},acid:{cutoff:1700,resonance:12},dub:{cutoff:1400,delay:.5,reverb:.35},
 trance:{cutoff:5200,delay:.3,reverb:.26},electro:{cutoff:3600,drive:.24},synthwave:{cutoff:4200,delay:.24,reverb:.28}
};
const SINE_BASS=['dub','dnb','garage'];
export function defaultSettings(){
 const settings=applyStyle({seed:42,master:.85},'techno');
 for(const channel of Object.values(settings.channels))channel.instrument='classic';
 return settings;
}
export function applyStyle(settings,key){
 if(!Object.prototype.hasOwnProperty.call(STYLES,key)) throw new RangeError(`Unknown style: ${key}`);
 settings.style=key;settings.bpm=STYLES[key].bpm;
 settings.patterns=Object.fromEntries(CHANNELS.map((name,i)=>[name,Array.from({length:16},(_,step)=>RHYTHMS[key][i].split(',').map(Number).includes(step))]));
 Object.assign(settings,{swing:0,cutoff:3000,resonance:3,drive:.2,delay:.2,reverb:.15},STYLE_FX[key]);
 settings.root=0;settings.scale='minor';settings.density=.65;
 settings.channels=Object.fromEntries(CHANNELS.map((name,i)=>[name,{instrument:STYLE_INSTRUMENTS[key][i],gain:[.8,.55,.32,.55,.3,.2][i],mute:false,solo:false,wave:i===1?'triangle':i<3?'sine':i===5?'triangle':'sawtooth',decay:[.3,.18,.055,.18,.22,1.1][i]}]));
 settings.channels.bass.wave=SINE_BASS.includes(key)?'sine':'sawtooth';settings.channels.kick.decay=key==='hardcore'?.45:.3;
 if(key==='techno'){
  Object.assign(settings,{cutoff:1150,resonance:.8,drive:.035,delay:.12,reverb:.12,density:.28});
  Object.assign(settings.channels.kick,{gain:.88,decay:.42});
  Object.assign(settings.channels.bass,{gain:.62,wave:'sine',decay:.25});
  Object.assign(settings.channels.lead,{gain:.045,wave:'triangle'});
  Object.assign(settings.channels.pad,{gain:.055,wave:'sine'});
 }
 return settings;
}
// Ranges describe related musical families, not independent full-range noise.
const PRESET_VOICES={
 techno:{tempo:[122,130],cutoff:[700,1650],q:[.4,1.8],drive:[.015,.085],space:[.06,.23],swing:[0,.08],density:[.18,.38],scales:['minor','phrygian','pentatonic'],gains:[.88,.32,.22,.62,.045,.055],decays:[.42,.16,.045,.24,.15,1.05],bass:['sine','triangle'],lead:['sine','triangle']},
 house:{tempo:[118,128],cutoff:[2200,5200],q:[.7,3],drive:[.04,.16],space:[.12,.3],swing:[.1,.23],density:[.55,.85],scales:['minor','dorian','major'],gains:[.78,.49,.3,.53,.23,.19],decays:[.3,.18,.065,.22,.26,1.15],bass:['triangle','sawtooth'],lead:['triangle','sine']},
 dnb:{tempo:[166,178],cutoff:[1900,4400],q:[1,4],drive:[.12,.32],space:[.05,.19],swing:[0,.06],density:[.35,.65],scales:['minor','phrygian'],gains:[.82,.68,.29,.68,.16,.12],decays:[.25,.17,.043,.3,.19,.9],bass:['sine','triangle'],lead:['triangle','sawtooth']},
 psytrance:{tempo:[140,150],cutoff:[2400,5800],q:[2,7],drive:[.08,.24],space:[.1,.25],swing:[0,.025],density:[.65,.95],scales:['phrygian','minor'],gains:[.84,.38,.26,.57,.24,.1],decays:[.27,.13,.035,.085,.15,.8],bass:['sawtooth','triangle'],lead:['sawtooth','square']},
 breakbeat:{tempo:[128,142],cutoff:[2000,5500],q:[.8,4],drive:[.1,.3],space:[.1,.28],swing:[.06,.18],density:[.4,.75],scales:['minor','dorian','pentatonic'],gains:[.8,.6,.32,.57,.21,.13],decays:[.28,.2,.06,.2,.23,.95],bass:['triangle','sawtooth'],lead:['triangle','square']},
 hardcore:{tempo:[170,194],cutoff:[3200,7000],q:[1,4],drive:[.5,.82],space:[.04,.16],swing:[0,.025],density:[.65,.95],scales:['minor','phrygian'],gains:[.85,.48,.25,.43,.26,.09],decays:[.42,.14,.036,.13,.19,.7],bass:['sawtooth','square'],lead:['square','sawtooth']},
 acid:{tempo:[130,144],cutoff:[750,2900],q:[8,15],drive:[.16,.38],space:[.13,.32],swing:[0,.12],density:[.28,.6],scales:['minor','phrygian','dorian'],gains:[.79,.43,.26,.63,.14,.09],decays:[.29,.15,.045,.16,.18,.8],bass:['sawtooth','square'],lead:['sawtooth','triangle']},
 dub:{tempo:[66,80],cutoff:[550,1850],q:[.4,2.5],drive:[.015,.1],space:[.32,.49],swing:[.06,.2],density:[.3,.65],scales:['minor','dorian','pentatonic'],gains:[.76,.44,.2,.71,.15,.24],decays:[.4,.24,.075,.4,.32,1.35],bass:['sine','triangle'],lead:['triangle','sine']},
 trance:{tempo:[134,142],cutoff:[3200,6800],q:[.8,3],drive:[.05,.18],space:[.18,.34],swing:[0,.03],density:[.6,.92],scales:['minor','harmonic_minor','dorian'],gains:[.82,.42,.27,.55,.22,.14],decays:[.28,.15,.07,.14,.2,1.1],bass:['sawtooth','triangle'],lead:['sawtooth','square']},
 garage:{tempo:[128,136],cutoff:[2400,5600],q:[.7,2.8],drive:[.05,.18],space:[.1,.26],swing:[.14,.24],density:[.45,.8],scales:['minor','dorian','minor_pentatonic'],gains:[.8,.5,.3,.6,.2,.15],decays:[.26,.12,.05,.24,.2,.9],bass:['sine','triangle'],lead:['triangle','sine']},
 electro:{tempo:[122,132],cutoff:[2600,6200],q:[1,4.5],drive:[.1,.28],space:[.08,.22],swing:[0,.06],density:[.4,.75],scales:['minor','phrygian','blues'],gains:[.84,.5,.28,.58,.2,.1],decays:[.34,.16,.04,.14,.16,.8],bass:['square','sawtooth'],lead:['square','triangle']},
 synthwave:{tempo:[92,112],cutoff:[2800,6000],q:[.6,2.6],drive:[.04,.16],space:[.16,.32],swing:[0,.04],density:[.5,.85],scales:['minor','major','dorian'],gains:[.8,.5,.24,.56,.24,.18],decays:[.3,.2,.05,.2,.3,1.3],bass:['sawtooth','square'],lead:['sawtooth','triangle']}
};
const KICK_VARIANTS={
 dnb:[[0,6,10],[0,7,10],[0,6,11,14]],breakbeat:[[0,3,8,10],[0,3,9,14],[0,6,8,11]],dub:[[8],[8,14],[6,8]],
 garage:[[0,10],[0,7,10],[0,10,13]],electro:[[0,6,10],[0,3,10],[0,6,10,14]]
};
// A null entry keeps the style's signature bass line untouched.
const BASS_VARIANTS={
 psytrance:null,dub:[[0,6,10],[0,7,10],[2,6,12]],acid:[[0,1,3,6,7,8,10,13,15],[0,2,3,4,7,8,11,12,14],[0,1,4,6,8,9,11,14,15]],
 trance:[[2,6,10,14],[2,3,6,7,10,11,14,15],[1,2,3,5,6,7,9,10,11,13,14,15]],synthwave:[[0,2,4,6,8,10,12,14],[0,2,3,4,6,8,10,11,12,14],[0,3,4,6,8,11,12,14]],
 default:[[0,3,6,8,11,14],[0,3,7,10,14],[0,6,8,10,15]]
};
const DRIVING_MELODIES=['psytrance','hardcore','trance'];
const BASS_ALTERNATIVES={techno:['sub','classic'],dub:['sub','classic'],garage:['sub','classic'],acid:['acid','pluck'],psytrance:['acid','pluck'],electro:['pluck','acid'],trance:['sub','pluck'],synthwave:['sub','pluck','reese'],default:['reese','sub']};
function varyPatterns(settings,key,pick,random){
 const set=(name,steps)=>{settings.patterns[name]=Array.from({length:16},(_,i)=>steps.includes(i));};
 if(KICK_VARIANTS[key])set('kick',pick(KICK_VARIANTS[key]));
 // The backbeat and offbeat hats remain anchors; small ghost notes add motion.
 if(random()<.45&&key!=='dub')settings.patterns.snare[pick([3,11,15])]=true;
 for(const step of [1,3,7,9,11,15])if(random()<(key==='hardcore'?.7:.22))settings.patterns.hat[step]=true;
 const bass=key in BASS_VARIANTS?BASS_VARIANTS[key]:BASS_VARIANTS.default;
 if(bass)set('bass',pick(bass));
 const melodies=key==='techno'?[[7],[15],[6,14],[3,11]]:DRIVING_MELODIES.includes(key)?[[0,3,6,9,12,15],[2,4,7,10,12,14],[0,2,5,8,11,14]]:[[2,7,10],[0,6,14],[3,10,15],[2,5,11,14]];
 set('lead',pick(melodies));set('pad',pick(key==='techno'?[[0],[8],[12]]:[[0],[0,8],[4,12],[2,10]]));
}
/** Mutate a complete genre preset; explicit seeds are reproducible across prior states. */
export function randomizePreset(settings,key,seed){
 if(!Number.isInteger(seed)||seed<1||seed>2147483647)throw new RangeError('Seed must be an integer from 1 to 2147483647');
 applyStyle(settings,key);settings.seed=seed;settings.master=clamp(settings.master??.85,0,1);
 const random=rng(seed^0x9e3779b9);for(let i=0;i<8;i++)random();
 const between=([low,high])=>low+(high-low)*random(),pick=values=>values[Math.floor(random()*values.length)];
 const p=PRESET_VOICES[key],energy=random(),warmth=random(),space=between(p.space);
 settings.bpm=Math.round(between(p.tempo));settings.root=pick([0,2,3,5,7,9,10]);settings.scale=pick(p.scales);
 settings.swing=between(p.swing);settings.density=between(p.density);
 settings.cutoff=Math.round(p.cutoff[0]+(p.cutoff[1]-p.cutoff[0])*warmth);
 settings.resonance=between(p.q);settings.drive=p.drive[0]+(p.drive[1]-p.drive[0])*energy;
 settings.delay=space;settings.reverb=space*(key==='dub'?.85:.65);
 for(const [i,name] of CHANNELS.entries()){
  const c=settings.channels[name];
  c.gain=Math.min(.95,p.gains[i]*(.8+.28*energy+.12*random()));
  c.decay=clamp(p.decays[i]*(.8+.4*random()),.03,1.8);
  c.wave=name==='bass'?pick(p.bass):name==='lead'?pick(p.lead):name==='pad'?pick(['sine','triangle']):name==='snare'?pick(['sine','triangle']):'sine';
  const alternatives=name==='kick'?(key==='hardcore'?['kick_industrial','kick_909']:['kick_808','kick_909']):name==='snare'?['snare','clap','rim']:name==='hat'?['hat_closed','hat_open','hat_metallic']:name==='bass'?BASS_ALTERNATIVES[key]||BASS_ALTERNATIVES.default:name==='lead'?(key==='techno'?['pluck','classic']:['pluck','fm_bell','organ','supersaw']):['glass_pad','organ','classic'];
  c.instrument=random()<.65?STYLE_INSTRUMENTS[key][i]:pick(alternatives);
 }
 // Keep the minimal family in the background even at its brightest variation.
 if(key==='techno')for(const name of ['lead','pad'])settings.channels[name].gain=Math.min(.09,settings.channels[name].gain);
 varyPatterns(settings,key,pick,random);
 return settings;
}
export function patternEvents(settings,bar=0){
 const random=rng((settings.seed>>>0)^Math.imul(bar+1,2654435761)), events=[];
 const scale=(Object.prototype.hasOwnProperty.call(SCALES,settings.scale)?SCALES[settings.scale]:SCALES.minor).intervals;
 const degree=[0,5,3,4][Math.floor(bar/2)%4];
 for(const instrument of CHANNELS) for(let step=0;step<16;step++){
  const chance=random();if(!settings.patterns[instrument]?.[step])continue;
  if(['lead','pad'].includes(instrument)&&chance>clamp(settings.density,0,1))continue;
  const index=(degree+(instrument==='lead'?Math.floor(random()*scale.length):step%3===0?0:2))%scale.length;
  const note=(instrument==='bass'?36:instrument==='pad'?48:60)+Number(settings.root||0)+scale[index];
  events.push({instrument,voice:instrumentFor(instrument,settings.channels[instrument].instrument),step,beat:step/4+(step%2?clamp(settings.swing,0,.45)/4:0),note,amp:instrument==='hat'?.4+chance*.25:.65+chance*.2,duration:settings.channels[instrument].decay,wave:settings.channels[instrument].wave});
 }
 return events.sort((a,b)=>a.beat-b.beat);
}

function connectGraph(context,settings,destination){
 const input=context.createGain(), filter=context.createBiquadFilter(), drive=context.createWaveShaper(), master=context.createGain(), limiter=context.createDynamicsCompressor(), analyser=context.createAnalyser();
 filter.type='lowpass';analyser.fftSize=1024;
 input.connect(filter);filter.connect(drive);drive.connect(master);
 const delay=context.createDelay(2),feedback=context.createGain(),delayMix=context.createGain();
 drive.connect(delay);delay.connect(feedback);feedback.connect(delay);delay.connect(delayMix);delayMix.connect(master);
 const reverb=context.createConvolver(),reverbMix=context.createGain(),random=rng(991);
 const impulse=context.createBuffer(2,Math.floor(context.sampleRate*1.8),context.sampleRate);
 for(let ch=0;ch<2;ch++){const data=impulse.getChannelData(ch);for(let i=0;i<data.length;i++)data[i]=(random()*2-1)*Math.pow(1-i/data.length,3);}
 reverb.buffer=impulse;drive.connect(reverb);reverb.connect(reverbMix);reverbMix.connect(master);
 limiter.threshold.value=-7;limiter.knee.value=4;limiter.ratio.value=16;limiter.attack.value=.003;limiter.release.value=.15;
 master.connect(limiter);limiter.connect(analyser);analyser.connect(destination);
 const channels=Object.fromEntries(CHANNELS.map(name=>{const gain=context.createGain();gain.connect(input);return [name,gain];}));
 const graph={input,filter,drive,master,limiter,analyser,delay,feedback,delayMix,reverb,reverbMix,channels};
 updateGraph(context,graph,settings,true);return graph;
}
function updateGraph(context,g,s,initial=false){
 const set=(param,value)=>initial?param.setValueAtTime(value,context.currentTime):param.setTargetAtTime(value,context.currentTime,.015);
 set(g.filter.frequency,clamp(s.cutoff,40,context.sampleRate*.45));set(g.filter.Q,clamp(s.resonance,.1,18));set(g.master.gain,clamp(s.master,0,1)*.9);
 const amount=clamp(s.drive,0,1)*40;
 // Replacing a live shaper curve can click; rebuild it only when Drive itself moved.
 if(g.driveAmount!==amount){
  const curve=new Float32Array(1024);
  for(let i=0;i<curve.length;i++){const x=i*2/(curve.length-1)-1;curve[i]=Math.tanh(x*(1+amount))/Math.tanh(1+amount);}
  g.drive.curve=curve;g.drive.oversample='2x';g.driveAmount=amount;
 }
 set(g.delay.delayTime,60/clamp(s.bpm,30,300)*.75);set(g.feedback.gain,.35);set(g.delayMix.gain,clamp(s.delay,0,.8));set(g.reverbMix.gain,clamp(s.reverb,0,1));
 const solo=CHANNELS.some(name=>s.channels[name].solo);
 for(const name of CHANNELS){const c=s.channels[name];set(g.channels[name].gain,c.mute||solo&&!c.solo?0:clamp(c.gain,0,1));}
}
function patchVoice(context,event,id,start,end,filter,sources,nodes){
 const duration=end-start,freq=440*Math.pow(2,(clamp(event.note??48,0,127)-69)/12),wave=['sine','triangle','square','sawtooth'].includes(event.wave)?event.wave:'sawtooth';
 const gain=(value,target=filter)=>{const node=context.createGain();node.gain.value=value;node.connect(target);nodes.push(node);return node;};
 const osc=(hz,type='sine',level=1,detune=0,target=filter)=>{const node=context.createOscillator();node.type=type;node.frequency.setValueAtTime(hz,start);node.detune.value=detune;node.connect(gain(level,target));sources.push(node);return node;};
 const noise=(level,hz,type='highpass',decay=duration)=>{
  const buffer=context.createBuffer(1,Math.ceil((duration+.04)*context.sampleRate),context.sampleRate),data=buffer.getChannelData(0),random=rng(731+Math.round(start*1000));
  for(let i=0;i<data.length;i++)data[i]=(random()*2-1)*Math.exp(-i/context.sampleRate*5/decay);
  const node=context.createBufferSource(),eq=context.createBiquadFilter();node.buffer=buffer;eq.type=type;eq.frequency.value=hz;node.connect(eq);eq.connect(gain(level));nodes.push(eq);sources.push(node);return node;
 };
 const sweep=(from,to,q=1)=>{filter.Q.value=q;filter.frequency.setValueAtTime(Math.min(from,context.sampleRate*.45),start);filter.frequency.exponentialRampToValueAtTime(to,end);};
 const fm=(ratio,index,level=1,detune=0)=>{const carrier=osc(freq,'sine',level,detune),mod=context.createOscillator(),depth=gain(freq*index,carrier.frequency);mod.frequency.value=freq*ratio;depth.gain.setValueAtTime(freq*index,start);depth.gain.exponentialRampToValueAtTime(freq*.015,end);mod.connect(depth);sources.push(mod);};
 const patches={
  sub:()=>{filter.frequency.value=750;osc(freq,wave,.8);osc(freq/2,'sine',.2);},
  reese:()=>{sweep(2800,350);osc(freq,wave,.36,-16);osc(freq,wave,.36,16);osc(freq/2,'sine',.22);},
  acid:()=>{sweep(6500,160,9);osc(freq,wave,.52);},
  fm_bell:()=>{filter.frequency.value=14000;fm(2.71,3.5,.8);},
  pluck:()=>{sweep(9500,180,1.8);osc(freq,wave,.75);osc(freq*2,'triangle',.12);},
  supersaw:()=>{filter.frequency.value=8500;for(const detune of [-31,-19,-8,0,8,19,31])osc(freq,wave,.13,detune);},
  organ:()=>{filter.frequency.value=11000;for(const [ratio,level] of [[1,.5],[2,.24],[3,.15],[4,.07]])osc(freq*ratio,'sine',level);},
  glass_pad:()=>{filter.frequency.value=7000;fm(3.99,1.7,.43,-7);fm(2.01,1.2,.43,7);},
  kick_808:()=>{filter.frequency.value=4500;const body=osc(145,'sine',.94);body.frequency.exponentialRampToValueAtTime(38,start+Math.min(.16,duration));noise(.08,2400,'lowpass',.012);},
  kick_909:()=>{filter.frequency.value=6500;const body=osc(185,'triangle',.85);body.frequency.exponentialRampToValueAtTime(51,start+Math.min(.075,duration));noise(.22,3800,'lowpass',.025);},
  kick_industrial:()=>{filter.frequency.value=9000;const distortion=context.createWaveShaper(),curve=new Float32Array(512);for(let i=0;i<512;i++)curve[i]=Math.tanh((i/255.5-1)*8)*.6;distortion.curve=curve;distortion.connect(filter);nodes.push(distortion);const body=osc(220,'sawtooth',.8,0,distortion);body.frequency.exponentialRampToValueAtTime(43,start+Math.min(.13,duration));osc(67,'square',.2,0,distortion);noise(.25,2200,'bandpass',.055);},
  snare:()=>{filter.frequency.value=10000;osc(185,'triangle',.35);osc(330,'sine',.18);noise(.75,1800,'highpass');},
  clap:()=>{filter.type='bandpass';filter.frequency.value=1250;filter.Q.value=.7;const source=noise(.9,1250,'bandpass',Math.max(.1,duration)),bursts=gain(0);source.disconnect();source.connect(bursts);for(let i=0;i<3;i++){const t=start+Math.min(duration*.6,i*.018);bursts.gain.setValueAtTime(1,t);bursts.gain.exponentialRampToValueAtTime(.08,Math.min(end,t+.014));}bursts.gain.setValueAtTime(.5,start+Math.min(.06,duration*.7));bursts.gain.exponentialRampToValueAtTime(.0001,end);},
  rim:()=>{filter.type='bandpass';filter.frequency.value=1700;filter.Q.value=2;osc(480,'triangle',.65);osc(1730,'sine',.35);},
  hat_closed:()=>{filter.type='highpass';filter.frequency.value=7200;noise(.5,8500,'highpass',Math.min(.045,duration));for(const hz of [421,587,845,1133,1751,2399])osc(hz,'square',.035);},
  hat_open:()=>{filter.type='highpass';filter.frequency.value=4800;noise(.7,6100,'highpass',duration*2);osc(3371,'square',.09);osc(4927,'square',.09);},
  hat_metallic:()=>{filter.type='highpass';filter.frequency.value=6200;for(const hz of [521,733,1039,1423,2137,3181])osc(hz,'square',.17);}
 };
 patches[id]();
}
function voice(context,graph,event,time,active,tag='groove'){
 if(!CHANNELS.includes(event.instrument))throw new RangeError('Unknown instrument');
 const start=Math.max(context.currentTime,time), duration=clamp(event.duration??.2,.01,96), end=start+duration;
 // Count overlapping voices, not all future offline-render events.
 let overlapping=0;for(const entry of active)if(entry.end>start&&++overlapping>=128)return;
 const amp=context.createGain(),filter=context.createBiquadFilter(),id=instrumentFor(event.instrument,event.voice);
 const level=clamp(event.amp??.5,0,2)*.42,attack=clamp(event.attack??(id==='glass_pad'?Math.min(.18,duration*.3):.004),.001,duration),hold=Math.min(end,start+attack+clamp(event.sustain??0,0,duration));
 amp.gain.setValueAtTime(0,start);
 if(level>0){amp.gain.linearRampToValueAtTime(level,start+attack);amp.gain.setValueAtTime(level,hold);if(hold<end)amp.gain.exponentialRampToValueAtTime(.00001,end);amp.gain.setValueAtTime(0,end);}
 filter.type='lowpass';filter.frequency.value=event.instrument==='bass'?1800:12000;
 filter.connect(amp);amp.connect(graph.channels[event.instrument]);
 const sources=[],nodes=[amp,filter];
 if(id!=='classic')patchVoice(context,event,id,start,end,filter,sources,nodes);
 if(id==='classic'&&(event.instrument==='hat'||event.instrument==='snare')){
  const buffer=context.createBuffer(1,Math.ceil((duration+.04)*context.sampleRate),context.sampleRate),data=buffer.getChannelData(0),random=rng(321+Math.round(start*1000));
  for(let i=0;i<data.length;i++)data[i]=random()*2-1;
  const noise=context.createBufferSource();noise.buffer=buffer;filter.type='highpass';filter.frequency.value=event.instrument==='hat'?6500:1300;noise.connect(filter);sources.push(noise);
 }
 if(id==='classic'&&event.instrument!=='hat'){
  const osc=context.createOscillator();osc.type=['sine','triangle','square','sawtooth'].includes(event.wave)?event.wave:'sine';
  const freq=440*Math.pow(2,(clamp(event.note??48,0,127)-69)/12);
  osc.frequency.setValueAtTime(event.instrument==='kick'?110:event.instrument==='snare'?180:freq,start);
  if(event.instrument==='kick'){osc.frequency.exponentialRampToValueAtTime(42,start+.12);}
  if(event.instrument==='snare'){osc.frequency.exponentialRampToValueAtTime(75,end);}
  osc.connect(filter);sources.push(osc);
 }
 const entry={sources,nodes,amp,filter,tag,end};active.add(entry);let remaining=sources.length;
 for(const source of sources){source.onended=()=>{source.disconnect();if(--remaining===0){for(const node of nodes)node.disconnect();active.delete(entry);}};source.start(start);source.stop(end+.01);}
}
function kill(active,tag){for(const entry of active)if(!tag||entry.tag===tag){for(const source of entry.sources){source.onended=null;try{source.stop();}catch{}source.disconnect();}for(const node of entry.nodes)node.disconnect();active.delete(entry);}}
export class Engine {
 constructor(settings=defaultSettings()) {this.settings=settings;this.context=null;this.graph=null;this.active=new Set();this._playing=false;this._step=0;this.stepTimeline=[];this.nextStep=0;this.tickIndex=0;this.timer=null;this.codeTimer=null;this.code=null;this.decks=[{playing:false,gain:.8,rate:1,low:0,mid:0,high:0,cutoff:20000,start:0,end:1,reverse:false},{playing:false,gain:.8,rate:1,low:0,mid:0,high:0,cutoff:20000,start:0,end:1,reverse:false}];this.fade=0;}
 get playing(){return this._playing;}
 get step(){if(this._playing&&this.context)while(this.stepTimeline.length&&this.stepTimeline[0].time<=this.context.currentTime)this._step=this.stepTimeline.shift().step;return this._step;}
 get analyser(){return this.graph?.analyser||null;}
 async init(){
  // This is a music player, not ambient UI sound. Unsupported session APIs stay optional.
  try{const session=globalThis.navigator?.audioSession;if(session&&session.type!=='playback')session.type='playback';}catch{}
  if(!this.context){const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)throw new Error('Web Audio is not available in this browser');this.context=new Context();this.graph=connectGraph(this.context,this.settings,this.context.destination);}
  // Call resume before the first await, while the Play/Run/deck gesture is still active.
  if(this.context.state==='suspended'||this.context.state==='interrupted')await this.context.resume();
  return this;
 }
 async play(){await this.init();if(this._playing)return;this._playing=true;this.nextStep=this.context.currentTime+.04;this.stepTimeline=[];this._schedule();this.timer=setInterval(()=>this._schedule(),25);}
 _schedule(){
  this._step=this.step;const beat=60/clamp(this.settings.bpm,30,300),now=this.context.currentTime;
  // A throttled tab must rejoin the current phrase, not compress missed beats into a burst.
  if(now-this.nextStep>.12){const missed=Math.ceil((now-this.nextStep)/(beat/4));this.tickIndex+=missed;this.nextStep+=missed*beat/4;}
  while(this.nextStep<now+.12){const step=this.tickIndex%16,bar=Math.floor(this.tickIndex/16);for(const event of patternEvents(this.settings,bar).filter(e=>e.step===step))voice(this.context,this.graph,event,this.nextStep+(event.beat-step/4)*beat,this.active);this.stepTimeline.push({step,index:this.tickIndex,time:this.nextStep});this.tickIndex++;this.nextStep+=beat/4;}
 }
 pause(){this._step=this.step;if(this.stepTimeline.length)this.tickIndex=this.stepTimeline[0].index;this.stepTimeline=[];this._playing=false;clearInterval(this.timer);this.timer=null;kill(this.active,'groove');}
 stop(){this.pause();this.tickIndex=0;this._step=0;this.stopCode();for(let i=0;i<2;i++){this.deck(i,{playing:false});this.decks[i].offset=null;}}
 update(settings){this.settings=settings;if(this.graph)updateGraph(this.context,this.graph,settings);}
 trigger(event,time){if(!this.context)throw new Error('Initialize audio first');voice(this.context,this.graph,event,time??this.context.currentTime,this.active,'code');}
 async runCode(compiled){if(!compiled?.loops?.length||!Number.isFinite(compiled.bpm)||compiled.bpm<30||compiled.bpm>300)throw new Error('Invalid compiled code');for(const loop of compiled.loops)if(!Number.isFinite(loop.beats)||loop.beats<=0||!loop.events?.length||loop.events.length>4096)throw new Error('Invalid code loop');await this.init();this.stopCode();const start=this.context.currentTime+.05;this.code={compiled,loops:compiled.loops.map(loop=>({loop,cycle:0,index:0})),start};this._scheduleCode();this.codeTimer=setInterval(()=>this._scheduleCode(),25);}
 _scheduleCode(){
  if(!this.code)return;const {compiled,loops,start}=this.code,beat=60/compiled.bpm,now=this.context.currentTime;
  for(const state of loops){
   const currentCycle=Math.max(0,Math.floor((now-start)/(state.loop.beats*beat)));
   if(currentCycle>state.cycle){state.cycle=currentCycle;state.index=0;}
   let count=0;while(count++<4096){const event=state.loop.events[state.index],time=start+(state.cycle*state.loop.beats+event.beat)*beat;if(time>now+.12)break;if(time>=now-.05)this.trigger(event,time);if(++state.index===state.loop.events.length){state.index=0;state.cycle++;}}
  }
 }
 stopCode(){clearInterval(this.codeTimer);this.codeTimer=null;this.code=null;kill(this.active,'code');}
 async loadTrack(index,file){const d=this.decks[index];if(!d)throw new RangeError('Deck index must be 0 or 1');if(!file||file.size>40*1024*1024||file.size===0)throw new Error('Choose an audio file under 40 MB');await this.init();const decoded=await this.context.decodeAudioData(await file.arrayBuffer());if(decoded.duration>300||decoded.length*decoded.numberOfChannels>28000000)throw new Error('Track limit: 5 minutes / 28 million decoded samples');this.deck(index,{playing:false});d.buffer=decoded;d.reversed=null;d.offset=null;d.start=0;d.end=1;const data=decoded.getChannelData(0),peaks=Array.from({length:160},(_,i)=>{const start=Math.floor(i*data.length/160),end=Math.floor((i+1)*data.length/160);let peak=0;for(let j=start;j<end;j++)peak=Math.max(peak,Math.abs(data[j]));return peak;});return {name:file.name||'Local audio',duration:decoded.duration,peaks};}
 _deck(index){const d=this.decks[index];if(!d)throw new RangeError('Deck index must be 0 or 1');return d;}
 _releaseDeck(d){if(!d.source)return;d.source.onended=null;try{d.source.stop();}catch{}d.source.disconnect();d.source=null;for(const node of d.nodes||[])node.disconnect();d.nodes=[];}
 /** Seconds into the buffer being played (the reversed copy when reversing), wrapped into the loop. */
 _deckOffset(d){
  const duration=d.buffer.duration,from=(d.reverse?1-d.end:d.start)*duration,span=(d.reverse?1-d.start:d.end)*duration-from;
  const at=(d.offset??from)+(d.source?(this.context.currentTime-d.anchor)*d.rate:0);
  return at>=from&&span>0?from+(at-from)%span:from;
 }
 /** Playhead as a 0–1 fraction of the original (forward) track; null without audio. */
 deckProgress(index){const d=this._deck(index);if(!d.buffer)return null;const fraction=this._deckOffset(d)/d.buffer.duration;return d.reverse?1-fraction:fraction;}
 /** Move the playhead to a forward-track fraction inside the loop; a playing deck continues from there. */
 seekDeck(index,fraction){const d=this._deck(index);if(!d.buffer)return;const at=clamp(fraction,d.start,Math.max(d.start,d.end-.001));d.offset=(d.reverse?1-at:at)*d.buffer.duration;this._releaseDeck(d);this.deck(index);}
 /** Return the playhead to the loop start, as Stop (unlike Pause) does. */
 rewindDeck(index){const d=this._deck(index);d.offset=null;this._releaseDeck(d);this.deck(index);}
 deck(index,options={}){const d=this._deck(index),restart=['start','end','reverse'].some(k=>k in options&&options[k]!==d[k]),flipped='reverse' in options&&!!options.reverse!==!!d.reverse;
  // Read the playhead with the old rate/direction before applying the new controls.
  const at=d.buffer&&(d.source||d.offset!=null)?this._deckOffset(d):null;
  Object.assign(d,options);if(at!==null)d.offset=flipped?d.buffer.duration-at:at;
  if(!this.context)return;d.anchor=this.context.currentTime;d.gain=clamp(d.gain,0,1);d.rate=clamp(d.rate,.25,2);d.start=clamp(d.start,0,.99);d.end=clamp(d.end,d.start+.01,1);
  if(!d.playing||restart)this._releaseDeck(d);
  if(d.playing&&d.buffer&&!d.source){if(d.reverse&&!d.reversed){d.reversed=this.context.createBuffer(d.buffer.numberOfChannels,d.buffer.length,d.buffer.sampleRate);for(let ch=0;ch<d.buffer.numberOfChannels;ch++)d.reversed.getChannelData(ch).set(d.buffer.getChannelData(ch).slice().reverse());}
   const source=this.context.createBufferSource();source.buffer=d.reverse?d.reversed:d.buffer;source.loop=true;
   d.eq=['lowshelf','peaking','highshelf','lowpass'].map((type,i)=>{const node=this.context.createBiquadFilter();node.type=type;node.frequency.value=[200,1000,4000,18000][i];return node;});d.output=this.context.createGain();d.nodes=[...d.eq,d.output];source.connect(d.eq[0]);d.eq.forEach((node,i)=>node.connect(d.eq[i+1]||d.output));d.output.connect(this.graph.input);d.source=source;
   source.loopStart=(d.reverse?1-d.end:d.start)*d.buffer.duration;source.loopEnd=(d.reverse?1-d.start:d.end)*d.buffer.duration;
   // Pause keeps the playhead; a position outside the (possibly moved) loop restarts at its start.
   if(d.offset==null||d.offset<source.loopStart||d.offset>=source.loopEnd)d.offset=source.loopStart;source.start(0,d.offset);
  }
  if(d.source){d.source.playbackRate.setTargetAtTime(d.rate,this.context.currentTime,.02);for(let i=0;i<3;i++)d.eq[i].gain.setTargetAtTime(clamp(d[['low','mid','high'][i]],-24,12),this.context.currentTime,.02);d.eq[3].frequency.setTargetAtTime(clamp(d.cutoff,40,this.context.sampleRate*.45),this.context.currentTime,.02);this.crossfade(this.fade);}
 }
 crossfade(value){this.fade=clamp(value,-1,1);for(let i=0;i<2;i++){const d=this.decks[i];if(d.output)d.output.gain.setTargetAtTime(d.gain*(i?Math.sin((this.fade+1)*Math.PI/4):Math.cos((this.fade+1)*Math.PI/4)),this.context.currentTime,.02);}}
 async exportWav(seconds=8){seconds=clamp(seconds,1,60);const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;if(!Offline)throw new Error('Offline rendering is unavailable');const context=new Offline(2,Math.ceil(seconds*44100),44100),graph=connectGraph(context,this.settings,context.destination),active=new Set(),beat=60/clamp(this.settings.bpm,30,300);for(let bar=0;bar*beat*4<seconds;bar++)for(const event of patternEvents(this.settings,bar)){const time=(bar*4+event.beat)*beat;if(time<seconds)voice(context,graph,event,time,active);}const rendered=await context.startRendering();return wavBlob(rendered);}
 async startRecording(){await this.init();if(this.recorder?.state==='recording')throw new Error('Already recording');if(!globalThis.MediaRecorder)throw new Error('Recording unavailable; use WAV export');if(!this.recordingDestination){this.recordingDestination=this.context.createMediaStreamDestination();this.graph.limiter.connect(this.recordingDestination);}this.chunks=[];this.recorder=new MediaRecorder(this.recordingDestination.stream);this.recorder.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};this.recorder.start(250);}
 stopRecording(){return new Promise((resolve,reject)=>{if(!this.recorder||this.recorder.state==='inactive'){reject(new Error('No recording in progress'));return;}this.recorder.onstop=()=>resolve(new Blob(this.chunks,{type:this.recorder.mimeType}));this.recorder.onerror=e=>reject(e.error||new Error('Recording failed'));this.recorder.stop();});}
 async dispose(){this.stop();if(this.recorder?.state==='recording')await this.stopRecording();if(this.recordingDestination){for(const track of this.recordingDestination.stream.getTracks())track.stop();this.recordingDestination.disconnect();this.recordingDestination=null;}if(this.context){await this.context.close();this.context=null;this.graph=null;}this.recorder=null;this.chunks=[];for(const d of this.decks){d.buffer=null;d.reversed=null;}}
}
function wavBlob(buffer){const length=buffer.length,channels=buffer.numberOfChannels,bytes=new ArrayBuffer(44+length*channels*2),view=new DataView(bytes);const text=(offset,s)=>{for(let i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i));};text(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,buffer.sampleRate,true);view.setUint32(28,buffer.sampleRate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,length*channels*2,true);const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));for(let i=0;i<length;i++)for(let ch=0;ch<channels;ch++)view.setInt16(44+(i*channels+ch)*2,clamp(data[ch][i],-1,1)*32767,true);return new Blob([bytes],{type:'audio/wav'});}
