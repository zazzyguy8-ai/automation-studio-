/* ---------- FRIEDMANN MEDIA — TAKE 04 — SK kinetic type ---------- */

/*  nerobím len pekné videá
    robím pohyb · svetlo · rytmus · tón · značku
    celok. nie jednu kampaň.                          */

const WORDS=[
 {t:'nerobím',d:1.00,ph:0,k:'big',  w0:64,w1:110,fit:.84},
 {t:'len',    d:0.62,ph:0,k:'big',  w0:74,w1:122,fit:.46},
 {t:'pekné',  d:0.86,ph:0,k:'serif',fit:.60},
 {t:'videá',  d:1.26,ph:0,k:'big',  w0:62,w1:125,fit:.90},
 {t:'robím',  d:0.84,ph:1,k:'big',  w0:66,w1:112,fit:.72},
 {t:'pohyb',  d:0.74,ph:1,k:'big',  w0:66,w1:116,fit:.76},
 {t:'svetlo', d:0.74,ph:1,k:'big',  w0:66,w1:116,fit:.80},
 {t:'rytmus', d:0.74,ph:1,k:'big',  w0:66,w1:116,fit:.80},
 {t:'tón',    d:0.64,ph:1,k:'serif',fit:.40},
 {t:'značku', d:1.34,ph:1,k:'block',w0:72,w1:122,fit:.82},
 {t:'celok.', d:1.16,ph:2,k:'big',  w0:68,w1:118,fit:.80,dot:1},
 {t:'nie',    d:0.52,ph:2,k:'big',  w0:76,w1:110,fit:.40},
 {t:'jednu',  d:0.52,ph:2,k:'big',  w0:74,w1:112,fit:.62},
 {t:'kampaň.',d:1.30,ph:2,k:'big',  w0:64,w1:125,fit:.92,dot:1},
];
let acc=0; for(const w of WORDS){w.t0=acc;acc+=w.d}
const TEND=acc;                       /* 12.28 */
const T1=WORDS.find(w=>w.ph===1).t0;  /* flip to dark  */
const T2=WORDS.find(w=>w.ph===2).t0;  /* flip to paper */

const PH=[{bg:PAPER,fg:INK,dark:0},{bg:DARK,fg:PAPER2,dark:1},{bg:PAPER,fg:INK,dark:0}];
const phaseAt=t=>t<T1?0:t<T2?1:2;

/* ---- the column wipe used on both flips ---- */
const WIPE=0.30, NCOL=9;
function wipeRects(p){
  const cw=W/NCOL,out=[];
  for(let i=0;i<NCOL;i++){
    const dl=i*0.055, q=eo4(cl((p-dl)/(1-dl)));
    if(q<=0)continue;
    const h=q*H+1;
    out.push(i%2? [i*cw,H-h,cw+1.5,h] : [i*cw,-1,cw+1.5,h]);
  }
  return out;
}
function clipTo(rs){ctx.beginPath();for(const r of rs)ctx.rect(r[0],r[1],r[2],r[3]);ctx.clip()}

/* ---- per-word font size, cached ---- */
function fsOf(wd){
  if(wd._fs)return wd._fs;
  if(wd.k==='serif'){
    ctx.font='italic 500 100px PF';
    wd._fs=wd.fit*W/(ctx.measureText(wd.t).width/100);
  }else{
    wd._fs=wd.fit*W/(wAt(wd.t,100,wd.w1)/100);
  }
  return wd._fs;
}

