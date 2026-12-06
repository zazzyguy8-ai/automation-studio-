/* ---------- FRIEDMANN MEDIA — TAKE 04 — core ---------- */
const W=1080,H=1920,FPS=30,DUR=15.0,NF=Math.round(DUR*FPS);

/* brand palette (web inverted: paper ground, olive ink, lime accent) */
const PAPER='#F4F3E9', PAPER2='#FBFAF3', PAPERD='#E7E4D4',
      INK='#2A331E', DARK='#232B1A', DARK2='#161B10',
      LIME='#A8CC38', LIME2='#C2D97E', OLIVE='#6C7F50', GREY='#9C9889';

const c=document.getElementById('c');
let ctx=c.getContext('2d',{alpha:false});

/* ---- state-leak guard (a leaked transform cost us a whole render once) ---- */
let __d=0;
const __s=CanvasRenderingContext2D.prototype.save,
      __r=CanvasRenderingContext2D.prototype.restore;
CanvasRenderingContext2D.prototype.save=function(){__d++;return __s.call(this)};
CanvasRenderingContext2D.prototype.restore=function(){__d--;return __r.call(this)};

/* ---- math ---- */
const cl=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const mix=(a,b,t)=>a+(b-a)*t;
const eo2=p=>1-(1-p)*(1-p);
const eo3=p=>1-Math.pow(1-p,3);
const eo4=p=>1-Math.pow(1-p,4);
const eoE=p=>p>=1?1:1-Math.pow(2,-11*p);
const ei3=p=>p*p*p;
const eio=p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;
const eob=(p,s=1.34)=>1+(s+1)*Math.pow(p-1,3)+s*Math.pow(p-1,2);
const seg=(t,a,b)=>cl((t-a)/(b-a));

function hash(n){n=(n<<13)^n;n=n*(n*n*15731+789221)+1376312589;return ((n&0x7fffffff)/1073741824)-1}
function vn(x,y){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const a=hash(xi+yi*57),b=hash(xi+1+yi*57),cc=hash(xi+(yi+1)*57),d=hash(xi+1+(yi+1)*57);
  return mix(mix(a,b,u),mix(cc,d,u),v)}
function fbm(x,y,o=3){let s=0,m=0,a=1,f=1;for(let i=0;i<o;i++){s+=a*vn(x*f,y*f);m+=a;a*=.5;f*=2}return s/m}

/* ---- variable-width Archivo: 32 pinned instances of the wdth axis ---- */
const NW=32, WMIN=62, WMAX=125;
const wdthOf=i=>WMIN+(WMAX-WMIN)*i/(NW-1);
const stepOf=w=>cl(Math.round((w-WMIN)/(WMAX-WMIN)*(NW-1)),0,NW-1);
const AF=i=>'A'+cl(Math.round(i),0,NW-1);
const BF=i=>'B'+cl(Math.round(i),0,7);

/* measure cache: width of `s` at 100px for every wdth step */
const MC=new Map();
function widths(s){
  if(MC.has(s))return MC.get(s);
  const a=[];for(let i=0;i<NW;i++){ctx.font='900 100px '+AF(i);a.push(ctx.measureText(s).width)}
  MC.set(s,a);return a;
}
/* width in px of s at font-size fs and continuous wdth w */
function wAt(s,fs,w){const a=widths(s),x=(w-WMIN)/(WMAX-WMIN)*(NW-1),i=Math.floor(cl(x,0,NW-1.0001));
  return mix(a[i],a[i+1]||a[i],x-i)*fs/100}

/* draw text at continuous wdth: nearest instance + residual x-scale so the
   axis reads perfectly smooth instead of stepping */
