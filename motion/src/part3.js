/* ===================== SCENE 4 — SPEED BURST  6.40–8.50 ================== */
function S4(t,fr){
  const lt=t-6.40;
  const inv=lt>1.45;
  bg(inv?INK:PAPER);
  const vx=CX+mix(240*U,0,eio(seg(lt,0,1.2))), vy=H*.56;
  // radial guides
  ctx.save();ctx.globalAlpha=.10;ctx.strokeStyle=inv?CREAM:INK;ctx.lineWidth=1;
  for(let i=0;i<48;i++){const a=i/48*6.283;ctx.beginPath();ctx.moveTo(vx,vy);
    ctx.lineTo(vx+Math.cos(a)*2600,vy+Math.sin(a)*2600);ctx.stroke();}ctx.restore();

  const zoom=mix(1,2.6,ei(seg(lt,.15,1.45),1.9))*mix(1,.55,eio(seg(lt,1.45,1.95)));
  const sk=shake(lt,.20,14,.5);
  cam(()=>{
    const N=165, out=seg(lt,.05,1.42), suck=seg(lt,1.42,1.90);
    for(let i=0;i<N;i++){
      const q=rnd(i*7919+5);
      const a=q()*6.283, spd=.55+q()*.70, wid=(.010+Math.pow(q(),1.6)*.085);
      const kind=q(), delay=Math.pow(q(),1.25)*.62;
      let p=clamp((out-delay)/(1-delay)*spd*1.45);
      p=eo(p,1.6);
      if(suck>0)p=mix(p,0,eio(suck)*(.55+q()*.45));
      if(p<=0.001)continue;
      const r0=40+p*1150*(0.35+q()*1.15), len=(150+q()*760)*(0.25+p*1.2);
      const col=[LIME,INK,LIME2,MID,'#8FAE2E',LIME,INK,LIME2][i%8];
      ctx.save();ctx.globalAlpha=clamp(.22+p*.9)*(suck>0?1-eio(suck)*.4:1);
      ctx.fillStyle=col;
      ctx.beginPath();
      const a1=a-wid/2,a2=a+wid/2, r1=r0, r2=r0+len;
      if(kind>.72){ // arrow-ish shard
        ctx.moveTo(vx+Math.cos(a1)*r1,vy+Math.sin(a1)*r1);
        ctx.lineTo(vx+Math.cos(a)*r2,vy+Math.sin(a)*r2);
        ctx.lineTo(vx+Math.cos(a2)*r1,vy+Math.sin(a2)*r1);
      } else {
        ctx.moveTo(vx+Math.cos(a1)*r1,vy+Math.sin(a1)*r1);
        ctx.lineTo(vx+Math.cos(a1)*r2,vy+Math.sin(a1)*r2);
        ctx.lineTo(vx+Math.cos(a2)*r2,vy+Math.sin(a2)*r2);
        ctx.lineTo(vx+Math.cos(a2)*r1,vy+Math.sin(a2)*r1);
      }
      ctx.closePath();ctx.fill();ctx.restore();
    }
    // centre pictogram
    const pp=clamp(seg(lt,.02,.30))*(1-eio(seg(lt,1.30,1.60)));
    if(pp>0){ctx.save();ctx.globalAlpha=pp;ctx.fillStyle=inv?CREAM:INK;ctx.translate(vx,vy);
      const s=mix(.5,1,eob(seg(lt,.02,.42)));ctx.scale(s,s);
      const g=1.1*U;ctx.scale(g,g);ctx.beginPath();ctx.arc(0,-98,30,0,7);ctx.fill();
      rr(-34,-58,68,96,18);ctx.fill(); ctx.fillRect(-30,34,22,86); ctx.fillRect(8,34,22,86);
      ctx.restore();}
  },{s:zoom,ox:vx,oy:vy,x:sk.x,y:sk.y,r:sk.r*.3});

  // payoff line
  const tp=seg(lt,1.50,1.94);
  if(tp>0){
    const PS=VERT?fitW('RÝCHLO. ČISTO.',200,0.86,-1):96;
    const L=letters('RÝCHLO. ČISTO.',PS,900,-1);
    drawLetters(L,CX,CY-PS*0.12,clamp(tp*1.8),{stag:.03,fill:CREAM,blur:26});
    const L2=letters('NA MIERU.',PS,900,-1);
    drawLetters(L2,CX,CY+PS*1.06,clamp(seg(lt,1.60,2.02)*1.8),{stag:.03,fill:LIME,blur:26});
  }
  flash(lt,1.42,LIME,.1,.65);
  flash(lt,0.04,WHITE,.07,.55);
}