/* ---- one word, drawn in colour `col` (called twice across a wipe) ---- */
function drawWord(wd,t,col,bgcol){
  const ta=t-wd.t0, te=wd.t0+wd.d-t;
  if(ta<0||te<0)return;
  const EN=Math.min(.34,wd.d*.46), EX=Math.min(.17,wd.d*.28);
  const e=cl(ta/EN), x=cl(te/EX);
  const al=Math.min(1,ta/.055)*eo2(x);
  const fs=fsOf(wd);
  const dy=(1-eo3(e))*78 - (1-eo2(x))*26;
  const y=H/2+fs*.355+dy;

  if(wd.k==='serif'){
    const sc=mix(1.085,1,eo3(e))*mix(1,1.035,1-x);
    ctx.font='italic 500 '+fs+'px PF';
    const tw=ctx.measureText(wd.t).width;
    ctx.save();
    ctx.translate(W/2,y); ctx.scale(sc,sc); ctx.globalAlpha=al;
    ptext(wd.t,0,0,fs,col,{tr:0});
    const lw=eoE(cl(ta/.50))*tw;
    ctx.fillStyle=LIME; ctx.fillRect(-lw/2,fs*.30,lw,Math.max(3,fs*.030));
    ctx.restore();
    return;
  }

  const w=mix(wd.w0,wd.w1,eoE(e))+(1-x)*8;
  const tr=mix(-.030,0,eo3(e));

  /* width-axis motion trail */
  if(e<1||x<1){
    for(let k=3;k>=1;k--){
      const eb=cl((ta-k*.042)/EN), xb=cl((te+k*.030)/EX);
      if(eb<=0&&e<1)continue;
      const wb=mix(wd.w0,wd.w1,eoE(eb))+(1-xb)*8;
      vtext(wd.t,W/2,y+(1-eo3(eb))*78,fs,wb,col,
            {alpha:al*[0,.11,.06,.035][k],tr:mix(-.030,0,eo3(eb))});
    }
  }

  if(wd.k==='block'){
    const bp=eo4(cl(ta/.34));
    const bh=fs*1.06, by=y-fs*.80;
    ctx.save();ctx.fillStyle=LIME;ctx.fillRect(0,by,W*bp,bh);ctx.restore();
    vtext(wd.t,W/2,y,fs,w,LIME,{alpha:al,tr});              /* outside the band */
    ctx.save();ctx.beginPath();ctx.rect(0,by,W*bp,bh);ctx.clip();
    vtext(wd.t,W/2,y,fs,w,bgcol,{alpha:al,tr});             /* knocked out of it */
    ctx.restore();
    return;
  }

  vtext(wd.t,W/2,y,fs,w,col,{alpha:al,tr,dotCol:wd.dot?LIME:null});
}

/* ---- small mono chrome ---- */
function hud(t,fg){
  let a=.42;
  for(const b of [T1,T2,TEND]) a*=cl(Math.abs(t-b)/.16);
  const PAD=86, TY=150, BY=H-150;
  ctx.save();ctx.globalAlpha=a;
  ctx.fillStyle=fg;
  ctx.globalAlpha=a*.40; ctx.fillRect(PAD,TY,W-PAD*2,2); ctx.fillRect(PAD,BY,W-PAD*2,2);
  ctx.restore();
  mtext('FRIEDMANN MEDIA',PAD,TY-26,21,fg,{align:'left',alpha:a,tr:.26,w:500});
  mtext('TAKE 04 · SK',W-PAD,TY-26,21,fg,{align:'right',alpha:a,tr:.26});
  const idx=WORDS.findIndex(w=>t>=w.t0&&t<w.t0+w.d);
  mtext(t<TEND?String(idx+1).padStart(2,'0')+'/'+WORDS.length:'—',PAD,BY+42,21,fg,{align:'left',alpha:a,tr:.26});
  mtext('friedmann-media.com',W-PAD,BY+42,21,fg,{align:'right',alpha:a,tr:.26});
  /* lime timeline */
  ctx.save();ctx.globalAlpha=.85;ctx.fillStyle=LIME;
  ctx.fillRect(PAD,BY,(W-PAD*2)*cl(t/DUR),2);ctx.restore();
}

