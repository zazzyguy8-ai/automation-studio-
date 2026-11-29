import * as THREE from './three.module.js';
import { makeCharacter } from './character.js';
import * as K from './kit.js';

/* The channel mascot. Change it here and every episode follows. */
export const HERO = { skin:'#C98B5E', hoodie:'#F4EFE4', accent:'#E03131', pants:'#22252B',
  shoes:'#FFFFFF', gear:'cap', gearColor:'#E03131', gearAccent:'#22252B', face:'neutral' };

export const STAFF = { skin:'#D9A273', hoodie:'#E03131', accent:'#F4A62A', pants:'#2B2F36',
  shoes:'#22252B', gear:'cap', gearColor:'#F4A62A', gearAccent:'#E03131', face:'happy' };

export const FRIEND = { skin:'#8D5A3B', hoodie:'#15A8A0', accent:'#FFFFFF', pants:'#8C93A3',
  shoes:'#FF7A1A', gear:'beanie', gearColor:'#FFFFFF', gearAccent:'#15A8A0', face:'neutral' };

/* ---------------------------------------------------------------- shop */
export function shopSet(cfg){
  const g = new THREE.Group();
  const fl = K.plainBox(40,0.4,30,'#EDE4D6'); fl.position.y=-0.2; g.add(fl);
  const back = K.plainBox(40,14,0.6,'#F6E7E2'); back.position.set(0,7,-7); g.add(back);
  const st = K.plainBox(40,0.5,0.1,'#E6CFC7'); st.position.set(0,4.3,-6.68); g.add(st);
  const rail = K.box(13,0.08,0.08,'#D3D7DD',0.03); rail.position.set(0,3.3,-5.4); g.add(rail);
  [-1,1].forEach(sd=>{
    const unit=K.box(2.4,3.2,1.0,'#E7DCCB',0.08); unit.position.set(sd*6.4,1.6,-4.6); g.add(unit);
    for(let r=0;r<3;r++){
      const sh=K.plainBox(2.3,0.1,1.1,'#D3C5AE'); sh.position.set(sd*6.4,0.7+r*1.0,-4.6); g.add(sh);
      for(let q=-1;q<=1;q++){
        const f=K.box(0.6,0.5,0.7,['#E03131','#2BA84A','#F4A62A','#2E6BE6'][(r+q+3)%4],0.07);
        f.position.set(sd*6.4+q*0.72,1.0+r*1.0,-4.5); g.add(f);
      }
    }
  });
  ['#E03131','#2BA84A','#F4A62A','#9B51E0','#20A4A0','#E8529B'].forEach((c,i)=>{
    const h=K.hoodie(c,'#FFFFFF',0.58); h.position.set(-5.0+i*1.9,2.3,-5.35); g.add(h);
  });
  const ped = K.box(2.6,1.0,1.8,'#DCCFBE',0.1); ped.position.set(0,0.5,-1.4); g.add(ped);
  const stand = K.box(0.2,2.0,0.2,'#B9BEC7',0.06); stand.position.set(0,2.0,-1.4); g.add(stand);
  const star = K.hoodie(cfg.productColor,'#FFFFFF',1.0); star.position.set(0,2.85,-1.28); g.add(star);
  const tag = K.priceTag(cfg.shopPrice,'#FFFFFF','#E03131');
  tag.position.set(1.22,3.05,-1.05); tag.rotation.z=-0.12; g.add(tag);
  for(let i=-1;i<=1;i++){
    const l=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.4,0.3,14), K.mat('#FFF6D8'));
    l.position.set(i*3.4,5.6,-2.2); g.add(l);
  }
  const hero = makeCharacter(HERO); g.add(hero);
  g.userData={hero,star,tag};
  return g;
}

