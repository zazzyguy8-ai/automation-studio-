import * as THREE from './three.module.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

export const C = {
  sky:'#5BB8F5', grass:'#63C84F', road:'#4A4F57', card:'#E0A868', cardDark:'#C98B4E',
  tape:'#F2D06B', red:'#E03131', dark:'#22252B', white:'#F7F4ED', orange:'#FF7A1A',
  floor:'#EFE7DA', wall:'#F3D9D1', money:'#2FA84F',
};

export const mat = (c, o={}) => new THREE.MeshLambertMaterial({ color:new THREE.Color(c), ...o });
export const rbox = (w,h,d,r=0.08,s=3) => new RoundedBoxGeometry(w,h,d,s,r);

export function box(w,h,d,color,r=0.06){
  const m = new THREE.Mesh(rbox(w,h,d,r), mat(color));
  m.castShadow = true; m.receiveShadow = true; return m;
}
export function plainBox(w,h,d,color){
  const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat(color));
  m.castShadow = true; m.receiveShadow = true; return m;
}

/* canvas helper -------------------------------------------------- */
export function canvasTex(w,h,draw){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  draw(c.getContext('2d'), w, h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=4; return t;
}
export function fitText(g,text,maxW,start,font='Montserrat, sans-serif',weight='800'){
  let s=start;
  do { g.font=`${weight} ${s}px ${font}`; s-=2; } while (g.measureText(text).width>maxW && s>8);
  return s+2;
}
export function textPanel(w,h,opts={}){
  const o=Object.assign({bg:'#ffffff',fg:'#1b1e24',text:'',pad:0.12,radius:0.18,
                         border:null,borderW:0.05,px:64,align:'center'},opts);
  const PW=Math.round(w*220), PH=Math.round(h*220);
  const tex=canvasTex(PW,PH,(g)=>{
    g.clearRect(0,0,PW,PH);
    const r=o.radius*PH;
    g.fillStyle=o.bg; roundRect(g,0,0,PW,PH,r); g.fill();
    if(o.border){ g.lineWidth=o.borderW*PH; g.strokeStyle=o.border; roundRect(g,g.lineWidth/2,g.lineWidth/2,PW-g.lineWidth,PH-g.lineWidth,r); g.stroke(); }
    g.fillStyle=o.fg; g.textAlign='center'; g.textBaseline='middle';
    const lines=String(o.text).split('\n');
    const size=Math.min(...lines.map(l=>fitText(g,l,PW*(1-o.pad*2),PH*0.7)));
    g.font=`800 ${size}px Montserrat, sans-serif`;
    const lh=size*1.16, y0=PH/2-(lines.length-1)*lh/2;
    lines.forEach((l,i)=>g.fillText(l,PW/2,y0+i*lh));
  });
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
    new THREE.MeshBasicMaterial({map:tex,transparent:true}));
  return m;
}
export function roundRect(g,x,y,w,h,r){
  g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
}

