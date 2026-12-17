// Regression coverage for loading, camera frame scheduling and shutdown.
// Only this test supplies a fake Worker and fake camera.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {connectCamera} from '../dist/camera.js';

const frames=[],starts=[],states=[],counts={},progress=[];
const ctx={
  drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4)}},
  clearRect(){},beginPath(){},lineTo(){},stroke(){},arc(){},fill(){}
};
Object.assign(globalThis,{
 window:{isSecureContext:true},
 document:{hidden:false,createElement:()=>({getContext:()=>ctx})},
 async fetch(url){
  counts[url.pathname]=(counts[url.pathname]||0)+1;
  if(url.pathname.endsWith('shard1of2.bin')&&counts[url.pathname]===1)throw Error('Transient network failure');
  return new Response(await readFile(url));
 },
 Worker:class {
  terminate(){this.terminated=true}
  postMessage(data){
    const send=type=>queueMicrotask(()=>{if(!this.terminated)this.onmessage({data:{type}})});
    if(data.type==='start'){
      starts.push(data.backend);
      send(data.backend==='wasm'?'error':'engine');
    }else if(data.type==='models'){
      assert.equal(Object.keys(data.files).length,5);
      send('ready');
    }else if(data.type==='frame'){
      frames.push(data);
      send('absent');
    }
  }
 }
});
let stopped=0,permissionRequests=0;
const track={addEventListener(){},stop(){stopped++}};
const source={getTracks:()=>[track],getVideoTracks:()=>[track]};
Object.defineProperty(navigator,'mediaDevices',{value:{async getUserMedia(){permissionRequests++;return source}}});
const video={
 videoWidth:640,videoHeight:480,readyState:4,currentTime:0,
 play(){this.paused=false},pause(){this.paused=true},
 requestVideoFrameCallback(){return 0},cancelVideoFrameCallback(){}
};
const overlay={parentElement:{style:{}},getContext:()=>ctx};
const camera=connectCamera(video,overlay,()=>{},(state,text,pct)=>{states.push(state);if(pct!=null)progress.push(pct)});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test){
 const end=Date.now()+3500;
 while(!test()&&Date.now()<end)await pause(20);
 assert.ok(test(),JSON.stringify(states));
}
const warm=camera.prepare();
assert.equal(permissionRequests,0);
await camera.start();
assert.equal(await warm,true);
await until(()=>frames.length>=3);
assert.deepEqual(starts,['wasm','cpu']);
assert.ok(states.includes('search'));
assert.ok(progress.includes(100));
assert.equal(Object.values(counts).reduce((a,b)=>a+b),6);
camera.stop();
const end=frames.length;
await pause(180);
assert.equal(frames.length,end);
assert.equal(stopped,1);
assert.equal(video.srcObject,null);
assert.ok(!camera.active);
delete video.requestVideoFrameCallback;
await camera.start();
await until(()=>frames.length>=end+3);
assert.equal(Object.values(counts).reduce((a,b)=>a+b),6);
camera.stop();
const pending=camera.start();
camera.stop();
await pending;
assert.equal(stopped,3);
assert.equal(video.srcObject,null);
console.log('Verified file retry, CPU fallback, constant timestamps, absent video callbacks, restart and cancellation.');
