import {studioControl} from './studio.js?v=3';
import {createViewer} from './viewer.js';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const by=id=>document.getElementById(id);
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const icon=(node,name)=>node.querySelector('use').setAttribute('href','#'+name);
const clamp=(x,min,max)=>Math.min(max,Math.max(x,min));
const setPressed=(node,b)=>node.setAttribute('aria-pressed',String(b));
const studio=by('studio'),viewer=createViewer(by('viewer'));
const hero=by('overview'),header=by('header'),demo=by('demo');
const navLinks=all('nav a'),parts=all('.parts details'),spots=all('.spot'),tags=all('.tag');
let slide=0,active='overview',currentMode='tech',feature=-1,showXray=false,explode=false;
let pose='grasp',progress=0,locked=false,running=false,runStart=0,runFrame=0,held=0;
let playFrame=0,playing=false,videoT=0,started=0,sceneIndex=-1;
let ctx,gain,sound=false;
function makeAudio(){
 ctx=new (window.AudioContext||window.webkitAudioContext)();gain=ctx.createGain();gain.gain.value=0;gain.connect(ctx.destination);
 [110,164.81,220.3,277.18,329.63].forEach((hz,i)=>{
   const osc=ctx.createOscillator(),amp=ctx.createGain(),lfo=ctx.createOscillator(),depth=ctx.createGain();
   osc.frequency.value=hz;amp.gain.value=.04/(1+.3*i);
   lfo.frequency.value=.045+i*.008;lfo.type='sine';depth.gain.value=amp.gain.value*.72;
   lfo.connect(depth).connect(amp.gain);osc.connect(amp).connect(gain);osc.start();lfo.start();
 });
}
function ping(hz=660){
 if(!sound||!gain)return;
 const osc=ctx.createOscillator(),vol=ctx.createGain(),t=ctx.currentTime;
 osc.type='sine';osc.frequency.value=hz;osc.connect(vol).connect(gain);
 vol.gain.setValueAtTime(.0001,t);vol.gain.exponentialRampToValueAtTime(.099,t+.022);vol.gain.exponentialRampToValueAtTime(.0001,t+.58);
 osc.start();osc.stop(t+.59);
}
$('.sound').onclick=async()=>{
 try{
   if(!ctx)makeAudio();
   if(ctx.state==='suspended')await ctx.resume();
   sound=!sound;gain.gain.setTargetAtTime(sound?.72:0,ctx.currentTime,.14);
   setPressed($('.sound'),sound);by('audioState').textContent=sound?'Sound on':'Sound off';ping(523.25);
 }catch{by('audioState').textContent='Audio unavailable'}
};
document.addEventListener('visibilitychange',()=>{
 if(ctx)gain.gain.setTargetAtTime(document.hidden||!sound?0:.72,ctx.currentTime,.1);
 if(document.hidden){if(playing)pauseMovie();if(running)pauseRun()}
});
document.addEventListener('click',e=>{if(e.target.closest('button,a,summary')&&!e.target.closest('.sound'))ping(554.37)});
const full=$('.expand');
function updateFull(){
 let on=!!(document.fullscreenElement||document.webkitFullscreenElement);
 icon(full,on?'exit':'enter');full.title=on?'Exit fullscreen':'Enter fullscreen';full.setAttribute('aria-label',full.title);
}
if(!document.documentElement.requestFullscreen&&!document.documentElement.webkitRequestFullscreen){
 full.hidden=true;$('.divider').hidden=true;
}
full.onclick=async()=>{
 try {
  if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else await (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement);
 }catch{full.hidden=$('.divider').hidden=true}
};
for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,updateFull);
function menu(open){
 header.classList.toggle('open',open);by('menuToggle').setAttribute('aria-expanded',String(open));icon(by('menuToggle'),open?'close':'menu');
}
by('menuToggle').onclick=()=>menu(!header.classList.contains('open'));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')menu(false);
 if(e.target.closest('button,a,input,summary,.surface')||demo.open||studio.open||active!=='overview')return;
 if(e.key==='ArrowRight')go(slide+1);
 if(e.key==='ArrowLeft')go(slide-1);
});
document.addEventListener('click',e=>{if(!e.target.closest('#menuToggle'))menu(false)});
const views=[
 ['Wearable robotics','A wearable AI copilot designed to assist hand and arm movement.',-1],
 ['Finger tracking','A camera would track finger positions to check each movement against the plan.',2],
 ['Edge computing','On-device AI would propose an action for the controller to check.',0]
];
function go(n){
 slide=(n+3)%3;hero.dataset.slide=slide;
 $('.track b').style.transform='translateX('+100*slide+'%)';$('.index').textContent='0'+(slide+1);
 by('tagline').textContent=views[slide][0];by('description').textContent=views[slide][1];
 if(!reduce.matches)for(const n of [by('tagline'),by('description')])n.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
}
by('previous').onclick=()=>go(slide-1);by('nextSlide').onclick=()=>go(slide+1);
let touch;
hero.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});
hero.addEventListener('touchend',e=>{
 if(!touch)return;
 let dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
 if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.6)go(slide+(dx>0?-1:1));touch=null;
},{passive:true});

