/* =================== S4 — ONE   7.10–9.30 =================== */
const CHOSEN=Math.floor(FIELD_R/2)*FIELD_C+Math.floor(FIELD_C/2)+1;
function S4(t,fr){
  const lt=t-7.10;
  paper();
  const fieldW=FIELD_C*CELLW, fieldH=FIELD_R*CELLH;
  const cc=CHOSEN%FIELD_C, cr=Math.floor(CHOSEN/FIELD_C);
  const chX=cc*CELLW+CELLW/2-fieldW/2, chY=cr*CELLH+CELLH/2-fieldH/2;
  const z0=Math.min(W/fieldW,H/fieldH)*1.02;
  const grey=eio(seg(lt,.04,.46));
  const push=eio(seg(lt,.62,1.52));
  const z=mix(z0,2.55,push)*mix(1,1.09,eio(seg(lt,1.45,2.20)));
  const oy=CY-36*eio(seg(lt,1.45,2.20));
  const j=jolt(lt,.62,5,.4);

  cam(()=>{
    ctx.save();
    ctx.translate(CX-fieldW/2-chX*push, CY-fieldH/2-chY*push);
    const order=S3order();
    for(let k=0;k<order.length;k++){
      const idx=order[k]; if(idx===CHOSEN) continue;
      const cx0=idx%FIELD_C, cy0=Math.floor(idx/FIELD_C);
      const v=1+(idx*7)%23, fade=mix(.82,1,((idx*5)%7)/6);
      ctx.save();
      ctx.translate(cx0*CELLW+CELLW/2, cy0*CELLH+CELLH/2);
      ctx.rotate(((idx*11)%7-3)*0.010);ctx.scale(.96,.96);
      if(grey<1){ctx.globalAlpha=fade*(1-grey);ctx.drawImage(tile(v,fieldTone(idx)),-TW/2,-TH/2);}
      ctx.globalAlpha=fade*grey*mix(1,.26,push);
      ctx.drawImage(tile(v,GREY),-TW/2,-TH/2);
      ctx.restore();
    }
    // the chosen one — raster far out, real ink once we push in
    const CV=1+(CHOSEN*7)%23, vecP=eio(seg(lt,.72,1.06));
    ctx.save();
    ctx.translate(cc*CELLW+CELLW/2, cr*CELLH+CELLH/2);ctx.scale(.96,.96);
    if(vecP<1){ctx.globalAlpha=1-vecP;ctx.drawImage(tile(CV,INK),-TW/2,-TH/2);}
    if(vecP>0){
      ctx.save();ctx.translate(-TW/2,-TH/2);
      const vs=portrait(10,8,TW-20,TH-16,CV);
      ctx.globalAlpha=vecP*.42;ctx.save();ctx.translate(4,-3);
      for(const st of vs) inkStroke(st.pts,1,Math.max(st.w,1.1),LIME,{variant:st.i+1,bleed:false,alpha:vecP*.42});
      ctx.restore();
      for(const st of vs) inkStroke(st.pts,1,Math.max(st.w,1.1),INK,{variant:st.i+1,alpha:vecP});
      ctx.restore();}
    ctx.restore();
    // selection marquee
    const sel=seg(lt,.30,.62);
    if(sel>0){const e=eob(sel,2.2), sc=mix(2.2,1,e);
      ctx.save();ctx.translate(cc*CELLW+CELLW/2, cr*CELLH+CELLH/2);ctx.scale(sc,sc);
      ctx.globalAlpha=clamp(sel*3);
      ctx.strokeStyle=LIME;ctx.lineWidth=5/Math.max(z,.3);
      const hw=CELLW*.47, hh=CELLH*.47; ctx.strokeRect(-hw,-hh,hw*2,hh*2);
      ctx.fillStyle=LIME;const hs=15/Math.max(z,.3);
      [[-hw,-hh],[hw,-hh],[-hw,hh],[hw,hh]].forEach(([x,y])=>ctx.fillRect(x-hs/2,y-hs/2,hs,hs));
      ctx.restore();}
    ctx.restore();
  },{s:z,oy,x:j.x,y:j.y,r:j.r});

  slug('04 — HUMAN','SELECTED 0001 / 1000',1,INK);
  const hp=seg(lt,.86,1.70);
  if(hp>0){plate(1400,440,clamp(hp*2.5));
    headline(['A HAND','CHOOSES ONE.'],92,1584,112,hp,INK,.16);}
  footrule(1,LIME,'004 / HUMAN TASTE');
}

