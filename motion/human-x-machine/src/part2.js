/* ---------- pre-rendered mark tiles (for the 1000) ---------- */
const TS=300, tileCache={};
function tile(variant,col){
  const key=variant+'|'+col; if(tileCache[key])return tileCache[key];
  const o=document.createElement('canvas');o.width=o.height=TS;
  const save=ctx; const x=o.getContext('2d');
  // temporarily point the global ctx at the tile
  const g=globalThis; const prev=g.__ctx; g.__ctx=x;
  const old=ctx;
  // inkStroke uses `ctx` from closure -> draw manually with a local copy
  drawMarkInto(x,variant,col);
  g.__ctx=prev;
  tileCache[key]=o; return o;
}
function drawMarkInto(x,variant,col){
  const pts=markPts(26,26,TS-52,TS-52,variant||1);
  const q=rnd(500+variant*17), n=pts.length, L=[],R=[];
  for(let i=0;i<n;i++){
    const s=i/(n-1),p=pts[i],pn=pts[Math.min(i+1,n-1)],pp=pts[Math.max(i-1,0)];
    let dx=pn[0]-pp[0],dy=pn[1]-pp[1];const ln=Math.hypot(dx,dy)||1;dx/=ln;dy/=ln;
    const wob=fbm(N1,p[0]/22+variant*3.1,p[1]/22,3);
    const w=26*pressure(s,variant)*(1+wob*0.45)*mix(0.15,1,eo(clamp(Math.min(i,n-1-i)/14),2));
    L.push([p[0]-dy*w/2,p[1]+dx*w/2]); R.push([p[0]+dy*w/2,p[1]-dx*w/2]);
  }
  x.beginPath();x.moveTo(L[0][0],L[0][1]);
  for(let i=1;i<L.length;i++)x.lineTo(L[i][0],L[i][1]);
  for(let i=R.length-1;i>=0;i--)x.lineTo(R[i][0],R[i][1]);
  x.closePath();
  x.globalAlpha=.18;x.fillStyle=col;x.filter='blur(5px)';x.fill();x.filter='none';
  x.globalAlpha=1;x.fillStyle=col;x.fill();
  x.globalCompositeOperation='destination-out';
  for(let i=0;i<n;i+=6){if(q()>0.26)continue;const p=pts[i];
    x.globalAlpha=.5;x.beginPath();x.arc(p[0]+(q()*2-1)*7,p[1]+(q()*2-1)*7,q()*3.2,0,TAU);x.fill();}
}

/* hero mark geometry */
const MX=120,MY=470,MW=840,MH=860;
let HERO=null; function hero(){ if(!HERO)HERO=markPts(MX,MY,MW,MH,0); return HERO; }

/* sampled points of the hero mark */
let SAMP=null;
function samples(){
  if(SAMP)return SAMP; const pts=hero(),out=[];
  for(let i=0;i<pts.length;i+=3){const s=i/(pts.length-1);
    out.push({x:pts[i][0],y:pts[i][1],s,r:3+pressure(s)*9,i});}
  SAMP=out;return out;
}

/* =================== S1 — THE MARK   0.00–2.30 =================== */
function S1(t,fr){
  paper();
  baseline(.055*clamp(seg(t,.05,.9)));
  crops(.42*clamp(seg(t,.02,.6)));
  slug('01 — HUMAN','MARK / 01', clamp(seg(t,.04,.5)));

  const draw=seg(t,.07,1.30);
  const sp=eio(draw);                      // stroke progress with ease
  const push=mix(1.14,1.0,eio(seg(t,0,1.5)));
  const j=jolt(t,1.30,7,.3);
  cam(()=>{
    inkStroke(hero(),sp,86,INK,{rough:1});
    // annotation ticks that follow the tip
    if(sp>0.03&&sp<1){
      const pts=hero(),i=Math.floor((pts.length-1)*sp),p=pts[i];
      ctx.save();ctx.globalAlpha=.55;ctx.strokeStyle=WARM;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(p[0],p[1],34,0,TAU);ctx.stroke();
      ctx.beginPath();ctx.moveTo(p[0]+40,p[1]);ctx.lineTo(p[0]+110,p[1]);ctx.stroke();
      mono(600,19,3);txt('p='+pressure(sp).toFixed(2),p[0]+122,p[1]+7,WARM);
      ctx.restore();
    }
  },{s:push,x:j.x,y:j.y,r:j.r});

  // headline
  const hp=seg(t,1.06,1.92);
  if(hp>0) headline(['A HAND','MAKES','A MARK.'],92,1588,118,hp,INK,.16);
  footrule(clamp(seg(t,1.5,2.0)),INK,'001 / HUMAN INPUT');

  // scan bar begins
  const scan=seg(t,2.04,2.30);
  if(scan>0){const y=mix(-120,H*0.4,eio(scan));
    ctx.save();ctx.globalAlpha=.9;
    const g=ctx.createLinearGradient(0,y-150,0,y+14);
    g.addColorStop(0,'rgba(30,59,216,0)');g.addColorStop(1,'rgba(30,59,216,.30)');
    ctx.fillStyle=g;ctx.fillRect(0,y-150,W,164);
    ctx.fillStyle=COOL;ctx.fillRect(0,y,W,5);ctx.restore();}
}

