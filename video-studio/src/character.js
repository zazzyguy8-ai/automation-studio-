import * as THREE from './three.module.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

const mat = (c) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
const rbox = (w, h, d, r = 0.08, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, r);

function part(w, h, d, color, r) {
  const m = new THREE.Mesh(rbox(w, h, d, r), mat(color));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/* ---- face drawn to a canvas so expressions are swappable ---- */
export const FACES = {
  neutral:  { eyes: 'dot',   brow: 'flat',  mouth: 'line' },
  happy:    { eyes: 'arc',   brow: 'up',    mouth: 'smile' },
  shocked:  { eyes: 'wide',  brow: 'up',    mouth: 'o' },
  smug:     { eyes: 'wink',  brow: 'cocky', mouth: 'smirk' },
  angry:    { eyes: 'dot',   brow: 'down',  mouth: 'frown' },
  money:    { eyes: 'money', brow: 'up',    mouth: 'smile' },
  tired:    { eyes: 'half',  brow: 'sad',   mouth: 'wave' },
};

function drawFace(name) {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const f = FACES[name] || FACES.neutral;
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#17120f'; g.strokeStyle = '#17120f';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const EX = [S * 0.33, S * 0.67], EY = S * 0.46;

  // brows
  g.lineWidth = 13;
  EX.forEach((x, i) => {
    const s = i === 0 ? -1 : 1;
    g.beginPath();
    // s = -1 for the left eye, +1 for the right; "inner" is toward the centre of the face
    const inX = x - 24 * s, outX = x + 22 * s;
    if (f.brow === 'down')      { g.moveTo(inX, EY - 26); g.lineTo(outX, EY - 48); }   // angry
    else if (f.brow === 'up')   { g.moveTo(inX, EY - 54); g.lineTo(outX, EY - 56); }   // raised
    else if (f.brow === 'sad')  { g.moveTo(inX, EY - 50); g.lineTo(outX, EY - 30); }   // worried
    else if (f.brow === 'cocky'){ if (i === 1) { g.moveTo(inX, EY - 38); g.lineTo(outX, EY - 56); }
                                  else        { g.moveTo(inX, EY - 40); g.lineTo(outX, EY - 38); } }
    else                        { g.moveTo(inX, EY - 42); g.lineTo(outX, EY - 42); }
    g.stroke();
  });

  // eyes
  EX.forEach((x, i) => {
    g.beginPath();
    if (f.eyes === 'wide')      { g.ellipse(x, EY, 19, 24, 0, 0, 7); g.fill();
                                  g.save(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + 5, EY - 7, 6, 7, 0, 0, 7); g.fill(); g.restore(); }
    else if (f.eyes === 'arc')  { g.lineWidth = 14; g.arc(x, EY + 6, 17, Math.PI, 0); g.stroke(); }
    else if (f.eyes === 'half') { g.lineWidth = 14; g.moveTo(x - 17, EY); g.lineTo(x + 17, EY); g.stroke(); }
    else if (f.eyes === 'wink') { if (i === 1) { g.lineWidth = 14; g.arc(x, EY + 4, 16, Math.PI, 0); g.stroke(); }
                                  else { g.ellipse(x, EY, 17, 21, 0, 0, 7); g.fill(); } }
    else if (f.eyes === 'money'){ g.save(); g.fillStyle = '#2FA84F'; g.font = 'bold 54px sans-serif';
                                  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', x, EY); g.restore(); }
    else                        { g.ellipse(x, EY, 17, 21, 0, 0, 7); g.fill(); }
  });

  // mouth
  g.lineWidth = 12; g.beginPath();
  const MY = S * 0.68;
  if (f.mouth === 'smile')      { g.arc(S / 2, MY - 10, 30, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  else if (f.mouth === 'frown') { g.arc(S / 2, MY + 26, 28, 1.18 * Math.PI, 1.82 * Math.PI); g.stroke(); }
  else if (f.mouth === 'o')     { g.ellipse(S / 2, MY, 20, 26, 0, 0, 7); g.fill();
                                  g.save(); g.fillStyle = '#C0392B'; g.beginPath(); g.ellipse(S / 2, MY + 6, 12, 15, 0, 0, 7); g.fill(); g.restore(); }
  else if (f.mouth === 'smirk') { g.moveTo(S / 2 - 26, MY); g.quadraticCurveTo(S / 2 + 6, MY + 16, S / 2 + 30, MY - 12); g.stroke(); }
  else if (f.mouth === 'wave')  { g.moveTo(S / 2 - 28, MY); g.quadraticCurveTo(S / 2 - 9, MY - 14, S / 2, MY);
                                  g.quadraticCurveTo(S / 2 + 9, MY + 14, S / 2 + 28, MY); g.stroke(); }
  else                          { g.moveTo(S / 2 - 22, MY); g.lineTo(S / 2 + 22, MY); g.stroke(); }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeCharacter(o = {}) {
  const cfg = Object.assign({
    skin: '#E8B88A', hoodie: '#7B3FF2', accent: '#FF3D8B',
    pants: '#2E4BA8', shoes: '#F2F2F2', gear: 'cap', gearColor: '#111418',
    gearAccent: '#FF7A1A', face: 'neutral', logo: null,
  }, o);

  const g = new THREE.Group();
  const skin = cfg.skin;

  // torso
  const torso = part(1.30, 1.16, 0.80, cfg.hoodie, 0.11);
  torso.position.y = 1.52; g.add(torso);
  // hoodie pocket / chest patch
  const patch = part(0.68, 0.34, 0.06, cfg.accent, 0.05);
  patch.position.set(0, 1.24, 0.42); g.add(patch);
  // drawstrings
  [-0.17, 0.17].forEach(x => {
    const s = part(0.06, 0.38, 0.06, cfg.accent, 0.03);
    s.position.set(x, 1.88, 0.42); g.add(s);
    const k = part(0.11, 0.11, 0.11, cfg.accent, 0.05);
    k.position.set(x, 1.66, 0.42); g.add(k);
  });
  // collar
  const collar = part(0.86, 0.24, 0.66, cfg.hoodie, 0.09);
  collar.position.y = 2.12; g.add(collar);

  // arms
  const arms = {};
  [['L', -1], ['R', 1]].forEach(([k, s]) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.86, 1.98, 0);
    const upper = part(0.42, 0.92, 0.46, cfg.hoodie, 0.11);
    upper.position.y = -0.46; pivot.add(upper);
    const cuff = part(0.44, 0.14, 0.48, cfg.accent, 0.05);
    cuff.position.y = -0.88; pivot.add(cuff);
    const hand = part(0.44, 0.40, 0.46, skin, 0.12);
    hand.position.y = -1.14; pivot.add(hand);
    g.add(pivot); arms[k] = pivot;
  });

  // legs
  const legs = {};
  [['L', -1], ['R', 1]].forEach(([k, s]) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.34, 0.94, 0);
    const leg = part(0.54, 0.80, 0.54, cfg.pants, 0.09);
    leg.position.y = -0.40; pivot.add(leg);
    const shoe = part(0.62, 0.30, 0.78, cfg.shoes, 0.11);
    shoe.position.set(0, -0.92, 0.13); pivot.add(shoe);
    g.add(pivot); legs[k] = pivot;
  });

  // head
  const head = new THREE.Group();
  head.position.y = 2.82;
  const skull = part(1.16, 1.10, 1.04, skin, 0.15);
  head.add(skull);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 1.02),
    new THREE.MeshBasicMaterial({ map: drawFace(cfg.face), transparent: true })
  );
  face.position.z = 0.525; head.add(face);
  head.userData.face = face;

  if (cfg.gear === 'cap') {
    const crown = part(1.18, 0.38, 1.06, cfg.gearColor, 0.14);
    crown.position.y = 0.58; head.add(crown);
    const brim = part(1.02, 0.10, 0.62, cfg.gearAccent, 0.04);
    brim.position.set(0, 0.44, 0.80); head.add(brim);
  } else if (cfg.gear === 'cap-back') {
    const crown = part(1.18, 0.38, 1.06, cfg.gearColor, 0.14);
    crown.position.y = 0.58; head.add(crown);
    const brim = part(1.02, 0.10, 0.62, cfg.gearAccent, 0.04);
    brim.position.set(0, 0.44, -0.80); head.add(brim);
  } else if (cfg.gear === 'beanie') {
    const b = part(1.22, 0.56, 1.10, cfg.gearColor, 0.18);
    b.position.y = 0.50; head.add(b);
    const fold = part(1.26, 0.20, 1.14, cfg.gearAccent, 0.08);
    fold.position.y = 0.26; head.add(fold);
  } else if (cfg.gear === 'hood') {
    const h = part(1.44, 1.22, 1.28, cfg.hoodie, 0.22);
    h.position.set(0, 0.12, -0.18); head.add(h);
  } else if (cfg.gear === 'hair') {
    const h = part(1.20, 0.34, 1.08, cfg.gearColor, 0.12);
    h.position.y = 0.56; head.add(h);
  }
  g.add(head);

  g.userData = {
    head, arms, legs, torso, cfg,
    setFace(name) { head.userData.face.material.map = drawFace(name); head.userData.face.material.needsUpdate = true; },
    pose(p = {}) {
      arms.L.rotation.x = p.armL ?? 0; arms.R.rotation.x = p.armR ?? 0;
      arms.L.rotation.z = p.armLz ?? 0; arms.R.rotation.z = p.armRz ?? 0;
      legs.L.rotation.x = p.legL ?? 0; legs.R.rotation.x = p.legR ?? 0;
      head.rotation.y = p.headY ?? 0; head.rotation.x = p.headX ?? 0;
      g.rotation.z = p.lean ?? 0;
    },
  };
  g.userData.pose({});
  return g;
}
