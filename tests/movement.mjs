import {deepStrictEqual,equal,ok} from 'node:assert/strict';
import {manualPose,blend,gesture,handPose} from '../dist/kinematics.js';
import {readFileSync,statSync,existsSync} from 'node:fs';
for(const [label,flex] of [
 ['Open hand',[0,0,0,0,0]],['Point',[.8,0,1,1,1]],['Fist',[.8,1,1,1,1]],['Peace',[1,0,0,1,1]],['Shaka',[0,1,1,1,0]]
])equal(gesture(manualPose(flex)),label);
equal(handPose({points:[],world:[]}),null);
const open=manualPose(Array(5).fill(0)),closed=manualPose(Array(5).fill(1));
const midpoint=blend(open,closed,.5);
deepStrictEqual(midpoint.curl,[.5,.5,.5,.5,.5]);
const world=Array.from({length:21},()=>({x:0,y:0,z:0}));
for(let i=0;i<5;i++)for(let k=1;k<=4;k++){
 const a=(i-2)*.2,r=.075+.02*k;
 world[4*i+k]={x:r*Math.sin(a),y:-r*Math.cos(a),z:.008*k};
}
const pose=handPose({world,points:world});
ok(pose.curl.every(n=>n>=0&&n<=1));
equal(pose.side,1);
equal(handPose({world,points:world.map(v=>({...v,x:-v.x}))}).side,-1);
for(const key of ['detector','landmark']){
 const base='dist/vision/'+key+'/';
 const data=JSON.parse(readFileSync(base+'model.json','utf8'));
 for(const {paths,weights} of data.weightsManifest){
   const expected=weights.reduce((n,w)=>n+w.shape.reduce((v,x)=>v*x,1)*({float16:2,float32:4,int32:4,uint8:1,uint16:2,bool:1})[w.quantization?.dtype||w.dtype],0);
   equal(paths.reduce((n,p)=>n+statSync(base+p).size,0),expected);
 }
}
const {sizes}=await import('../dist/tracking-assets.js');
for(const [name,expected] of Object.entries(sizes)) equal(statSync('dist/vision/'+name).size,expected,name);
const page=readFileSync('dist/index.html','utf8');
const ids=Array.from(page.matchAll(/ id="([^"]+)"/g),m=>m[1]);
equal(new Set(ids).size,ids.length);
for(const [,link] of page.matchAll(/ (?:src|href)="([^"]+)"/g))ok(link.startsWith('#')?ids.includes(link.slice(1)):existsSync('dist/'+link.split('?')[0]),link);
for(const file of ['main.js','studio.js']){
 const script=readFileSync('dist/'+file,'utf8');
 for(const [,id] of script.matchAll(/\b(?:by|id)\('([\w-]+)'\)/g))ok(ids.includes(id),id);
}
console.log('Verified pose mapping, gesture presets, left/right mirroring, movement interpolation, model weights, asset paths and controls.');
