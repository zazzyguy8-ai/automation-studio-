/* Build It, Beat It — real-time multiplayer server.
 * Serves the static client and runs the authoritative game over WebSockets.
 * The server owns game flow (rooms, phases, timers, the course, scoring).
 * Player movement is simulated on each client and relayed; the server
 * validates finishes and holds the clock. Pragmatic for a party platformer.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const PUBLIC = path.join(__dirname, 'public');

/* ----------------------------- static files ----------------------------- */
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml',
  '.ico':'image/x-icon', '.png':'image/png' };
const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/') url = '/index.html';
  if (url === '/health') { res.writeHead(200); return res.end('ok'); }
  const file = path.normalize(path.join(PUBLIC, url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

/* ----------------------------- game constants ----------------------------- */
const COLS = 26, ROWS = 15;
const T = { EMPTY:0, BLOCK:1, LEDGE:2, ICE:3, SPIKE:4, LAVA:5, SAW:6, BOUNCE:7, CONVR:8,
  CONVL:9, MOVEH:10, MOVEV:11, CRUMBLE:12, FAN:13, BOOST:14, STAR:15, START:16, FINISH:17 };
const HAZARD = new Set([T.SPIKE, T.LAVA, T.SAW]);
const isStaticSolid = t => t===T.BLOCK||t===T.ICE||t===T.CRUMBLE||t===T.CONVR||t===T.CONVL||t===T.BOOST||t===T.BOUNCE;
const isSupport = t => isStaticSolid(t)||t===T.LEDGE||t===T.MOVEH||t===T.MOVEV;
const TILE = 32, PW = 20, PH = 26;

// authoritative fairness check (same heuristic as the client editor)
function reachable(grid, start, finish) {
  if (!start || !finish) return false;
  const stand = (r,c) => {
    if (r<0||r>=ROWS||c<0||c>=COLS) return false;
    const here = grid[r][c];
    if (isStaticSolid(here) || HAZARD.has(here)) return false;
    if (here===T.MOVEH||here===T.MOVEV) return false;
    if (r+1>=ROWS) return true;
    const below = grid[r+1][c];
    return isSupport(below) || below===T.BOUNCE || below===T.FAN;
  };
  const key = (r,c) => r*COLS+c;
  const seed = [];
  for (let dr=0; dr<=2; dr++){ const rr=start.r+dr; if (stand(rr,start.c)){ seed.push([rr,start.c]); break; } }
  if (!seed.length) seed.push([start.r, start.c]);
  const seen = new Set(), q = [];
  for (const [r,c] of seed){ seen.add(key(r,c)); q.push([r,c]); }
  const MAXUP=3, MAXDOWN=9, MAXGAP=4, BOOSTUP=7;
  const nearFinish = (r,c) => Math.abs(r-finish.r)<=2 && Math.abs(c-finish.c)<=1;
  while (q.length) {
    const [r,c] = q.shift();
    if (nearFinish(r,c)) return true;
    let boosted = false;
    for (let rr=r; rr<=r+1 && rr<ROWS; rr++){ const tt=grid[rr][c]; if (tt===T.BOUNCE||tt===T.FAN) boosted=true; }
    const up = boosted ? BOOSTUP : MAXUP;
    for (let nc=c-MAXGAP; nc<=c+MAXGAP; nc++)
      for (let nr=r-up; nr<=r+MAXDOWN; nr++) {
        if (nr===r && nc===c) continue;
        if (!stand(nr,nc)) continue;
        const dx=Math.abs(nc-c), climb=r-nr; let ok;
        if (climb<=0) ok = dx<=MAXGAP;
        else if (boosted) ok = climb<=BOOSTUP && dx<=MAXGAP;
        else ok = climb<=MAXUP && dx<=(MAXGAP-climb+1);
        if (!ok) continue;
        const k=key(nr,nc); if (!seen.has(k)){ seen.add(k); q.push([nr,nc]); }
      }
  }
  return false;
}
function pieceVariety(grid){ const s=new Set(); for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const t=grid[r][c]; if(t&&t!==T.START&&t!==T.FINISH)s.add(t);} return s.size; }
// validate a submitted grid is well-formed and find markers
function sanitizeCourse(grid){
  if (!Array.isArray(grid) || grid.length!==ROWS) return null;
  let start=null, finish=null, count=0;
  for (let r=0;r<ROWS;r++){
    if (!Array.isArray(grid[r]) || grid[r].length!==COLS) return null;
    for (let c=0;c<COLS;c++){
      let t = grid[r][c]|0;
      if (t<0 || t>17) t=0;
      grid[r][c]=t;
      if (t===T.START){ if(start){grid[r][c]=0;} else start={r,c}; }
      else if (t===T.FINISH){ if(finish){grid[r][c]=0;} else finish={r,c}; }
      else if (t) count++;
    }
  }
  return { start, finish, count };
}

/* ----------------------------- rooms ----------------------------- */
const rooms = new Map(); // code -> room
const COLORS = ['#36e0c8','#ff5c8a','#ffcf5c','#7c5cff','#4cd98a','#ff9f45','#5cc8ff','#e07cff'];
const genCode = () => { let s=''; const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; for(let i=0;i<4;i++)s+=A[Math.floor(Math.random()*A.length)]; return s; };
const genId = () => Math.random().toString(36).slice(2,10);

function makeRoom(hostId){
  return {
    code: null, hostId, phase:'lobby', round:0, maxRounds:5, buildTime:30, useTimer:true,
    players: new Map(), order:[], builderIdx:-1, builderId:null,
    course:null, fair:true, timeLeft:0, phaseEndsAt:0, beatStartAt:0,
    results:null, ratingsCount:0, lastTick:0, posDirty:false,
  };
}
function playerPublic(p){ return { id:p.id, name:p.name, pts:p.pts, ready:p.ready, color:p.color,
  connected:p.connected, done:p.done, finishTime:p.finishTime }; }
function roomState(room){
  return { t:'room', code:room.code, phase:room.phase, round:room.round, maxRounds:room.maxRounds,
    hostId:room.hostId, builderId:room.builderId, useTimer:room.useTimer, timeLeft:Math.max(0,Math.ceil(room.timeLeft)),
    players: room.order.map(id=>playerPublic(room.players.get(id))).filter(Boolean),
    fair: room.fair };
}
function send(ws, msg){ try{ if(ws && ws.readyState===1) ws.send(JSON.stringify(msg)); }catch(e){} }
function broadcast(room, msg){ for(const p of room.players.values()) send(p.ws, msg); }
function broadcastRoom(room){ broadcast(room, roomState(room)); }

/* ----------------------------- flow ----------------------------- */
function activePlayers(room){ return room.order.map(id=>room.players.get(id)).filter(p=>p&&p.connected); }

function startGame(room){
  const act = activePlayers(room);
  if (act.length < 1) return;
  room.round = 0; room.builderIdx = -1;
  for (const p of room.players.values()) p.pts = 0;
  nextRound(room);
}
function nextRound(room){
  clearTimeout(room._to);
  room.round++;
  if (room.round > room.maxRounds) return endGame(room);
  const act = activePlayers(room);
  if (act.length < 1) { room.phase='lobby'; return broadcastRoom(room); }
  // rotate builder to next connected player
  let tries=0;
  do { room.builderIdx = (room.builderIdx+1) % room.order.length; tries++; }
  while (tries<=room.order.length && !(room.players.get(room.order[room.builderIdx])||{}).connected);
  room.builderId = room.order[room.builderIdx];
  room.course = null; room.fair = true; room.results = null; room.ratingsCount = 0;
  for (const p of room.players.values()){ p.done=false; p.finishTime=null; p.rated=false; p.x=0; p.y=0; p.dead=false; }
  room.phase = 'build';
  room.timeLeft = room.useTimer ? room.buildTime : 999;
  room.phaseEndsAt = room.useTimer ? Date.now()+room.buildTime*1000 : 0;
  broadcastRoom(room);
  broadcast(room, { t:'buildStart', builderId:room.builderId, useTimer:room.useTimer, buildTime:room.buildTime });
  // hard timeout: if builder never submits, skip the round
  if (room.useTimer) room._to = setTimeout(()=>{ if(room.phase==='build') forceSkipBuild(room); }, (room.buildTime+6)*1000);
  else room._to = setTimeout(()=>{ if(room.phase==='build') forceSkipBuild(room); }, 180*1000);
}
function forceSkipBuild(room){
  // builder didn't produce a valid course in time
  broadcast(room, { t:'toast', msg:'No course submitted — skipping round' });
  nextRound(room);
}
function submitCourse(room, builder, grid, allowImpossible){
  if (room.phase!=='build' || builder.id!==room.builderId) return;
  const info = sanitizeCourse(grid);
  if (!info || !info.start || !info.finish){ send(builder.ws,{t:'reject',reason:'Need a Start and a Finish'}); return; }
  if (info.count < 1){ send(builder.ws,{t:'reject',reason:'Place at least one piece'}); return; }
  const fair = reachable(grid, info.start, info.finish);
  if (!fair && !allowImpossible){ send(builder.ws,{t:'rejectFair'}); return; }
  room.course = { grid, start:info.start, finish:info.finish };
  room.fair = fair;
  room.courseVariety = pieceVariety(grid);
  startBeat(room);
}
function startBeat(room){
  clearTimeout(room._to);
  room.phase = 'beat';
  room.timeLeft = 60; room.beatStartAt = Date.now(); room.phaseEndsAt = Date.now()+60000;
  const sc = room.course.start.c, sr = room.course.start.r;
  const sx = sc*TILE + (TILE-PW)/2, sy = sr*TILE + (TILE-PH);
  for (const p of room.players.values()){ p.done=false; p.finishTime=null; p.dead=false; p.x=sx; p.y=sy; p.face=1; }
  broadcastRoom(room);
  broadcast(room, { t:'beatStart', course:room.course, fair:room.fair, spawn:{x:sx,y:sy} });
  room._to = setTimeout(()=>{ if(room.phase==='beat') endBeat(room); }, 61000);
}
function maybeEndBeat(room){
  // end early if all non-builder connected players have finished
  const beaters = activePlayers(room).filter(p=>p.id!==room.builderId);
  if (beaters.length && beaters.every(p=>p.done)) endBeat(room);
}
function endBeat(room){
  if (room.phase!=='beat') return;
  clearTimeout(room._to);
  room.phase = 'round';
  const builder = room.players.get(room.builderId);
  const beaters = room.order.map(id=>room.players.get(id)).filter(p=>p && p.id!==room.builderId);
  const n = beaters.length;
  const completions = beaters.filter(p=>p.done).length;
  const rate = n ? completions/n : 0;
  let fairness = Math.max(0, 1 - Math.abs(rate-0.5)*2);
  if (completions===0) fairness = 0;
  if (n>0 && completions===n) fairness = 0.25;
  const fairPts = Math.round(fairness*50);
  const creativePts = Math.min(25, (room.courseVariety||0)*3);
  room.results = { builderId:room.builderId, builderName:builder?builder.name:'?', n, completions,
    fairPts, creativePts, votePts:0, avgStars:0, stars:0, nStars:0,
    builderBase: fairPts+creativePts, builderTotal: fairPts+creativePts,
    beaters: beaters.map(p=>{
      let earned=0;
      if (p.done && p.finishTime!=null){ earned = 10 + Math.max(0, Math.round((60-p.finishTime)/3)); }
      p.pts += earned;
      return { id:p.id, name:p.name, done:p.done, time:p.finishTime, earned };
    }) };
  if (builder) builder.pts += room.results.builderBase;
  room.timeLeft = 0;
  broadcastRoom(room);
  broadcast(room, { t:'roundResult', results:room.results, standings:standings(room) });
  // auto-advance fallback if host never continues
  room._to = setTimeout(()=>{ if(room.phase==='round') nextRound(room); }, 40000);
}
function addRating(room, from, stars){
  if (room.phase!=='round' || !room.results) return;
  const p = room.players.get(from);
  if (!p || p.id===room.builderId || p.rated) return;
  p.rated = true;
  stars = Math.max(1, Math.min(5, stars|0));
  const r = room.results;
  r.nStars++; r.stars += stars;
  r.avgStars = r.stars / r.nStars;
  const newVote = Math.round(r.avgStars*5);
  const builder = room.players.get(room.builderId);
  if (builder){ builder.pts += (newVote - r.votePts); }
  r.votePts = newVote;
  r.builderTotal = r.builderBase + r.votePts;
  broadcast(room, { t:'roundResult', results:r, standings:standings(room) });
}
function standings(room){
  return room.order.map(id=>room.players.get(id)).filter(Boolean)
    .map(p=>({ id:p.id, name:p.name, pts:p.pts, color:p.color }))
    .sort((a,b)=>b.pts-a.pts);
}
function endGame(room){
  clearTimeout(room._to);
  room.phase='over';
  broadcastRoom(room);
  broadcast(room, { t:'gameOver', standings:standings(room) });
}

/* ----------------------------- ticking ----------------------------- */
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase==='build' && room.useTimer) {
      room.timeLeft = Math.max(0, (room.phaseEndsAt-now)/1000);
    } else if (room.phase==='beat') {
      room.timeLeft = Math.max(0, (room.phaseEndsAt-now)/1000);
    }
  }
}, 250);
// position relay + timer sync, 15 Hz
setInterval(() => {
  for (const room of rooms.values()) {
    if (room.phase==='beat') {
      const list = room.order.map(id=>room.players.get(id)).filter(p=>p&&p.connected&&p.id!==room.builderId)
        .map(p=>({ id:p.id, x:Math.round(p.x), y:Math.round(p.y), face:p.face, dead:p.dead?1:0, done:p.done?1:0 }));
      broadcast(room, { t:'pos', list, timeLeft:Math.max(0,room.timeLeft) });
    }
  }
}, 66);

