/* ===========================================================
   HUMAN × MACHINE — 15s vertical film
   own style: editorial paper + ink, duotone multiply, generative art
   =========================================================== */
const W=1080,H=1920,FPS=30,DUR=15,CX=W/2,CY=H/2;
const c=document.getElementById('cv'); c.width=W; c.height=H;
const ctx=c.getContext('2d',{alpha:false});

/* palette */
const PAPER='#F3F0E8', PAPER2='#FBF9F4', INK='#16140F',
      WARM='#E2491C', WARM_L='#F0A98C', COOL='#1E3BD8', COOL_L='#93A6EE',
      MIX='#6B2C8F', GREY='#ADA89A', GREY2='#8A8578';

/* math */
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const eo=(p,n=3)=>1-Math.pow(1-p,n);
const ei=(p,n=3)=>Math.pow(p,n);
const eio=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const eox=p=>p>=1?1:1-Math.pow(2,-11*p);
const eob=(p,s=1.8)=>1+(s+1)*Math.pow(p-1,3)+s*Math.pow(p-1,2);
const mix=(a,b,p)=>a+(b-a)*p;
const TAU=Math.PI*2;
const rnd=s=>{let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};

/* perlin-ish value noise */
function makeNoise(seed){
  const r=rnd(seed), perm=[...Array(256).keys()];
  for(let i=255;i>0;i--){const j=Math.floor(r()*(i+1));const t=perm[i];perm[i]=perm[j];perm[j]=t;}
  const p=new Uint8Array(512); for(let i=0;i<512;i++)p[i]=perm[i&255];
  const fd=t=>t*t*t*(t*(t*6-15)+10);
  const gr=(h,x,y)=>((h&1)?x:-x)+((h&2)?y:-y);
  const lp=(a,b,t)=>a+(b-a)*t;
  return (x,y)=>{
    const X=Math.floor(x)&255,Y=Math.floor(y)&255; x-=Math.floor(x); y-=Math.floor(y);
    const u=fd(x),v=fd(y), A=p[X]+Y, B=p[X+1]+Y;
    return lp(lp(gr(p[A],x,y),gr(p[B],x-1,y),u), lp(gr(p[A+1],x,y-1),gr(p[B+1],x-1,y-1),u), v);
  };
}
const N1=makeNoise(11), N2=makeNoise(907);
function fbm(n,x,y,oct=4){let s=0,a=.5,f=1;for(let i=0;i<oct;i++){s+=n(x*f,y*f)*a;a*=.5;f*=2;}return s;}

/* camera */
function cam(f,{s=1,x=0,y=0,r=0,ox=CX,oy=CY}={}){
  ctx.save();ctx.translate(ox+x,oy+y);ctx.rotate(r);ctx.scale(s,s);ctx.translate(-ox,-oy);f();ctx.restore();
}
function jolt(t,t0,amp,dur=.26){
  const p=seg(t,t0,t0+dur); if(p<=0||p>=1)return{x:0,y:0,r:0};
  const d=(1-p)*(1-p),q=rnd(Math.floor((t-t0)*140)+3);
  return {x:(q()*2-1)*amp*d,y:(q()*2-1)*amp*d,r:(q()*2-1)*.0006*amp*d};
}

/* text */
function font(w,s,fam='Inter Display',ls=0){ctx.font=`${w} ${s}px "${fam}","Inter",sans-serif`;ctx.letterSpacing=ls.toFixed(2)+'px';}
function mono(w,s,ls=0){ctx.font=`${w} ${s}px "JetBrains Mono","DejaVu Sans Mono",monospace`;ctx.letterSpacing=ls.toFixed(2)+'px';}
function txt(s,x,y,col,al='left',bl='alphabetic'){ctx.fillStyle=col;ctx.textAlign=al;ctx.textBaseline=bl;ctx.fillText(s,x,y);ctx.textAlign='left';ctx.textBaseline='alphabetic';}
function fitW(s,base,frac,ls=-4,weight=900){font(weight,base,'Inter Display',ls);const w=ctx.measureText(s).width;const m=W*frac;return w>m?base*m/w:base;}
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

