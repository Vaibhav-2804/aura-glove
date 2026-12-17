// Software triangle rasterizer for browsers and presentation devices without GPU acceleration.
// All components use the rig's actual triangles and transforms, including the depth of the cables.
import {Matrix3,Matrix4} from './lib/three.module.min.js';
const size=128,mask=size-1;
function lighting(m){
 const palette=new Float32Array(size*size*3);
 const base=m.color.clone().convertLinearToSRGB().multiplyScalar(255);
 const metal=m.metalness||0;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   let x=2*i/mask-1,y=2*j/mask-1,z=Math.sqrt(Math.max(0,1-x*x-y*y));
   const key=Math.max(0,.44*x+.83*y+.35*z),bounce=Math.max(0,-.83*x+.34*y+.18*z);
   const reflection=Math.pow(Math.max(0,.25*x+.49*y+.835*z),36)*122;
   const strip=Math.pow(Math.max(0,-.603*x+.323*y+.727*z),20)*103;
   const gloss=(reflection+strip)*(.21+metal);
   const rim=Math.pow(1-z,2.6)*(.38+.41*x+.23*y+.57)*135;
   const fill=.42+key*.77+bounce*.37;
   let k=3*(i+j*size);
   palette[k]=base.r*fill+gloss+.11*rim;
   palette[k+1]=base.g*fill+1.04*gloss+rim;
   palette[k+2]=base.b*fill+1.08*gloss+1.03*rim;
   if(m.isMeshBasicMaterial){
     palette[k]=base.r;palette[k+1]=base.g;palette[k+2]=base.b;
   }
 }
 return palette;
}
export function projection(canvas,meshes){
 const ctx=canvas.getContext('2d'),vp=new Matrix4(),matrix=new Matrix4(),normal=new Matrix3();
 const colors=new Map();
 let width=0,height=0,image,pixels,depth;
 const shapes=meshes.map(obj=>{
   const geo=obj.geometry, p=geo.attributes.position,n=geo.attributes.normal;
   const index=geo.index?.array||Uint16Array.from({length:p.count},(_,i)=>i);
   const img=obj.material.map?.image,tex=img?img.getContext('2d').getImageData(0,0,img.width,img.height):null;
   return {obj,P:p.array,N:n.array,uv:geo.attributes.uv?.array,tex,index,v:new Float32Array(p.count*6)};
 });
 function draw(shape){
   const {obj,P,N,uv,tex,index,v}=shape,m=obj.material,wire=m.wireframe;
   if(colors.get(m)?.version!==m.version)colors.set(m,{version:m.version,palette:lighting(m)});
   const palette=colors.get(m).palette;
   const flip=obj.matrixWorld.determinant()<0;
   const a=matrix.multiplyMatrices(vp,obj.matrixWorld).elements,b=normal.getNormalMatrix(obj.matrixWorld).elements;
   for(let i=0,k=0;i<P.length;i+=3,k+=6){
     const x=P[i],y=P[i+1],z=P[i+2],inv=1/(a[3]*x+a[7]*y+a[11]*z+a[15]);
     v[k]=(1+(a[0]*x+a[4]*y+a[8]*z+a[12])*inv)*.5*width;
     v[k+1]=(1-(a[1]*x+a[5]*y+a[9]*z+a[13])*inv)*.5*height;
     v[k+2]=inv;
     const nx=N[i],ny=N[i+1],nz=N[i+2];
     const u=b[0]*nx+b[3]*ny+b[6]*nz,d=b[1]*nx+b[4]*ny+b[7]*nz,h=b[2]*nx+b[5]*ny+b[8]*nz;
     const mag=63.5/Math.sqrt(u*u+d*d+h*h+1e-10);
     const ci=3*(((64+u*mag)|0)+size*((64+d*mag)|0));
     v[k+3]=palette[ci];v[k+4]=palette[ci+1];v[k+5]=palette[ci+2];
   }
   for(let k=0;k<index.length;k+=3){
     const ia=index[k]*6,ib=index[k+(flip?2:1)]*6,ic=index[k+(flip?1:2)]*6;
     const x=v[ia],y=v[ia+1],bx=v[ib],by=v[ib+1],cx=v[ic],cy=v[ic+1];
     const dx=bx-x,dy=by-y,ex=cx-x,ey=cy-y;
     let area=dx*ey-dy*ex;
     if(area>-.001)continue;
     const x0=Math.max(0,Math.ceil(Math.min(x,bx,cx))),x1=Math.min(width-1,Math.floor(Math.max(x,bx,cx)));
     const y0=Math.max(0,Math.ceil(Math.min(y,by,cy))),y1=Math.min(height-1,Math.floor(Math.max(y,by,cy)));
     if(x1<x0||y1<y0)continue;
     const ux=ey/area,uy=-ex/area,vx=-dy/area,vy=dx/area;
     let originU=(x0-x)*ux+(y0-y)*uy,originV=(x0-x)*vx+(y0-y)*vy;
     const edge=.42/Math.sqrt(-area);
     for(let row=y0;row<=y1;row++,originU+=uy,originV+=vy){
       let u=originU,s=originV,o=row*width+x0;
       for(let col=x0;col<=x1;col++,o++,u+=ux,s+=vx){
         const t=1-u-s;if(t<0||s<0||u<0)continue;
         if(wire&&Math.min(t,u,s)>edge)continue;
         const z=t*v[ia+2]+u*v[ib+2]+s*v[ic+2];
         if(z<depth[o])continue;
         const j=o*4;
         if(tex){
           const fu=(t*uv[ia/3]+u*uv[ib/3]+s*uv[ic/3])*tex.width;
           const fv=(1-t*uv[ia/3+1]-u*uv[ib/3+1]-s*uv[ic/3+1])*tex.height;
           if(tex.data[4*(Math.floor(fv)*tex.width+Math.floor(fu))+3]<100)continue;
         }
         depth[o]=z;
         pixels[j]=t*v[ia+3]+u*v[ib+3]+s*v[ic+3];
         pixels[j+1]=t*v[ia+4]+u*v[ib+4]+s*v[ic+4];
         pixels[j+2]=t*v[ia+5]+u*v[ib+5]+s*v[ic+5];
         pixels[j+3]=wire?106:255;
       }
     }
   }
 }
 return camera=>{
   if(width!==canvas.width||height!==canvas.height){
     width=canvas.width;height=canvas.height;image=ctx.createImageData(width,height);
     pixels=image.data;depth=new Float32Array(width*height);
   }
   depth.fill(0);pixels.fill(0);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   for(const s of shapes)draw(s);
   // Subtle contact shadows under the plates, with a cool edge light.
   const reach=3*width+3;
   for(let i=reach;i<depth.length-reach;i++){
      const z=depth[i];if(!z||pixels[4*i+3]!==255)continue;
      const j=i*4;
      if(!depth[i+1]||!depth[i-width]){
        pixels[j+1]+=80;pixels[j+2]+=90;continue;
      }
      if(depth[i-reach]-z>.00039||depth[i+3]-z>.0004||depth[i-3*width]-z>.00039){
        pixels[j]*=.61;pixels[j+1]*=.64;pixels[j+2]*=.65;
      }
   }
   ctx.putImageData(image,0,0);
 };
}
