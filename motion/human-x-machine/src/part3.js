/* =================== S4 — ONE   7.10–9.30 =================== */
const CHOSEN=Math.floor(FIELD_R/2)*FIELD_C+Math.floor(FIELD_C/2)+2;
function S4(t,fr){
  const lt=t-7.10;
  paper();
  const fieldW=FIELD_C*CELL, fieldH=FIELD_R*CELL;
  const cc=CHOSEN%FIELD_C, cr=Math.floor(CHOSEN/FIELD_C);
  const chX=cc*CELL+CELL/2-fieldW/2, chY=cr*CELL+CELL/2-fieldH/2;

  const grey=eio(seg(lt,.04,.46));
  const push=eio(seg(lt,.62,1.52));
  const z=mix(0.255,2.9,push)*mix(1,1.10,eio(seg(lt,1.45,2.20)));
  const ox=CX, oy=CY-40*eio(seg(lt,1.45,2.20));
  const j=jolt(lt,.62,5,.4);

  cam(()=>{
    ctx.save();
    ctx.translate(CX-fieldW/2 - chX*push, CY-fieldH/2 - chY*push);
    const order=S3order();
    for(let k=0;k<order.length;k++){
      const idx=order[k];
      if(idx===CHOSEN) continue;
      const cx0=idx%FIELD_C, cy0=Math.floor(idx/FIELD_C);
      // cull offscreen when zoomed in
      if(push>.5){
        const sx=(cx0*CELL+CELL/2 - chX*push), sy=(cy0*CELL+CELL/2 - chY*push);
        if(Math.abs(sx-fieldW/2-chX*0)>99999) {}
      }
      const v=1+(idx*7)%23, hue=((idx*13)%10)/9;
      const col= hue<.34?WARM : hue<.70?COOL : INK;
      const fade=mix(.55,1,((idx*5)%7)/6);
      ctx.save();
      ctx.translate(cx0*CELL+CELL/2, cy0*CELL+CELL/2);
      ctx.rotate(((idx*11)%7-3)*0.012);ctx.scale(.94,.94);
      if(grey<1){ctx.globalAlpha=fade*(1-grey);ctx.drawImage(tile(v,col),-CELL/2,-CELL/2);}
      ctx.globalAlpha=fade*grey*mix(1,.28,push);
      ctx.drawImage(tile(v,GREY),-CELL/2,-CELL/2);
      ctx.restore();
    }
    // the chosen one — raster tile far out, real vector once we push in
    const CV=1+(CHOSEN*7)%23, vecP=eio(seg(lt,.74,1.08));
    ctx.save();
    ctx.translate(cc*CELL+CELL/2, cr*CELL+CELL/2);ctx.scale(.94,.94);
    if(vecP<1){ctx.globalAlpha=1-vecP;ctx.drawImage(tile(CV,INK),-CELL/2,-CELL/2);}
    if(vecP>0){
      ctx.save();ctx.translate(-CELL/2,-CELL/2);
      const vp=markPts(26,26,CELL-52,CELL-52,CV);
      ctx.globalAlpha=vecP*.40;ctx.save();ctx.translate(3,-2.5);
      inkStroke(vp,1,26,WARM,{variant:CV,bleed:false});ctx.restore();
      ctx.globalAlpha=vecP;inkStroke(vp,1,26,INK,{variant:CV});
      ctx.restore();}
    ctx.restore();
    // selection marquee
    const sel=seg(lt,.30,.62);
    if(sel>0){const e=eob(sel,2.2), s=mix(2.2,1,e);
      ctx.save();ctx.translate(cc*CELL+CELL/2, cr*CELL+CELL/2);ctx.scale(s,s);
      ctx.globalAlpha=clamp(sel*3);
      ctx.strokeStyle=WARM;ctx.lineWidth=5/Math.max(z,.3);
      const hw=CELL*.46;ctx.strokeRect(-hw,-hw,hw*2,hw*2);
      ctx.fillStyle=WARM;const hs=15/Math.max(z,.3);
      [[-hw,-hw],[hw,-hw],[-hw,hw],[hw,hw]].forEach(([x,y])=>ctx.fillRect(x-hs/2,y-hs/2,hs,hs));
      ctx.restore();}
    ctx.restore();
  },{s:z,ox,oy,x:j.x,y:j.y,r:j.r});

  slug('04 — HUMAN','SELECTED 0001 / 1000',1,INK);
  const hp=seg(lt,.86,1.70);
  if(hp>0){
    plate(1352,440,clamp(hp*2.5));
    headline(['A HAND','CHOOSES ONE.'],92,1572,112,hp,WARM,.16);
  }
  footrule(1,WARM,'004 / HUMAN TASTE');

}

