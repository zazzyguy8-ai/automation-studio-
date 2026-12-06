/* ===================== SCENE 1 — IGNITION  0.00–2.10 ===================== */
function S1(t,fr){
  const lt=t;
  bg(CREAM);
  grid(.10,seg(lt,.05,.85));
  const zoom=mix(2.35,1.0,eox(seg(lt,.10,1.15)));
  const sk=shake(lt,.62,16);
  cam(()=>{
    const slideP=eox(seg(lt,.95,1.6));
    const WS=VERT?fitW('FRIEDMANN',220,0.86,-5):128;
    const mkX=VERT?CX:CX-mix(0,350,slideP), mkY=VERT?CY-40*U-mix(0,330,slideP):CY-40;
    const txX=VERT?CX:CX+130, txY=VERT?CY+120*U:CY;
    // expanding green ring on impact
    const rp=seg(lt,.60,1.25);
    if(rp>0&&rp<1){ctx.save();ctx.globalAlpha=(1-rp)*.55;ctx.strokeStyle=LIME;ctx.lineWidth=mix(26,2,rp)*U;
      ctx.beginPath();ctx.arc(CX,CY-40*U,mix(60,760,eo(rp,2))*U,0,7);ctx.stroke();ctx.restore();}
    // mark
    const mp=seg(lt,.06,.80);
    if(mp>0){
      const s=260*U*mix(.15,1,eob(mp,2.2));
      ctx.save();
      ctx.shadowColor='rgba(44,54,32,.18)';ctx.shadowBlur=60*U;ctx.shadowOffsetY=24*U;
      mark(mkX,mkY,s,CREAM,INK);
      ctx.restore();
      const tp=seg(lt,.70,1.25);
      if(tp>0&&tp<1){for(let i=0;i<10;i++){const a=i/10*6.283+.4,d=mix(140,560,eo(tp,2))*U;
        ctx.save();ctx.globalAlpha=(1-tp)*.8;ctx.translate(mkX+Math.cos(a)*d,mkY+Math.sin(a)*d);ctx.rotate(a);
        ctx.fillStyle=i%3?LIME:MID;ctx.fillRect(-18*U,-3*U,36*U,6*U);ctx.restore();}}
    }
    // wordmark
    const wp=seg(lt,1.00,1.70);
    if(wp>0){
      const L1=letters('FRIEDMANN',WS,900,-5*(VERT?WS/128:U));
      const L2=letters('MEDIA',WS,900,-5*(VERT?WS/128:U));
      drawLetters(L1,txX,txY-(VERT?WS*0.62:70),wp,{stag:.05,fill:INK,blur:20});
      drawLetters(L2,VERT?txX:txX-L1.width/2+L2.width/2,txY+(VERT?WS*0.62:70),seg(lt,1.12,1.82),{stag:.05,fill:MID,blur:20});
    }
    // mono subline typewriter
    const sp=seg(lt,1.48,1.95);
    if(sp>0){const s=VERT?'SPOTY · LOOKBOOKY · B-ROLL':'BRATISLAVA — SPOTY · LOOKBOOKY · B-ROLL · BRAND';
      mono(500,25*U,5.5*U);const shown=s.slice(0,Math.floor(s.length*sp));
      ctx.globalAlpha=.75;ctext(shown+(fr%6<3?'_':' '),txX,txY+(VERT?WS*1.5:190),INK);ctx.globalAlpha=1;}
  },{s:zoom*mix(1,1.55,ei(seg(lt,1.90,2.10),2.4)),x:sk.x,y:sk.y,r:sk.r});
  ticks(.18);
  // closing wipe
  const cw=seg(lt,1.94,2.10);
  if(cw>0){ctx.fillStyle=INK;ctx.fillRect(0,H/2-eo(cw,2)*H/2,W,eo(cw,2)*H);}
  flash(lt,.60,WHITE,.09,.85);
}