/* ===================== SCENE 5 — SERVICE GRID  8.50–11.00 ================ */
const SVC=[['01','REKLAMNÉ SPOTY'],['02','SOCIAL-FIRST & UGC'],['03','PRODUKTOVÉ VIZUÁLY'],['04','LOOKBOOKY'],
           ['05','B-ROLL & ATMOSFÉRA'],['06','KONCEPTY'],['07','BRANDING & IDENTITA'],['08','WEB A PRODUKT']];
function S5(t,fr){
  const lt=t-8.50;
  bg(CREAM);
  const cols=VERT?2:4, rows=VERT?4:2, gw=VERT?960:1660, gh=VERT?1180:560,
        gx=(W-gw)/2, gy=VERT?430:240, cw=gw/cols, ch=gh/rows;
  const hero=4; // tile 05
  const zp=eio(seg(lt,1.20,1.85)), back=eio(seg(lt,2.02,2.34));
  const ZM=VERT?2.5:3.35;
  const z=mix(1,ZM,zp)*mix(1,1/ZM*1.25,back);
  const hx=gx+(hero%cols)*cw+cw/2, hy=gy+Math.floor(hero/cols)*ch+ch/2;
  const ox=mix(CX,hx,zp-back*zp), oy=mix(CY,hy,zp-back*zp);
  const sk=shake(lt,1.20,9,.3);
  cam(()=>{
    // header
    const hp=seg(lt,0,.38);
    if(hp>0){const L=letters('ČO VIEM DODAŤ',VERT?fitW('ČO VIEM DODAŤ',200,0.84,-1):92,900,-1);
      drawLetters(L,CX,VERT?300:168,clamp(hp*1.6),{stag:.03,fill:INK,blur:18});}
    // frame lines
    ctx.save();ctx.globalAlpha=.3*clamp(seg(lt,.02,.42));ctx.strokeStyle=INK;ctx.lineWidth=1.5*U;
    const ep=eio(seg(lt,.02,.56));
    for(let i=0;i<=cols;i++){ctx.beginPath();ctx.moveTo(gx+i*cw,gy);ctx.lineTo(gx+i*cw,gy+gh*ep);ctx.stroke();}
    for(let j=0;j<=rows;j++){ctx.beginPath();ctx.moveTo(gx,gy+j*ch);ctx.lineTo(gx+gw*ep,gy+j*ch);ctx.stroke();}
    ctx.restore();
    for(let i=0;i<8;i++){
      const r=Math.floor(i/cols), cI=i%cols, x=gx+cI*cw, y=gy+r*ch;
      const p=clamp((lt-.12-i*.05)/.46), e=eox(p); if(p<=0)continue;
      ctx.save();ctx.globalAlpha=clamp(p*2.2);
      ctx.translate(x+cw/2,y+ch/2);ctx.scale(mix(.82,1,e),mix(.82,1,e));ctx.translate(-cw/2,-ch/2);
      if(i===hero){ctx.globalAlpha=clamp(p*2.2);ctx.fillStyle=LIME;
        const fp=eio(seg(lt,1.05,1.55));ctx.fillRect(6,ch-6-(ch-12)*mix(0,1,fp),cw-12,(ch-12)*mix(0,1,fp));}
      mono(700,(VERT?28:22)*U,4*U);ctx.fillStyle=i===hero?INK:MID;ctx.globalAlpha=clamp(p*2.2)*.85;
      ctx.fillText(SVC[i][0],(VERT?34:28)*U,(VERT?62:52)*U);
      ctx.globalAlpha=clamp(p*2.2);
      font(800,(i===hero?33:30)*U*(VERT?1.62:1),'Inter Display',-.6);ctx.fillStyle=INK;
      const words=SVC[i][1].split(' ');let line='',ly=(VERT?126:112)*U,LH=40*U*(VERT?1.62:1);
      for(const w of words){const test=line?line+' '+w:w;
        if(ctx.measureText(test).width>cw-60*U){ctx.fillText(line,28*U,ly);ly+=LH;line=w;}else line=test;}
      ctx.fillText(line,28*U,ly);
      // mini bar
      ctx.globalAlpha=clamp(p*2.2)*.5;ctx.fillStyle=INK;ctx.fillRect(28*U,ch-44*U,mix(20,cw-56*U,e),3);
      ctx.restore();
    }
    ctx.globalAlpha=1;
  },{s:z,ox,oy,x:sk.x,y:sk.y,r:sk.r*.3});
  ticks(.16);
  // collapse out
  const cp=seg(lt,2.30,2.50);
  if(cp>0){ctx.save();ctx.fillStyle=INK;const h=eo(cp,2.2)*H;
    ctx.fillRect(0,H/2-h/2,W,h);ctx.restore();}
  flash(lt,1.20,WHITE,.07,.45);
}

