import * as K from './kit.js';
import { screenSearch, screenProduct, screenListing } from './screens.js';

const CAM = K.CAM;
export function walk(ch,t,speed=6,amp=0.55){
  const p=t*speed;
  ch.userData.pose({legL:Math.sin(p)*amp,legR:-Math.sin(p)*amp,
    armL:-Math.sin(p)*amp*0.75,armR:Math.sin(p)*amp*0.75,armLz:0.1,armRz:-0.1});
  ch.position.y=Math.abs(Math.sin(p))*0.06;
}
export function idle(ch,t){
  ch.userData.pose({armLz:0.12,armRz:-0.12,armL:Math.sin(t*1.6)*0.05,armR:-Math.sin(t*1.6)*0.05});
  ch.position.y=Math.sin(t*1.9)*0.025;
}
const holdPhone = ch => ch.userData.pose({armL:-1.5,armR:-1.3,armLz:0.42,armRz:-0.42});

/* Every beat: { set, dur, update(lt, dur, cam, D, p, ctx) }.
   lt = seconds inside the beat, D = the set's userData, p = the beat's params. */
export const BEATS = {

  /* ---- the "before" room ---- */
  broke: { set:'room', dur:3.6, update(lt,dur,cam,D,p){
    const hero=D.hero; hero.position.set(-0.7,0,-1.4); hero.rotation.y=0.22;
    idle(hero,lt*0.6); hero.userData.setFace(p.face||'tired');
    hero.userData.pose({armL:-1.1,armR:-0.1,armLz:0.34,armRz:-0.16});
    D.wallet.visible=true; D.wallet.position.set(-0.52,1.72,0.46); D.wallet.rotation.set(0.5,0.2,-0.15);
    D.notes.forEach(n=>n.visible=false);
    K.aimLerp(cam, K.CAM([-0.4,2.5,-2.4],11.0,9,8), K.CAM([-0.6,2.6,-2.2],8.8,5,7), lt/dur);
  }},

  /* money rains into the same room — the "after" of the arc */
  cash_rain: { set:'room', dur:3.6, update(lt,dur,cam,D,p){
    const hero=D.hero; hero.position.set(-0.6,0,-1.4); hero.rotation.y=0.1;
    idle(hero,lt); hero.userData.setFace(p.face||'money');
    hero.userData.pose({armL:-0.15,armR:-0.15,armLz:-2.3,armRz:2.3});
    D.wallet.visible=false;
    D.notes.forEach((n,i)=>{
      n.visible=true;
      const ph=i*0.73, sp=1.5+((i*7)%5)*0.35;
      const y=6.6-((lt*sp+ph*3)%9);
      n.position.set(-4.2+((i*1.37)%7.4), y, -3.0+((i*0.91)%3.8));
      n.rotation.set(lt*2+ph, lt*1.6+ph, lt*0.9);
    });
    K.aimLerp(cam, K.CAM([-0.4,2.8,-2.2],10.4,8,8), K.CAM([-0.5,2.9,-2.1],9.0,3,7), lt/dur);
  }},

  /* ---- shop ---- */
  shop_browse: { set:'shop', dur:5.6, update(lt,dur,cam,D,p){
    const hero=D.hero, k=Math.min(1,lt/(dur*0.58));
    hero.position.set(K.lerp(6.6,2.35,K.ease(k)),0,K.lerp(1.6,-0.35,K.ease(k)));
    hero.rotation.y=K.lerp(-1.9,-1.30,K.ease(k));
    if(k<1){ walk(hero,lt,6.4); hero.userData.setFace('neutral'); }
    else { idle(hero,lt); hero.userData.setFace(p.face||'happy');
           hero.userData.pose({armL:-0.75,armR:-0.1,armLz:0.3,armRz:-0.12}); }
    K.aimLerp(cam, CAM([0.8,2.3,-1.0],14.5,16,10), CAM([0.5,2.5,-1.1],10.4,12,9), lt/dur);
  }},

  price_shock: { set:'shop', dur:6.8, update(lt,dur,cam,D,p){
    const hero=D.hero; hero.position.set(2.35,0,-0.35); hero.rotation.y=-1.30;
    idle(hero,lt); hero.userData.pose({armL:-0.9,armR:-0.1,armLz:0.32,armRz:-0.12});
    const turn = dur*0.33;
    hero.userData.setFace(lt<turn ? 'happy' : (p.face||'shocked'));
    D.tag.rotation.z = -0.12 + (lt>turn ? Math.sin(lt*15)*0.06*Math.max(0,1-(lt-turn)/1.6) : 0);
    if(lt < dur*0.44){
      K.aimLerp(cam, CAM([0.3,2.9,-1.2],8.0,14,8), CAM([1.12,3.02,-1.05],2.7,26,4), lt/(dur*0.44));
    } else {
      const k=Math.min(1,(lt-dur*0.47)/1.6);
      K.aimLerp(cam, CAM([2.3,3.0,-0.35],5.6,-18,7), CAM([2.3,3.05,-0.35],4.0,-12,5), k);
      if(lt<dur*0.47+0.7){ const sh=Math.sin(lt*44)*0.06; cam.position.x+=sh; cam.position.y+=sh*0.5; }
    }
  }},

  walk_away: { set:'shop', dur:2.6, update(lt,dur,cam,D,p){
    const hero=D.hero, k=Math.min(1,lt/(dur*0.85));
    hero.position.set(K.lerp(2.35,6.2,K.ease(k)),0,K.lerp(-0.35,2.0,K.ease(k)));
    hero.rotation.y=K.lerp(-1.30,0.9,K.ease(k));
    walk(hero,lt,5.2,0.45); hero.userData.setFace(p.face||'tired');
    K.aimLerp(cam, CAM([2.6,2.4,0.2],10.5,24,11), CAM([4.0,2.4,0.9],10.0,32,10), lt/dur);
  }},

  /* ---- street / phone ---- */
  phone_search: { set:'street', dur:4.0, update(lt,dur,cam,D,p,ctx){
    const hero=D.hero; hero.position.set(0,0,0); hero.rotation.y=0;
    idle(hero,lt); holdPhone(hero);
    hero.userData.setFace(lt<dur*0.3?(p.face||'tired'):'neutral');
    const ph=D.phone; ph.scale.setScalar(0.62); ph.position.set(0.05,2.25,0.92); ph.rotation.set(-0.14,0,0);
    ctx.screen('search'+(lt>dur*0.33?'1':'0'),
      screenSearch(lt>dur*0.33?Math.min(1,(lt-dur*0.33)/1.5):0, p.brand));
    K.aimLerp(cam, CAM([0,2.2,0.2],9.0,10,10), CAM([0.05,2.3,0.6],5.4,4,6), lt/dur);
  }},

  phone_price: { set:'street', dur:7.0, update(lt,dur,cam,D,p,ctx){
    const hero=D.hero; hero.position.set(0,0,0); hero.rotation.y=0;
    idle(hero,lt*0.8); holdPhone(hero);
    const ph=D.phone; ph.scale.setScalar(0.62);
    ph.position.set(0.05,2.25+(lt>dur*0.74?Math.abs(Math.sin((lt-dur*0.74)*8))*0.07:0),0.92);
    ph.rotation.set(-0.14,0,0);
    const flip = dur*0.4;
    const base={name:p.name||'Heavy Hoodie',color:p.color,brand:p.brand};
    ctx.screen(lt>flip?'res1':'res0', screenProduct(
      lt>flip ? {...base,price:p.price,cta:p.cta||'ORDER',highlight:true}
              : {...base,price:p.price,cta:'ADD TO CART',highlight:false}));
    hero.userData.setFace(lt>flip?(p.face||'money'):'shocked');
    if(lt<dur*0.43) K.aimLerp(cam, CAM([0.05,2.75,0.7],4.2,3,2), CAM([0.05,2.80,0.8],3.3,2,1), lt/(dur*0.43));
    else K.aimLerp(cam, CAM([0.05,2.80,0.8],3.3,2,1), CAM([0,2.3,0.3],6.4,8,8), (lt-dur*0.43)/(dur*0.57));
  }},

  phone_listing: { set:'street', dur:4.6, update(lt,dur,cam,D,p,ctx){
    const hero=D.hero; hero.position.set(0,0,0); hero.rotation.y=0;
    idle(hero,lt*0.8); holdPhone(hero);
    const ph=D.phone; ph.scale.setScalar(0.62); ph.position.set(0.05,2.25,0.92); ph.rotation.set(-0.14,0,0);
    const sold = lt > dur*0.5;
    ctx.screen(sold?'list1':'list0', screenListing({name:p.name||'Heavy Hoodie',
      price:p.price, color:p.color, brand:p.brand||'VINTED', status: sold?'SOLD':null}));
    hero.userData.setFace(sold?(p.face||'money'):'neutral');
    K.aimLerp(cam, CAM([0.05,2.75,0.7],4.0,3,2), CAM([0.05,2.78,0.8],3.4,2,1), Math.min(1,lt/1.6));
  }},

  friend_doubt: { set:'street', dur:5.0, update(lt,dur,cam,D,p){
    const hero=D.hero, fr=D.friend;
    fr.visible=true;
    hero.position.set(-1.5,0,0.4); hero.rotation.y=0.5;
    fr.position.set(1.7,0,0.4); fr.rotation.y=-0.5;
    idle(hero,lt); idle(fr,lt+1.1);
    hero.userData.setFace(p.heroFace||'smug');
    fr.userData.setFace(lt<dur*0.55?(p.friendFace||'angry'):'shocked');
    D.phone.scale.setScalar(0.0001);
    K.aimLerp(cam, CAM([0.1,2.4,0.4],10.5,4,9), CAM([0.1,2.5,0.5],9.0,-3,8), lt/dur);
  }},

  /* ---- warehouse ---- */
  warehouse: { set:'wh', dur:6.0, update(lt,dur,cam,D){
    D.boxes.forEach((b,i)=>{ b.position.x = -10.4 + ((i*2.3 + lt*2.8) % 20.7); });
    D.conv.userData.rollers.forEach(r=>r.rotation.z = -lt*5);
    D.workers.forEach((w,i)=>{
      w.userData.pose({armL:-1.1+Math.sin(lt*7+i)*0.5, armR:-1.1-Math.sin(lt*7+i)*0.5,
                       armLz:0.38, armRz:-0.38});
      w.position.y=Math.abs(Math.sin(lt*7+i))*0.05;
    });
    K.aimLerp(cam, CAM([-1.2,2.8,0.2],15.0,-20,8), CAM([1.2,2.8,0.2],13.0,12,7), lt/dur);
  }},

  /* ---- door ---- */
  delivery: { set:'door', dur:5.6, update(lt,dur,cam,D){
    D.hero.visible=false;
    const b=D.bigbox; b.visible=true;
    const fall=Math.min(1,lt/1.2);
    b.position.set(0, K.lerp(13,0.84,K.ease(fall)), -1.2);
    b.rotation.y=K.lerp(0.9,0.14,K.ease(fall));
    if(lt>1.2){ const a=Math.max(0,0.12-(lt-1.2)*0.10); b.position.y=0.84+Math.abs(Math.sin((lt-1.2)*20))*a; }
    D.items.forEach(h=>h.visible=false); D.sold.forEach(s=>s.visible=false);
    K.aimLerp(cam, CAM([0,3.6,-1.4],11.0,8,16), CAM([0,1.7,-1.4],7.2,6,9), Math.min(1,lt/2.8));
  }},

  unbox_sell: { set:'door', dur:4.6, update(lt,dur,cam,D,p){
    const n = p.items ?? 3, nSold = p.sold ?? 2;
    const hero=D.hero; hero.visible=true; hero.position.set(-2.9,0,1.4); hero.rotation.y=0.34;
    idle(hero,lt); hero.userData.setFace(p.face||'happy');
    const b=D.bigbox; b.position.set(0.6,0.84,-1.2); b.rotation.y=0.14;
    D.items.forEach((h,i)=>{
      if(i>=n){ h.visible=false; return; }
      const t0=0.4+i*0.7, on=lt>t0; h.visible=on;
      if(on){ const k=Math.min(1,(lt-t0)/0.55);
        h.position.set(K.lerp(0.6,-0.5+i*1.5,K.ease(k)),
                       K.lerp(1.3,2.5+Math.sin(lt*2.6+i)*0.07,K.ease(k)),
                       K.lerp(-1.2,0.5,K.ease(k)));
        h.rotation.y=0.12*(i-1); }
    });
    D.sold.forEach((s,i)=>{
      if(i>=nSold){ s.visible=false; return; }
      const t0=2.9+i*0.45, on=lt>t0; s.visible=on;
      if(on){ const k=Math.min(1,(lt-t0)/0.22);
        s.position.set(1.0+i*1.5,2.75,0.95); s.scale.setScalar(K.lerp(2.4,1,K.ease(k))); }
    });
    K.aimLerp(cam, CAM([-1.1,2.5,0.3],13.8,4,8), CAM([-0.9,2.6,0.4],12.2,2,7), Math.min(1,lt/2.2));
  }},

  profit: { set:'door', dur:3.4, update(lt,dur,cam,D,p){
    const hero=D.hero; hero.visible=true; hero.position.set(0,0,0.9); hero.rotation.y=0;
    idle(hero,lt); hero.userData.setFace(p.face||'money');
    hero.userData.pose({armL:-0.15,armR:-0.15,armLz:-2.35,armRz:2.35});
    D.bigbox.position.set(2.9,0.84,-1.2);
    D.items.forEach((h,i)=>{ h.visible=(i===0); if(i===0){ h.position.set(-2.7,2.3,0.2); h.rotation.y=0.2; } });
    D.sold.forEach(s=>s.visible=false);
    K.aimLerp(cam, CAM([-0.7,2.7,0.3],11.8,6,8), CAM([-0.6,2.8,0.5],10.6,2,7), Math.min(1,lt/2.4));
  }},

  /* ---- outro ---- */
  cta: { set:'cta', dur:3.8, update(lt,dur,cam,D,p){
    const hero=D.hero; hero.position.set(-0.4,0,1.4); hero.rotation.y=-0.08;
    idle(hero,lt); hero.userData.setFace(p.face||'smug');
    hero.userData.pose({armL:-0.2,armR:-0.1,armLz:-2.5,armRz:-0.12});
    D.sign.position.y = 5.9 + Math.sin(lt*2.2)*0.1;
    D.sign.rotation.z = Math.sin(lt*1.5)*0.012;
    D.conf.forEach(c=>{
      const d=c.userData, y=12-((lt*d.sp+d.ph)%14);
      c.position.set(d.x+Math.sin((lt+d.ph)*d.sw)*0.6, y, d.z);
      c.rotation.set(lt*2.5*d.sw, lt*2*d.sw, lt*1.5);
    });
    K.aimLerp(cam, CAM([0,3.5,-0.6],13.5,6,6), CAM([0,3.4,-0.4],12.2,2,5), Math.min(1,lt/3.4));
  }},
};
