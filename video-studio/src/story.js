import * as THREE from './three.module.js';
import { SETS } from './sets.js';
import { BEATS } from './beats.js';

export function buildStory(scene, plan){
  const need = [...new Set(plan.beats.map(b=>BEATS[b.id].set))];
  const sets = {};
  need.forEach(k=>{ sets[k]=SETS[k](plan.cfg||{}); sets[k].visible=false; scene.add(sets[k]); });
  let lastKey=null;
  const ctx = { screen(key, fn){
    const st = sets.street; if(!st) return;
    if(lastKey!==key){ st.userData.phone.userData.setScreen(fn); lastKey=key; }
  }};
  function update(t, cam){
    let b = plan.beats.find(x=>t>=x.t0 && t<x.t1) || plan.beats[plan.beats.length-1];
    const def = BEATS[b.id];
    Object.entries(sets).forEach(([k,s])=>s.visible=(k===def.set));
    def.update(Math.max(0,t-b.t0), b.t1-b.t0, cam, sets[def.set].userData, b.p||{}, ctx);
  }
  return { update, TOTAL: plan.total };
}