/* ----------------------------- websocket ----------------------------- */
const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => {
  const id = genId();
  const self = { id, ws, name:'Player', pts:0, ready:false, connected:true, room:null,
    color:'#36e0c8', x:0, y:0, face:1, dead:false, done:false, finishTime:null, rated:false };
  send(ws, { t:'hello', id });

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch(e){ return; }
    if (typeof m!=='object'||!m) return;
    const room = self.room;
    switch (m.t) {
      case 'create': {
        if (self.room) return;
        const r = makeRoom(id);
        let code; do { code = genCode(); } while (rooms.has(code));
        r.code = code; rooms.set(code, r);
        r.maxRounds = Math.min(12, Math.max(1, (m.rounds|0)||5));
        r.useTimer = m.useTimer!==false;
        joinRoom(r, self, m.name);
        break;
      }
      case 'join': {
        if (self.room) return;
        const code = String(m.code||'').toUpperCase().trim();
        const r = rooms.get(code);
        if (!r){ send(ws,{t:'joinError',msg:'No room with that code'}); return; }
        if (r.phase!=='lobby' && !r.players.has(id)){ /* allow join mid-game as late player */ }
        joinRoom(r, self, m.name);
        break;
      }
      case 'setName': { if (m.name){ self.name=cleanName(m.name); if(room) broadcastRoom(room); } break; }
      case 'ready': { if (room){ self.ready=!!m.v; broadcastRoom(room); } break; }
      case 'start': { if (room && id===room.hostId && room.phase==='lobby'){ startGame(room); } break; }
      case 'course': { if (room){ submitCourse(room, self, m.grid, !!m.allowImpossible); } break; }
      case 'pos': {
        if (room && room.phase==='beat' && id!==room.builderId && !self.done){
          self.x = +m.x||0; self.y = +m.y||0; self.face = m.face<0?-1:1; self.dead = !!m.dead;
        }
        break;
      }
      case 'finish': {
        if (room && room.phase==='beat' && id!==room.builderId && !self.done){
          self.done = true;
          self.finishTime = Math.max(0, Math.min(60, (Date.now()-room.beatStartAt)/1000));
          broadcast(room, { t:'playerDone', id, name:self.name, time:self.finishTime });
          maybeEndBeat(room);
        }
        break;
      }
      case 'rate': { if (room){ addRating(room, id, m.stars); } break; }
      case 'next': { if (room && id===room.hostId && room.phase==='round'){ nextRound(room); } break; }
      case 'again': { if (room && id===room.hostId && room.phase==='over'){ startGame(room); } break; }
      case 'leaveToLobby': { if (room && id===room.hostId && room.phase==='over'){ room.phase='lobby'; for(const p of room.players.values())p.pts=0; broadcastRoom(room); } break; }
    }
  });

  ws.on('close', () => {
    self.connected = false;
    const room = self.room;
    if (!room) return;
    // keep the slot (so points survive a refresh) but mark disconnected
    broadcastRoom(room);
    // if the builder dropped mid-build/beat, move on
    if (room.builderId===id && (room.phase==='build'||room.phase==='beat')) {
      broadcast(room, { t:'toast', msg:'The builder left — next round' });
      nextRound(room);
    } else if (room.phase==='beat') {
      maybeEndBeat(room);
    }
    // reassign host if needed
    if (room.hostId===id) {
      const next = activePlayers(room)[0];
      if (next){ room.hostId = next.id; broadcastRoom(room); }
    }
    // if nobody connected, schedule cleanup
    if (activePlayers(room).length===0) {
      setTimeout(()=>{ if (activePlayers(room).length===0){ clearTimeout(room._to); rooms.delete(room.code); } }, 60000);
    }
  });
});