/* headline: flush-left words rising out of a mask, with a rule */
function headline(lines,x,yBase,size,prog,col=INK,stag=.14,lh=1.02){
  font(900,size,'Inter Display',-size*0.035);
  const n=lines.length;
  for(let i=0;i<n;i++){
    const p=clamp((prog*(1+stag*(n-1))-stag*i));
    if(p<=0)continue;
    const e=eox(p), y=yBase+i*size*lh;
    ctx.save();ctx.beginPath();ctx.rect(x-20,y-size*1.0,W,size*1.12);ctx.clip();
    ctx.globalAlpha=clamp(p*3);
    txt(lines[i],x,y+(1-e)*size*0.95,col);
    ctx.restore();
  }
  ctx.globalAlpha=1;
}

/* ---------- paper ---------- */
let paperTex=null;
function buildPaper(){
  const o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d');
  x.fillStyle=PAPER;x.fillRect(0,0,W,H);
  const d=x.getImageData(0,0,W,H),dt=d.data, q=rnd(4242);
  for(let j=0;j<H;j+=1)for(let i=0;i<W;i+=1){
    const k=(j*W+i)*4;
    const f=fbm(N2,i/260,j/260,3)*10 + (q()*2-1)*7;
    dt[k]=clamp(dt[k]+f,0,255);dt[k+1]=clamp(dt[k+1]+f,0,255);dt[k+2]=clamp(dt[k+2]+f*1.1,0,255);
  }
  x.putImageData(d,0,0);
  paperTex=o;
}
function paper(){ if(!paperTex)buildPaper(); ctx.drawImage(paperTex,0,0); }

/* soft plate behind headlines instead of a hard rectangle */
function plate(yTop,h,a=1,col=PAPER){
  if(a<=0)return;
  ctx.save();ctx.globalAlpha=a;
  const gg=ctx.createLinearGradient(0,yTop,0,yTop+h*0.40);
  gg.addColorStop(0,'rgba(243,240,232,0)');gg.addColorStop(1,'rgba(243,240,232,0.97)');
  ctx.fillStyle=gg;ctx.fillRect(0,yTop,W,h*0.40);
  ctx.fillStyle='rgba(243,240,232,0.97)';ctx.fillRect(0,yTop+h*0.40-1,W,h*0.62);
  ctx.restore();
}
/* point on the hero mark at parameter u (0..1) */
function markAt(u){const pts=hero();const k=Math.max(0,Math.min(pts.length-1,Math.floor(clamp(u)*(pts.length-1))));return pts[k];}

/* ---------- grain ---------- */
const grains=[];
(function(){for(let g=0;g<6;g++){const o=document.createElement('canvas');o.width=o.height=360;const x=o.getContext('2d');
  const d=x.createImageData(360,360),q=rnd(77+g*131);
  for(let i=0;i<d.data.length;i+=4){const v=198+q()*118;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}
  x.putImageData(d,0,0);grains.push(o);}})();
function grain(fr,a=.05){ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='multiply';
  const g=grains[fr%grains.length];for(let y=0;y<H;y+=360)for(let x=0;x<W;x+=360)ctx.drawImage(g,x,y);ctx.restore();}
