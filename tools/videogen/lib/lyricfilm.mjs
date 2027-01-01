/**
 * The lyric-video renderer: a page whose renderFrame(t) paints one frame of a
 * song.
 *
 * This is a different animal from film.mjs, which narrates slides. The thing
 * that works on TikTok is not text on a card - it is characters acting out a
 * song while the words land on the beat. So everything here is built around
 * time: a shot list, a camera that never sits still, word-level caption cues,
 * and smeared transitions instead of cuts.
 *
 * Determinism is the contract, exactly as in film.mjs: no CSS transitions, no
 * requestAnimationFrame, no Math.random at paint time. renderFrame(t) must
 * paint identical pixels whatever order it is called in, because the encoder
 * is a screenshot loop.
 *
 * Measured from the reference that prompted it: 19.5s, 9:16, roughly 40 scene
 * changes but only ONE hard cut - every other transition is a directional
 * blur. That is reproduced here rather than guessed at.
 */

import { avatar, POSES, AVATAR_RUNTIME } from './avatar.mjs';
import { scene } from './scenery.mjs';
import { prop } from './props.mjs';

/** Hero-word colours. Names, so a script never carries a hex code. */
export const HERO = {
  pink:   { fill: '#ff5fa8', glow: '#ff2b8d' },
  magenta:{ fill: '#ff3d9e', glow: '#ff006e' },
  violet: { fill: '#b07bff', glow: '#7a3dff' },
  ice:    { fill: '#6fd8ff', glow: '#1fa9ff' },
  gold:   { fill: '#ffc955', glow: '#ff9500' },
  mint:   { fill: '#5fe8c0', glow: '#0fd4a0' },
  red:    { fill: '#ff5a5a', glow: '#ff1e1e' },
};

const CSS = (W, H) => `
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#000;
  -webkit-font-smoothing:antialiased}
#root{position:relative;width:${W}px;height:${H}px;overflow:hidden}

/* The camera. Everything in the world moves together under it. */
#world{position:absolute;inset:0;transform-origin:50% 63%;will-change:transform}
.shot{position:absolute;inset:0;display:none}
.shot.on{display:block}
.bg{position:absolute;inset:0;width:100%;height:100%;display:block}

/* Characters sit on a ground line rather than being centred, so a tall and a
   short character stand on the same floor. */
.cast{position:absolute;left:0;right:0;bottom:0;height:100%}
.ch{position:absolute;bottom:var(--foot);left:50%;height:var(--size);
  transform:translateX(-50%) translateX(var(--dx)) scaleX(var(--flip,1))}
.ch .av{height:100%;width:auto;display:block;overflow:visible}

/* Particles: one layer, positions computed per frame from t. */
#fx{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.pt{position:absolute;border-radius:50%;background:#fff}
.pt.petal{border-radius:60% 10% 60% 10%;background:#ff9ec4}
.pt.spark{background:none;width:0;height:0}

/* Props sit between the background and the characters unless told otherwise. */
.prop{position:absolute;left:50%;top:0;width:var(--pw);height:var(--pw);
  transform-origin:50% 50%;will-change:transform}
.prop.front{z-index:6}
.prop svg{width:100%;height:100%;display:block;overflow:visible}

/* A colour blip behind everything when a hero word lands. */
#flash{position:absolute;inset:0;pointer-events:none;z-index:30;opacity:0;
  mix-blend-mode:screen}

/* The white ring the reference uses to point at a detail. */
#ring{position:absolute;border-radius:50%;border:7px solid rgba(255,255,255,.85);
  box-shadow:0 0 60px rgba(255,255,255,.45),inset 0 0 60px rgba(255,255,255,.25);
  display:none;pointer-events:none}

/* Captions sit ABOVE the camera, so a push-in never drags the words with it. */
#caps{position:absolute;left:0;right:0;top:6.5%;padding:0 56px;text-align:center;
  pointer-events:none;z-index:40}
#line{font:900 50px/1.10 'Inter Display','Inter',sans-serif;letter-spacing:-.018em;
  color:#fff;text-transform:uppercase;
  text-shadow:0 0 4px #000,0 0 4px #000,4px 4px 0 #15101c,-4px 4px 0 #15101c,
              4px -4px 0 #15101c,-4px -4px 0 #15101c,0 8px 26px rgba(0,0,0,.55)}
#line .ghost{opacity:.34}
#hero{margin-top:4px;font:900 112px/1.02 'Inter Display','Inter',sans-serif;
  letter-spacing:-.045em;text-transform:uppercase;display:none}
#hero.on{display:block}
#hero b{font-weight:900;-webkit-text-stroke:11px #15101c;paint-order:stroke fill}

/* Watermark, bottom right, clear of TikTok's own furniture. */
#mark{position:absolute;right:42px;bottom:330px;z-index:45;text-align:center;
  font:800 26px 'Inter',sans-serif;color:#fff;opacity:.88;
  text-shadow:0 2px 10px rgba(0,0,0,.7)}
`;

