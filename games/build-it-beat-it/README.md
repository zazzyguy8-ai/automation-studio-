# Build It, Beat It

A party platformer where **players build the obstacle courses**, not the developer.

One player builds a tiny course in 30 seconds from a palette of 15 pieces. Everyone
else gets 60 seconds to survive it and reach the Finish. The builder scores points
when the course is **hard but fair** — beaten by some players but not all. Then a new
player builds. Highest points after the final round wins.

## Play

Open `index.html` in any modern browser. No build step, no server — it's a single
self-contained file (HTML + Canvas + vanilla JS).

## The loop

1. **Build** — pick pieces, click/drag on the grid, place a Start and a Finish.
2. **Fairness check** — the game verifies a route from Start to Finish exists before
   anyone plays (a course nobody can beat scores zero).
3. **Beat** — each other player gets 60s to clear it. Hazards respawn you; the clock
   keeps ticking.
4. **Score & vote** — builder earns Fairness + Creativity + player star ratings;
   beaters earn points for finishing and for speed.
5. **Next builder** — rotate until the last round.

Modes: **Quick play** (solo build-and-beat with a local best time) and **Party**
(hot-seat, 1–6 players, rounds and a leaderboard).

## The 15 pieces

Block, Ledge (one-way), Ice, Spike, Lava, Saw, Bounce pad, Belt → / ←, Mover ↔ / ↕,
Crumble, Fan (updraft), Boost →, Star (collectible). Plus Start and Finish markers.

## Two ways to play

- **`index.html`** — the standalone single-file game: solo quick play and **hot-seat**
  party mode (pass the device). Runs anywhere, including as a hosted page, with no server.
- **`server/`** — the **real-time online multiplayer** version: a Node + WebSocket server
  that serves its own client. Players join a room by code and all play the same course at
  once, seeing each other's ghosts live. See `server/README.md` to run and deploy it.
  (The online client can't be a claude.ai Artifact because that sandbox blocks WebSockets —
  the server hosts the client so they share one origin.)