function vign(a=.1){const g=ctx.createRadialGradient(CX,CY,H*.30,CX,CY,H*.72);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(22,20,15,${a})`);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}

/* ---------- editorial furniture ---------- */
function crops(a=.5,col=INK){
  if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=2;
  const m=56,L=34;
  [[m,m,1,1],[W-m,m,-1,1],[m,H-m,1,-1],[W-m,H-m,-1,-1]].forEach(([x,y,sx,sy])=>{
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+L*sx,y);ctx.moveTo(x,y);ctx.lineTo(x,y+L*sy);ctx.stroke();});
  ctx.restore();
}
function baseline(a=.07,step=60,col=INK){
  if(a<=0)return;ctx.save();ctx.globalAlpha=a;ctx.strokeStyle=col;ctx.lineWidth=1;
  for(let y=step;y<H;y+=step){ctx.beginPath();ctx.moveTo(0,y+.5);ctx.lineTo(W,y+.5);ctx.stroke();}
  for(let x=step;x<W;x+=step){ctx.beginPath();ctx.moveTo(x+.5,0);ctx.lineTo(x+.5,H);ctx.stroke();}
  ctx.restore();
}
function slug(left,right,a=1,col=INK){
  if(a<=0)return;ctx.save();ctx.globalAlpha=a*.72;mono(600,21,4.5);
  txt(left,82,112,col); txt(right,W-82,112,col,'right');
  ctx.globalAlpha=a*.3;ctx.strokeStyle=col;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(82,132);ctx.lineTo(W-82,132);ctx.stroke();ctx.restore();
}
function footrule(a,col=INK,label=''){
  if(a<=0)return;ctx.save();ctx.globalAlpha=a*.3;ctx.strokeStyle=col;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(82,H-128);ctx.lineTo(W-82,H-128);ctx.stroke();
  if(label){ctx.globalAlpha=a*.7;mono(600,20,4);txt(label,82,H-88,col);}ctx.restore();
}

/* ===========================================================
   THE MARK — hand-made ink gesture
   =========================================================== */
// catmull-rom through anchors -> dense samples
function spline(anchors,n=420){
  const pts=[],A=anchors;
  const P=[A[0],...A,A[A.length-1]];
  for(let i=0;i<P.length-3;i++){
    const [p0,p1,p2,p3]=[P[i],P[i+1],P[i+2],P[i+3]];
    const steps=Math.ceil(n/(P.length-3));
    for(let s=0;s<steps;s++){
      const t=s/steps,t2=t*t,t3=t2*t;
      pts.push([
        0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
        0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)]);
    }
  }
  return pts;
}
// the hero gesture, in a 0..1 box
const MARK_ANCHORS=[[0.10,0.80],[0.22,0.34],[0.44,0.16],[0.62,0.40],[0.52,0.66],[0.38,0.78],[0.46,0.90],[0.74,0.84],[0.92,0.52]];
function markPts(bx,by,bw,bh,variant=0){
  const q=rnd(1000+variant*37);
  const a=MARK_ANCHORS.map((p,i)=>{
    const dx=variant?(q()*2-1)*0.085:0, dy=variant?(q()*2-1)*0.085:0;
    return [bx+(p[0]+dx)*bw, by+(p[1]+dy)*bh];
  });
  return spline(a,460);
}
// width profile along the stroke (pressure)
function pressure(s,variant=0){
  const base=Math.sin(Math.pow(s,.85)*Math.PI)*0.86+0.14;
  return base*(1+0.35*Math.sin(s*13+variant))*(1-0.3*Math.pow(s,4));
}
/** draw ink stroke; prog 0..1 reveals it */
function inkStroke(pts,prog,maxW,col,opt={}){
  const {variant=0,bleed=true,rough=1,alpha=1}=opt;
  const n=pts.length, cut=Math.max(2,Math.floor(n*clamp(prog)));
  if(cut<3)return;
  const q=rnd(500+variant*17);
  const left=[],right=[];
  for(let i=0;i<cut;i++){
    const s=i/(n-1);
    const p=pts[i], pn=pts[Math.min(i+1,n-1)], pp=pts[Math.max(i-1,0)];
    let dx=pn[0]-pp[0],dy=pn[1]-pp[1];const L=Math.hypot(dx,dy)||1;dx/=L;dy/=L;
    const nx=-dy,ny=dx;
    const wob=fbm(N1,p[0]/70+variant*3.1,p[1]/70,3)*rough;
    let w=maxW*pressure(s,variant)*(1+wob*0.42);
    // taper at the growing tip
    const tipFade=clamp((cut-i)/22);
    w*=mix(0.12,1,eo(tipFade,2));
    const jx=fbm(N2,p[0]/35+variant*5,p[1]/35)*rough*maxW*0.10;
    left.push([p[0]+nx*w/2+jx, p[1]+ny*w/2]);
    right.push([p[0]-nx*w/2+jx, p[1]-ny*w/2]);
  }
  const path=()=>{
    ctx.beginPath();ctx.moveTo(left[0][0],left[0][1]);
    for(let i=1;i<left.length;i++)ctx.lineTo(left[i][0],left[i][1]);
    for(let i=right.length-1;i>=0;i--)ctx.lineTo(right[i][0],right[i][1]);
    ctx.closePath();
  };
  ctx.save();
  if(bleed){ctx.globalAlpha=alpha*0.16;ctx.fillStyle=col;ctx.filter='blur(7px)';path();ctx.fill();ctx.filter='none';}
  ctx.globalAlpha=alpha;ctx.fillStyle=col;path();ctx.fill();
  // dry-brush speckle holes
  ctx.globalCompositeOperation='destination-out';
  for(let i=0;i<cut;i+=7){
    const s=i/(n-1); if(q()>0.30)continue;
    const p=pts[i], r=maxW*0.10*q();
    ctx.globalAlpha=0.55*clamp(1-pressure(s,variant));
    ctx.beginPath();ctx.arc(p[0]+(q()*2-1)*maxW*0.3,p[1]+(q()*2-1)*maxW*0.3,r,0,TAU);ctx.fill();
  }
  ctx.restore();
}