/* =================== S5 — TOGETHER   9.30–11.60 =================== */
const PCOUNT=780, PSTEPS=120;
let TGT=null;
function tgt(){ if(TGT)return TGT; const C=cloud(); return TGT=C; }
function S5(t,fr){
  const lt=t-9.30;
  paper();
  const grow=clamp(seg(lt,.02,1.06));
  const steps=Math.max(6,Math.floor(12+108*eio(grow)));
  const morph=eio(seg(lt,1.18,2.02));
  const fade=clamp(1-seg(lt,2.10,2.30));
  const z=mix(1.24,1.0,eio(seg(lt,0,1.6)))*mix(1,1.09,eio(seg(lt,1.95,2.30)));
  const tt=lt*0.20, T=tgt();

  cam(()=>{
    ctx.save();ctx.globalCompositeOperation='multiply';
    for(let i=0;i<PCOUNT;i++){
      const q=rnd(i*101+13);
      const human=i%2===0;
      let x=mix(-120,W+120,q()), y=mix(-80,H+80,q());
      const bias=human?0.42:-0.42;
      const accent=q()<.11;
      const col=accent?INK:(human?MID:(q()<.5?LIME:COOL));
      const ti=Math.floor(q()*T.length);
      const offA=q()*TAU, offR=mix(5,46,q()), spd=mix(9,13,q());
      const lw=accent?2.5:(human?mix(0.8,2.2,q()):mix(1.2,3.2,q()));
      const al=accent?.48:(human?mix(.16,.34,q()):mix(.26,.55,q()));
      const wMax=clamp(morph*1.25-q()*0.16);
      ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.globalAlpha=fade*al;
      ctx.beginPath();
      for(let st=0;st<steps;st++){
        const ang=fbm(N1,x/540+tt,y/540-tt,3)*TAU*1.75+bias;
        x+=Math.cos(ang)*spd; y+=Math.sin(ang)*spd+(human?-2:2);
        let px=x,py=y;
        if(wMax>0){
          const f=st/Math.max(steps-1,1);
          const P=T[(ti+Math.floor(f*26))%T.length];
          const w=Math.min(0.96,clamp(wMax*(0.80+0.20*f)*1.25));
          px=mix(px,P.x+Math.cos(offA+f*2.2)*offR,w);
          py=mix(py,P.y+Math.sin(offA+f*2.2)*offR,w);
        }
        st?ctx.lineTo(px,py):ctx.moveTo(px,py);
      }
      ctx.stroke();
    }
    ctx.restore();
    if(morph>.42){ctx.save();
      drawPortrait(heroStrokes(),1,INK,{rough:1,bleed:false,alpha:clamp((morph-.42)/.40)*fade});
      ctx.restore();}
  },{s:z});

  slug('05 — TOGETHER','FLOW / '+String(steps).padStart(3,'0'),clamp(seg(lt,.1,.6))*fade,INK);
  const hp=seg(lt,.50,1.10)*fade;
  if(hp>0){ctx.save();ctx.globalAlpha=clamp(hp*2);
    mono(700,26,12);txt('N O T   A   R E P L A C E M E N T',CX,H-190,INK,'center');ctx.restore();}
  footrule(fade,MID,'005 / COLLABORATION');
}

/* =================== S6 — THE LINE   11.60–13.25 =================== */
function S6(t,fr){
  const lt=t-11.60;
  paper(); baseline(.05); crops(.40);
  slug('06','STATEMENT',1,INK);
  const mp=seg(lt,.02,.60);
  if(mp>0){const e=eox(mp);
    ctx.save();ctx.globalCompositeOperation='multiply';
    const sc=.40, px=CX-FB.x-FB.w/2, py=560-FB.y-FB.h/2;
    ctx.translate(CX,560);ctx.scale(sc,sc);ctx.translate(-CX,-CY);
    ctx.translate(CX-(FB.x+FB.w/2),CY-(FB.y+FB.h/2));
    ctx.save();ctx.translate(-30*(1-e)-20,0);
    drawPortrait(heroStrokes(),1,LIME,{bleed:false,alpha:e});ctx.restore();
    ctx.save();ctx.translate(30*(1-e)+20,0);
    drawPortrait(heroStrokes(),1,INK,{bleed:false,alpha:e});ctx.restore();
    ctx.restore();}

  const lines=['NEITHER','REPLACES','THE OTHER.'];
  const sz=fitW('THE OTHER.',200,0.82,-6);
  for(let i=0;i<3;i++){
    const p=seg(lt,.16+i*.21,.16+i*.21+.40); if(p<=0)continue;
    const e=eox(p), y=1220+i*sz*1.03;
    ctx.save();ctx.beginPath();ctx.rect(0,y-sz,W,sz*1.14);ctx.clip();
    font(900,sz,'Inter Display',-sz*.04);
    for(let k=2;k>0;k--){ctx.globalAlpha=clamp(p*3)*.10*(1-e);
      txt(lines[i],92+(1-e)*120*k,y+(1-e)*sz*.9,i===1?LIME:MID);}
    ctx.globalAlpha=clamp(p*3);
    txt(lines[i],92,y+(1-e)*sz*.9,INK);
    ctx.restore();
  }
  const rp=seg(lt,.96,1.32);
  if(rp>0){const e=eio(rp);
    ctx.save();ctx.globalCompositeOperation='multiply';
    ctx.fillStyle=LIME;ctx.fillRect(92,1540,(W-184)*e,9);
    ctx.fillStyle=INK;ctx.fillRect(92,1545,(W-184)*e*0.74,9);ctx.restore();}
  footrule(1,MID,'006 / THE POINT');
}