/* -------------------------------------------------------------- street */
export function streetSet(){
  const g=new THREE.Group();
  const grass=K.plainBox(80,0.4,60,K.C.grass); grass.position.y=-0.2; g.add(grass);
  const path=K.plainBox(80,0.1,5,'#C9C2B4'); path.position.set(0,0.03,2); g.add(path);
  const mall=K.box(16,7,6,'#F0E6DA',0.2); mall.position.set(-1,3.5,-9); g.add(mall);
  const door=K.plainBox(3.4,4.2,0.3,'#3C4049'); door.position.set(-1,2.1,-5.9); g.add(door);
  const band=K.box(16.4,1.2,6.4,'#D9CFC1',0.2); band.position.set(-1,6.6,-9); g.add(band);
  [[-8,6],[7,8],[11,-4]].forEach(([x,z])=>g.add(K.tree(x,z,1.3)));
  [[-7,8,-14,1.5],[6,9.5,-16,1.8],[0,11,-20,1.2]].forEach(a=>g.add(K.cloud(...a)));
  const hero=makeCharacter(HERO); g.add(hero);
  const friend=makeCharacter(FRIEND); friend.visible=false; g.add(friend);
  const ph=K.phone(()=>{}); g.add(ph);
  g.userData={hero,friend,phone:ph};
  return g;
}

/* ----------------------------------------------------------- warehouse */
export function warehouseSet(){
  const g=new THREE.Group();
  const floor=K.plainBox(60,0.4,40,'#C9CCD1'); floor.position.y=-0.2; g.add(floor);
  const wall=K.plainBox(60,16,0.8,K.C.red); wall.position.set(0,8,-9); g.add(wall);
  const line=K.plainBox(60,0.12,0.1,K.C.tape); line.position.set(0,0.06,3.6); g.add(line);
  const conv=K.conveyor(20,2.6); conv.position.set(0,1.5,-1); g.add(conv);
  const boxes=[];
  for(let i=0;i<9;i++){ const b=K.parcel(1.1,0.9,1.0); b.position.set(-9+i*2.3,2.15,0); g.add(b); boxes.push(b); }
  const sign=K.signBoard('KAKOBUY\nWAREHOUSE','#22252B','#FFFFFF',7,2.6);
  sign.position.set(0,5.9,-8.5); g.add(sign);
  const gate=K.plainBox(4.6,5,0.4,'#1B1E24'); gate.position.set(-9,2.5,-8.5); g.add(gate);
  const workers=[];
  [[-2.5,1],[2.5,-1]].forEach(([x,d])=>{
    const w=makeCharacter(STAFF); w.position.set(x,0,2.4); w.rotation.y=d*0.5; g.add(w); workers.push(w);
  });
  g.userData={conv,boxes,workers};
  return g;
}

/* ---------------------------------------------------------------- door */
export function doorSet(cfg){
  const g=new THREE.Group();
  const grass=K.plainBox(80,0.4,60,K.C.grass); grass.position.y=-0.2; g.add(grass);
  const house=K.box(14,8,8,'#F2C8D2',0.1); house.position.set(0,4,-7); g.add(house);
  const door=K.box(2.2,3.6,0.3,'#8A5A33',0.08); door.position.set(0,1.8,-2.95); g.add(door);
  const knob=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),K.mat('#E8C84A'));
  knob.position.set(0.75,1.9,-2.76); g.add(knob);
  [[-3.6,3.4],[3.6,3.4]].forEach(([x,y])=>{
    const w=K.box(1.9,1.9,0.24,'#FFFFFF',0.06); w.position.set(x,y,-2.95); g.add(w);
    const p=K.plainBox(0.12,1.9,0.26,'#FFFFFF'); p.position.set(x,y,-2.9); g.add(p);
  });
  const step=K.box(5,0.4,1.8,'#E8E2D6',0.06); step.position.set(0,0.2,-1.9); g.add(step);
  [[-9,4],[9,2]].forEach(([x,z])=>g.add(K.tree(x,z,1.4)));
  [[-8,8,-14,1.5],[7,9,-15,1.6]].forEach(a=>g.add(K.cloud(...a)));
  const hero=makeCharacter(HERO); g.add(hero);
  const bigbox=K.parcel(2.0,1.6,1.7,'KAKOBUY'); g.add(bigbox);
  const items=[];
  for(let i=0;i<4;i++){ const h=K.hoodie(cfg.productColor,'#FFFFFF',0.6); h.visible=false; g.add(h); items.push(h); }
  const sold=[];
  for(let i=0;i<3;i++){ const s=K.textPanel(1.5,0.7,{bg:'#E03131',fg:'#FFFFFF',text:'SOLD',radius:0.2});
    s.visible=false; g.add(s); sold.push(s); }
  g.userData={hero,bigbox,items,sold};
  return g;
}

