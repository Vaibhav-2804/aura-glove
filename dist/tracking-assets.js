// The model files are public, same-origin assets. No camera frames go through fetch.
// Start these independent requests together, while the user opens Hand Studio.
export const sizes={
 'detector/model.json':125312,
 'detector/group1-shard1of1.bin':2264316,
 'landmark/model.json':80978,
 'landmark/group1-shard1of2.bin':4194304,
 'landmark/group1-shard2of2.bin':1237064
};
const total=Object.values(sizes).reduce((a,b)=>a+b,0);
const cached=new Map();
async function readAsset(path,expected,notify,retry){
 const abort=new AbortController();
 let timer;
 function resetTimeout(){
   clearTimeout(timer);
   timer=setTimeout(()=>abort.abort(),14000);
 }
 resetTimeout();
 try{
   const response=await fetch(new URL('./vision/'+path,import.meta.url),{
     signal:abort.signal,cache:retry?'reload':'default',credentials:'same-origin'
   });
   if(!response.ok||/text\/html/i.test(response.headers.get('content-type')||''))throw Error('Missing tracker asset');
   resetTimeout();
   let bytes,offset=0;
   if(response.body?.getReader){
     bytes=new Uint8Array(expected);
     const reader=response.body.getReader();
     while(true){
       const {value,done}=await reader.read();
       if(done)break;
       bytes.set(value,offset);
       offset+=value.length;notify(offset);
       resetTimeout();
     }
   }else{
     bytes=new Uint8Array(await response.arrayBuffer());
     offset=bytes.byteLength;
   }
   if(offset!==expected)throw Error('Incomplete tracker asset');
   if(path.endsWith('.json'))JSON.parse(new TextDecoder().decode(bytes));
   notify(expected);
   return bytes.buffer;
 }finally{clearTimeout(timer)}
}
export async function prepareAssets(report){
 const loaded={};
 let last=-1;
 function update(path,n){
   loaded[path]=n;
   const percent=Math.floor(Object.values(loaded).reduce((a,b)=>a+b,0)*100/total);
   if(percent!==last){last=percent;report(percent)}
 }
 const files=await Promise.all(Object.entries(sizes).map(async([path,size])=>{
   if(!cached.has(path)){
     const notify=n=>update(path,n);
     const download=readAsset(path,size,notify,false)
       .catch(()=>readAsset(path,size,notify,true))
       .catch(error=>{cached.delete(path);throw error});
     cached.set(path,download);
   }
   const buffer=await cached.get(path);
   update(path,buffer.byteLength);
   return [path,buffer];
 }));
 return Object.fromEntries(files);
}