/* =================== S2 — READ   2.30–4.60 =================== */
function S2(t,fr){
  const lt=t-2.30;
  paper();
  baseline(.055); crops(.42);
  slug('02 — MACHINE', 'READ / 1024 PTS', 1);

  const scanY=mix(H*0.4,H*1.06,eio(seg(lt,0,.86)));
  const zoomP=eio(seg(lt,1.08,1.60)), outP=eio(seg(lt,1.86,2.24));
  const z=mix(1,2.35,zoomP)*mix(1,1/2.35,outP);
  const fx=mix(CX,MX+MW*.56,zoomP-outP*zoomP), fy=mix(CY,MY+MH*.30,zoomP-outP*zoomP);
  const j=jolt(lt,0,5,.4);

  cam(()=>{
    // ink part (below the scan line)
    ctx.save();ctx.beginPath();ctx.rect(0,scanY,W,H);ctx.clip();
    inkStroke(hero(),1,86,INK,{rough:1});ctx.restore();

    // digital part (above)
    ctx.save();ctx.beginPath();ctx.rect(0,0,W,Math.max(scanY,0));ctx.clip();
    const S=samples(), wig=clamp(1-seg(lt,.9,1.5));
    // ghost of the original path
    ctx.globalAlpha=.16;inkStroke(hero(),1,86,COOL_L,{bleed:false});
    // chords
    ctx.globalAlpha=.30;ctx.strokeStyle=COOL;ctx.lineWidth=1.4;
    for(let i=0;i<S.length-14;i+=4){const a=S[i],b=S[i+14];
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
    // points
    for(let i=0;i<S.length;i++){
      const p=S[i], q=rnd(i*31+5);
      const dx=(q()*2-1)*10*wig, dy=(q()*2-1)*10*wig;
      ctx.globalAlpha=.95;ctx.fillStyle=(i%7===0)?WARM:COOL;
      ctx.beginPath();ctx.arc(p.x+dx,p.y+dy,p.r*.56,0,TAU);ctx.fill();
      if(i%17===0){ctx.globalAlpha=.5;ctx.strokeStyle=COOL;ctx.lineWidth=1;
        ctx.strokeRect(p.x+dx-p.r*1.9,p.y+dy-p.r*1.9,p.r*3.8,p.r*3.8);}
    }
    ctx.globalAlpha=1;ctx.restore();

    // bounding box + handles
    const bb=seg(lt,.74,1.06);
    if(bb>0){const e=eox(bb);
      ctx.save();ctx.globalAlpha=e*.85;ctx.strokeStyle=COOL;ctx.lineWidth=2.5;
      ctx.setLineDash([14,10]);ctx.strokeRect(MX+22,MY+96,MW-44,MH-150);ctx.setLineDash([]);
      ctx.fillStyle=COOL;
      [[MX+22,MY+96],[MX+MW-22,MY+96],[MX+22,MY+MH-54],[MX+MW-22,MY+MH-54]].forEach(([x,y])=>{
        ctx.fillRect(x-9,y-9,18,18);});
      ctx.globalAlpha=e*.8;mono(600,20,3);
      txt('840 × 710',MX+22,MY+70,COOL);
      txt('conf 0.98',MX+MW-22,MY+MH-14,COOL,'right');
      ctx.restore();}
  },{s:z,ox:fx,oy:fy,x:j.x,y:j.y,r:j.r});

  // scan bar itself
  if(seg(lt,0,.86)<1&&seg(lt,0,.86)>0){
    ctx.save();const g=ctx.createLinearGradient(0,scanY-170,0,scanY+16);
    g.addColorStop(0,'rgba(30,59,216,0)');g.addColorStop(1,'rgba(30,59,216,.28)');
    ctx.fillStyle=g;ctx.fillRect(0,scanY-170,W,186);
    ctx.fillStyle=COOL;ctx.fillRect(0,scanY,W,5);
    mono(700,20,4);ctx.globalAlpha=.9;txt('SCAN '+Math.round(seg(lt,0,.86)*100)+'%',W-82,scanY-20,COOL,'right');
    ctx.restore();}

  const hp=seg(lt,.52,1.30);
  if(hp>0) headline(['A MACHINE','READS IT.'],92,1640,118,hp,COOL,.16);
  footrule(1,COOL,'002 / VECTORISED');
}

/* =================== S3 — A THOUSAND   4.60–7.10 =================== */
const FIELD_C=17, FIELD_R=29, CELL=300;
function S3(t,fr){
  const lt=t-4.60;
  paper();
  const total=FIELD_C*FIELD_R;
  // camera: from one cell filling the frame -> whole field
  const zp=eio(clamp(lt/1.78));
  const z=mix(3.0,0.255,zp);
  const fieldW=FIELD_C*CELL, fieldH=FIELD_R*CELL;
  const ox=CX, oy=CY;
  const j=jolt(lt,0,6,.3);

  // spawn order: spiral out from centre cell
  const order=S3order();
  const spawned=Math.floor(mix(1,total,Math.pow(clamp(lt/1.72),1.9)));

  cam(()=>{
    ctx.save();
    ctx.translate(CX-fieldW/2, CY-fieldH/2);
    for(let k=0;k<Math.min(spawned,total);k++){
      const idx=order[k], cx0=idx%FIELD_C, cy0=Math.floor(idx/FIELD_C);
      const age=clamp((spawned-k)/26), e=eob(clamp(age),1.6);
      const v=1+(idx*7)%23;
      const hue=((idx*13)%10)/9;
      const col= hue<.34?WARM : hue<.70?COOL : INK;
      const s=mix(.4,1,e)*0.94;
      ctx.save();
      ctx.globalAlpha=clamp(age*2.4)*mix(.55,1,((idx*5)%7)/6);
      ctx.translate(cx0*CELL+CELL/2, cy0*CELL+CELL/2);
      ctx.rotate(((idx*11)%7-3)*0.012);
      ctx.scale(s,s);
      ctx.drawImage(tile(v,col),-CELL/2,-CELL/2);
      ctx.restore();
    }
    ctx.restore();
  },{s:z,ox,oy,x:j.x,y:j.y,r:j.r});

  // counter + headline
  const cnt=Math.min(1000,Math.floor(mix(1,1000,Math.pow(clamp(lt/1.80),1.6))));
  slug('03 — MACHINE','VARIANTS '+String(cnt).padStart(4,'0'),1,INK);
  const hp=seg(lt,.80,1.70);
  if(hp>0){
    plate(1368,420,clamp(hp*2.5));
    headline(['A MACHINE MAKES','A THOUSAND.'],92,1560,96,hp,INK,.16);
  }
  footrule(1,INK,'003 / GENERATED');

}
let _order=null;
function S3order(){
  if(_order)return _order;
  const c0=Math.floor(FIELD_C/2),r0=Math.floor(FIELD_R/2),out=[];
  const all=[];
  for(let r=0;r<FIELD_R;r++)for(let c=0;c<FIELD_C;c++){
    const d=Math.hypot((c-c0)*1.0,(r-r0)*0.62);
    all.push([d+((c*7+r*13)%5)*0.22, r*FIELD_C+c]);}
  all.sort((a,b)=>a[0]-b[0]);
  _order=all.map(a=>a[1]);return _order;
}