function cleanName(n){ return String(n).replace(/[<>]/g,'').trim().slice(0,14) || 'Player'; }
function joinRoom(room, self, name){
  self.room = room; self.name = cleanName(name||('Player '+(room.order.length+1)));
  self.ready = false; self.pts = self.pts||0;
  if (!room.players.has(self.id)){
    self.color = COLORS[room.order.length % COLORS.length];
    room.players.set(self.id, self); room.order.push(self.id);
  }
  self.connected = true;
  send(self.ws, { t:'joined', code:room.code, youId:self.id });
  broadcastRoom(room);
  // catch a late joiner up to the current phase
  if (room.phase==='beat' && room.course) send(self.ws, { t:'beatStart', course:room.course, fair:room.fair, spawn:{x:self.x,y:self.y}, spectate:true });
  if (room.phase==='build') send(self.ws, { t:'buildStart', builderId:room.builderId, useTimer:room.useTimer, buildTime:room.buildTime });
  if (room.phase==='round' && room.results) send(self.ws, { t:'roundResult', results:room.results, standings:standings(room) });
  if (room.phase==='over') send(self.ws, { t:'gameOver', standings:standings(room) });
}

server.listen(PORT, () => {
  console.log(`\n  Build It, Beat It — multiplayer server`);
  console.log(`  ▶  http://localhost:${PORT}`);
  console.log(`  Share your LAN/public address with friends to play together.\n`);
});