/* =================== S5 — TOGETHER (braid)   9.30–11.60 ============ */
const PCOUNT=640, PSTEPS=120;
function S5(t,fr){
  const lt=t-9.30;
  paper();
  const grow=clamp(seg(lt,.02,1.06));
  const steps=Math.max(6,Math.floor(12+108*eio(grow)));
  const morph=eio(seg(lt,1.18,2.02));
  const fade=clamp(1-seg(lt,2.10,2.30));
  const z=mix(1.26,1.0,eio(seg(lt,0,1.6)))*mix(1,1.10,eio(seg(lt,1.95,2.30)));
  const tt=lt*0.20;

  cam(()=>{
    ctx.save();ctx.globalCompositeOperation='multiply';
    for(let i=0;i<PCOUNT;i++){
      const q=rnd(i*101+13);
      const warm=i%2===0;
      let x=mix(-120,W+120,q()), y=mix(-80,H+80,q());
      const bias=warm?0.42:-0.42, col=warm?WARM:COOL;
      const u0=q(), span=0.05+q()*0.07;
      const offA=q()*TAU, offR=mix(6,64,q()), spd=mix(9,13,q());
      const lw=mix(1.0,3.2,q()), al=mix(.14,.42,q());
      const wMax=clamp(morph*1.25-q()*0.16);
      ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.globalAlpha=fade*al;
      ctx.beginPath();
      for(let st=0;st<steps;st++){
        const ang=fbm(N1,x/540+tt,y/540-tt,3)*TAU*1.75+bias;
        x+=Math.cos(ang)*spd; y+=Math.sin(ang)*spd+(warm?-2:2);
        let px=x,py=y;
        if(wMax>0){
          const f=st/Math.max(steps-1,1);
          const T=markAt(u0+f*span);
          const w=Math.min(0.96,clamp(wMax*(0.80+0.20*f)*1.25));
          px=mix(px,T[0]+Math.cos(offA+f*2.2)*offR,w);
          py=mix(py,T[1]+Math.sin(offA+f*2.2)*offR,w);
        }
        st?ctx.lineTo(px,py):ctx.moveTo(px,py);
      }
      ctx.stroke();
    }
    ctx.restore();
    if(morph>.42){ctx.save();
      inkStroke(hero(),1,86,INK,{rough:1,bleed:false,alpha:clamp((morph-.42)/.40)*fade});ctx.restore();}
  },{s:z});

  slug('05 — TOGETHER','FLOW / '+String(steps).padStart(3,'0'),clamp(seg(lt,.1,.6))*fade,INK);
  const hp=seg(lt,.50,1.10)*fade;
  if(hp>0){ctx.save();ctx.globalAlpha=clamp(hp*2);
    mono(700,26,12);txt('N O T   A   R E P L A C E M E N T',CX,H-190,INK,'center');ctx.restore();}
  footrule(fade,MIX,'005 / COLLABORATION');
}

/* =================== S6 — THE LINE   11.60–13.25 =================== */
function S6(t,fr){
  const lt=t-11.60;
  paper();
  baseline(.055);crops(.42);
  slug('06','STATEMENT',1,INK);
  // duotone mark, small, top
  const mp=seg(lt,.02,.60);
  if(mp>0){const e=eox(mp);
    ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=e;
    ctx.translate(CX,520);ctx.scale(.42,.42);ctx.translate(-CX,-CY);
    ctx.save();ctx.translate(-26*(1-e)-16,0);
    ctx.translate(CX-MX-MW/2,CY-MY-MH/2);inkStroke(hero(),1,86,WARM,{bleed:false});ctx.restore();
    ctx.save();ctx.translate(26*(1-e)+16,0);
    ctx.translate(CX-MX-MW/2,CY-MY-MH/2);inkStroke(hero(),1,86,COOL,{bleed:false});ctx.restore();
    ctx.restore();}

  const lines=['NEITHER','REPLACES','THE OTHER.'];
  const sz=fitW('THE OTHER.',200,0.82,-6);
  for(let i=0;i<3;i++){
    const p=seg(lt,.16+i*.21,.16+i*.21+.40); if(p<=0)continue;
    const e=eox(p), y=1180+i*sz*1.03;
    ctx.save();ctx.beginPath();ctx.rect(0,y-sz,W,sz*1.14);ctx.clip();
    font(900,sz,'Inter Display',-sz*.04);
    ctx.globalAlpha=clamp(p*3);
    // ghost echoes
    for(let k=2;k>0;k--){ctx.globalAlpha=clamp(p*3)*.10*(1-e);
      txt(lines[i],92+(1-e)*120*k,y+(1-e)*sz*.9,i===1?COOL:WARM);}
    ctx.globalAlpha=clamp(p*3);
    txt(lines[i],92,y+(1-e)*sz*.9,INK);
    ctx.restore();
  }
  // two rules
  const rp=seg(lt,.96,1.32);
  if(rp>0){const e=eio(rp);
    ctx.save();ctx.globalCompositeOperation='multiply';
    ctx.fillStyle=WARM;ctx.fillRect(92,1500,(W-184)*e,9);
    ctx.fillStyle=COOL;ctx.fillRect(92,1500+5,(W-184)*e*0.78,9);ctx.restore();}
  footrule(1,INK,'006 / THE POINT');
}