/* ===================== SCENE 6 — CIRCLE / NUMBERS  11.00–12.80 =========== */
function S6(t,fr){
  const lt=t-11.00;
  bg(INK);
  // rotating marquee ring
  ctx.save();ctx.globalAlpha=.16;ctx.translate(CX,CY);ctx.rotate(lt*.5);
  mono(700,30*U,10*U);ctx.fillStyle=CREAM;
  const s='FRIEDMANN MEDIA · ';const R0=Math.min(W,H)*0.482;
  for(let i=0;i<40;i++){const a=i/40*6.283;ctx.save();ctx.rotate(a);ctx.translate(0,-R0);
    ctx.fillText(s[i%s.length],0,0);ctx.restore();}
  ctx.restore();
  const grow=eox(seg(lt,.02,.60)), shrink=eio(seg(lt,1.46,1.80));
  const R1=mix(0,Math.min(W,H)*0.435,grow)*mix(1,0,shrink);
  ctx.save();ctx.beginPath();ctx.arc(CX,CY,Math.max(R1,0),0,7);ctx.clip();
  ctx.fillStyle=LIME;ctx.fillRect(0,0,W,H);
  // scanline texture
  ctx.globalAlpha=.10;ctx.fillStyle=INK;for(let y=0;y<H;y+=8)ctx.fillRect(0,y+((fr*2)%8),W,3);
  ctx.globalAlpha=1;
  // counters
  const items=[['08–30','SEKÚND'],['3','FORMÁTY'],['48','HODÍN']];
  for(let i=0;i<3;i++){
    const p=clamp((lt-.30-i*.12)/.55);if(p<=0)continue;
    const CS=VERT?104:74, y=CY-CS*1.62+i*CS*1.60;
    ctx.globalAlpha=clamp(p*2);
    font(900,VERT?104:74,'Inter Display',-2);ctx.textAlign='right';ctx.textBaseline='middle';
    let v=items[i][0];
    if(i===1)v=String(Math.round(mix(0,3,eox(p))));
    if(i===2)v=String(Math.round(mix(0,48,eox(p))));
    ctx.fillStyle=INK;ctx.fillText(v,CX+(VERT?14:10),y);
    mono(600,VERT?28:24,VERT?6:5);ctx.textAlign='left';ctx.fillText(items[i][1],CX+(VERT?50:40),y+5);
    ctx.textAlign='left';
  }
  ctx.globalAlpha=1;ctx.restore();
  // ring stroke
  if(R1>2){ctx.save();ctx.strokeStyle=CREAM;ctx.lineWidth=3*U;ctx.globalAlpha=.9;
    ctx.beginPath();ctx.arc(CX,CY,R1,0,7);ctx.stroke();ctx.restore();}
  flash(lt,.02,CREAM,.08,.4);
}

