import * as tf from '@tensorflow/tfjs-core';
import {setWasmPaths, setThreadsCount} from '@tensorflow/tfjs-backend-wasm';
import '@tensorflow/tfjs-backend-cpu';
import {load} from '@tensorflow-models/hand-pose-detection/dist/tfjs/detector.js';

const root=new URL('./',self.location.href).href;
let model;
// Read WASM as bytes so the runtime also works on hosts serving octet-stream.
async function init(backend) {
 self.postMessage({type:'initializing'});
 if(backend!=='cpu'){
   setWasmPaths(root,true);
   setThreadsCount(1);
 }
 const ready=await tf.setBackend(backend);
 if(!ready)throw Error('Backend initialization failed');
 await tf.ready();
 self.postMessage({type:'engine',backend:tf.getBackend()});
}
async function setup(files){
 // This worker never needs to refetch weights on a backend change.
 const models=new Map();
 for(const key of ['detector','landmark']){
   const meta=JSON.parse(new TextDecoder().decode(files[key+'/model.json']));
   const specs=meta.weightsManifest.flatMap(group=>group.weights);
   const shards=meta.weightsManifest.flatMap(group=>group.paths.map(path=>files[key+'/'+path]));
   const weights=shards.length===1?shards[0]:tf.io.concatenateArrayBuffers(shards);
   models.set('aura://'+key,tf.io.fromMemory(tf.io.getModelArtifactsForJSONSync(meta,specs,weights)));
 }
 tf.io.registerLoadRouter(url=>models.get(url)||null);
 model=await load({runtime:'tfjs',modelType:'full',maxHands:1,
   detectorModelUrl:'aura://detector',landmarkModelUrl:'aura://landmark'});
 self.postMessage({type:'ready',backend:tf.getBackend()});
}
self.onmessage=async ({data})=>{
 let frame;
 try{
   if(data.type==='start'){await init(data.backend);return}
   if(data.type==='models'){await setup(data.files);return}
   if(data.type!=='frame'||!model)return;
   const {width,height,buffer}=data;
   const input=new Uint8Array(buffer);
   const rgb=new Uint8Array(width*height*3);
   for(let i=0,k=0;i<input.length;i+=4){
     rgb[k++]=input[i];rgb[k++]=input[i+1];rgb[k++]=input[i+2];
   }
   frame=tf.tensor3d(rgb,[height,width,3],'int32');
   const [hand]=await model.estimateHands(frame,{flipHorizontal:false,staticImageMode:false});
   if(!hand||hand.score<.55){self.postMessage({type:'absent'});return}
   const points=hand.keypoints.map(p=>({x:1-p.x/width,y:p.y/height,z:(p.z||0)/width}));
   self.postMessage({type:'pose',points,world:hand.keypoints3D,score:hand.score});
 }catch(error){
   self.postMessage({type:'error',message:error.message});
 }finally{frame?.dispose()}
};
