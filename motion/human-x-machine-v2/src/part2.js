/* ---------- frame geometry of the drawing ---------- */
const FB={x:100,y:352,w:880,h:1056};
let HERO=null; function heroStrokes(){ if(!HERO)HERO=portrait(FB.x,FB.y,FB.w,FB.h,0); return HERO; }
let LMK=null;  function lmk(){ if(!LMK)LMK=landmarks(FB.x,FB.y,FB.w,FB.h); return LMK; }
/* dense points along the contour + hair, for the braid targets and the point cloud */
let CLOUD=null;
function cloud(){
  if(CLOUD)return CLOUD;
  const S=heroStrokes(), out=[];
  for(const st of S){
    const step=st.w>18?4:7;
    for(let i=0;i<st.pts.length;i+=step){
      out.push({x:st.pts[i][0],y:st.pts[i][1],r:2.6+st.w*0.16,k:st.i});
    }
  }
  return CLOUD=out;
}

/* ---------- pre-rendered portrait tiles ---------- */
const TW=250,TH=300,CELLW=264,CELLH=318, tileCache={};
function tile(variant,col){
  const key=variant+'|'+col; if(tileCache[key])return tileCache[key];
  const o=document.createElement('canvas');o.width=TW;o.height=TH;
  const prev=ctxRef(); setCtx(o.getContext('2d'));
  const strokes=portrait(10,8,TW-20,TH-16,variant);
  for(const st of strokes) inkStroke(st.pts,1,Math.max(st.w,1.1),col,{variant:st.i+1,bleed:false,rough:0.8});
  setCtx(prev);
  tileCache[key]=o; return o;
}

/* =================== S1 — THE DRAWING   0.00–2.30 =================== */
function S1(t,fr){
  paper();
  baseline(.05*clamp(seg(t,.05,.9)));
  crops(.40*clamp(seg(t,.02,.6)));
  slug('01 — HUMAN','DRAWING / 01', clamp(seg(t,.04,.5)));

  const prog=eio(seg(t,.05,1.34));
  const push=mix(1.10,1.0,eio(seg(t,0,1.6)));
  const j=jolt(t,1.30,6,.3);
  cam(()=>{
    drawPortrait(heroStrokes(),prog,INK,{rough:1});
    // nib: a small lime ring riding the stroke being drawn
    const S=heroStrokes();
    let act=null;
    for(const st of S){const p=(prog-st.t0)/st.d; if(p>0&&p<1)act={st,p};}
    if(act){
      const pt=act.st.pts[Math.floor((act.st.pts.length-1)*clamp(act.p))];
      ctx.save();ctx.globalAlpha=.75;ctx.strokeStyle=LIME;ctx.lineWidth=2.5;
      ctx.beginPath();ctx.arc(pt[0],pt[1],26,0,TAU);ctx.stroke();
      ctx.beginPath();ctx.moveTo(pt[0]+34,pt[1]);ctx.lineTo(pt[0]+92,pt[1]);ctx.stroke();
      mono(600,18,3);txt('s'+String(act.st.i+1).padStart(2,'0'),pt[0]+102,pt[1]+6,MID);
      ctx.restore();
    }
  },{s:push,x:j.x,y:j.y,r:j.r});

  const hp=seg(t,1.14,1.98);
  if(hp>0){plate(1430,420,clamp(hp*2.5));
    headline(['A HAND','DRAWS','A FACE.'],92,1600,112,hp,INK,.16);}
  footrule(clamp(seg(t,1.5,2.0)),MID,'001 / HUMAN INPUT');

  const scan=seg(t,2.04,2.30);
  if(scan>0){const y=mix(-120,H*0.34,eio(scan));
    ctx.save();const g=ctx.createLinearGradient(0,y-150,0,y+14);
    g.addColorStop(0,'rgba(140,178,46,0)');g.addColorStop(1,'rgba(140,178,46,.34)');
    ctx.fillStyle=g;ctx.fillRect(0,y-150,W,164);
    ctx.fillStyle=COOL;ctx.fillRect(0,y,W,5);ctx.restore();}
}