/** Resolve a cast entry's avatar options into markup once, at build time. */
function castMarkup(cast) {
  const out = {};
  for (const [name, opts] of Object.entries(cast)) {
    out[name] = {};
    // A character needs markup per (pose, face) it is ever asked for. Building
    // them all up front keeps renderFrame free of string work.
    out[name].opts = opts;
  }
  return out;
}

/**
 * Build the page.
 *
 * Every variant of every character is emitted once and switched on by class,
 * rather than re-serialised per frame: paint time then costs nothing but a
 * style write, which is what keeps a 30fps screenshot loop practical.
 */
export function buildLyricFilm(spec) {
  const [W, H] = spec.resolution ?? [1080, 1920];
  const bpm = spec.bpm ?? 90;
  const shots = spec.shots ?? [];
  const lyrics = spec.lyrics ?? [];
  const cast = spec.cast ?? {};

  // Which (character, pose, face) combinations the shot list actually uses.
  const variants = new Map();
  for (const sh of shots) {
    for (const c of sh.cast ?? []) {
      const key = `${c.who}|${c.pose ?? 'stand'}|${c.face ?? 'smile'}`;
      if (!variants.has(key)) {
        variants.set(key, { who: c.who, pose: c.pose ?? 'stand', face: c.face ?? 'smile' });
      }
    }
  }

  const shotHtml = shots.map((sh, i) => {
    const people = (sh.cast ?? []).map((c, j) => {
      const key = `${c.who}|${c.pose ?? 'stand'}|${c.face ?? 'smile'}`;
      const v = variants.get(key);
      const svg = avatar({
        ...(cast[c.who] ?? {}),
        id: `s${i}c${j}`,
        pose: v.pose,
        face: v.face,
      });
      return `<div class="ch" data-ch="${c.who}"
        style="--foot:${c.foot ?? 120}px;--size:${c.size ?? 1180}px;--dx:${c.x ?? 0}px;--flip:${c.flip ? -1 : 1}">${svg}</div>`;
    }).join('');
    const props = (sh.props ?? []).map((pr, k) =>
      `<div class="prop${pr.front ? ' front' : ''}" data-pr="${k}"
         style="--pw:${pr.size ?? 420}px;left:calc(50% + ${pr.x ?? 0}px);top:${pr.y ?? 500}px">${
        prop(pr.type, pr.color)}</div>`).join('');
    return `<div class="shot" data-i="${i}">${scene(sh.scene, `s${i}`)}${props}<div class="cast">${people}</div></div>`;
  }).join('\n');

  // Particle field. Fixed count, fixed seeds, so every run is identical.
  const N = 42;
  const particles = [...Array(N)].map((_, i) =>
    `<div class="pt" data-i="${i}"></div>`).join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${spec.title ?? 'lyric'}</title>
<style>${CSS(W, H)}</style></head>
<body><div id="root">
  <svg width="0" height="0" style="position:absolute">
    <filter id="whip" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur id="whipb" in="SourceGraphic" stdDeviation="0 0"/>
    </filter>
  </svg>
  <div id="world">
${shotHtml}
    <div id="ring"></div>
  </div>
  <div id="flash"></div>
  <div id="fx">${particles}</div>
  <div id="caps"><div id="line"></div><div id="hero"><b></b></div></div>
  ${spec.handle ? `<div id="mark">@${spec.handle}</div>` : ''}
</div>
<script>
const W=${W}, H=${H}, BPM=${bpm};
const SHOTS=${JSON.stringify(shots.map((s, i) => ({
    i,
    at: s.at,
    end: s.end,
    cam: s.camera ?? null,
    fx: s.fx ?? null,
    ring: s.ring ?? null,
    props: (s.props ?? []).map((p) => ({
      at: p.at ?? 0, spin: p.spin ?? 0, drift: p.drift ?? 0, hold: p.hold ?? null,
    })),
  })))};
const LYRICS=${JSON.stringify(lyrics)};
const HEROC=${JSON.stringify(HERO)};
${AVATAR_RUNTIME}

const root=document.getElementById('root');
const world=document.getElementById('world');
const shotEls=[...document.querySelectorAll('.shot')];
const pts=[...document.querySelectorAll('.pt')];
const ring=document.getElementById('ring');
const lineEl=document.getElementById('line');
const heroEl=document.getElementById('hero');
const heroB=heroEl.querySelector('b');
const whipb=document.getElementById('whipb');
const flash=document.getElementById('flash');

const clamp01=x=>x<0?0:x>1?1:x;
const ease=x=>1-Math.pow(1-clamp01(x),3);
const easeInOut=x=>{x=clamp01(x);return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;};
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// A fixed hash, so particle i always behaves the same way.
function h(i,k){const x=Math.sin(i*127.1+k*311.7)*43758.5453;return x-Math.floor(x);}

const WHIP=0.20;   // seconds of smear either side of a shot change

function renderFrame(t){
  // ---- which shot, and how far through it
  let cur=0;
  for(let i=0;i<SHOTS.length;i++){ if(t>=SHOTS[i].at) cur=i; }
  const sh=SHOTS[cur];
  const end=sh.end!=null?sh.end:(SHOTS[cur+1]?SHOTS[cur+1].at:t+1);
  const dur=Math.max(0.0001,end-sh.at);
  const local=t-sh.at;
  const p=clamp01(local/dur);

  for(let i=0;i<shotEls.length;i++) shotEls[i].classList.toggle('on',i===cur);

  // Resolve the line and hero first: the hero word drives a camera kick and a
  // colour blip, not just the caption.
  let line=null, hero=null;
  for(const L of LYRICS){ if(t>=L.at && t<L.end){ line=L; if(L.hero && t>=L.hero.at) hero=L.hero; break; } }
  const heroAge = hero ? (t-hero.at) : 999;

  // ---- camera: every shot moves, because a still frame reads as a slide
  const cam=sh.cam||{};
  const f=cam.from||{}, to=cam.to||{};
  const k=cam.ease==='linear'?p:easeInOut(p);
  const z=(f.z==null?1:f.z)+(((to.z==null?(f.z==null?1:f.z):to.z))-(f.z==null?1:f.z))*k;
  const x=(f.x||0)+(((to.x==null?(f.x||0):to.x))-(f.x||0))*k;
  const y=(f.y||0)+(((to.y==null?(f.y||0):to.y))-(f.y||0))*k;

  // ---- whip: blur and slide across a shot boundary, never a hard cut
  let smear=0, slide=0;
  const tOut=end-t, tIn=local;
  if(tIn<WHIP && cur>0){ const q=1-tIn/WHIP; smear=q; slide=q*170; }
  else if(tOut<WHIP && cur<SHOTS.length-1){ const q=1-tOut/WHIP; smear=q; slide=-q*170; }
  const sm=Math.sin(smear*Math.PI*0.5);
  whipb.setAttribute('stdDeviation',(sm*46).toFixed(2)+' '+(sm*3).toFixed(2));
  world.style.filter=sm>0.004?'url(#whip)':'none';
  // The kick: a short overshoot when the hero word lands, with a decaying
  // shake. 0.34s, because anything longer stops reading as an accent.
  let kick=0, shake=0;
  if(heroAge>=0 && heroAge<0.34){
    const q=1-heroAge/0.34;
    kick=0.055*q*q;
    shake=7*q*q*Math.sin(heroAge*58);
  }
  world.style.transform='scale('+(z+kick).toFixed(4)+') translate('+(x+slide+shake).toFixed(1)+'px,'+(y-shake*0.4).toFixed(1)+'px)';

  // A colour blip in the hero word's own colour, behind the captions.
  if(heroAge>=0 && heroAge<0.26){
    const c=HEROC[hero.color]||HEROC.pink;
    const q=1-heroAge/0.26;
    flash.style.background=c.glow;
    flash.style.opacity=String(q*q*0.22);
  } else flash.style.opacity='0';

  // ---- characters: breathe, sway, and pop on the beat
  const beat=BPM/60;
  const pulse=Math.pow(1-((t*beat)%1),4);
  const people=shotEls[cur].querySelectorAll('.ch');
  for(let i=0;i<people.length;i++){
    const el=people[i];
    const svg=el.querySelector('svg');
    const poseAttr=svg.getAttribute('data-pose');
    const pose=poseAttr?JSON.parse(poseAttr):null;
    if(pose) avPose(svg,t+i*0.37,{pose:pose,beat:beat/2,bob:8});
    el.style.setProperty('--pop',String(1+pulse*0.012));
    const base=el.style.getPropertyValue('--dx')||'0px';
    el.style.transform='translateX(-50%) translateX('+base+') scaleX('+(el.style.getPropertyValue('--flip')||1)+') scale('+(1+pulse*0.012).toFixed(4)+')';
  }

  // ---- props: pop in with an overshoot, then drift
  const propEls=shotEls[cur].querySelectorAll('.prop');
  for(let i=0;i<propEls.length;i++){
    const e=propEls[i], cfg=(sh.props&&sh.props[i])||{at:0,spin:0,drift:0};
    const age=local-(cfg.at||0);
    if(age<0){ e.style.opacity='0'; continue; }
    const gone=cfg.hold!=null&&age>cfg.hold;
    const inK=clamp01(age/0.26);
    // Overshoot past 1 then settle: a prop that simply fades in has no weight.
    const pop=inK<1?(1.18*ease(inK)-0.18*Math.sin(inK*Math.PI)):1;
    const out=gone?clamp01((age-cfg.hold)/0.3):0;
    const sc=pop*(1-out*0.35);
    const fl=Math.sin(t*1.7+i*2.1)*(cfg.drift||0);
    const rot=(cfg.spin||0)*Math.sin(t*0.9+i)+(1-inK)*(cfg.spin?-22:0);
    e.style.opacity=String(clamp01(inK)*(1-out));
    e.style.transform='translateX(-50%) translateY('+fl.toFixed(1)+'px) scale('+sc.toFixed(3)+') rotate('+rot.toFixed(1)+'deg)';
  }

  // ---- particles
  if(sh.fx){
    const cls=sh.fx==='petals'?'pt petal':sh.fx==='sparks'?'pt':'pt';
    for(let i=0;i<pts.length;i++){
      const e=pts[i];
      e.className=cls;
      e.style.display='block';
      const sp=(sh.fx==='petals'?95:sh.fx==='sparks'?40:150)*(0.55+h(i,1));
      const sz=sh.fx==='petals'?(16+h(i,2)*16):(5+h(i,2)*7);
      const xx=h(i,3)*(W+160)-80+Math.sin(t*(0.5+h(i,4))+i)*46;
      const yy=((h(i,5)*H+t*sp)%(H+180))-90;
      e.style.width=sz+'px'; e.style.height=sz+'px';
      e.style.left=xx.toFixed(1)+'px'; e.style.top=yy.toFixed(1)+'px';
      e.style.opacity=String(sh.fx==='sparks'?(0.35+0.65*Math.abs(Math.sin(t*2+i))):0.85);
      e.style.transform='rotate('+((t*40*(0.4+h(i,6)))%360).toFixed(1)+'deg)';
    }
  } else {
    for(let i=0;i<pts.length;i++) pts[i].style.display='none';
  }

  // ---- the ring that points at a detail
  if(sh.ring){
    const r=sh.ring, grow=ease(clamp01((local-(r.at||0))/(r.dur||0.5)));
    const d=(r.size||420)*(0.55+0.45*grow);
    ring.style.display='block';
    ring.style.width=d+'px'; ring.style.height=d+'px';
    ring.style.left=((r.x??W/2)-d/2)+'px'; ring.style.top=((r.y??H/2)-d/2)+'px';
    ring.style.opacity=String(grow*0.95);
  } else ring.style.display='none';

  // ---- captions: the white line builds word by word, the hero word lands
  let html='';
  if(line){
    const parts=[];
    for(const w of line.words){
      if(t>=w[0]) parts.push(esc(w[1]));
      else if(t>=w[0]-0.16) parts.push('<span class="ghost">'+esc(w[1])+'</span>');
    }
    html=parts.join(' ');
  }
  lineEl.innerHTML=html;
  if(hero){
    const c=HEROC[hero.color]||HEROC.pink;
    const age=clamp01(heroAge/0.18);
    const s=0.74+0.26*ease(age);
    heroEl.classList.add('on');
    heroEl.style.transform='scale('+s.toFixed(3)+')';
    heroEl.style.opacity=String(ease(age));
    heroB.textContent=hero.text;
    heroB.style.color=c.fill;
    heroB.style.filter='drop-shadow(0 0 26px '+c.glow+') drop-shadow(0 0 54px '+c.glow+')';
  } else {
    heroEl.classList.remove('on');
  }
}
window.renderFrame=renderFrame;
renderFrame(0);
</script></body></html>`;
}
