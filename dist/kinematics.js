// Pose values follow thumb, index, middle, ring, little finger order.
// These are illustrative visual controls, not calibrated measurements.
const clamp=(x,low=0,high=1)=>Math.min(high,Math.max(low,x));
const delta=(a,b)=>[a.x-b.x,a.y-b.y,a.z-b.z];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=v=>Math.sqrt(dot(v,v));
const distance=(a,b)=>norm(delta(a,b));
function turn(a,b,c){
 const u=delta(b,a),v=delta(c,b);
 return Math.acos(clamp(dot(u,v)/Math.max(1e-10,norm(u)*norm(v)),-1,1));
}
export function handPose({points:p,world:w},aspect=4/3){
 if(!p||!w||p.length!==21||w.length!==21||w.some(a=>!Number.isFinite(a.x+a.y+a.z))||p.some(a=>!Number.isFinite(a.x+a.y)))return null;
 const width=distance(w[5],w[17]);
 if(width<.008||distance(w[0],w[9])<.01)return null;
 const curl=[],joints=[];
 for(let f=0;f<5;f++){
   const j=f*4+1, base=w[j],mid=w[j+1],end=w[j+2],tip=w[j+3];
   if(f===0){
     const oppose=clamp((1.15-distance(tip,w[9])/width)/.83);
     const bend=clamp((turn(base,mid,end)+turn(mid,end,tip)-.25)/1.5);
     const flex=clamp(.7*oppose+.3*bend);
     curl.push(flex);joints.push([flex,flex,.55*bend+.45*flex]);continue;
   }
   const knuckle=clamp((turn(w[0],base,mid)-.21)/1.16);
   const middle=clamp((turn(base,mid,end)-.18)/1.42);
   const distal=clamp((turn(mid,end,tip)-.23)/1.05);
   const reach=distance(w[0],tip)/(distance(w[0],base)+distance(base,mid)+distance(mid,end)+distance(end,tip));
   const closed=clamp((.94-reach)/.48);
   const flex=clamp(.41*closed+.28*knuckle+.24*middle+.07*distal);
   curl.push(flex);
   joints.push([.73*knuckle+.27*flex,.75*middle+.25*flex,.48*distal+.34*middle+.18*flex]);
 }
 // The input landmarks have already been mirrored to match the selfie preview.
 const palmX=(p[0].x+p[5].x+p[9].x+p[17].x)/4;
 const palmY=(p[0].y+p[5].y+p[9].y+p[17].y)/4;
 const dx=(p[9].x-p[0].x)*aspect,dy=p[0].y-p[9].y;
 const side=((p[17].x-p[5].x)*aspect*dy+(p[17].y-p[5].y)*dx)<0?-1:1;
 const roll=clamp(-Math.atan2(dx,dy),-1.45,1.45);
 const yaw=clamp((w[17].z-w[5].z)/width*1.12,-1.16,1.16)*side;
 const tilt=clamp((w[9].z-w[0].z)/distance(w[0],w[9]),-.75,.75);
 const spread=clamp((distance(w[8],w[20])/width-.72)*.93,0,1.55);
 const pinch=distance(w[4],w[8])/width<.37;
 return {curl,joints,roll,yaw,tilt,side,spread,x:clamp((palmX-.5)*3,-.85,.85),y:clamp((.5-palmY)*2,-.55,.55),pinch};
}
export function blend(a,b,k){
 if(!a)return b;
 const mix=(x,y)=>x+(y-x)*k;
 const next={...b};
 for(const field of ['roll','yaw','tilt','x','y','spread'])next[field]=mix(a[field],b[field]);
 next.curl=b.curl.map((v,i)=>mix(a.curl[i],v));
 next.joints=b.joints.map((joint,i)=>joint.map((v,j)=>mix(a.joints[i][j],v)));
 return next;
}
export function manualPose(curl){
 return {curl:[...curl],joints:curl.map(flex=>[flex,flex,flex]),x:0,y:0,side:1,yaw:0,tilt:0,roll:0,spread:1};
}
export function gesture({curl:[thumb,index,middle,ring,little],pinch}){
 const flat=n=>n<.31,fold=n=>n>.57;
 if([index,middle,ring,little].every(fold))return flat(thumb)?'Thumb out':'Fist';
 if(pinch)return 'Pinch';
 if([index,middle,ring,little].every(flat))return 'Open hand';
 if(flat(index)&&[middle,ring,little].every(fold))return 'Point';
 if(flat(index)&&flat(middle)&&fold(ring)&&fold(little))return 'Peace';
 if(flat(little)&&flat(thumb)&&[index,middle,ring].every(fold))return 'Shaka';
 return 'Free motion';
}