function vtext(s,x,y,fs,w,col,opt={}){
  const i=stepOf(w), a=widths(s);
  const want=wAt(s,fs,w), have=a[i]*fs/100;
  const sx=have>0?want/have:1;
  ctx.save();
  ctx.font='900 '+fs+'px '+AF(i);
  ctx.textAlign='left'; ctx.textBaseline='alphabetic';
  if('letterSpacing' in ctx) ctx.letterSpacing=(opt.tr||0)+'em';
  ctx.fillStyle=col;
  if(opt.alpha!=null)ctx.globalAlpha=opt.alpha;
  const tr=(opt.tr||0)*fs*(s.length-1);
  const total=want+tr;
  const ox = opt.align==='left'? x : opt.align==='right'? x-total : x-total/2;
  ctx.translate(ox,y); ctx.scale(sx,1);
  if(opt.skew)ctx.transform(1,0,opt.skew,1,0,0);
  ctx.fillText(s,0,0);
  if(opt.dotCol){const pw=ctx.measureText(s.slice(0,-1)).width;
    ctx.fillStyle=opt.dotCol;ctx.fillText(s.slice(-1),pw,0)}
  ctx.restore();
  return total;
}
function mtext(s,x,y,fs,col,opt={}){
  ctx.save();
  ctx.font=(opt.w||400)+' '+fs+'px '+(opt.w===500?'MM':'M');
  ctx.textAlign=opt.align||'center'; ctx.textBaseline='alphabetic';
  if('letterSpacing' in ctx) ctx.letterSpacing=(opt.tr!=null?opt.tr:.16)+'em';
  ctx.fillStyle=col; if(opt.alpha!=null)ctx.globalAlpha=opt.alpha;
  ctx.fillText(s,x,y); ctx.restore();
}
function ptext(s,x,y,fs,col,opt={}){
  ctx.save();
  ctx.font='italic 500 '+fs+'px PF';
  ctx.textAlign=opt.align||'center'; ctx.textBaseline='alphabetic';
  if('letterSpacing' in ctx) ctx.letterSpacing=(opt.tr||0)+'em';
  ctx.fillStyle=col; if(opt.alpha!=null)ctx.globalAlpha=opt.alpha;
  ctx.fillText(s,x,y); ctx.restore();
  ctx.font='italic 500 '+fs+'px PF'; return ctx.measureText(s).width;
}

/* ---- paper texture / grain / vignette ---- */
let GT=null;
function grainTile(){
  if(GT)return GT;
  const n=256,o=document.createElement('canvas');o.width=o.height=n;
  const g=o.getContext('2d'),d=g.createImageData(n,n);
  for(let i=0;i<n*n;i++){const v=128+hash(i*2654435761%2147483647)*118;
    d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=v;d.data[i*4+3]=255}
  g.putImageData(d,0,0);GT=o;return o;
}
function grain(fr,a){
  const t=grainTile();ctx.save();ctx.globalAlpha=a;ctx.globalCompositeOperation='overlay';
  const ox=(hash(fr*7.3)*256)|0, oy=(hash(fr*3.1+99)*256)|0;
  for(let y=-oy;y<H;y+=256)for(let x=-ox;x<W;x+=256)ctx.drawImage(t,x,y);
  ctx.restore();
}
function vign(a,dark){
  const g=ctx.createRadialGradient(W/2,H*.47,H*.20,W/2,H*.5,H*.80);
  g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,(dark?'rgba(0,0,0,':'rgba(42,51,30,')+a+')');
  ctx.save();ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore();
}
function paperTint(fr,base){
  ctx.fillStyle=base;ctx.fillRect(0,0,W,H);
  ctx.save();ctx.globalAlpha=.055;
  for(let i=0;i<5;i++){
    const nx=fbm(i*3.7+fr*.0022,i*1.9,2), ny=fbm(i*2.1,i*5.3+fr*.0018,2);
    const g=ctx.createRadialGradient(W*(.5+nx*.55),H*(.5+ny*.5),0,W*(.5+nx*.55),H*(.5+ny*.5),H*.42);
    g.addColorStop(0,i%2?LIME:OLIVE);g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  }
  ctx.restore();
}