/* ----------------------------------------------------------------- cta */
export function ctaSet(cfg){
  const g=new THREE.Group();
  const grass=K.plainBox(80,0.4,60,K.C.grass); grass.position.y=-0.2; g.add(grass);
  [[-8,8,-14,1.5],[7,9,-15,1.6],[0,11,-19,1.2]].forEach(a=>g.add(K.cloud(...a)));
  const sign=K.signBoard(cfg.ctaText||'LINK IN BIO','#FF7A1A','#FFFFFF',5.8,2.1);
  sign.position.set(0,5.9,-4); g.add(sign);
  const hero=makeCharacter(HERO); g.add(hero);
  const stack=[];
  for(let i=0;i<4;i++){ const b=K.parcel(1.2,1.0,1.1); b.position.set(2.8,0.5+i*1.02,-0.4); g.add(b); stack.push(b); }
  const conf=[];
  for(let i=0;i<70;i++){
    const c=K.plainBox(0.16,0.26,0.03,['#E03131','#F4A62A','#2BA84A','#2E6BE6','#E8529B'][i%5]);
    c.userData={x:(Math.random()-0.5)*12,z:(Math.random()-0.5)*6-1,sp:1.6+Math.random()*2.2,
                ph:Math.random()*10,sw:0.6+Math.random()};
    g.add(c); conf.push(c);
  }
  g.userData={hero,sign,stack,conf};
  return g;
}


/* ------------------------------------------------------------ bedroom */
/* The "before" room: bare, cheap, nothing on the walls. */
export function roomSet(){
  const g=new THREE.Group();
  const floor=K.plainBox(26,0.4,20,'#B99A74'); floor.position.y=-0.2; g.add(floor);
  const back=K.plainBox(26,14,0.6,'#E3DED3'); back.position.set(0,7,-6); g.add(back);
  const side=K.plainBox(0.6,14,20,'#D6D0C4'); side.position.set(-8,7,0); g.add(side);
  const win=K.box(2.8,2.6,0.3,'#7FC7F5',0.06); win.position.set(2.0,3.7,-5.7); g.add(win);
  const wf1=K.plainBox(0.1,2.6,0.34,'#FFFFFF'); wf1.position.set(2.0,3.7,-5.64); g.add(wf1);
  const wf2=K.plainBox(2.8,0.1,0.34,'#FFFFFF'); wf2.position.set(2.0,3.7,-5.64); g.add(wf2);
  const sill=K.box(3.2,0.18,0.5,'#FFFFFF',0.05); sill.position.set(2.0,2.3,-5.55); g.add(sill);
  const bed=K.box(3.4,0.44,2.2,'#E8E2D6',0.1); bed.position.set(-3.6,0.22,-3.8); g.add(bed);
  const pill=K.box(1.2,0.36,0.8,'#FFFFFF',0.15); pill.position.set(-4.5,0.62,-4.4); g.add(pill);
  const crate=K.box(0.9,0.9,0.9,'#C3B093',0.07); crate.position.set(-1.4,0.45,-4.9); g.add(crate);
  const lamp=K.box(0.34,0.34,0.34,'#F4A62A',0.1); lamp.position.set(-1.4,1.07,-4.9); g.add(lamp);
  const hero=makeCharacter(HERO); g.add(hero);
  // the empty wallet
  const wallet=K.box(1.0,0.7,0.16,'#6B4A2E',0.07); wallet.visible=false; g.add(wallet);
  const notes=[];
  for(let i=0;i<28;i++){ const n=K.plainBox(0.7,0.36,0.03,'#5FBF6B'); n.visible=false; g.add(n); notes.push(n); }
  g.userData={hero,wallet,notes};
  return g;
}

export const SETS = { shop:shopSet, street:streetSet, wh:warehouseSet,
                     door:doorSet, cta:ctaSet, room:roomSet };