/* ===================== SCENE 7 — END LOCKUP  12.80–15.00 ================= */
function S7(t,fr){
  const lt=t-12.80;
  bg(CREAM);
  grid(.09,eio(seg(lt,.05,.9)));
  const zoom=mix(1.9,1.0,eox(seg(lt,0,.85)))*mix(1,.94,eio(seg(lt,1.70,2.20)));
  const sk=shake(lt,.10,12,.26);
  cam(()=>{
    const mp=seg(lt,.02,.55);
    const mX=VERT?CX:CX-430, mY=VERT?CY-330*U:CY-110, tX=VERT?CX:CX+110, tY=VERT?CY-10*U:CY;
    ctx.save();ctx.shadowColor='rgba(44,54,32,.20)';ctx.shadowBlur=50*U;ctx.shadowOffsetY=20*U;
    mark(mX,mY,(VERT?180:150)*U*mix(.3,1,eob(mp,2.0)),CREAM,INK);ctx.restore();
    const ES=VERT?fitW('FRIEDMANN',210,0.86,-4):112;
    const L1=letters('FRIEDMANN',ES,900,-4);
    drawLetters(L1,tX,tY-ES*0.62,seg(lt,.18,.78),{stag:.035,fill:INK,blur:18});
    const L2=letters('MEDIA',ES,900,-4);
    drawLetters(L2,VERT?tX:tX-L1.width/2+L2.width/2,tY+ES*0.54,seg(lt,.28,.88),{stag:.035,fill:MID,blur:18});
    // CTA pill + cursor
    const pw=(VERT?440:360)*U,phh=(VERT?104:86)*U,px=CX-pw/2,py=tY+(VERT?ES*1.5:190);
    const cp=seg(lt,.72,1.12);
    if(cp>0){
      const click=seg(lt,1.42,1.60), press=click>0&&click<1?1-Math.sin(click*Math.PI)*.06:1;
      ctx.save();ctx.globalAlpha=clamp(cp*2);
      ctx.translate(px+pw/2,py+phh/2);ctx.scale(mix(.8,1,eob(cp,2))*press,mix(.8,1,eob(cp,2))*press);
      rr(-pw/2,-phh/2,pw,phh,phh/2);ctx.fillStyle=click>0?LIME:INK;ctx.fill();
      font(800,(VERT?37:30)*U,'Inter Display',1.5);ctext('NAPÍŠTE MI',0,2*U,click>0?INK:CREAM);
      ctx.restore();
      // ripple
      if(click>0&&click<1){ctx.save();ctx.globalAlpha=(1-click)*.5;ctx.strokeStyle=INK;ctx.lineWidth=4;
        ctx.beginPath();ctx.arc(CX,py+phh/2,mix(60,320,eo(click,2))*U,0,7);ctx.stroke();ctx.restore();}
      // cursor
      const cm=seg(lt,.95,1.45);
      if(cm>0){const cx=mix(CX+420*U,CX+54*U,eio(cm)), cy=mix(py+phh/2+330*U,py+phh/2+22*U,eio(cm));
        ctx.save();ctx.translate(cx,cy);ctx.fillStyle=INK;ctx.strokeStyle=CREAM;ctx.lineWidth=3;ctx.scale(U*1.15,U*1.15);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,34);ctx.lineTo(9,26);ctx.lineTo(15,40);
        ctx.lineTo(21,37);ctx.lineTo(15,23);ctx.lineTo(26,22);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();}
    }
    const up=seg(lt,1.62,2.00);
    if(up>0){mono(600,(VERT?30:26)*U,8*U);ctx.globalAlpha=clamp(up*2)*.8;
      ctext('FRIEDMANN-MEDIA.COM',CX,py+phh+(VERT?130:120)*U,INK);ctx.globalAlpha=1;}
  },{s:zoom,x:sk.x,y:sk.y,r:sk.r});
  ticks(.18);
  const fo=seg(lt,2.08,2.20);
  if(fo>0){ctx.save();ctx.globalAlpha=eo(fo,2);ctx.fillStyle=CREAM;ctx.fillRect(0,0,W,H);ctx.restore();}
  flash(lt,1.42,WHITE,.09,.55);
}

/* ===================== MAIN ===================== */
function render(t,fr){
  ctx.setTransform(1,0,0,1,0,0);
  if(t<2.10) S1(t,fr);
  else if(t<4.20) S2(t,fr);
  else if(t<6.40) S3(t,fr);
  else if(t<8.50) S4(t,fr);
  else if(t<11.00) S5(t,fr);
  else if(t<12.80) S6(t,fr);
  else S7(t,fr);
  vign(.085);
  grain(fr,.042);
}
window.__render=(fr)=>{render(fr/FPS,fr);return true;};