// Glowing strands made of particles in perspective on the lower edge of the stage.
const field=$('.field'),c=field.getContext('2d'),depth=$('.depth');
let width,height,px=0,py=0,dx=0,dy=0,onstage=true,lastField=0;
const dust=Array.from({length:120},()=>[Math.random(),Math.random(),Math.random(),Math.random()]);
function setSize(){
 width=hero.clientWidth;height=hero.clientHeight;
 const dpr=Math.min(devicePixelRatio,1.6);
 field.width=width*dpr;field.height=height*dpr;c.setTransform(dpr,0,0,dpr,0,0);
 drawField(0,true);
}
function drawField(now,force=false){
 if(!force&&(demo.open||studio.open||!onstage||document.hidden||reduce.matches||now-lastField<28))return;
 lastField=now;
 const t=now*.00032;dx+=(px-dx)*.08;dy+=(py-dy)*.08;
 depth.style.setProperty('--dx',dx*8+'px');depth.style.setProperty('--dy',dy*6+'px');
 c.clearRect(0,0,width,height);c.fillStyle='#43eeeb';
 const mobile=width<881;
 const lines=mobile?14:22,n=mobile?91:182;
 for(let j=0;j<lines;j++){
   const z=j/(lines-1);
   for(let i=-1;i<=n+1;i++){
     const u=i/n+.019*z,fade=Math.max(0,1.04-u*1.53);
     if(!fade)continue;
     const a=u*9.8-t+.66*z;
     const y=height*(mobile?.931:.91)+(mobile?24:46)*Math.sin(a)*Math.cos(u*2.8+.18*t)+
      (z-.5)*(mobile?53:111)*Math.cos(u*6.2+t*.46)+dy*11*z;
     const r=.65+1.15*z;
     c.globalAlpha=(.08+.28*z)*fade*(.7+.3*Math.sin(2*a-.39*t))*(mobile?.44:1);
     c.fillRect(u*width+z*dx*13,y,r,r);
   }
 }
 for(const [x,y,s,speed] of dust){
   const xx=(x*width+Math.sin(y*23+t)*11+dx*11*s),yy=((y*height-t*(14+speed*16))%height+height)%height;
   c.globalAlpha=(.08+.42*s)*(.55+.45*Math.sin(t*2+16*y))*Math.min(1,x*1.45);
   c.beginPath();c.arc(xx,yy,.45+1.12*s,0,Math.PI*2);c.fill();
 }
 c.globalAlpha=1;
}
function frames(now){drawField(now);if(onstage&&!reduce.matches)requestAnimationFrame(frames)}
new ResizeObserver(setSize).observe(hero);setSize();
hero.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){px=(e.clientX/width-.5)*2;py=(e.clientY/height-.5)*2}});
hero.addEventListener('pointerleave',()=>{px=py=0});
onstage=false;
new IntersectionObserver(([e])=>{const prev=onstage;onstage=e.isIntersecting;if(onstage&&!prev)requestAnimationFrame(frames)}).observe(hero);
reduce.addEventListener('change',()=>{if(reduce.matches){dx=dy=0;drawField(0,true)}else if(onstage)requestAnimationFrame(frames)});

