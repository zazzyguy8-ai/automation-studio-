// ============ FRIEDMANN MEDIA — MOTION REEL ============
const VERT=new URLSearchParams(location.search).get('f')==='v';
const W=VERT?1080:1920, H=VERT?1920:1080, FPS=30, DUR=15;
const U=VERT?0.80:1;                       // type / layout scale
const CX=W/2, CY=H/2;
const c=document.getElementById('cv'); c.width=W; c.height=H;
const ctx=c.getContext('2d',{alpha:false});

// palette
const CREAM='#F4F3E9', PAPER='#FBFAF4', INK='#2C3620', MID='#4E6330',
      LIME='#A8CC38', LIME2='#C6E25A', WHITE='#FFFFFF', SOFT='#DEDCCB';

/* ---------- math ---------- */
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const eo=(p,n=3)=>1-Math.pow(1-p,n);
const ei=(p,n=3)=>Math.pow(p,n);
const eio=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const eox=p=>p>=1?1:1-Math.pow(2,-11*p);
const eob=(p,s=1.9)=>1+(s+1)*Math.pow(p-1,3)+s*Math.pow(p-1,2);
const eoel=p=>(p<=0)?0:(p>=1)?1:Math.pow(2,-9*p)*Math.sin((p*10-.75)*(2*Math.PI/3))+1;
const mix=(a,b,p)=>a+(b-a)*p;
const rnd=s=>{let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};

/* ---------- camera ---------- */
function cam(f,{s=1,x=0,y=0,r=0,ox=W/2,oy=H/2}={}){
  ctx.save(); ctx.translate(ox+x,oy+y); ctx.rotate(r); ctx.scale(s,s); ctx.translate(-ox,-oy); f(); ctx.restore();
}
function shake(t,t0,amp,dur=.22){
  const p=seg(t,t0,t0+dur); if(p<=0||p>=1) return {x:0,y:0,r:0};
  const d=(1-p)*(1-p), q=rnd(Math.floor((t-t0)*120)+7);
  return {x:(q()*2-1)*amp*d, y:(q()*2-1)*amp*d, r:(q()*2-1)*.012*amp/18*d};
}

/* ---------- drawing utils ---------- */
function bg(col){ctx.fillStyle=col;ctx.fillRect(0,0,W,H);}
function font(w,s,fam='Inter Display',ls=0){ctx.font=`${w} ${s}px "${fam}","Inter",sans-serif`;ctx.letterSpacing=ls.toFixed(2)+'px';}
function mono(w,s,ls=0){ctx.font=`${w} ${s}px "JetBrains Mono","DejaVu Sans Mono",monospace`;ctx.letterSpacing=ls.toFixed(2)+'px';}
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

// fit a string to a fraction of the frame width
function fitW(txt,base,frac,ls=-4,weight=900,fam='Inter Display'){
  font(weight,base,fam,ls); const w=ctx.measureText(txt).width;
  const m=W*frac; return w>m? base*m/w : base;
}
// per-letter layout
function letters(text,size,weight=900,ls=-2,fam='Inter Display'){
  font(weight,size,fam,ls); const out=[]; let w=0;
  for(const ch of text){const m=ctx.measureText(ch).width+ls;out.push({ch,x:w,w:m});w+=m;}
  return {glyphs:out,width:w,size,weight,ls,fam};
}
function drawLetters(L,cx,cy,prog,opt={}){
  const {stag=.045,dir=1,fill=INK,blur=0,scale=1,rise=1}=opt;
  font(L.weight,L.size,L.fam,L.ls); ctx.textBaseline='alphabetic'; ctx.textAlign='left';
  const n=L.glyphs.length, total=1+stag*(n-1);
  for(let i=0;i<n;i++){
    const g=L.glyphs[i];
    const p=clamp((prog*total-stag*i)/1);
    if(p<=0) continue;
    const e=eox(p), off=(1-e)*L.size*1.15*dir;
    ctx.save();
    ctx.beginPath();ctx.rect(cx-L.width/2*scale+g.x*scale-2,cy-L.size*1.05,g.w*scale+4,L.size*1.45);ctx.clip();
    ctx.globalAlpha=clamp(p*2.2);
    if(blur>0&&p<.85){for(let k=3;k>0;k--){ctx.globalAlpha=clamp(p*2.2)*0.1*k/3;ctx.fillStyle=fill;
      ctx.save();ctx.translate(cx-L.width/2*scale+g.x*scale,cy+off+ (1-e)*blur*k*dir);ctx.scale(scale,scale);ctx.fillText(g.ch,0,0);ctx.restore();}}
    ctx.globalAlpha=clamp(p*2.2);ctx.fillStyle=fill;
    ctx.save();ctx.translate(cx-L.width/2*scale+g.x*scale,cy+off);ctx.scale(scale,scale);ctx.fillText(g.ch,0,0);ctx.restore();
    ctx.restore();
  }
  ctx.globalAlpha=1;
}
function ctext(txt,x,y,fill=INK,al='center'){ctx.fillStyle=fill;ctx.textAlign=al;ctx.textBaseline='middle';ctx.fillText(txt,x,y);ctx.textAlign='left';}

/* ---------- grid ---------- */
function grid(alpha,prog=1,step=120,col=INK){ step=step*U;
  if(alpha<=0)return; ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=col;ctx.lineWidth=1;
  const e=eio(clamp(prog));
  for(let x=step;x<W;x+=step){const h=H*e;ctx.beginPath();ctx.moveTo(x+.5,H/2-h/2);ctx.lineTo(x+.5,H/2+h/2);ctx.stroke();}
  for(let y=step;y<H;y+=step){const w=W*e;ctx.beginPath();ctx.moveTo(W/2-w/2,y+.5);ctx.lineTo(W/2+w/2,y+.5);ctx.stroke();}
  ctx.restore();
}
function ticks(alpha,col=INK){ // measurement marks like the site filmstrip
  if(alpha<=0)return;ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=col;
  const st=48*U;for(let x=60*U;x<W;x+=st){ctx.fillRect(x,H-46*U,22*U,4);}ctx.restore();
}

/* ---------- grain / texture ---------- */
const grains=[];
(function(){for(let g=0;g<5;g++){const o=document.createElement('canvas');o.width=o.height=320;const x=o.getContext('2d');
  const d=x.createImageData(320,320),q=rnd(99+g*31);
  for(let i=0;i<d.data.length;i+=4){const v=200+q()*110;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}
  x.putImageData(d,0,0);grains.push(o);} })();
function grain(fr,a=.055){
  ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='multiply';
  const g=grains[fr%grains.length];
  for(let y=0;y<H;y+=320)for(let x=0;x<W;x+=320)ctx.drawImage(g,x,y);
  ctx.restore();
}
function vign(a=.1){const g=ctx.createRadialGradient(W/2,H/2,H*.35,W/2,H/2,H*.95);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(30,38,22,${a})`);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}
function flash(t,t0,col=WHITE,dur=.1,max=.9){const p=seg(t,t0,t0+dur);if(p<=0||p>=1)return;
  ctx.save();ctx.globalAlpha=(1-p)*max;ctx.fillStyle=col;ctx.fillRect(0,0,W,H);ctx.restore();}

/* ---------- logo mark (F in rounded square) ---------- */
function mark(x,y,s,fg=CREAM,bgc=INK,round=.26){
  ctx.save();ctx.translate(x,y);
  rr(-s/2,-s/2,s,s,s*round);ctx.fillStyle=bgc;ctx.fill();
  font(900,s*.62,'Inter Display',-s*.02);ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('F',0,s*.035);ctx.textAlign='left';
  ctx.restore();
}