/* ===================== SCENE 2 — KINETIC TYPE  2.10–4.20 ================== */
function word(t,t0,t1,txt,bgc,fgc,mode,idx){
  const p=seg(t,t0,t1); if(p<=0||p>=1)return;
  bg(bgc);
  const sk=shake(t,t0,22,.26);
  const zin=mix(1.55,1.0,eox(clamp((t-t0)/.34)))*mix(1,1.14,ei(clamp((t-t1+.18)/.18),2));
  cam(()=>{
    grid(bgc===INK?.09:.08,1,160,bgc===INK?CREAM:INK);
    if(mode===0){ // bar sweep behind
      const bp=seg(t,t0+.04,t0+.42), BF=(VERT?fitW(txt,330,0.88,-9):240)/240;
      ctx.fillStyle=LIME;ctx.fillRect(CX-900*eo(bp,3),CY-26*BF,1800*eo(bp,3),156*BF);
    }
    if(mode===2){ // horizontal slice assembly
      const SS=VERT?fitW(txt,330,0.84,-6):228, kB=SS/228;
      const bands=[[-168*kB,126*kB],[-42*kB,62*kB],[20*kB,86*kB]];
      for(let s=0;s<3;s++){
        const sp=clamp((p*1.45-s*.10)/.46), e=eox(sp), d=(s%2?1:-1)*(1-e)*1500*U;
        if(sp<=0)continue;
        ctx.save();ctx.beginPath();ctx.rect(0,H/2+bands[s][0],W,bands[s][1]);ctx.clip();
        font(900,SS,'Inter Display',-6*kB);ctx.fillStyle=fgc;ctx.textAlign='center';ctx.textBaseline='alphabetic';
        for(let k=2;k>0;k--){ctx.globalAlpha=.07*(1-e);ctx.fillText(txt,CX+d*(1+k*.18),CY+80*kB);}
        ctx.globalAlpha=1;ctx.fillText(txt,CX+d,CY+80*kB);ctx.textAlign='left';ctx.restore();
      }
      mono(700,22*U,4*U);ctx.globalAlpha=.75*clamp(p*3);ctext('04 / 04',CX,CY-230*kB,fgc);ctx.globalAlpha=1;
      return;
    }
    const FS=VERT?fitW(txt,330,0.88,-9):(mode===1?215:240);
    const L=letters(txt,FS,900,-9*(VERT?FS/240:1));
    drawLetters(L,CX,CY+FS*0.30,clamp(p*2.0),{stag:.035,fill:fgc,blur:34,dir:mode===1?-1:1});
    // index chip
    mono(700,22*U,4*U);ctx.globalAlpha=.8;
    ctext(idx+' / 04',CX,CY-Math.max(200*U,FS*0.95),fgc);ctx.globalAlpha=1;
  },{s:zin,x:sk.x,y:sk.y,r:sk.r});
  flash(t,t0,bgc===INK?CREAM:LIME,.055,.30);
}
function S2(t,fr){
  bg(CREAM);
  word(t,2.10,2.64,'SPOTY',CREAM,INK,0,'01');
  word(t,2.64,3.12,'LOOKBOOKY',INK,CREAM,1,'02');
  word(t,3.12,3.58,'B-ROLL',LIME,INK,3,'03');
  word(t,3.58,4.20,'ZNAČKA',CREAM,INK,2,'04');
}