/* =================== S7 — LOCKUP   13.25–15.00 =================== */
function S7(t,fr){
  const lt=t-13.25;
  paper(); baseline(.045); crops(.38);
  const z=mix(1.10,1.0,eox(seg(lt,0,.9)))*mix(1,.975,eio(seg(lt,1.2,1.75)));
  const j=jolt(lt,.06,7,.3);
  cam(()=>{
    // one portrait printed twice, slightly out of register: human ink + machine lime
    const pp=seg(lt,.02,.78);
    if(pp>0){
      const e=eox(pp), sc=.84, cy=716;
      ctx.save();ctx.globalCompositeOperation='multiply';
      ctx.translate(CX,cy);ctx.scale(sc,sc);
      ctx.translate(-(FB.x+FB.w/2),-(FB.y+FB.h/2));
      ctx.save();ctx.translate(mix(-70,-13,e),mix(28,7,e));
      drawPortrait(heroStrokes(),clamp(pp*1.5),LIME,{bleed:false,alpha:clamp(pp*2)*.92});ctx.restore();
      ctx.save();ctx.translate(mix(70,13,e),mix(-28,-7,e));
      drawPortrait(heroStrokes(),clamp(pp*1.35),INK,{alpha:clamp(pp*2)});ctx.restore();
      ctx.restore();
    }
    // one line of type, the × set in lime between the words
    const h1=seg(lt,.52,1.06);
    if(h1>0){
      const e=eox(h1), base=1398;
      const S0=fitW('HUMAN × MACHINE',150,0.84,-4);
      font(900,S0,'Inter Display',-S0*.028);
      const wH=ctx.measureText('HUMAN ').width, wX=ctx.measureText('× ').width,
            wM=ctx.measureText('MACHINE').width, tot=wH+wX+wM;
      ctx.save();ctx.beginPath();ctx.rect(0,base-S0,W,S0*1.2);ctx.clip();
      ctx.globalAlpha=clamp(h1*3);
      const yy=base+(1-e)*S0*0.9, x0=CX-tot/2;
      txt('HUMAN',x0,yy,INK);
      txt('×',x0+wH,yy,LIME);
      txt('MACHINE',x0+wH+wX,yy,INK);
      ctx.restore();
    }
    const rp=seg(lt,.94,1.24);
    if(rp>0){ctx.save();ctx.globalAlpha=.85;ctx.fillStyle=MID;
      ctx.fillRect(CX-(W-300)/2*eio(rp),1456,(W-300)*eio(rp),3);ctx.restore();}
    const cp=seg(lt,1.04,1.44);
    if(cp>0){ctx.save();ctx.globalAlpha=clamp(cp*2)*.9;mono(600,25,9);
      txt('MADE TOGETHER',CX,1524,INK,'center');
      ctx.globalAlpha=clamp(seg(lt,1.20,1.60)*2)*.62;mono(500,20,6);
      txt('FRIEDMANN MEDIA — DIRECTION & GENERATIVE DESIGN',CX,1580,MID,'center');
      ctx.restore();}
  },{s:z,x:j.x,y:j.y,r:j.r});
  footrule(clamp(seg(lt,.5,1.0)),LIME,'007 / END');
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
  vign(.10);
  grain(fr,.05);
  if(__depth!==0) throw new Error('unbalanced save/restore at frame '+fr+' depth '+__depth);
}
window.__render=(fr)=>{render(fr/FPS,fr);return true;};