function selectPart(i){
 feature=i;parts.forEach((d,id)=>d.open=i===id);
 if(currentMode==='tech'&&!demo.open)viewer.camera(i);
}
parts.forEach((d,i)=>d.querySelector('summary').onclick=e=>{e.preventDefault();selectPart(feature===i?-1:i)});
tags.forEach((btn,i)=>btn.onclick=()=>{
 const selecting=feature!==i; selectPart(selecting?i:-1);
 if(selecting&&window.innerWidth<=880){
   const part=parts[i].getBoundingClientRect(),cutoff=$('.workspace').getBoundingClientRect().bottom;
   if(part.bottom>innerHeight-16||part.top<cutoff)window.scrollBy({top:part.top-cutoff-12,behavior:reduce.matches?'instant':'smooth'});
 }
});
spots.forEach(b=>b.onclick=()=>{selectPart(+b.dataset.part);navigate('technology')});
by('explore').onclick=()=>selectPart(views[slide][2]);
by('in').onclick=()=>viewer.zoom(1.2);by('out').onclick=()=>viewer.zoom(1/1.2);
function resetStyle(){
 showXray=explode=false;setPressed(by('xray'),false);setPressed(by('exploded'),false);viewer.reset();
}
by('reset').onclick=()=>{resetStyle();if(!studio.open&&currentMode==='tech')selectPart(-1)};
by('autoSpin').onclick=e=>setPressed(e.currentTarget,viewer.spin());
by('exploded').onclick=e=>{explode=!explode;setPressed(e.currentTarget,explode);viewer.spread(explode)};
by('xray').onclick=e=>{showXray=!showXray;setPressed(e.currentTarget,showXray);viewer.wire(showXray)};
function applyMode(mode){
 currentMode=mode;
 viewer.setMode(mode);resetStyle();
 if(mode==='tech'){viewer.camera(feature);if(running)pauseRun()}
 else if(mode==='lab')viewer.setPose(pose,progress);
}
function sync(){
 if(demo.open||studio.open)return;
 const y=scrollY;
 header.classList.toggle('scrolled',y>45);
 const isStacked=getComputedStyle(by('experience')).display==='block'&&getComputedStyle($('.workspace')).float==='none';
 const mid=isStacked?$('.workspace').offsetHeight+130:innerHeight*.48;
 let id='overview';
 for(const key of ['technology','motion','research'])if(by(key).getBoundingClientRect().top<=(key==='research'?innerHeight*.43:mid))id=key;
 if(y+innerHeight>=document.documentElement.scrollHeight-3)id='research';
 if(active!==id){
   active=id;navLinks.forEach(a=>a.hash==='#'+active?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
   if((active==='motion'&&currentMode!=='lab')||(active==='technology'&&currentMode!=='tech'))applyMode(active==='technology'?'tech':'lab');
   if(active!=='motion'&&running)pauseRun();
 }
}
function navigate(id){
 if(location.hash!=='#'+id)history.pushState(null,'','#'+id);
 by(id).scrollIntoView({behavior:reduce.matches?'instant':'smooth',block:'start'});
}
all('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{if(!e.metaKey&&!e.ctrlKey){e.preventDefault();navigate(a.hash.slice(1))}}));
window.addEventListener('scroll',sync,{passive:true});window.addEventListener('resize',sync);sync();
window.addEventListener('load',()=>{if(location.hash&&by(location.hash.slice(1)))by(location.hash.slice(1)).scrollIntoView({behavior:'instant'});sync()});

const flex=by('flex'),runBtn=by('run'),stopBtn=by('halt'),poses=all('[data-pose]');
function paintSlider(node){node.style.setProperty('--amount',100*node.value/node.max+'%')}
function updatePose(f){
 progress=clamp(f,0,1);flex.value=Math.round(progress*100);paintSlider(flex);by('percent').textContent=flex.value+'%';
 if(currentMode==='lab'&&!demo.open)viewer.setPose(pose,progress);
}
function result(label,text){
 by('state').textContent=label;by('reason').textContent=text;
}
function setRun(on){
 running=on;
 icon(runBtn,on?'pause':'play');runBtn.querySelector('span').textContent=on?'Pause':progress>=1?'Replay motion':progress>0?'Resume':'Run motion';
}
function pauseRun(){
 cancelAnimationFrame(runFrame);setRun(false);
 result('Paused','The hand holds its current pose. Resume to complete the sequence.');
}
function runMotion(t){
 if(!running||locked)return;
 const elapsed=t-runStart;
 if(elapsed<450){runFrame=requestAnimationFrame(runMotion);return}
 if(by('state').textContent!=='Moving')result('Moving','Request accepted. The model follows the selected finger movement.');
 let f=clamp((elapsed-450)/2450,0,1);
 updatePose(held+(1-held)*(.5-.5*Math.cos(Math.PI*f)));
 if(f>=1){
   setRun(false);
   result('Sequence complete','The simulated hand reached its target pose. A prototype would verify the result with camera and motion data.');ping(830.61);return;
 }
 runFrame=requestAnimationFrame(runMotion);
}
runBtn.onclick=()=>{
 if(locked)return;
 if(running){pauseRun();return}
 if(progress>=1)updatePose(0);
 held=progress;setRun(true);runStart=performance.now();
 result('Checking request','The simulated controller checks the action against the allowed movement list.');
 runFrame=requestAnimationFrame(runMotion);
};
flex.oninput=()=>{if(locked)return;cancelAnimationFrame(runFrame);updatePose(+flex.value/100);setRun(false);result('Manual preview','Move the slider to inspect the finger positions throughout the action.')};
poses.forEach(btn=>btn.onclick=()=>{
 if(locked)return;
 cancelAnimationFrame(runFrame);pose=btn.dataset.pose;poses.forEach(b=>setPressed(b,btn===b));updatePose(0);setRun(false);
 result('Ready',({grasp:'The fingers curl together as if closing around an object.',release:'The hand starts closed, then opens to let go of an object.',press:'The index finger bends independently as if pressing a piano key.',point:'The index finger stays extended as the remaining fingers curl.'})[pose]);
});
stopBtn.onclick=()=>{
 locked=!locked;cancelAnimationFrame(runFrame);setRun(false);
 setPressed(stopBtn,locked);stopBtn.querySelector('span').textContent=locked?'Reset stop':'Safety stop';
 icon(stopBtn,locked?'reset-icon':'stop');$('.readout').classList.toggle('halted',locked);
 for(const n of [...poses,flex,runBtn,...all('.openStudio')])n.disabled=locked;
 if(locked){result('Request blocked','Movement is locked. Reset the stop to allow a new request.');ping(164.81)}
 else {updatePose(0);setRun(false);result('Ready','Stop cleared. The hand will wait for a new request.')}
};

// The guided sequence animates the very same rig as the interactive lab.
const cues=[
 [0,'Sense the hand','The camera and motion sensor estimate the starting pose.'],
 [4,'Check the request','The computer proposes a grasp. A separate controller decides whether to allow it.'],
 [7,'Assist the grasp','After approval, the fingers begin to curl around the imagined object.'],
 [11,'Verify the pose','The system would compare the observed finger positions with the intended grasp.'],
 [14,'Release','The fingers open again and the controller returns to its waiting state.']
];
const seek=by('seek'),playDemo=by('playDemo');
function seekMovie(t){
 videoT=clamp(t,0,18);seek.value=videoT;paintSlider(seek);
 const index=cues.findLastIndex(c=>videoT>=c[0]);
 if(index!==sceneIndex){
   sceneIndex=index;const [time,title,description]=cues[index];
   by('demoTitle').textContent=title;by('demoText').textContent=description;
   if(!reduce.matches)$('.captions').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:390});
   if(playing)ping([329.63,440,554.37,659.25,880][index]);
 }
 by('clock').textContent='0:'+String(Math.floor(videoT)).padStart(2,'0')+' / 0:18';viewer.demo(videoT);
}
function pauseMovie(){
 playing=false;cancelAnimationFrame(playFrame);icon(playDemo,'play');playDemo.setAttribute('aria-label',videoT>=18?'Replay demo':'Play demo');viewer.pause(true);
}
function runMovie(now){
 if(!playing)return;
 seekMovie((now-started)/1000);
 if(videoT>=18){pauseMovie();return}
 playFrame=requestAnimationFrame(runMovie);
}
function startMovie(){
 if(videoT>=18)seekMovie(0);
 started=performance.now()-videoT*1000;playing=true;viewer.pause(false);icon(playDemo,'pause');playDemo.setAttribute('aria-label','Pause demo');playFrame=requestAnimationFrame(runMovie);
}
by('watch').onclick=()=>{
 if(running)pauseRun();
 demo.showModal();$('.movie').append(by('viewer'));viewer.setMode('demo');viewer.reset();sceneIndex=-1;seekMovie(0);startMovie();
};
by('closeDemo').onclick=()=>demo.close();
demo.addEventListener('close',()=>{
 pauseMovie();$('.workspace').append(by('viewer'));viewer.pause(false);applyMode(currentMode);sync();
});
playDemo.onclick=()=>playing?pauseMovie():startMovie();
seek.oninput=()=>{seekMovie(+seek.value);started=performance.now()-videoT*1000};
demo.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();playDemo.click()}});

studioControl(viewer,()=>{
  if(running)pauseRun();
  menu(false);resetStyle();
},()=>{
  $('.workspace').append(by('viewer'));applyMode(currentMode);sync();
},ping);
