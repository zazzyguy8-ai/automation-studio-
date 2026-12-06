/* ===========================================================
   HUMAN × MACHINE — 15s vertical film
   own style: editorial paper + ink, duotone multiply, generative art
   =========================================================== */
const W=1080,H=1920,FPS=30,DUR=15,CX=W/2,CY=H/2;
const c=document.getElementById('cv'); c.width=W; c.height=H;
let ctx=c.getContext('2d',{alpha:false});
const ctxRef=()=>ctx, setCtx=x=>{ctx=x;};

/* palette */
const PAPER='#F4F3E9', PAPER2='#FBFAF2', INK='#2A331E',
      WARM='#2A331E', WARM_L='#6C7F50', COOL='#8CB22E', COOL_L='#C2D97E',
      MIX='#4E6330', MID='#4E6330', LIME='#A8CC38', GREY='#9C9889', GREY2='#938F80';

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
  gg.addColorStop(0,'rgba(244,243,233,0)');gg.addColorStop(1,'rgba(244,243,233,0.97)');
  ctx.fillStyle=gg;ctx.fillRect(0,yTop,W,h*0.40);
  ctx.fillStyle='rgba(244,243,233,0.97)';ctx.fillRect(0,yTop+h*0.40-1,W,h*0.62);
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
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(42,51,30,${a})`);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}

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
   THE PORTRAIT — an ink line drawing, authored in a 1000x1200 box
   =========================================================== */
const FACE_STROKES=[
  // 1 — hero contour: nape, back of skull, crown, forehead, nose, lips, chin, jaw
  {w:1.00,t:0,pts:[
    [312,858],[298,784],[284,704],[270,622],[258,544],[254,470],[266,396],[296,324],
    [350,254],[426,200],[512,174],[582,182],[630,222],[650,282],[648,350],[640,412],
    [630,440],[616,458],[648,502],[676,552],[698,598],[712,630],
    [678,642],[656,654],[652,668],[662,686],[650,700],[657,718],
    [638,740],[652,766],[646,790],[610,804],[554,806],[492,788],[436,756],[400,716],[382,674]]},
  // 2 — cheek / jaw plane
  {w:0.34,t:.66,pts:[[498,696],[556,736],[612,748],[644,738]]},
  // 3 — ear
  {w:0.52,t:.50,pts:[[454,486],[422,492],[404,524],[406,572],[424,612],[452,628],[468,616]]},
  {w:0.30,t:.55,pts:[[446,516],[432,546],[436,578],[452,594]]},
  // 4 — brow
  {w:0.56,t:.38,pts:[[528,440],[568,428],[608,430],[630,444]]},
  // 5 — eye (profile wedge) + iris
  {w:0.46,t:.42,pts:[[536,474],[566,462],[594,470],[606,486],[578,496],[550,492],[536,474]]},
  {w:0.70,t:.46,pts:[[590,472],[602,480],[594,492],[584,482],[590,472]]},
  // 6 — nostril, lip line
  {w:0.34,t:.70,pts:[[684,614],[698,620],[700,630]]},
  {w:0.44,t:.73,pts:[[628,696],[650,690],[666,696]]},
  // 7 — neck
  {w:0.64,t:.78,pts:[[650,806],[664,876],[676,944],[690,1000]]},
  {w:0.64,t:.81,pts:[[358,700],[344,792],[336,876],[334,948]]},
  // 8 — shoulders
  {w:0.86,t:.87,pts:[[108,1120],[196,1036],[286,978],[372,952]]},
  {w:0.86,t:.91,pts:[[662,952],[766,980],[862,1032],[944,1120]]},
  // 9 — hair: hairline, then flow lines inside the skull
  {w:0.76,t:.14,pts:[[628,264],[558,226],[468,222],[390,260],[328,330],[292,420],[280,512]]},
  {w:0.52,t:.20,pts:[[600,268],[528,246],[452,252],[388,298],[344,372],[324,452]]},
  {w:0.44,t:.25,pts:[[560,290],[486,286],[424,324],[382,390],[366,462]]},
  {w:0.40,t:.30,pts:[[284,556],[292,480],[312,414],[346,356]]},
];
/* machine view: 68 landmarks on the same geometry */
const LANDMARKS=[
  [384,672],[398,712],[420,744],[452,768],[492,786],[534,798],[578,800],[618,794],[646,780],[656,758],[650,736],[664,710],[658,694],
  [528,440],[552,431],[578,428],[604,431],[628,444],
  [622,452],[634,478],[650,504],[666,534],[684,570],[700,600],[710,628],[686,640],[664,652],
  [536,474],[558,464],[584,466],[606,486],[580,496],[552,492],
  [654,666],[676,684],[658,694],[668,710],[688,692],[672,700],
  [454,486],[420,494],[404,528],[408,574],[430,616],[462,628],
  [512,174],[576,180],[624,216],[648,272],[648,344],[638,414],[618,458],
  [296,324],[266,396],[256,472],[262,548],[276,628],[294,712],[310,790],
  [470,222],[390,260],[330,330],[294,418]
];

/* per-stroke draw order: [start, duration] in 0..1 of the drawing time */
const STROKE_TIME=[[0,.46],[.85,.07],[.62,.08],[.66,.06],[.70,.06],[.74,.07],[.78,.05],
  [.80,.05],[.82,.05],[.87,.07],[.89,.07],[.92,.07],[.94,.07],
  [.40,.14],[.48,.11],[.53,.10],[.57,.09]];

// catmull-rom through anchors -> dense samples
function spline(anchors,n=420){
  const pts=[],A=anchors,P=[A[0],...A,A[A.length-1]];
  for(let i=0;i<P.length-3;i++){
    const p0=P[i],p1=P[i+1],p2=P[i+2],p3=P[i+3];
    const steps=Math.max(2,Math.ceil(n/(P.length-3)));
    for(let s=0;s<steps;s++){const t=s/steps,t2=t*t,t3=t2*t;
      pts.push([0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
                0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)]);}}
  return pts;
}
/* map the 1000x1200 drawing box into a frame rect */
function fit(bx,by,bw,bh){const s=Math.min(bw/1000,bh/1200);
  return p=>[bx+(bw-1000*s)/2+p[0]*s, by+(bh-1200*s)/2+p[1]*s];}

/* build the drawing: array of {pts, w, t0, d} ; variant jitters it gently */
function portrait(bx,by,bw,bh,variant=0){
  const tf=fit(bx,by,bw,bh), s=Math.min(bw/1000,bh/1200);
  const q=rnd(900+variant*131);
  const warp=variant? (p)=>{
      const k=18*s;
      return [p[0]+fbm(N1,p[0]/190+variant*4.7,p[1]/190)*k*1.9,
              p[1]+fbm(N2,p[0]/190-variant*3.3,p[1]/190)*k*1.9];
    } : (p)=>p;
  return FACE_STROKES.map((st,i)=>({
    pts: spline(st.pts.map(p=>tf(warp(p))), Math.max(70,st.pts.length*26)),
    w: 31*st.w*s*(variant?0.70+q()*0.75:1),
    t0: STROKE_TIME[i][0], d: STROKE_TIME[i][1], i
  }));
}
/* landmarks in frame coords */
function landmarks(bx,by,bw,bh){const tf=fit(bx,by,bw,bh);return LANDMARKS.map(tf);}

/** draw one ink stroke; prog 0..1 reveals it */
function inkStroke(pts,prog,maxW,col,opt={}){
  const {variant=0,bleed=true,rough=1,alpha=1}=opt;
  const n=pts.length, cut=Math.max(2,Math.floor(n*clamp(prog)));
  if(cut<3)return;
  const q=rnd(500+variant*17), L=[],R=[];
  for(let i=0;i<cut;i++){
    const s=i/(n-1), p=pts[i], pn=pts[Math.min(i+1,n-1)], pp=pts[Math.max(i-1,0)];
    let dx=pn[0]-pp[0],dy=pn[1]-pp[1];const ln=Math.hypot(dx,dy)||1;dx/=ln;dy/=ln;
    const wob=fbm(N1,p[0]/70+variant*3.1,p[1]/70,3)*rough;
    const taper=clamp(Math.min(i,n-1-i)/(n*0.14));
    let w=maxW*(0.42+0.58*Math.sin(Math.pow(s,.8)*Math.PI))*(1+wob*0.40)*(0.25+0.75*taper);
    const tip=clamp((cut-i)/18); w*=0.12+0.88*eo(tip,2);
    const jx=fbm(N2,p[0]/35+variant*5,p[1]/35)*rough*maxW*0.09;
    L.push([p[0]-dy*w/2+jx,p[1]+dx*w/2]); R.push([p[0]+dy*w/2+jx,p[1]-dx*w/2]);
  }
  const path=()=>{ctx.beginPath();ctx.moveTo(L[0][0],L[0][1]);
    for(let i=1;i<L.length;i++)ctx.lineTo(L[i][0],L[i][1]);
    for(let i=R.length-1;i>=0;i--)ctx.lineTo(R[i][0],R[i][1]);ctx.closePath();};
  ctx.save();
  if(bleed){ctx.globalAlpha=alpha*0.16;ctx.fillStyle=col;ctx.filter='blur(6px)';path();ctx.fill();ctx.filter='none';}
  ctx.globalAlpha=alpha;ctx.fillStyle=col;path();ctx.fill();
  ctx.globalCompositeOperation='destination-out';
  for(let i=0;i<cut;i+=6){if(q()>0.24)continue;const p=pts[i];
    ctx.globalAlpha=.5*alpha;
    ctx.beginPath();ctx.arc(p[0]+(q()*2-1)*maxW*0.3,p[1]+(q()*2-1)*maxW*0.3,q()*maxW*0.14,0,TAU);ctx.fill();}
  ctx.restore();
}
/** draw the whole portrait; prog 0..1 sketches it stroke by stroke */
function drawPortrait(strokes,prog,col,opt={}){
  for(const st of strokes){
    const p=clamp((prog-st.t0)/st.d);
    if(p<=0)continue;
    inkStroke(st.pts,p,st.w,col,Object.assign({variant:st.i+1},opt));
  }
}
