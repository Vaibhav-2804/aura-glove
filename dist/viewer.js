import * as T from './lib/three.module.min.js';
import {wearable} from './model.js';
const clamp=T.MathUtils.clamp;
import {orbitLayers} from './orbit.js';
import {projection} from './software.js';
export function createViewer(el){
 const surface=el.querySelector('.surface'),canvas=document.createElement('canvas');
 canvas.setAttribute('aria-hidden','true');surface.prepend(canvas);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.1,100);
 const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
 const renderer=context ? new T.WebGLRenderer({canvas,context,antialias:true,alpha:true}) : null;
 if(renderer){
   renderer.toneMapping=T.ACESFilmicToneMapping;
   renderer.toneMappingExposure=1.22;
   renderer.setClearColor(0x000000,0);
 }
 const model=wearable(),pivot=new T.Group(),rotation=new T.Group();
 const orbits=orbitLayers(surface,canvas,model.tips);
 let drive=null,turning=false,orbitalOffset=0,lastOrbit=0;
 function stopTurn(){
   if(turning){yaw+=orbitalOffset;current.yaw+=orbitalOffset;orbitalOffset=0}
   turning=false;
   el.querySelector('#autoSpin').setAttribute('aria-pressed','false');
 }
 scene.add(pivot);pivot.add(rotation);rotation.add(model.root);
 camera.position.set(0,0,18);
 scene.add(new T.HemisphereLight(0xdbf1ff,0x466184,1.25));
 function light(c,intensity,x,y,z) {
   const obj=new T.DirectionalLight(c,intensity);obj.position.set(x,y,z);scene.add(obj);return obj;
 }
 light(0xe9f7ff,3.7,4,7,3);
 light(0x1ffbff,4.7,5,1,-4);
 light(0xcfeaff,2.2,-5,2,2);
 light(0x02dbed,3.7,-4,-4,-4);
 light(0x68a2b7,1.2,0,-5,5);
 light(0xffffff,1.35,-1,5,8);
 let w=0,h=0,zoom=.91,tilt=.14,yaw=-.34,roll=.69,pan=-.18,drag=false,spin=0;
 let current={tilt,yaw,roll,pan,zoom,spread:0};
 let mode='tech',feature=-1,showWire=false,explode=false,pose='grasp',motion=.14;
 let pointerTime=0,auto=true,playing=true,visible=true,enabled=true,dirty=true,alive=true;
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
 const btns=[...surface.querySelectorAll('.tag')];
 const fallback=!renderer && projection(canvas,model.meshList);
 let last=0,frames=0;
 function resize(){
   w=surface.clientWidth;h=surface.clientHeight;
   if(!w||!h)return;
   const dpr=Math.min(2,Math.max(renderer?1:1.45,window.devicePixelRatio),Math.sqrt((renderer?1700000:760000)/(w*h)));
   if(renderer){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false)}
   else {canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr))}
   camera.aspect=w/h;dirty=true;
 }
 new ResizeObserver(resize).observe(surface);resize();
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;dirty=true;}).observe(el);
 const foc=[
   [-.28,-.34,.41,1.91,1.43],
   [-.29,.49,.49,.41,1.44],
   [-.34,-.56,.64,-1.86,1.36],
   [-.21,.51,.42,-.85,1.39],
   [.01,-.87,.47,1.31,1.52]
 ];
 function setCamera(id=-1){
   stopTurn();feature=id;
   const home=mode==='studio'?[.06,.28,.09,-.25,.91]:mode==='lab'?[.15,.93,.47,-.16,.86]:[.14,-.34,.69,-.18,.91];
   [tilt,yaw,roll,pan,zoom]=id===-1?home:foc[id];
   if(explode){yaw=-1;roll=.46;zoom*=.98}
   spin=0;auto=true;dirty=true;
   btns.forEach((b,i)=>{b.classList.toggle('selected',feature===i)});
 }
 function render(now){
    if(!alive)return;
    requestAnimationFrame(render);
    if(!visible||!enabled||document.hidden||!w||!h)return;
    const running=playing&&!reduce.matches;
    const elapsed=now-last;
    if(!dirty&&(!running||mode!=='tech')&&!drag&&!turning&&Math.abs(spin)<.005){
      if(mode==='studio'&&running&&now-lastOrbit>31){orbits.paint(camera,now,mode,drive?.curl[1]||0);lastOrbit=now}
      return;
    }
    if(elapsed<(dirty||drag?14:(renderer?31:41)))return;
    const t=running&&mode==='tech'?now/1000:0;
    const dt=Math.min(.075,elapsed/1000);
    last=now;
    if(turning)orbitalOffset+=.55*dt;
    if(!drag){yaw+=spin*dt;spin*=Math.exp(-6*dt)}
    const ease=reduce.matches||drag?1:1-Math.exp(-7*dt);
    const desired={tilt,yaw,roll,pan,zoom,spread:Number(explode)};
    dirty=false;
    for(const k in desired){
       let gap=desired[k]-current[k];
       if(Math.abs(gap)>.001){current[k]+=gap*ease;dirty=true}else current[k]=desired[k];
    }
    const drift=running&&auto&&!drag&&mode==='tech';
    const hand=mode==='studio'?drive:null;
    rotation.rotation.set(current.tilt+(hand?.tilt||0)*.64+(drift?.05*Math.sin(.54*t):0),current.yaw+orbitalOffset+(hand?.yaw||0)*.93+(drift?.16*Math.sin(.52*t):0),0,'YXZ');
    model.root.scale.x=hand?.side||1;
    pivot.rotation.z=current.roll+(hand?.roll||0);
    pivot.position.set(hand?.x||0,hand?.y||0,0);
    model.root.position.set(0,current.pan,-.33*current.spread);
    camera.zoom=current.zoom*Math.min(1.03,camera.aspect*1.17);
    camera.updateProjectionMatrix();
    const flex=mode==='tech'?(running?.13+.095*Math.sin(t*1.15):.11):motion;
    model.update(flex,pose,current.spread,showWire,t,hand);
    if(renderer)renderer.render(scene,camera);
    else{scene.updateMatrixWorld();camera.updateMatrixWorld();fallback(camera,showWire)}
    if(mode==='tech'||mode==='studio')orbits.paint(camera,reduce.matches?0:now,mode,hand?.curl[1]||0);
    if(mode==='tech'){
       model.targets.forEach((obj,i)=>{
         const p=obj.getWorldPosition(new T.Vector3()).project(camera);
         const b=btns[i];
         b.style.transform='translate(-50%, -50%) translate('+((p.x+1)*w/2)+'px,'+((1-p.y)*h/2)+'px)';
         b.hidden=(i===4&&w<520&&feature!==4)||Math.abs(p.x)>.93||Math.abs(p.y)>.92||drag||(feature!==-1&&i!==feature);
       });
    }
    if(!frames++)el.classList.add('ready');
 }
 requestAnimationFrame(render);
 let pointers=new Map(),prevLength=0,px=0,py=0;
 function pinchDistance(){let pts=[...pointers.values()];return Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);}
 surface.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')||e.button>0)return;stopTurn();
    surface.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    px=e.clientX;py=e.clientY;
    drag=true;auto=false;spin=0;pointerTime=e.timeStamp;surface.classList.add('turning');dirty=true;
    if(pointers.size===2)prevLength=pinchDistance();
 });
 surface.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){
      const len=pinchDistance();changeZoom(len/Math.max(1,prevLength));prevLength=len;return;
    }
    const dx=(e.clientX-px)*.009,dy=(e.clientY-py)*.009;
    yaw+=dx;tilt=clamp(tilt+dy,-1.48,1.48);spin=clamp(dx*700/Math.max(e.timeStamp-pointerTime,8),-3,3);
    px=e.clientX;py=e.clientY;pointerTime=e.timeStamp;dirty=true;
 });
 function end(e){
    pointers.delete(e.pointerId);
    if(pointers.size){const p=[...pointers.values()][0];px=p.x;py=p.y;return}
    if(e.timeStamp-pointerTime>60||reduce.matches)spin=0;
    drag=false;surface.classList.remove('turning');dirty=true;
 }
 surface.addEventListener('pointerup',end);surface.addEventListener('pointercancel',end);
 function changeZoom(f){zoom=clamp(zoom*f,.64,2.25);dirty=true}
 surface.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();changeZoom(Math.exp(-.01*e.deltaY))}},{passive:false});
 surface.addEventListener('keydown',e=>{
   switch(e.key){
     case 'ArrowLeft':yaw-=.24;break;
     case 'ArrowRight':yaw+=.24;break;
     case 'ArrowDown':tilt=clamp(tilt+.21,-1.48,1.48);break;
     case 'ArrowUp':tilt=clamp(tilt-.21,-1.48,1.48);break;
     case '+':case '=':changeZoom(1.14);break;
     case '-':changeZoom(.88);break;
     case 'Home':setCamera();break;
     default:return;
   }
   dirty=true;auto=false;e.preventDefault();
 });
 return {
   camera:setCamera,zoom:changeZoom,
   finish(name,tint){model.finish(name);orbits.tint(tint);dirty=true},
   trace(value){orbits.traces(value);dirty=true},
   setHand(value){drive=value;dirty=true},
   spin(){if(turning)stopTurn();else{auto=false;turning=true;spin=0;dirty=true}return turning},
   setMode(value){orbits.clear();drive=null;mode=value;el.dataset.mode=mode;pose='grasp';setCamera();},
   reset(){showWire=explode=false;setCamera()},
   pause(value){playing=!value;dirty=true},
   setPose(p,f){pose=p;motion=f;dirty=true},
   spread(v){explode=v;setCamera(feature)},
   wire(v){showWire=v;dirty=true},
   demo(t){
     if(drag)return;
     motion=t<7?0:t<11?.5-.5*Math.cos(Math.PI*(t-7)/4):t<14?1:.5+.5*Math.cos(Math.PI*Math.min(1,(t-14)/3));
     yaw=-.85+.69*Math.sin(.41*t);tilt=-.16+.37*Math.cos(.47*t);roll=.62-.45*Math.sin(.33*t);
     pan=t<4?-1.15:t<7?1.7:t<14?-1.21:-.1;
     zoom=t<4?1.4:t<7?1.54:t<14?1.31:1.02;
     explode=t>=4&&t<6.5;showWire=t>=1.6&&t<3.1;dirty=true;
   }
 };
}

