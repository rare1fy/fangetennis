// Court sound stage. Packed by build.cjs, no requests on the audio path.
function makeCourtAudio(ctx){
 const encoded=/*PCM*/{}
 const bank={},active=new Set(),mix=ctx.createGain(),limit=ctx.createDynamicsCompressor()
 limit.threshold.value=-5
 limit.knee.value=5
 limit.ratio.value=9
 limit.attack.value=.002
 limit.release.value=.09
 mix.connect(limit);limit.connect(ctx.destination)
 for(const [name,base64] of Object.entries(encoded)){
  const raw=atob(base64),buf=ctx.createBuffer(1,raw.length/2,24000),data=buf.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=((raw.charCodeAt(2*i)|raw.charCodeAt(2*i+1)<<8)<<16>>16)/32768
  bank[name]=buf
 }
 let serial=0,bounceIndex=0,lastCue=-5,lastHit=-5
 function track(src,target,start,end){
  active.add(src)
  src.onended=()=>{active.delete(src);src.disconnect();target.disconnect()}
  src.start(start)
  if(end)src.stop(end)
 }
 function clear(){
  const t=ctx.currentTime
  mix.gain.cancelScheduledValues(t);mix.gain.setTargetAtTime(0,t,.003)
  for(const src of active){try{src.stop(t+.013)}catch{}}
  active.clear()
 }
 function enable(){
  const t=ctx.currentTime
  mix.gain.cancelScheduledValues(t);mix.gain.setTargetAtTime(1,t,.004)
 }
 function play(name,level,speed=1,delay=0,pan=0){
  const src=ctx.createBufferSource(),gain=ctx.createGain()
  src.buffer=bank[name];src.playbackRate.value=speed;gain.gain.value=level
  src.connect(gain)
  if(pan&&ctx.createStereoPanner){
   const node=ctx.createStereoPanner()
   node.pan.value=Math.max(-.45,Math.min(.45,pan))
   gain.connect(node);node.connect(mix)
  }else gain.connect(mix)
  track(src,gain,ctx.currentTime+delay)
 }
 function tone(freq,end,life,level,wait,type){
  // Keep tactical cues quieter than racket contact.
  const t=ctx.currentTime+wait,o=ctx.createOscillator(),v=ctx.createGain()
  o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(end,t+life)
  v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(level*(t-lastHit<.12?.14:.29),t+.004);v.gain.exponentialRampToValueAtTime(.0001,t+life)
  o.connect(v);v.connect(mix);track(o,v,t,t+life+.01)
 }
 const note=(semitone,gain,wait=0)=>play('key',gain,2**(semitone/12),wait)
 const riff=(notes,step,gain,start=0)=>notes.forEach((n,i)=>note(n,gain,start+step*i))
 function element(id,delay,gain,pan){
  const sample=['ember','arc','glass','air','mist','glass'][id]
  if(!sample)return
  play(sample,gain,[.84,1.01,1.14,.78,.86,.78][id],delay,pan)
  if(id===2||id===5)play('glass',gain*.58,id===2?1.57:1.17,delay+.073,-pan)
  if(id===1)play('arc',gain*.52,.69,delay+.082,-pan)
  if(id===4)play('mist',gain*.66,1.32,delay+.086,-pan)
 }
 function strike(power,rally,hold,p){
  const wait=power===4?Math.max(0,hold-.068):0
  const pan=(p.x||0)*.051,far=p.to===0,amp=far?.83:1
  // Different takes for either side. Only the flourish climbs a full seven semitones.
  const step=Math.min(7,Math.floor(rally/2)),i=serial++%6
  const speed=[.95,1,.958,1.014,.925][power]*(1+.006*step)*[1,.988,1.013,.996,1.02,.98][i]
  lastHit=ctx.currentTime+wait
  if(wait>.055){
   play('air',.22,.23/Math.max(.18,wait),0,pan)
   play('mist',.18,.25/Math.max(.24,wait),0,-pan)
  }
  play('hit'+[3,1,4,2,0,5][i],[.86,.78,.85,.96,1][power]*amp,speed,wait,pan)
  play('body',[.16,.075,.18,.21,.32][power]*amp,1.15-.055*power,wait+.004,pan)
  play('air',power>2?.132:.071,power===4?1.23:1.95,wait+.003,pan)
  if(p.blade){
   play('air',.18,2.05,wait+.025,-pan)
   element(p.volleyId,wait+.046,.185,pan)
  }
  if(power===3){
   const pitch=2**(step/12)
   play('glass',.115,pitch*.84,wait+.045,pan)
   play('glass',.076,pitch*1.26,wait+.103,pan)
  }
  if(power===4){
   element(p.finisher>=0?p.finisher:p.element,wait+.042,.34,pan)
   if(p.reflected)element(5,wait+.11,.19,-pan)
   if(p.united&&p.mix>=0)element(p.mix,wait+.12,.18,-pan)
  }else if(p.combo)element(p.mix,wait+.058,.128,pan)
  else if(power===2&&p.element===0)play('ember',.118,1.38,wait+.036,pan)
  if(p.knock)play('shoe',p.knock>.48?.14:.081,.73,wait+.061,pan)
 }
 function bounce(p){
  const gain=p.tz<0?.34:.43
  play('bounce'+(bounceIndex++%3),gain,p.drop?1.17:1.01,0,p.tx*.051)
  if(p.finisher>=0)element(p.element,.026,.12,p.tx*.045)
 }
 function cue(name,n=0){
  const now=ctx.currentTime
  if(name==='tap'&&now-lastCue<.07)return
  lastCue=now
  switch(name){
   case 'load': riff([0,7,14],.082,.105);play('air',.095,1.05);break
   case 'tap': note(8,.061);play('bounce0',.11,2.25);break
   case 'pick': play('air',.14,1.65);note([0,4,7,9,11,14][n],.085,.045);element(n,.042,.079,0);break
   case 'entry':
    play('stands',.235,.74);play('air',.19,.68)
    riff([-12,-5,0,4,7],.105,.125,.096);note(-5,.096,.516);break
   case 'count':play('body',.096,1.4);note(-5,.083);break
   case 'serve':riff([0,7],.088,.105);break
   case 'pause':riff([7,2],.06,.088);break
   case 'resume':riff([2,7],.06,.088);break
   case 'heat':play('stands',.175,1.18);break
   case 'rush':play('air',.106,1.51);break
   case 'point':
    riff(n?[2,-3]:[4,7,12],.075,.1,.05)
    if(!n)play('stands',.125,1.21,.05)
    break
   case 'win':
    play('stands',.29,.63);play('stands',.16,.81,.79)
    play('air',.19,.7);play('body',.19,.79,.08)
    riff([-5,0,4,7,12],.115,.174,.095)
    riff([4,7,14,16],.119,.139,.813)
    ;[-12,0,7,12].forEach(k=>note(k,.137,1.415))
    play('glass',.118,1.029,1.452);break
   case 'loss':riff([7,4,2,-5],.165,.107,.12);play('air',.097,.63);break
  }
 }
 return {strike,bounce,cue,tone,clear,enable}
}