/* ===================== SCENE 3 — CARD COLLAGE  4.20–6.40 ================== */
function cardArt(x,y,w,h,kind,ph){
  ctx.save();rr(x,y,w,h,22);ctx.clip();
  if(kind===0){ // night-ride headlights
    const g=ctx.createLinearGradient(x,y,x,y+h);g.addColorStop(0,'#1D2615');g.addColorStop(1,'#3C4B28');
    ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
    for(let i=0;i<22;i++){const q=rnd(i*17+3);const lx=x+q()*w,ly=y+q()*h*.8,l=20+q()*120;
      ctx.globalAlpha=.25+q()*.5;ctx.fillStyle=i%4?LIME2:'#E8F0C8';ctx.fillRect(lx,ly,l*(1+ph),3);}
    ctx.globalAlpha=1;
    const r=ctx.createRadialGradient(x+w*.5,y+h*.55,4,x+w*.5,y+h*.55,w*.5);
    r.addColorStop(0,'rgba(240,255,200,.95)');r.addColorStop(1,'rgba(240,255,200,0)');
    ctx.fillStyle=r;ctx.fillRect(x,y,w,h);
  } else if(kind===1){ // duotone figure
    ctx.fillStyle=LIME;ctx.fillRect(x,y,w,h);
    ctx.fillStyle=INK;ctx.beginPath();ctx.arc(x+w/2,y+h*.30,w*.13,0,7);ctx.fill();
    rr(x+w*.30,y+h*.44,w*.40,h*.46,w*.14);ctx.fill();
    ctx.fillStyle=CREAM;ctx.fillRect(x,y+h*.78,w,4);
  } else if(kind===2){ // flatlay grid
    ctx.fillStyle=PAPER;ctx.fillRect(x,y,w,h);ctx.strokeStyle='rgba(44,54,32,.25)';ctx.lineWidth=1;
    for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(x+w*i/4,y);ctx.lineTo(x+w*i/4,y+h);ctx.stroke();
      ctx.beginPath();ctx.moveTo(x,y+h*i/4);ctx.lineTo(x+w,y+h*i/4);ctx.stroke();}
    ctx.fillStyle=MID;ctx.fillRect(x+w*.12,y+h*.3,w*.3,h*.4);
    ctx.fillStyle=LIME;ctx.beginPath();ctx.arc(x+w*.72,y+h*.5,w*.14,0,7);ctx.fill();
  } else { // scanline gradient
    const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,MID);g.addColorStop(1,INK);
    ctx.fillStyle=g;ctx.fillRect(x,y,w,h);
    ctx.globalAlpha=.16;ctx.fillStyle=CREAM;
    for(let i=0;i<h;i+=7)ctx.fillRect(x,y+i,w,2);
    ctx.globalAlpha=1;ctx.fillStyle=LIME;ctx.fillRect(x+w*.1,y+h*.72,w*.55,6);
  }
  ctx.restore();
}
function S3(t,fr){
  const lt=t-4.20;
  bg(PAPER);
  grid(.085,1,120);
  const cards=VERT?[
    {x:70,y:330,w:600,h:355,k:0,d:0.00,fx:-900,r:-.05},
    {x:300,y:740,w:470,h:580,k:1,d:0.07,fx:900,r:.04},
    {x:90,y:1380,w:520,h:330,k:3,d:0.14,fx:-900,r:.06},
    {x:700,y:220,w:330,h:230,k:2,d:0.21,fy:-800,r:.03},
    {x:620,y:1420,w:400,h:215,k:3,d:0.27,fy:900,r:-.04},
    {x:660,y:580,w:360,h:270,k:1,d:0.33,fx:900,r:-.07},
  ]:[
    {x:250,y:300,w:560,h:330,k:0,d:0.00,fx:-900,r:-.05},
    {x:880,y:200,w:400,h:500,k:1,d:0.07,fx:0,fy:-900,r:.04},
    {x:1340,y:330,w:470,h:300,k:3,d:0.14,fx:1000,r:.06},
    {x:420,y:700,w:360,h:250,k:2,d:0.21,fy:800,r:.03},
    {x:860,y:760,w:430,h:230,k:3,d:0.27,fy:900,r:-.04},
    {x:1370,y:690,w:380,h:280,k:1,d:0.33,fx:900,r:-.07},
  ];
  // camera: arrive -> drift -> push into card 2
  const push=seg(lt,1.20,1.95);
  const zoom=mix(1,3.1,eio(push));
  const tgt=cards[1];
  const fx=mix(W/2,tgt.x+tgt.w/2,eio(push)), fy=mix(H/2,tgt.y+tgt.h/2,eio(push));
  const drift=eio(seg(lt,.55,1.25));
  const sk=shake(lt,.05,10,.3);
  cam(()=>{
    for(let i=0;i<cards.length;i++){
      const c0=cards[i], p=clamp((lt-c0.d)/.62), e=eox(p);
      if(p<=0)continue;
      const dx=mix(c0.fx||0,0,e)+ (i%2?-1:1)*drift*60, dy=mix(c0.fy||0,0,e);
      ctx.save();
      ctx.translate(c0.x+c0.w/2+dx,c0.y+c0.h/2+dy);ctx.rotate(mix(c0.r*4,c0.r,e));
      const s=mix(.86,1,e)*(i===1?mix(1,1.06,push):1);ctx.scale(s,s);
      ctx.globalAlpha=clamp(p*2);
      ctx.shadowColor='rgba(40,50,28,.28)';ctx.shadowBlur=mix(90,34,e);ctx.shadowOffsetY=mix(50,16,e);
      rr(-c0.w/2,-c0.h/2,c0.w,c0.h,22);ctx.fillStyle=CREAM;ctx.fill();
      ctx.shadowColor='transparent';
      cardArt(-c0.w/2+8,-c0.h/2+8,c0.w-16,c0.h-16,c0.k,drift*.5);
      // label
      mono(700,18*U,3*U);ctx.globalAlpha=clamp(p*2)*.9;
      ctx.fillStyle=INK;ctx.fillText(String(i+1).padStart(2,'0'),-c0.w/2+16*U,-c0.h/2+30*U);
      ctx.restore();
    }
    ctx.globalAlpha=1;
  },{s:zoom*mix(1,1.3,ei(seg(lt,1.95,2.20),2)),ox:fx,oy:fy,x:sk.x,y:sk.y,r:sk.r*.4});
  // HUD
  const hp=seg(lt,.45,.95);
  if(hp>0&&lt<1.3){ctx.globalAlpha=clamp(hp)*clamp((1.3-lt)/.25);
    mono(600,22*U,5*U);ctext('ŤAHAJ · KLIKNUTÍM SA ZÁBER OTVORÍ',CX,H-80*U,INK);
    ctx.fillStyle=INK;ctx.globalAlpha*=.25;ctx.fillRect(CX-300*U,H-50*U,600*U,3);
    ctx.globalAlpha=clamp(hp);ctx.fillStyle=LIME;ctx.fillRect(CX-300*U,H-50*U,600*U*eio(seg(lt,.5,1.9)),3);
    ctx.globalAlpha=1;}
  // whip-pan out
  const wp=seg(lt,2.02,2.20);
  if(wp>0){ctx.save();ctx.globalAlpha=eo(wp,2);ctx.fillStyle=PAPER;ctx.fillRect(0,0,W,H);
    for(let i=0;i<40;i++){const q=rnd(i*13)();ctx.globalAlpha=eo(wp,2)*.5*q;ctx.fillStyle=i%2?MID:LIME;
      ctx.fillRect(0,q*H,W,2+q*10);}ctx.restore();}
  flash(lt,2.02,WHITE,.07,.45);
}
