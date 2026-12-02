# Build It, Beat It — real-time multiplayer server

An authoritative Node.js + WebSocket server and its networked web client.
Players join a room with a 4-letter code, take turns building a course, and then
**all play the same course at once**, watching each other's ghosts in real time.

The networked client **cannot run as a claude.ai Artifact** — the Artifact sandbox
blocks outbound WebSocket connections. The server serves the client itself, so the
page and its socket share one origin and just work.

## Run it

```bash
cd server
npm install
npm start
```

Open `http://localhost:8080`. Create a room, share the 4-letter code, and have friends
open the same address and join.

- **Same house / Wi-Fi:** friends use `http://<your-LAN-IP>:8080`.
- **Over the internet:** deploy it (below) or tunnel with e.g. `ngrok http 8080`.

Set a different port with `PORT=3000 npm start`.

## How the netcode works

The server is **authoritative over game flow** — rooms, phase transitions, the clock,
the submitted course, and all scoring. Each client **simulates its own avatar's physics**
and streams its position ~15×/s; the server relays positions to everyone and validates
finishes against its own clock. This "client movement, server flow" split is the standard
pragmatic model for a casual party platformer: no input lag, and nothing important
(scores, timers, the course, who won) is left to a client to decide.

### Message protocol (JSON over WS)

Client → server: `create`, `join`, `setName`, `ready`, `start`, `course`, `pos`,
`finish`, `rate`, `next`, `again`, `leaveToLobby`.

Server → client: `hello`, `joined`, `joinError`, `room` (full snapshot), `buildStart`,
`beatStart`, `pos` (all positions + authoritative clock), `playerDone`, `roundResult`,
`gameOver`, `reject` / `rejectFair`, `toast`.

### Game loop (server-driven)

1. **Lobby** — players join, ready up, host starts (needs the host).
2. **Build** — server picks the builder (rotates each round); others get a spectator
   countdown. Builder submits a grid; the server runs the same Start→Finish
   **reachability check** the editor uses and rejects an impossible course unless the
   builder forces it.
3. **Beat** — everyone (except the builder, who spectates) plays simultaneously for 60s.
   The server records each finish time; the round ends when the clock runs out or all
   beaters finish.
4. **Round** — server scores: fairness (peaks when ~half finish), creativity (piece
   variety), and live player star ratings. Host advances.
5. Repeat for the configured number of rounds, then **final standings**.

Disconnects are handled: a dropped builder skips the round, the host role reassigns, and
empty rooms are cleaned up after a minute.

## Deploy to a public URL

Any host that runs a long-lived Node process and allows WebSockets works. It's a single
process, no database. Config files for the common hosts are included.

### Render (free, one-click blueprint)
`render.yaml` is ready. Push this repo to GitHub, then in Render choose
**New → Blueprint** and pick the repo. It builds from `games/build-it-beat-it/server`
(set via `rootDir`), runs `npm ci --omit=dev`, starts with `npm start`, and health-checks
`/health`. WebSockets work on the free plan; the free instance sleeps after ~15 min idle
and cold-starts on the next hit.

### Fly.io (Docker)
```bash
cd games/build-it-beat-it/server
fly launch --no-deploy      # pick a unique app name + region, keep the included fly.toml
fly deploy
```
Fly builds the `Dockerfile` and gives you `https://<app>.fly.dev` with WebSockets over wss.

### Railway / Heroku-style
Point the platform at `games/build-it-beat-it/server`. `Procfile` (`web: node server.js`)
and the `Dockerfile` are both present, so Nixpacks or Docker builds work out of the box.
These inject `PORT` automatically, which the server reads.

### Docker anywhere (VPS, Cloud Run, …)
```bash
cd games/build-it-beat-it/server
docker build -t build-it-beat-it .
docker run -p 8080:8080 build-it-beat-it
```
The server binds `0.0.0.0` and reads `PORT` (default 8080), with a container `HEALTHCHECK`
on `/health`.

### Quick tunnel (no deploy)
Run locally and expose it temporarily:
```bash
npm start
ngrok http 8080
```

> One instance = one set of in-memory rooms. For horizontal scaling you'd move room state
> to Redis and use sticky sessions — not needed for friends-and-family play.

## Tuning

Physics constants and the 15 pieces are defined at the top of `public/index.html`
(client) and mirrored in `server.js` (tile ids + the reachability check). Keep the tile
id numbers in sync between the two if you add pieces.
