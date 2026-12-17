import {prepareAssets} from "./tracking-assets.js";
import {handPose,blend} from './kinematics.js';
const links=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];
function drawSkeleton(ctx,points,width,height){
 ctx.clearRect(0,0,width,height);
 if(!points)return;
 ctx.lineWidth=Math.max(2,width/235);ctx.strokeStyle='#4af6ed';ctx.lineCap='round';ctx.lineJoin='round';
 for(const path of links){
  ctx.beginPath();
  for(const i of path)ctx.lineTo(points[i].x*width,points[i].y*height);
  ctx.stroke();
 }
 points.forEach((p,i)=>{
  ctx.beginPath();ctx.arc(p.x*width,p.y*height,i%4===0?5:3.6,0,Math.PI*2);
  ctx.fillStyle=i%4===0?'#61ffeb':'#fff';ctx.fill();
 });
}
export function connectCamera(video,ink,onPose,status){
 const sensor=document.createElement('canvas'),ctx=sensor.getContext('2d',{willReadFrequently:true});
 const overlay=ink.getContext('2d');
 let active=false,sequence=0,stream=null,worker=null,watchdog,signalTimer,videoTimer;
 let beginCapture,frameCallback,frameTimer,playing=false,ready=false,tracking=false,searching=false;
 let lastPose=null,lastSeen=0,files=null,progress=0,detail='',warmup;
 function loading(){
   if(!active||!stream||ready)return;
   const text=!files?'Loading hand tracker · '+progress+'%':detail||'Preparing the hand tracker…';
   status('loading',text,!files?progress:null);
 }
 function prepare(){
   if(!warmup){
     warmup=prepareAssets(n=>{progress=n;loading()}).then(result=>{
       files=result;loading();return true;
     }).catch(()=>{warmup=null;return false});
   }
   return warmup;
 }
 function cancelRead(){
   if(frameCallback!=null)video.cancelVideoFrameCallback?.(frameCallback);
   clearTimeout(frameTimer);frameCallback=null;
 }
 function halt(){
   active=false;sequence++;cancelRead();
   clearTimeout(watchdog);clearTimeout(signalTimer);clearTimeout(videoTimer);videoTimer=null;beginCapture=null;
   worker?.terminate();worker=null;
   stream?.getTracks().forEach(t=>t.stop());stream=null;
   video.pause();video.srcObject=null;lastPose=null;lastSeen=0;
   playing=ready=tracking=searching=false;detail='';
   sensor.width=ink.width=1;
 }
 function stop(message='Camera off'){halt();status('off',message)}
 function fail(message){halt();status('error',message)}
 function lost(){
   if(searching)return;
   searching=true;tracking=false;lastPose=null;
   overlay.clearRect(0,0,ink.width,ink.height);
   status('search','Face your palm toward the camera. Keep all five fingers in view.');
 }
 function handleError(error){
   const messages={
    NotAllowedError:'Camera access is blocked. Allow it in your browser’s site settings and try again.',
    NotFoundError:'No camera found. Connect a camera or switch to manual control.',
    NotReadableError:'Camera is busy. Close other apps using it, then try again.',
    AbortError:'The camera stopped responding. Please try again.',
    SecurityError:'Open the site in its own browser tab to enable the camera.',
    OverconstrainedError:'The camera does not support this mode. Try a different camera.'
   };
   fail(messages[error?.name]||'Could not start the camera. Retry or use manual control.');
 }
 function boot(id,backend){
   if(!active||sequence!==id)return;
   const cpu=backend==='cpu';
   cancelRead();worker?.terminate();clearTimeout(watchdog);clearTimeout(signalTimer);
   tracking=ready=searching=false;lastPose=null;
   detail=cpu?'Switching to compatibility mode…':'Preparing the hand tracker…';
   loading();
   try{worker=new Worker(new URL('./vision/worker.js?v=3',import.meta.url))}
   catch{fail('This browser blocked the tracker. Open the site in its own tab.');return}
   const engine=worker;
   const valid=()=>active&&id===sequence&&worker===engine;
   function retry(){
     if(!valid())return;
     if(!cpu)boot(id,'cpu');
     else fail('Tracker unavailable. Check your connection, then try again or use Manual.');
   }
   function limit(ms){clearTimeout(watchdog);watchdog=setTimeout(retry,ms)}
   let width,height;
   // Send at most one frame at a time. A MediaStream can have a constant
   // currentTime even while pixels change. Never wait for that clock.
   function schedule(){
     if(!valid())return;
     cancelRead();
     let pending=true;
     const sample=()=>{
       if(!pending||!valid())return;
       pending=false;cancelRead();read();
     };
     if(video.requestVideoFrameCallback)frameCallback=video.requestVideoFrameCallback(sample);
     frameTimer=setTimeout(sample,frameCallback==null?33:130);
   }
   function read(){
     if(!valid())return;
     if(video.readyState<2||!video.videoWidth||!video.videoHeight||video.paused){
       if(video.paused)video.play().catch(()=>{});
       if(!videoTimer)videoTimer=setTimeout(()=>{if(valid())fail('Camera video paused. Close other camera apps and retry.')},6000);
       schedule();return;
     }
     clearTimeout(videoTimer);videoTimer=null;
     const ratio=Math.min(1,(cpu?320:480)/Math.max(video.videoWidth,video.videoHeight));
     const w=Math.round(video.videoWidth*ratio),h=Math.round(video.videoHeight*ratio);
     if(w!==width||h!==height){
       width=sensor.width=ink.width=w;height=sensor.height=ink.height=h;
       ink.parentElement.style.aspectRatio=w+'/'+h;
     }
     try{
       ctx.drawImage(video,0,0,width,height);
       const buffer=ctx.getImageData(0,0,width,height).data.buffer;
       engine.postMessage({type:'frame',width,height,buffer},[buffer]);
       limit(cpu?12000:6000);
     }catch{fail('Unable to read video. Stop other camera apps and try again.')}
   }
   engine.onerror=engine.onmessageerror=retry;
   engine.onmessage=async({data})=>{
     if(!valid())return;
     clearTimeout(watchdog);
     if(data.type==='error'){retry();return}
     if(data.type==='initializing'){limit(6500);return}
     if(data.type==='engine'){
       detail='Setting up hand detection…';
       if(!await prepare()){
         if(valid())fail('Hand tracking files couldn’t download. Check your connection and try again.');
         return;
       }
       if(!valid())return;
       loading();limit(8000);
       // Preserve a copy in memory for retries and reopening the studio.
       engine.postMessage({type:'models',files});return;
     }
     if(data.type==='ready'){
       ready=true;
       if(playing){lost();read()}
       return;
     }
     if(!ready||!playing)return;
     const now=performance.now();
     const next=data.type==='pose'&&handPose(data,width/height);
     if(next){
       const gap=now-lastSeen;
       const smoothing=1-Math.exp(-Math.max(15,gap)/72);
       if(lastPose&&gap<350&&next.side!==lastPose.side&&Math.abs(next.yaw)>.55)next.side=lastPose.side;
       lastPose=blend(lastPose,next,smoothing);lastSeen=now;
       drawSkeleton(overlay,data.points,width,height);
       if(!tracking)status('live','Tracking hand');
       tracking=true;searching=false;onPose(lastPose);
       clearTimeout(signalTimer);signalTimer=setTimeout(lost,cpu?2800:1400);
     }else if(now-lastSeen>300)lost();
     schedule();
   };
   engine.postMessage({type:'start',backend});limit(18000);
   beginCapture=()=>{if(valid()&&ready){lost();read()}};
 }
 async function start(){
   if(active)return;
   if(!navigator.mediaDevices?.getUserMedia||!window.isSecureContext){
     fail('Camera unavailable here. Open the secure site in a browser or use manual control.');return;
   }
   const id=++sequence;active=true;
   status('asking','Allow camera access in your browser.');
   try{
     const request=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false});
     prepare();boot(id,'wasm');
     const source=await request;
     if(id!==sequence||document.hidden){source.getTracks().forEach(t=>t.stop());if(id===sequence)stop();return}
     stream=source;
     const track=source.getVideoTracks()[0];
     track.addEventListener('ended',()=>{if(id===sequence)fail('Camera disconnected. Reconnect it and retry.')});
     // Expose the element before play(), including on mobile WebKit.
     status('loading','Connecting to your camera…');
     video.muted=true;video.playsInline=true;video.autoplay=true;
     video.srcObject=stream;
     videoTimer=setTimeout(()=>{if(id===sequence)fail('No camera frames received. Close other camera apps and retry.')},10000);
     await video.play();
     if(sequence!==id)return;
     clearTimeout(videoTimer);videoTimer=null;playing=true;
     if(ready)beginCapture();else loading();
   }catch(error){if(id===sequence)handleError(error)}
 }
 return {prepare,start,stop,get active(){return active}};
}
