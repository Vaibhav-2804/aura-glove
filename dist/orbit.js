import {Vector3} from './lib/three.module.min.js';

// Project the orbital guides, fingertip lights and their recent 3D paths with
// the same perspective camera as the glove, including in the software renderer.
export function orbitLayers(surface,canvas,tips){
 const make=()=>{const element=document.createElement('canvas');element.className='orbits';element.setAttribute('aria-hidden','true');return element};
 const rear=make(),front=make();canvas.before(rear);canvas.after(front);
 const bg=rear.getContext('2d'),fg=front.getContext('2d');
 const trails=tips.map(()=>[]),tmp=new Vector3();
 let tint='#54f5ee',last=0,doTrails=true;
 const tau=2*Math.PI;
 function clear(){
   for(const c of [rear,front])c.getContext('2d').clearRect(0,0,c.width,c.height);
   trails.forEach(p=>p.length=0);
 }
 function paint(camera,time,mode,amount){
   const w=canvas.width,h=canvas.height;
   if(!w||!h)return;
   if(w!==rear.width||h!==rear.height){
    for(const c of [rear,front]){c.width=w;c.height=h}
    clear();
   }
   const studio=mode==='studio',unit=Math.min(w,h)/780;
   const u=unit*.86;
   for(const c of [bg,fg])c.clearRect(0,0,w,h);
   bg.strokeStyle=bg.fillStyle=tint;
   const project=(x,y,z)=>{
     tmp.set(x,y,z).project(camera);
     return [(1+tmp.x)*w/2,(1-tmp.y)*h/2];
   };
   const t=time*.00022;
   function ring(r,angle,slant,start,span,alpha,line=1){
     const point=a=>{
       const y=Math.sin(a)*r*Math.cos(slant),x=Math.cos(a)*r;
       return project(x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),r*Math.sin(a)*Math.sin(slant)-.4);
     };
     bg.beginPath();
     for(let a=start;a<=start+span+.00001;a+=.029)bg.lineTo(...point(a));
     bg.lineWidth=Math.max(.7,unit*line);bg.globalAlpha=alpha;bg.stroke();
     if(span<5){const [x,y]=point(start+span);bg.beginPath();bg.arc(x,y,3*u,0,tau);bg.fill()}
   }
   const intensity=studio?1:.5;
   const shift=t*.27;
   ring(4.36,.19+.08*Math.sin(shift),.35,0,tau+.032,.17*intensity);
   ring(4.36,.19+.08*Math.sin(shift),.35,shift,.75,.77*intensity,1.52);
   ring(4.36,.19+.08*Math.sin(shift),.35,shift+Math.PI,.34,.52*intensity,1.5);
   if(studio){
    const bearing=.73+.27*Math.cos(shift);
    ring(4.71,bearing,1.04,0,tau+.03,.14);
    ring(4.71,bearing,1.04,-t,1.26,.42,1.5);
    ring(4.64,bearing,1.04,-t,.66,.21);
    ring(4.55,-.8+.18*Math.sin(shift),.93,0,tau+.03,.13);
    for(let n=0;n<96;n++){
      const a=n*tau/96+shift*.23;
      const [x,y]=project(4.08*Math.cos(a),4.08*Math.sin(a),-.7);
      bg.globalAlpha=n%8===0?.48:.22;bg.beginPath();bg.moveTo(x,y);
      const len=n%8===0?.022:.009;bg.lineTo(x+(x-w/2)*len,y+(y-h/2)*len);bg.stroke();
    }
   }
   for(let n=0;n<(studio?117:63);n++){
     const a=n*2.39996+t*(.14+(n%11)*.013),r=2.2+(n%23)*.19;
     const [x,y]=project(Math.cos(a)*r,Math.sin(a)*r,Math.sin(n)*3);
     bg.globalAlpha=intensity*(.23+.18*Math.cos(a+t*2));bg.beginPath();bg.arc(x,y,(.8+n%4*.41)*u,0,tau);bg.fill();
   }
   bg.globalAlpha=1;
   if(!studio||!doTrails)return;
   const now=performance.now();
   if(now-last>1300)trails.forEach(x=>x.length=0);last=now;
   fg.fillStyle=fg.strokeStyle=tint;fg.lineCap='round';
   tips.forEach((node,i)=>{
     const trail=trails[i],v=node.getWorldPosition(new Vector3());
     trail.push({v,now});
     while(trail.length>1&&(trail.length>32||now-trail[0].now>680))trail.shift();
     let prev;
     for(const item of trail){
       const [x,y]=project(item.v.x,item.v.y,item.v.z),strength=Math.max(0,1-(now-item.now)/680);
       if(prev){fg.beginPath();fg.moveTo(prev[0],prev[1]);fg.lineTo(x,y);fg.globalAlpha=.67*strength;fg.lineWidth=u*(.4+3*strength);fg.stroke()}
       prev=[x,y];
     }
     const [x,y]=prev;
     const rad=Math.max(5,(15+amount*9)*u);
     const g=fg.createRadialGradient(x,y,0,x,y,rad);
     g.addColorStop(0,tint+'c0');g.addColorStop(.28,tint+'4a');g.addColorStop(1,tint+'00');
     fg.globalAlpha=1;fg.fillStyle=g;fg.fillRect(x-rad,y-rad,2*rad,2*rad);
     fg.fillStyle='#efffff';fg.beginPath();fg.arc(x,y,2.4*u,0,tau);fg.fill();
   });
 }
 return {paint,clear,tint(c){tint=c},traces(on){doTrails=on;clear()}};
}