/* =================== S7 — LOCKUP   13.25–15.00 =================== */
function S7(t,fr){
  const lt=t-13.25;
  paper();
  baseline(.05);crops(.4);
  const z=mix(1.12,1.0,eox(seg(lt,0,.9)))*mix(1,.97,eio(seg(lt,1.2,1.75)));
  const j=jolt(lt,.06,8,.3);
  cam(()=>{
    // the × : two crossing ink strokes, multiply
    const xp=seg(lt,.04,.62);
    if(xp>0){
      const e=eox(xp), S=228, cxp=CX, cyp=848;
      ctx.save();ctx.globalCompositeOperation='multiply';
      const bar=(ang,col,off)=>{
        ctx.save();ctx.translate(cxp+off*(1-e)*2.2,cyp);ctx.rotate(ang);
        ctx.globalAlpha=clamp(xp*2);
        ctx.fillStyle=col;
        const w=S*mix(.4,1,e), h=44;
        ctx.beginPath();ctx.moveTo(-w,-h/2+9);ctx.quadraticCurveTo(0,-h/2-7,w,-h/2-2);ctx.lineTo(w,h/2-3);ctx.quadraticCurveTo(0,h/2+5,-w,h/2+11);ctx.closePath();
        ctx.filter='blur(4px)';ctx.globalAlpha=clamp(xp*2)*.25;ctx.fill();ctx.filter='none';
        ctx.globalAlpha=clamp(xp*2);ctx.fill();
        ctx.restore();};
      bar(-0.72,WARM,-120); bar(0.72,COOL,120);
      ctx.restore();
    }
    const WS=fitW('MACHINE',210,0.80,-6);
    const h1=seg(lt,.30,.86), h2=seg(lt,.42,.98);
    if(h1>0){ctx.save();ctx.beginPath();ctx.rect(0,1178-WS,W,WS*1.14);ctx.clip();
      font(900,WS,'Inter Display',-WS*.04);ctx.globalAlpha=clamp(h1*3);
      txt('HUMAN',CX,1178+(1-eox(h1))*WS,INK,'center');ctx.restore();}
    if(h2>0){ctx.save();ctx.beginPath();ctx.rect(0,1178+WS*1.02-WS,W,WS*1.14);ctx.clip();
      font(900,WS,'Inter Display',-WS*.04);ctx.globalAlpha=clamp(h2*3);
      txt('MACHINE',CX,1178+WS*1.02+(1-eox(h2))*WS,INK,'center');ctx.restore();}
    const rp=seg(lt,.86,1.16);
    if(rp>0){ctx.save();ctx.globalAlpha=.9;ctx.fillStyle=INK;
      ctx.fillRect(CX-(W-320)/2*eio(rp),1392,(W-320)*eio(rp),3);ctx.restore();}
    const cp=seg(lt,1.00,1.40);
    if(cp>0){ctx.save();ctx.globalAlpha=clamp(cp*2)*.85;mono(600,25,9);
      txt('MADE TOGETHER',CX,1468,INK,'center');
      ctx.globalAlpha=clamp(seg(lt,1.16,1.56)*2)*.6;mono(500,21,6);
      txt('FRIEDMANN MEDIA — DIRECTION & GENERATIVE DESIGN',CX,1528,INK,'center');
      ctx.restore();}
  },{s:z,x:j.x,y:j.y,r:j.r});
  footrule(clamp(seg(lt,.5,1.0)),MIX,'007 / END');
  const fo=seg(lt,1.62,1.75);
  if(fo>0){ctx.save();ctx.globalAlpha=eo(fo,2)*0;ctx.restore();}
}

/* =================== MAIN =================== */
let __depth=0;
const __s=CanvasRenderingContext2D.prototype.save, __r=CanvasRenderingContext2D.prototype.restore;
CanvasRenderingContext2D.prototype.save=function(){__depth++;return __s.call(this);};
CanvasRenderingContext2D.prototype.restore=function(){__depth--;return __r.call(this);};
function render(t,fr){
  ctx.setTransform(1,0,0,1,0,0);__depth=0;
  if(t<2.30) S1(t,fr);
  else if(t<4.60) S2(t,fr);
  else if(t<7.10) S3(t,fr);
  else if(t<9.30) S4(t,fr);
  else if(t<11.60) S5(t,fr);
  else if(t<13.25) S6(t,fr);
  else S7(t,fr);
  vign(.11);
  grain(fr,.055);
  if(__depth!==0) throw new Error('unbalanced save/restore at frame '+fr+' depth '+__depth);
}
window.__render=(fr)=>{render(fr/FPS,fr);return true;};