/* =================== S2 — READ   2.30–4.60 =================== */
function S2(t,fr){
  const lt=t-2.30;
  paper(); baseline(.05); crops(.40);
  slug('02 — MACHINE','FACE 0.98 / 68 PTS',1);

  const scanY=mix(H*0.34,H*1.06,eio(seg(lt,0,.84)));
  const zoomP=eio(seg(lt,1.06,1.58)), outP=eio(seg(lt,1.86,2.24));
  const z=mix(1,2.25,zoomP)*mix(1,1/2.25,outP);
  const fx=mix(CX,FB.x+FB.w*.68,zoomP-outP*zoomP), fy=mix(CY,FB.y+FB.h*.36,zoomP-outP*zoomP);

  cam(()=>{
    // ink below the scan line
    ctx.save();ctx.beginPath();ctx.rect(0,scanY,W,H);ctx.clip();
    drawPortrait(heroStrokes(),1,INK,{rough:1});ctx.restore();
    // machine read above it
    ctx.save();ctx.beginPath();ctx.rect(0,0,W,Math.max(scanY,0));ctx.clip();
    ctx.globalAlpha=.22;drawPortrait(heroStrokes(),1,COOL_L,{rough:1,bleed:false});ctx.globalAlpha=1;
    const C=cloud(), wig=clamp(1-seg(lt,.86,1.44));
    ctx.strokeStyle=COOL;ctx.lineWidth=1.2;ctx.globalAlpha=.26;
    for(let i=0;i<C.length-10;i+=5){const a=C[i],b=C[i+10];
      if(Math.hypot(a.x-b.x,a.y-b.y)>240)continue;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    for(let i=0;i<C.length;i++){
      const p=C[i], q=rnd(i*31+5), dx=(q()*2-1)*9*wig, dy=(q()*2-1)*9*wig;
      ctx.globalAlpha=.9;ctx.fillStyle=COOL;
      ctx.beginPath();ctx.arc(p.x+dx,p.y+dy,p.r*.62,0,TAU);ctx.fill();}
    // the 68 landmarks on top, in ink, with crosses
    const L=lmk(), lp=seg(lt,.30,1.00);
    for(let i=0;i<L.length;i++){
      const pr=clamp((lp*1.5)-(i/L.length)*0.5); if(pr<=0)continue;
      const [x,y]=L[i];
      ctx.globalAlpha=clamp(pr*2);ctx.fillStyle=INK;
      ctx.beginPath();ctx.arc(x,y,4.6,0,TAU);ctx.fill();
      if(i%6===0){ctx.strokeStyle=INK;ctx.lineWidth=1;ctx.globalAlpha=clamp(pr*2)*.5;
        ctx.beginPath();ctx.moveTo(x-13,y);ctx.lineTo(x+13,y);ctx.moveTo(x,y-13);ctx.lineTo(x,y+13);ctx.stroke();}
    }
    ctx.globalAlpha=1;ctx.restore();
    // detection box
    const bb=seg(lt,.70,1.02);
    if(bb>0){const e=eox(bb);
      ctx.save();ctx.globalAlpha=e*.9;ctx.strokeStyle=COOL;ctx.lineWidth=2.5;
      const bx=FB.x+FB.w*.20,by=FB.y+FB.h*.09,bw=FB.w*.60,bh=FB.h*.60;
      ctx.setLineDash([14,10]);ctx.strokeRect(bx,by,bw,bh);ctx.setLineDash([]);
      ctx.fillStyle=COOL;
      [[bx,by],[bx+bw,by],[bx,by+bh],[bx+bw,by+bh]].forEach(([x,y])=>ctx.fillRect(x-8,y-8,16,16));
      mono(700,20,3);ctx.fillStyle=MID;ctx.globalAlpha=e*.9*clamp(1-zoomP*2.4);
      txt('FACE  conf 0.98',bx,by-18,MID);
      ctx.globalAlpha=e*.9*clamp(1-zoomP*2.4);txt('68 LANDMARKS',bx+bw,by+bh+34,MID,'right');
      ctx.restore();}
  },{s:z,ox:fx,oy:fy});

  const sc=seg(lt,0,.84);
  if(sc>0&&sc<1){ctx.save();const g=ctx.createLinearGradient(0,scanY-170,0,scanY+16);
    g.addColorStop(0,'rgba(140,178,46,0)');g.addColorStop(1,'rgba(140,178,46,.32)');
    ctx.fillStyle=g;ctx.fillRect(0,scanY-170,W,186);
    ctx.fillStyle=COOL;ctx.fillRect(0,scanY,W,5);
    mono(700,20,4);ctx.globalAlpha=.95;txt('SCAN '+Math.round(sc*100)+'%',W-82,scanY-20,MID,'right');
    ctx.restore();}

  const hp=seg(lt,.50,1.28);
  if(hp>0){plate(1490,380,clamp(hp*2.5));
    headline(['A MACHINE','READS IT.'],92,1652,112,hp,MID,.16);}
  footrule(1,MID,'002 / VECTORISED');
}

/* =================== S3 — A THOUSAND   4.60–7.10 =================== */
const FIELD_C=14, FIELD_R=20;
let _order=null;
function S3order(){
  if(_order)return _order;
  const c0=(FIELD_C-1)/2, r0=(FIELD_R-1)/2, all=[];
  for(let r=0;r<FIELD_R;r++)for(let c=0;c<FIELD_C;c++)
    all.push([Math.hypot((c-c0)*1.0,(r-r0)*0.72)+((c*7+r*13)%5)*0.20, r*FIELD_C+c]);
  all.sort((a,b)=>a[0]-b[0]);
  return _order=all.map(a=>a[1]);
}
function fieldTone(idx){const h=((idx*13)%10)/9; return h<.20?LIME:h<.55?MID:INK;}
function S3(t,fr){
  const lt=t-4.60;
  paper();
  const total=FIELD_C*FIELD_R, fieldW=FIELD_C*CELLW, fieldH=FIELD_R*CELLH;
  const zp=eio(clamp(lt/1.76));
  const z=mix(3.1,Math.min(W/fieldW,H/fieldH)*1.02,zp);
  const order=S3order();
  const spawned=Math.floor(mix(1,total,Math.pow(clamp(lt/1.70),1.9)));
  const j=jolt(lt,0,6,.3);
  cam(()=>{
    ctx.save();
    ctx.translate(CX-fieldW/2, CY-fieldH/2);
    for(let k=0;k<Math.min(spawned,total);k++){
      const idx=order[k], cx0=idx%FIELD_C, cy0=Math.floor(idx/FIELD_C);
      const age=clamp((spawned-k)/24), e=eob(clamp(age),1.6);
      const v=1+(idx*7)%23;
      ctx.save();
      ctx.globalAlpha=clamp(age*2.4)*mix(.74,1,((idx*5)%7)/6);
      ctx.translate(cx0*CELLW+CELLW/2, cy0*CELLH+CELLH/2);
      ctx.rotate(((idx*11)%7-3)*0.010);
      const sc=mix(.42,1,e)*0.96; ctx.scale(sc,sc);
      ctx.drawImage(tile(v,fieldTone(idx)),-TW/2,-TH/2);
      ctx.restore();
    }
    ctx.restore();
  },{s:z,x:j.x,y:j.y,r:j.r});

  const cnt=Math.min(1000,Math.floor(mix(1,1000,Math.pow(clamp(lt/1.78),1.6))));
  slug('03 — MACHINE','VARIANTS '+String(cnt).padStart(4,'0'),1,INK);
  const hp=seg(lt,.78,1.66);
  if(hp>0){plate(1400,430,clamp(hp*2.5));
    headline(['A MACHINE MAKES','A THOUSAND.'],92,1572,96,hp,INK,.16);}
  footrule(1,MID,'003 / GENERATED');
}