/* props ---------------------------------------------------------- */
export function hoodie(color, accent='#ffffff', scale=1){
  const g=new THREE.Group();
  const body=box(1.5,1.4,0.34,color,0.14); body.position.y=0; g.add(body);
  [-1,1].forEach(s=>{ const a=box(0.46,1.1,0.32,color,0.14);
    a.position.set(s*0.95,0.06,0); a.rotation.z=s*0.14; g.add(a); });
  const hood=box(1.0,0.6,0.42,color,0.18); hood.position.set(0,0.78,-0.06); g.add(hood);
  const pocket=box(0.8,0.34,0.06,accent,0.06); pocket.position.set(0,-0.34,0.19); g.add(pocket);
  [-0.16,0.16].forEach(x=>{ const st=box(0.05,0.34,0.05,accent,0.03); st.position.set(x,0.38,0.19); g.add(st); });
  g.scale.setScalar(scale);
  return g;
}
export function hanger(){
  const g=new THREE.Group();
  const hook=box(0.05,0.34,0.05,'#B9BEC7',0.02); hook.position.y=0.2; g.add(hook);
  const bar=box(0.9,0.06,0.06,'#B9BEC7',0.03); bar.position.y=-0.02; g.add(bar);
  [-1,1].forEach(s=>{ const a=box(0.52,0.06,0.06,'#B9BEC7',0.03);
    a.position.set(s*0.24,0.1,0); a.rotation.z=s*0.5; g.add(a); });
  return g;
}
export function priceTag(text, color='#FFFFFF', fg='#22252B'){
  const g=new THREE.Group();
  const card=textPanel(1.05,0.66,{bg:color,fg,text,radius:0.16,border:'#C9CDD4',borderW:0.035});
  card.position.y=-0.42; g.add(card);
  const str=box(0.03,0.42,0.03,'#9AA1AC',0.015); str.position.y=-0.09; g.add(str);
  g.userData.card=card;
  return g;
}
export function phone(drawScreen){
  const g=new THREE.Group();
  const shell=box(1.5,3.0,0.16,'#1A1D22',0.14); g.add(shell);
  const tex=canvasTex(540,1080,drawScreen);
  const scr=new THREE.Mesh(new THREE.PlaneGeometry(1.34,2.78),
    new THREE.MeshBasicMaterial({map:tex}));
  scr.position.z=0.085; g.add(scr);
  g.userData.screen=scr;
  g.userData.setScreen=(fn)=>{ scr.material.map=canvasTex(540,1080,fn); scr.material.needsUpdate=true; };
  return g;
}
export function parcel(w=1,h=0.8,d=0.9,label=null){
  const g=new THREE.Group();
  const b=box(w,h,d,C.card,0.05); g.add(b);
  const t=plainBox(w*0.18,h*1.005,d*1.005,C.tape); g.add(t);
  const t2=plainBox(w*1.005,h*1.005,d*0.16,C.tape); t2.position.y=0; g.add(t2);
  if(label){ const p=textPanel(w*0.5,h*0.28,{bg:'#FFFFFF',fg:'#22252B',text:label,radius:0.2});
    p.position.set(w*0.1,h*0.12,d/2+0.006); g.add(p); }
  return g;
}
export function conveyor(len=14,w=2.2){
  const g=new THREE.Group();
  const belt=box(len,0.3,w,'#2B2F36',0.05); g.add(belt);
  const frame=box(len,0.34,w*0.72,'#3B4049',0.05); frame.position.y=-0.3; g.add(frame);
  const rollers=[];
  for(let i=-len/2+0.7;i<len/2;i+=1.3){
    const r=new THREE.Mesh(new THREE.CylinderGeometry(0.19,0.19,w*0.78,14), mat('#8E96A3'));
    r.rotation.x=Math.PI/2; r.position.set(i,-0.3,0); r.castShadow=true; g.add(r); rollers.push(r);
  }
  for(let i=-len/2;i<len/2;i+=0.9){
    const s=plainBox(0.1,0.02,w*0.96,'#1E2228'); s.position.set(i,0.16,0); g.add(s);
  }
  g.userData.rollers=rollers;
  return g;
}
export function signBoard(text, bg='#FF7A1A', fg='#FFFFFF', w=5.4, h=1.9){
  const g=new THREE.Group();
  const back=box(w,h,0.2,'#FFFFFF',0.22); g.add(back);
  const face=box(w-0.34,h-0.34,0.1,bg,0.18); face.position.z=0.08; g.add(face);
  const t=textPanel(w-0.7,h-0.6,{bg:'rgba(0,0,0,0)',fg,text,radius:0});
  t.position.z=0.145; g.add(t);
  return g;
}
export function cloud(x,y,z,s=1){
  const g=new THREE.Group();
  [[0,0,0,1],[0.8,-0.1,0,0.72],[-0.8,-0.12,0,0.66],[0.35,0.35,0,0.6]].forEach(([a,b,c,r])=>{
    const m=new THREE.Mesh(new THREE.SphereGeometry(0.7*r,12,10), mat('#FFFFFF'));
    m.position.set(a,b,c); g.add(m);
  });
  g.position.set(x,y,z); g.scale.setScalar(s); return g;
}
export function tree(x,z,s=1){
  const g=new THREE.Group();
  const tr=box(0.3,0.9,0.3,'#8A5A33',0.08); tr.position.y=0.45; g.add(tr);
  const l=new THREE.Mesh(new THREE.SphereGeometry(0.85,12,10), mat('#3FA84A'));
  l.position.y=1.45; l.castShadow=true; g.add(l);
  g.position.set(x,0,z); g.scale.setScalar(s); return g;
}
/* easing + camera ------------------------------------------------ */
export const ease = t => t<0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
export const lerp = (a,b,t)=>a+(b-a)*t;
export function camMove(cam, p0, l0, p1, l1, k){
  const e=ease(Math.max(0,Math.min(1,k)));
  cam.position.set(lerp(p0[0],p1[0],e),lerp(p0[1],p1[1],e),lerp(p0[2],p1[2],e));
  cam.lookAt(lerp(l0[0],l1[0],e),lerp(l0[1],l1[1],e),lerp(l0[2],l1[2],e));
}

/* orbit camera: look at `target` from `dist`, yaw/pitch in degrees */
export function aim(cam, target, dist, yawDeg, pitchDeg){
  const y = yawDeg*Math.PI/180, p = pitchDeg*Math.PI/180;
  cam.position.set(
    target[0] + dist*Math.cos(p)*Math.sin(y),
    target[1] + dist*Math.sin(p),
    target[2] + dist*Math.cos(p)*Math.cos(y)
  );
  cam.lookAt(target[0],target[1],target[2]);
}
export function aimLerp(cam, A, B, k){
  const e = ease(Math.max(0,Math.min(1,k)));
  const t = [lerp(A.t[0],B.t[0],e), lerp(A.t[1],B.t[1],e), lerp(A.t[2],B.t[2],e)];
  aim(cam, t, lerp(A.d,B.d,e), lerp(A.y,B.y,e), lerp(A.p,B.p,e));
}
export const CAM = (t,d,y,p)=>({t,d,y,p});
