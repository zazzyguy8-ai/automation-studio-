/* story.json -> plan.json : absolute beat windows + per-line caption/VO windows */
const fs = require('fs'), path = require('path');
const storyPath = process.argv[2];
const outPath   = process.argv[3] || path.join(path.dirname(storyPath), 'plan.json');
const DURS = JSON.parse(fs.readFileSync(path.join(__dirname,'beat-durations.json'),'utf8'));
const story = JSON.parse(fs.readFileSync(storyPath,'utf8'));

const LEAD = 0.18, TAIL = 0.12, GAP = 0.12;
let t = 0;
const beats = [], lines = [];
for (const b of story.beats){
  const dur = b.dur ?? DURS[b.id];
  if (!dur) throw new Error(`unknown beat "${b.id}" and no dur given`);
  const t0 = t, t1 = t + dur;
  beats.push({ id:b.id, t0:+t0.toFixed(3), t1:+t1.toFixed(3), p:b.p || {} });
  const ls = b.lines || [];
  if (ls.length){
    const win = dur - LEAD - TAIL - GAP*(ls.length-1);
    const w = ls.map(s => s.length + 10), tot = w.reduce((a,c)=>a+c,0);
    let c = t0 + LEAD;
    ls.forEach((text,i)=>{
      const d = win * w[i]/tot;
      lines.push({ t0:+c.toFixed(3), t1:+(c+d).toFixed(3), text,
                   capY: b.capY ?? story.capY ?? 0.765 });
      c += d + GAP;
    });
  }
  t = t1;
}
const plan = { slug: story.slug, title: story.title, total:+t.toFixed(3),
               music: story.music === true, hud: story.hud || [],
               cfg: story.cfg || {}, beats, lines,
               post: story.post || {} };
fs.mkdirSync(path.dirname(outPath), { recursive:true });
fs.writeFileSync(outPath, JSON.stringify(plan, null, 1));
console.log(`plan: ${plan.slug}  ${plan.total}s  ${beats.length} beats  ${lines.length} lines`);