/* ---- end lockup ---- */
function endcard(t){
  const u=t-TEND, D=DUR-TEND;
  const a=Math.min(1,u/.10);
  const w1=mix(70,125,eoE(cl(u/1.05))), w2=mix(70,125,eoE(cl((u-.12)/1.05)));
  const f1=.86*W/(wAt('FRIEDMANN',100,125)/100), f2=.86*W/(wAt('MEDIA',100,125)/100);
  const yA=H*.455, yB=yA+f2*.92;
  vtext('FRIEDMANN',W/2,yA,f1,w1,INK,{alpha:a,tr:0});
  vtext('MEDIA',W/2,yB,f2,w2,INK,{alpha:Math.min(1,cl((u-.12)/.10)),tr:0});
  const rp=eo4(cl((u-.52)/.62));
  ctx.save();ctx.fillStyle=LIME;ctx.fillRect(86,yB+f2*.26,(W-172)*rp,6);ctx.restore();
  mtext('SPOTY · LOOKBOOKY · B-ROLL · BRANDING · WEB',W/2,yB+f2*.26+74,22,INK,
        {alpha:cl((u-.80)/.34)*.74,tr:.17,w:500});
  mtext('NAPÍŠTE MI',W/2,H-330,26,INK,{alpha:cl((u-1.10)/.34)*.9,tr:.34,w:500});
  /* the lime bar that swipes the lockup in */
  const sp=cl(u/.30), bh=460;
  if(sp<1){ctx.save();ctx.fillStyle=LIME;
    ctx.fillRect(0,mix(-bh,H,eio(sp)),W,bh);ctx.restore()}
}

/* ---------------- frame ---------------- */
function render(t,fr){
  ctx.setTransform(1,0,0,1,0,0); __d=0;
  const ph=phaseAt(t), P=PH[ph];
  const t0=ph===1?T1:ph===2?T2:-9;
  const wp=cl((t-t0)/WIPE), flipping=ph>0&&wp<1;
  const prev=PH[ph-1]||P;

  /* ground */
  if(flipping){ paperTint(fr,prev.bg);
    const rs=wipeRects(wp);
    ctx.save();ctx.fillStyle=P.bg;for(const r of rs)ctx.fillRect(r[0],r[1],r[2],r[3]);ctx.restore();
  } else paperTint(fr,P.bg);

  /* camera: slow breath + a small punch on every word onset */
  let pz=0;
  for(const wd of WORDS) if(t>=wd.t0) pz=Math.max(pz,(1-eo3(cl((t-wd.t0)/.56)))*.016);
  if(t>=TEND) pz=Math.max(pz,(1-eo3(cl((t-TEND)/.9)))*.022);
  const z=1+pz+.009*Math.sin(t*.70)+ (t>=TEND? cl((t-TEND)/(DUR-TEND))*.030 : 0);
  const dx=fbm(t*.11,3.7,2)*10, dy=fbm(1.3,t*.09,2)*12;
  ctx.save(); ctx.translate(W/2+dx,H/2+dy); ctx.scale(z,z); ctx.translate(-W/2,-H/2);

  if(t<TEND){
    const cur=WORDS.filter(wd=>t>=wd.t0&&t<wd.t0+wd.d+.001);
    for(const wd of cur){
      if(flipping&&wd.ph===ph){
        drawWord(wd,t,prev.fg,prev.bg);                 /* outside the wipe */
        const rs=wipeRects(wp);
        ctx.save();clipTo(rs);drawWord(wd,t,P.fg,P.bg);ctx.restore();
      } else drawWord(wd,t,P.fg,P.bg);
    }
  } else endcard(t);

  ctx.restore();

  hud(t,t<TEND?P.fg:INK);
  vign(P.dark?.34:.13,!!P.dark);
  grain(fr,P.dark?.055:.075);

  if(__d!==0) throw new Error('unbalanced save/restore @'+fr+' d='+__d);
}

/* ---------------- fonts ---------------- */
const ALLCH='nerobímlenpekévdáropyhbstťózčuklj.FRIEDMANMEDIASPOTYLKBRGWNÍŠwac0123456789/·—-:';
window.__READY=(async()=>{
  const jobs=[];
  for(let i=0;i<NW;i++) jobs.push(document.fonts.load('900 100px A'+i,ALLCH));
  for(let i=0;i<8;i++)  jobs.push(document.fonts.load('520 100px B'+i,ALLCH));
  jobs.push(document.fonts.load('400 100px M',ALLCH));
  jobs.push(document.fonts.load('500 100px MM',ALLCH));
  jobs.push(document.fonts.load('italic 500 100px PF',ALLCH));
  await Promise.all(jobs); await document.fonts.ready;
  for(const wd of WORDS){widths(wd.t);fsOf(wd)}
  widths('FRIEDMANN');widths('MEDIA');
  return true;
})();
