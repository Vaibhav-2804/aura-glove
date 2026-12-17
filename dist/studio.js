import {connectCamera} from './camera.js?v=3';
import {manualPose,blend,gesture} from './kinematics.js';
const id=s=>document.getElementById(s);
const all=s=>[...document.querySelectorAll(s)];
const pressed=(b,state)=>b.setAttribute('aria-pressed',String(state));
const label=(b,text)=>b.querySelector('span:last-child').textContent=text;
const icon=(b,s)=>b.querySelector('use').setAttribute('href','#'+s);
const paint=el=>el.style.setProperty('--amount',100*el.value/el.max+'%');
const studio=id('studio'),trigger=id('toggleCamera'),scrub=id('scrub'),capture=id('capture'),replay=id('replay');
const signs={open:[0,0,0,0,0],point:[.72,0,1,1,1],fist:[.8,1,1,1,1],peace:[.79,0,0,1,1]};
const colors={graphite:'#54f5ee',pearl:'#c4aaff',copper:'#ffac68'};
const sleepMotion=matchMedia('(prefers-reduced-motion: reduce)');
const countdown=n=>(n/1000).toFixed(1)+' s';
const getClipLabel=()=> 'Capture joint movements only. The clip clears when you close the studio.';
export function studioControl(viewer,enter,leave,ping){
 let mode='camera',current=manualPose(signs.open),manual=manualPose(signs.open),lastInput=current;
 let raf=0,clip=[],duration=0,position=0,capturing=false,playing=false,seeking=false,started=0,since=0,hasHand=false;
 let transition=null,base=0;
 const sliders=[];
 const samples=[[0,0,0,0,0],[.73,.79,.96,.92,.91],signs.point,signs.open,signs.peace,signs.open];
 const dots=[[81,125],[61,105],[42,98],[29,83],[15,77],[58,71],[50,46],[44,28],[41,14],[80,66],[81,40],[82,20],[82,6],[100,72],[109,48],[113,32],[117,19],[117,82],[129,67],[139,57],[145,48]];
 id('palmNodes').innerHTML=dots.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="'+(i%4===0?3.5:2.3)+'"/>').join('');
 const camera=connectCamera(id('feed'),id('skeleton'),pose=>{
   lastInput=pose;
   if(!playing&&!seeking)show(pose);
 },(state,message,progress)=>{
   const bar=id('trackerProgress');
   bar.hidden=state!=='loading'||progress==null;
   if(!bar.hidden)bar.value=progress;
   hasHand=state==='live';
   id('monitor').dataset.state=state;
   id('cameraState').textContent=state==='live'?'Move your fingers or tilt your wrist. The glove follows your hand.':state==='off'?'Hold one hand in view and move your fingers to control the 3D glove.':message;
   id('previewFrame').hidden=!['loading','search','live'].includes(state);
   id('feedBadge').textContent=({off:'Camera off',asking:'Waiting for access',loading:progress==null?'Connecting':'Loading '+progress+'%',live:'Tracking',search:'Looking for hand',error:'Camera off'})[state];
   const active=['asking','loading','live','search'].includes(state);
   label(trigger,active?(state==='asking'?'Cancel':'Stop camera'):state==='error'?'Try camera again':'Enable camera');
   trigger.classList.toggle('active',active);icon(trigger,active?'close':'camera');
   if(capturing&&mode==='camera'){
     if(!active)finishCapture(true);
     else id('captureHelp').textContent=hasHand?'Move your hand in view of the camera.':'Tracking paused. The glove holds the last pose until your hand returns.';
   }
   if(!playing&&!seeking)id('gestureLabel').textContent=state==='search'?'Waiting for hand':state==='loading'?(progress==null?'Preparing':'Loading '+progress+'%'):state==='asking'?'Waiting':state==='live'?'Tracking':'Preview';
   refresh();
 });
 function show(next,title){
   current=next;viewer.setHand(next);
   const name=title||gesture(next);
   if(id('gestureLabel').textContent!==name)id('gestureLabel').textContent=name;
 }
 function refresh(){
   const playable=clip.length>=2&&!capturing;
   id('returnToLive').hidden=!(mode==='camera'&&camera.active&&(playing||seeking));
   capture.disabled=playing||(!capturing&&mode==='camera'&&!hasHand);
   capture.classList.toggle('recording',capturing);
   id('captureLabel').textContent=capturing?'Stop recording':playable?'Record again':'Record motion';
   replay.disabled=!playable;
   label(replay,playing?'Pause':'Replay');icon(replay,playing?'pause':'play');
   id('discard').hidden=!playable;scrub.hidden=!playable;id('recordBar').hidden=!capturing;
   id('captureTime').textContent=playable?countdown(position)+' / '+countdown(duration):'5 seconds';
   if(!playing&&!capturing)id('captureHelp').textContent=playable?'Drag the timeline or replay your gesture. A new recording replaces it.':getClipLabel();
 }
 function chooseSource(next){
   if(capturing)finishCapture();
   if(next==='manual'&&camera.active)camera.stop();
   pausePlayback();seeking=false;mode=next;
   pressed(id('cameraMode'),next==='camera');pressed(id('manualMode'),next==='manual');
   id('cameraPanel').hidden=next!=='camera';id('manualPanel').hidden=next!=='manual';
   if(next==='manual'){transition=null;show(manual)}
   else if(hasHand)show(lastInput);
   else if(!camera.active)show(manualPose(signs.open),'Preview');
   refresh();
 }
 trigger.onclick=()=>{
    if(capturing)finishCapture();
    pausePlayback();seeking=false;
    if(camera.active)camera.stop();else camera.start();
 };
 id('cameraMode').onclick=()=>chooseSource('camera');id('manualMode').onclick=()=>chooseSource('manual');
 function updateSliders(pose){
   sliders.forEach((slider,i)=>{
     slider.value=Math.round(pose.curl[i]*100);
     paint(slider);slider.previousElementSibling.querySelector('output').textContent=slider.value+'%';
   });
 }
 ['Thumb','Index','Middle','Ring','Little finger'].forEach((name,i)=>{
   const div=document.createElement('div');div.className='mixer';
   div.innerHTML='<label for="finger'+i+'">'+name+'<output for="finger'+i+'">0%</output></label><input id="finger'+i+'" type="range" min="0" max="100" value="0" aria-label="'+name+' bend">';
   id('mixers').append(div);
   const slider=div.querySelector('input');sliders.push(slider);
   slider.oninput=()=>{
     if(playing)pausePlayback();seeking=false;transition=null;
     manual=manualPose(sliders.map(n=>n.value/100));show(manual);updateSliders(manual);
     all('[data-sign]').forEach(b=>pressed(b,false));
   };
 });
 all('[data-sign]').forEach(b=>b.onclick=()=>{
    if(playing)pausePlayback();seeking=false;
    all('[data-sign]').forEach(other=>pressed(other,other===b));
    const next=manualPose(signs[b.dataset.sign]);
    transition={a:manual,b:next,time:performance.now()};
 });
 function setFinish(key){
   const color=colors[key];viewer.finish(key,color);
   studio.style.setProperty('--aura',color);
   all('[data-finish]').forEach(b=>pressed(b,b.dataset.finish===key));
   id('finishName').textContent=key[0].toUpperCase()+key.slice(1);
 }
 all('[data-finish]').forEach(btn=>btn.onclick=()=>setFinish(btn.dataset.finish));
 id('trails').onclick=()=>{
   const v=id('trails').getAttribute('aria-pressed')!=='true';
   pressed(id('trails'),v);viewer.trace(v);
 };
 function finishCapture(interrupted=false){
   if(!capturing)return;
   capturing=false;
   const elapsed=Math.min(5000,performance.now()-started);
   if(elapsed<150){clip=[];duration=0}
   else{
     duration=Math.round(elapsed);
     clip.push({t:duration,pose:current});position=0;
     scrub.max=duration;scrub.value=0;paint(scrub);ping(880);
   }
   refresh();
   if(interrupted)id('captureHelp').textContent=clip.length?'Tracking paused. Your shorter clip is ready to replay.':'Tracking paused before a movement was captured.';
 }
 capture.onclick=()=>{
   if(capturing){finishCapture();return}
   if(mode==='camera'&&!hasHand)return;
   seeking=false;playing=false;position=duration=0;
   if(mode==='camera')show(lastInput);else show(manual);
   clip=[{t:0,pose:current}];started=performance.now();capturing=true;
   id('captureHelp').textContent=mode==='manual'?'Move the sliders or tap different poses to record.':'Move your hand in view of the camera.';
   id('recordBar').firstElementChild.style.width='0%';refresh();
 };
 function at(ms){
   if(clip.length<2)return;
   position=Math.max(0,Math.min(ms,duration));
   const end=clip.findIndex(s=>s.t>=position);
   const a=clip[Math.max(0,end-1)],b=clip[Math.max(0,end)];
   show(blend(a.pose,b.pose,(position-a.t)/Math.max(1,b.t-a.t)),playing?'Replaying':'Review');
   scrub.value=position;paint(scrub);id('captureTime').textContent=countdown(position)+' / '+countdown(duration);
 }
 function pausePlayback(){
   if(playing){playing=false;seeking=true;at(position);refresh()}
 }
 function useInput(){
   playing=seeking=false;
   if(mode==='manual')show(manual);else if(hasHand)show(lastInput);
   else if(camera.active)id('gestureLabel').textContent='Waiting for hand';
   else show(manualPose(signs.open),'Preview');
   refresh();
 }
 replay.onclick=()=>{
   if(playing){pausePlayback();return}
   if(!clip.length)return;
   if(position>=duration)position=0;
   playing=true;seeking=false;since=performance.now()-position;refresh();
   id('captureHelp').textContent='Replaying joint movement on the 3D model.';
 };
 scrub.oninput=()=>{const t=Number(scrub.value);pausePlayback();seeking=true;at(t);refresh()};
 id('returnToLive').onclick=useInput;
 id('discard').onclick=()=>{duration=position=0;clip=[];useInput()};
 function animate(now){
    if(!studio.open)return;
    raf=requestAnimationFrame(animate);
    if(playing){
      at(now-since);if(position>=duration)useInput();return;
    }
    if(seeking)return;
    if(mode==='manual'&&transition){
      const x=sleepMotion.matches?1:Math.min(1,Math.max(0,(now-transition.time)/500));
      manual=blend(transition.a,transition.b,x*x*(3-2*x));updateSliders(manual);show(manual);
      if(x>=1)transition=null;
    }
    if(mode==='camera'&&!camera.active&&!sleepMotion.matches){
      // The first frame timestamp can precede the click that opened the dialog.
      const time=(Math.max(0,now-base)*.00048)%samples.length, i=Math.floor(time);
      const f=Math.min(1,(time-i)*1.8),value=blend(manualPose(samples[i]),manualPose(samples[(i+1)%samples.length]),f*f*(3-2*f));
      value.roll=.42+.14*Math.sin(time*1.3);value.yaw=.33*Math.cos(time*1.3);show(value,'Preview');
    }
    if(capturing){
      const time=Math.max(0,now-started);
      if(time>=5000){finishCapture();return}
      if(time-clip.at(-1).t>=31)clip.push({t:time,pose:current});
      id('recordBar').firstElementChild.style.width=(time/50)+'%';
      id('captureTime').textContent=countdown(Math.max(0,5000-time));
    }
 }
 function open(){
   if(studio.open||document.querySelector('dialog[open]'))return;
   enter();studio.showModal();studio.scrollTop=0;studio.querySelector('.desk').scrollTop=0;
   studio.querySelector('.stage-model').append(id('viewer'));viewer.setMode('studio');viewer.reset();viewer.pause(false);
   manual=manualPose(signs.open);updateSliders(manual);all('[data-sign]').forEach(b=>pressed(b,b.dataset.sign==='open'));
   base=performance.now();camera.stop();camera.prepare();chooseSource('camera');setFinish('graphite');
   pressed(id('trails'),!sleepMotion.matches);viewer.trace(!sleepMotion.matches);raf=requestAnimationFrame(animate);
 }
 all('.openStudio').forEach(btn=>btn.addEventListener('click',open));
 if(location.hash==='#hand-studio')open();
 id('leaveStudio').onclick=()=>studio.close();
 studio.addEventListener('close',()=>{
   if(location.hash==='#hand-studio')history.replaceState(null,'',location.pathname+location.search);
   cancelAnimationFrame(raf);clip=[];duration=position=0;capturing=playing=seeking=hasHand=false;
   transition=null;current=manual=lastInput=manualPose(signs.open);camera.stop();
   viewer.setHand(null);viewer.finish('graphite',colors.graphite);leave();
 });
 const suspend=()=>{
   if(!studio.open)return;
   if(capturing)finishCapture(true);
   pausePlayback();if(camera.active)camera.stop();
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()});
 window.addEventListener('pagehide',suspend);
}
