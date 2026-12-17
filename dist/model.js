import * as T from './lib/three.module.min.js';
import {RoundedBoxGeometry} from './lib/RoundedBoxGeometry.js';

// Dimensions are in model space. The hinges are illustrative, not anatomical measurements.
const PI=Math.PI, V=T.Vector3;
function fabricMap() {
  const c=document.createElement('canvas'); c.width=c.height=256;
  const g=c.getContext('2d'); g.fillStyle='#444'; g.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=4) for(let x=0;x<256;x+=4){
    g.fillStyle=((x+y)%8===0)?'#fff':'#888';g.fillRect(x,y,3,3);
  }
  const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(6,6);return t;
}
function plateMark(){
  const c=document.createElement('canvas');c.width=512;c.height=180;
  const g=c.getContext('2d');g.fillStyle='#e6f5f8';g.font='bold 108px sans-serif';g.textAlign='center';g.fillText('A U R A',256,126);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
}
export function wearable() {
 const root=new T.Group(), segments=[], spread=[], meshList=[], targets=[],tips=[];
 const material=(color,metalness,roughness,more={})=>new T.MeshStandardMaterial({color,metalness,roughness,...more});
 const shell=material(0x30383e,.70,.27), light=material(0x56646c,.72,.34), dark=material(0x161d24,.48,.43);
 const strap=material(0x191e23,.08,.8,{bumpMap:fabricMap(),bumpScale:.03});
 const rubber=material(0x11191f,.12,.59), screw=material(0x9aabb2,.88,.26), board=material(0x075457,.48,.46);
 const diode=new T.MeshBasicMaterial({color:0x59fff9}), tube=new T.MeshBasicMaterial({color:0x16cad8}), black=material(0x04080a,.24,.28);
 const ghost=new T.MeshBasicMaterial({color:0x48b9be,transparent:true,opacity:.19,wireframe:true,depthWrite:false});
 const structure=material(0x124b52,.43,.46,{emissive:0x042729});
 const add=(parent,obj,x=0,y=0,z=0)=>{parent.add(obj);obj.position.set(x,y,z);return obj};
 const group=(parent,...v)=>add(parent,new T.Group(),...v);
 const part=(parent,geo,m,...v)=>{
   const obj=add(parent,new T.Mesh(geo,m),...v); obj.userData.material=m;meshList.push(obj);return obj;
 };
 const box=(par,m,x,y,z,w,l,h,r=.05)=>part(par,new RoundedBoxGeometry(w,l,h,1,r),m,x,y,z);
 const cyl=(par,m,x,y,z,r,h,axis='z',r2=r)=>{
   const v=part(par,new T.CylinderGeometry(r,r2,h,20),m,x,y,z);
   if(axis==='z')v.rotation.x=PI/2;if(axis==='x')v.rotation.z=PI/2;return v;
 };
 const bulb=(par,m,x,y,z,a,b,c)=>{
   const v=part(par,new T.SphereGeometry(1,16,12),m,x,y,z);v.scale.set(a,b,c);return v;
 };
 const wire=(par,m,pts,r)=>{
   const line=new T.CatmullRomCurve3(pts.map(p=>new V(...p)));
   return part(par,new T.TubeGeometry(line,Math.max(8,pts.length*3),r,6,false),m);
 };
 const lift=(par,x,y,z,amount)=>{
    const p=group(par,x,y,z);spread.push({p,z,amount});return p;
 };
 function hull(par,m,rings,exponent=.81) {
    const geo=new T.BufferGeometry(),positions=[],tex=[],idx=[],n=28;
    const pow=v=>Math.sign(v)*Math.pow(Math.abs(v),exponent);
    rings.forEach(([y,rx,rz,x=0,z=0],i)=>{
      for(let j=0;j<=n;j++){
        const a=PI*2*j/n,k=i*(n+1)+j;
        positions.push(x+rx*pow(Math.cos(a)),y,z+rz*pow(Math.sin(a)));tex.push(j/n,i/(rings.length-1));
        if(i>0&&j>0)idx.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
      }
    });
    const last=(rings.length-1)*(n+1);
    for(let i=1;i<n-1;i++)idx.push(0,i,i+1,last,last+i+1,last+i);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    geo.setIndex(idx);geo.computeVertexNormals();return part(par,geo,m);
 }
 function fastener(par,x,y,z,r=.04){
    cyl(par,screw,x,y,z,r,.025);const slot=box(par,black,x,y,z+.014,r*1.4,r*.29,.008,.003);slot.rotation.z=.5;
 }
 // Cuff, full-finger textile base and two retention bands
 hull(root,strap,[[-4.2,1.03,.81],[-4.14,1.12,.91],[-3.9,1.14,.9],[-2.5,1,.78],[-1.3,.84,.68],[-.6,.79,.57],[-.1,.78,.52],[.34,.93,.48],[1.05,1.11,.48],[1.74,1.14,.41],[2.02,1.08,.33],[2.23,.83,.24,-.16],[2.3,.47,.19,-.21]]);
 for(const [y,r,d,w] of [[-3.72,1.14,.91,.52],[-1.12,.84,.66,.44],[-.22,.81,.54,.32]]){
   hull(root,rubber,[[y-w/2,r+.04,d+.05],[y-w/2+.04,r+.1,d+.11],[y+w/2-.04,r+.06,d+.08],[y+w/2,r+.03,d+.045]],.78);
   for(const s of [-1,1]){
     const a=y+s*(w/2-.057);hull(root,light,[[a,r+.095-s*.021,d+.106-s*.013],[a+.027,r+.095-s*.021,d+.105-s*.013]],.78);
     box(root,shell,s*(r+.06),y,0,.14,w+.11,.57);
     box(root,strap,s*(r+.125),y,0,.07,w-.08,.41);
   }
 }
 hull(root,shell,[[-4.26,1.06,.85],[-4.21,1.13,.91],[-4.1,1.135,.92]],.8);
 cyl(root,black,0,-4.27,0,1,.025,'y').scale.z=.8;
 // Electronics stack
 const base=group(root,0,-2.44,.79);base.rotation.x=-.09;
 box(base,rubber,0,0,0,1.72,2.94,.32,.15);
 box(base,light,0,0,.13,1.58,2.78,.15,.07);
 const pcb=lift(base,0,0,.245,.53);
 box(pcb,board,0,0,0,1.44,2.54,.09);
 for(let j=0;j<10;j++){
   for(const s of [-1,1])box(pcb,screw,s*.613,-.96+j*.21,.075,.09,.12,.08,.015);
   const x=(j%2)*.51-.25,y=-.9+Math.floor(j/2)*.458;
   box(pcb,dark,x,y,.083,.42,.34,.09,.018);
   box(pcb,j===5?screw:shell,x,y,.14,.3,.22,.021,.008);
 }
 const cpu=lift(base,0,0,.44,1.49);
 box(cpu,dark,0,0,0,1.68,2.82,.32,.14);
 box(cpu,light,0,0,.124,1.61,2.76,.23,.11);
 box(cpu,shell,0,0,.185,1.54,2.69,.22,.1);
 box(cpu,black,0,-.08,.283,1.31,1.96,.05,.04);
 box(cpu,dark,0,-.08,.301,1.23,1.88,.05,.04);
 const nameplate=part(cpu,new T.PlaneGeometry(1.04,.36),plateMark(),0,.07,.335);
 for(const s of [-1,1]){
   for(const t of [-1,1])fastener(cpu,.64*s,1.2*t,.3,.052);
   for(let k=0;k<7;k++)box(cpu,black,s*.839,-.8+.18*k,0,.026,.084,.19,.012);
 }
 for(let j=0;j<4;j++)box(cpu,j<2?diode:light,-.24+.16*j,-.68,.335,.105,.049,.021,.008);
 box(cpu,tube,0,1.05,.304,.65,.038,.02,.01);
 targets.push(group(cpu,.32,.35,.35));
 // Small camera housing and lenses
 const camera=lift(root,0,-.57,.73,.96);
 box(camera,dark,0,0,0,.86,.53,.37,.09);
 box(camera,shell,0,0,.18,.76,.45,.14,.06);
 cyl(camera,black,-.055,0,.27,.2,.12);cyl(camera,light,-.055,0,.34,.168,.044);
 cyl(camera,black,-.055,0,.37,.129,.04);cyl(camera,structure,-.055,0,.395,.1,.025);
 bulb(camera,diode,-.09,.024,.41,.018,.018,.012);cyl(camera,diode,.24,0,.26,.03,.03);
 targets.push(group(camera,0,0,.39));
 const palm=lift(root,0,1.12,.42,.87);
 box(palm,dark,0,0,0,1.86,1.72,.18,.09);
 box(palm,light,0,0,.09,1.76,1.6,.14,.065);
 box(palm,shell,0,0,.14,1.70,1.54,.17,.07);
 for(const s of [-1,1])for(const d of [-1,1])fastener(palm,s*.72,d*.64,.23);
 const imu=lift(palm,0,-.07,.25,.39);
 box(imu,dark,0,0,0,.74,.67,.16,.07);
 box(imu,light,0,0,.082,.63,.57,.06,.029);
 for(let i=-1;i<2;i++)box(imu,diode,i*.105,0,.12,.048,.29-Math.abs(i)*.095,.02);
 for(let i=-1;i<2;i+=2){
   wire(root,black,[[.78*i,-3.42,1.07],[1*i,-2,.81],[.79*i,-.59,.54],[.75*i,.24,.56],[.61*i,1.14,.68]],.058);
   wire(root,tube,[[.78*i,-3.42,1.13],[1.01*i,-2,.861],[.79*i,-.59,.6],[.76*i,.24,.62],[.62*i,1.14,.73]],.016);
 }
 // Four fingers and opposable thumb, each with three independent transforms
 const digits=[[-.798,1.99,2.36,.255,.12],[-.244,2.085,2.55,.264,.016],[.321,2.0,2.36,.247,-.071],[.823,1.825,1.895,.215,-.175],[-.755,.395,2.29,.305,.92]];
 digits.forEach(([x,y,len,r,fan],i)=>{
   const isThumb=i===4;const bone=group(root,x,y,isThumb?-.09:0);
   bone.rotation.z=fan;
   const rotation=group(bone);
   segments.push({bone,rotation,fan,joints:[],isThumb});
   const d=segments[i];let parent=rotation,dy=0;
   if(isThumb)bulb(bone,strap,0,.11,-.02,.41,.57,.36);
   const extents=isThumb?[.42,.31,.27]:[.441,.313,.246];
   extents.forEach((fraction,k)=>{
     const joint=group(parent,0,dy,0);d.joints.push(joint);const l=fraction*len,rad=r*(1-.065*k);
     bulb(joint,rubber,0,0,0,rad*1.036,rad,rad*1.02);
     hull(joint,strap,[[0,rad*.95,rad],[l*.37,rad,rad*.96],[l*.82,rad*.938,rad*.88],[l,rad*(k===2?.63:.87),rad*(k===2?.67:.9)]]);
     if(k===2)bulb(joint,rubber,0,l-.025,0,rad*.875,rad*.79,rad*.86);
     cyl(joint,dark,0,0,.041,rad*.82,rad*2.15,'x');
     for(const side of [-1,1]){
        cyl(joint,light,side*rad*1.07,0,.041,rad*.57,.048,'x');
        cyl(joint,screw,side*rad*1.17,0,.041,rad*.313,.025,'x');
        cyl(joint,dark,side*rad*1.225,0,.041,rad*.175,.016,'x');
     }
     const guard=lift(joint,0,l*.48,rad*.89,.5+.085*k);
     box(guard,k===0?light:shell,0,0,0,rad*1.916,l*.84,rad*.78,.088);
     box(guard,dark,0,0,rad*.32,rad*1.45,l*.73,rad*.41,.053);
     box(guard,tube,0,0,rad*.54,.043,l*.58,.021,.01);
     if(k===2)tips.push(group(guard,0,l*.34,rad*.54));
     if(k===2)box(guard,diode,0,l*.34,rad*.44,rad*.98,.052,.04,.02);
     if(k===0&&!isThumb){
       const h=x*.81;
       wire(palm,black,[[h*.74,-.68,.21],[h,-.092,.247],[x,.59,.232],[x,y-1.13,.08]],.057);
       wire(palm,tube,[[h*.74,-.68,.265],[h,-.092,.3],[x,.59,.286],[x,y-1.13,.14]],.022);
     }
     if(i===1&&k===1)targets.push(group(guard,0,0,.21));
     parent=joint;dy=l;
   });
 });
 targets.push(group(imu,0,0,.13));
 // Side button for the independent controller
 const button=lift(base,.83,.86,.215,.35);
 cyl(button,dark,0,0,0,.213,.19,'x');cyl(button,light,.097,0,0,.165,.06,'x');
 cyl(button,diode,.134,0,0,.126,.031,'x');
 targets.push(group(button,.18,0,.06));
 const patterns={
   grasp:[[1,1,1,1,.8],[1.24,1.64,.99]],
   press:[[1,.12,.13,.16,.24],[.78,.34,.19]],
   release:[[1,1,1,1,.8],[1.24,1.64,.99]],
   point:[[.02,1,1,1,.59],[1.27,1.52,.92]]
 };
 let schematic=false;
 function update(amount,pose,explosion,wireframe,time,drive){
   const [weights,bends]=patterns[pose]||patterns.grasp;
   if(pose==='release')amount=1-amount;
   nameplate.scale.x=drive?.side||1;
   segments.forEach(({bone,rotation,fan,joints,isThumb},i)=>{
     const digit=(i+1)%5;
     const f=drive?drive.curl[digit]:amount*weights[i],arc=isThumb?[.23,.94,.83]:bends;
     bone.rotation.z=fan*(1-.79*f)*(drive&&!isThumb?(.42+.79*drive.spread):1);
     rotation.rotation.y=isThumb?-.68-.72*f:0;
     joints.forEach((joint,k)=>{
       const rest=(isThumb?.055:[.07,.14,.105][k])+.024*Math.sin(time*.88+.5*i);
       joint.rotation.x=-rest-(drive?drive.joints[digit][k]:f)*(arc[k]-rest);
     });
   });
   spread.forEach(({p,z,amount})=>p.position.z=z+amount*explosion);
   if(schematic!==wireframe){
     schematic=wireframe;
     for(const obj of meshList){
       const m=obj.userData.material;
       obj.material=schematic && (m===strap||m===rubber||m===dark||m===shell)?ghost:schematic && m===light?structure:m;
     }
   }
 }
 const finishes={
   graphite:[0x30383e,0x56646c,0x161d24,0x59fff9,0x16cad8],
   pearl:[0xd4dade,0x9ea9b3,0x49516b,0xe0cbff,0xbba5ff],
   copper:[0xa35834,0xf3a15f,0x372823,0xffec9c,0xff9238]
 };
 function finish(name){
   [shell,light,dark,diode,tube].forEach((m,i)=>{m.color.setHex(finishes[name][i]);m.needsUpdate=true});
 }
 return {root,update,targets,meshList,tips,finish};
}
