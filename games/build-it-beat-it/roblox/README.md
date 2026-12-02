# Build It, Beat It — Roblox experience

The real Roblox version: a round-based party game where **one player builds an obstacle
course** from a 15-piece palette and **everyone else races to beat it at the same time**.
The builder scores for a course that's hard but fair; highest points after the last round wins.

Written in Luau as a Rojo project. It is **server-authoritative** (rounds, timers, the
course, scoring and the fairness check all live on the server) with client-side movement
and a side-on camera.

> Heads up: this was written outside Roblox Studio and has **not been run in Studio yet**.
> Open it, press Play, and expect to tune a few numbers (jump height, walk speed, camera
> distance) — they're all collected in `src/shared/Config.lua`.

## What's in the box

```
roblox/
  default.project.json        Rojo project (maps the folders into Roblox services)
  src/shared/                 ReplicatedStorage.Shared (ModuleScripts)
    Config.lua                grid size, timings, budget, physics + scoring tuning
    Pieces.lua                the 15 pieces + Start/Finish (ids, colours, behaviour)
    Remotes.lua               creates/awaits the RemoteEvents
    Reachability.lua          Start→Finish fairness check (same heuristic as the web build)
  src/server/                 ServerScriptService.Server
    GameManager.server.lua    the round loop: lobby → build → beat → results → next
                              (+ native leaderstats so the top-right Roblox board shows Points)
    Arena.lua                 builds the lane, ground, build plane, walls, lobby
    CourseService.lua         spawns the 3D pieces (with lights + particles) and runs behaviours
    Effects.lua               confetti bursts on finish and the win (built-in textures, no assets)
  src/client/                 StarterPlayer.StarterPlayerScripts.Client
    ClientMain.client.lua     camera, HUD, build palette + placement, lobby/results/voting UI,
                              3D piece icons (ViewportFrame), colour-coded nametags, player
                              trails, the live standings leaderboard and the sound system
```

## Leaderboard & "where are we"
- **Native board:** Roblox's own top-right player list shows each player's **Points**
  (`leaderstats`), updated live by the server.
- **Standings card:** a branded panel (top-right, under the bar) ranks everyone by score with
  colour dots, highlights the current **🔨 builder**, marks **(you)**, and shows a round pill
  (**R2/5**) so you always know how far into the game you are. It's up during build, beat and
  results; the lobby and final screens have their own lists.

## Run it in Studio

### Option A — Rojo (recommended)
1. Install Rojo: the **Rojo** plugin in Studio, plus the CLI (`cargo install rojo`, `aftman`,
   or the VS Code extension). Rojo 7.x.
2. From this folder: `rojo serve`
3. In Studio: open a new baseplate, open the Rojo plugin, **Connect**. The scripts sync in.
4. Press **Play**. (Rojo won't delete Studio's default Baseplate/Spawn, but the game removes
   them at runtime, so that's fine.)

### Option B — no Rojo (manual paste)
Recreate this tree in Studio and paste each file's contents:
- `ReplicatedStorage` → Folder **Shared** → 4 **ModuleScripts**: `Config`, `Pieces`, `Remotes`, `Reachability`
- `ServerScriptService` → Folder **Server** → `GameManager` (**Script**), `Arena` (**ModuleScript**), `CourseService` (**ModuleScript**)
- `StarterPlayer` → `StarterPlayerScripts` → Folder **Client** → `ClientMain` (**LocalScript**)

Names and class types must match exactly (the `.server.lua`/`.client.lua`/`.lua` suffixes tell
Rojo which is a Script / LocalScript / ModuleScript).

## How to play

1. **Lobby** — the host (first to join) presses **Start game**. Set `Config.MIN_PLAYERS = 1`
   to test solo (it's already 1); raise it for real parties.
2. **Build (30s)** — if it's your turn you get the palette. Pick a piece, click a grid cell to
   place, right-click or the **Erase** tool to remove. You must place a **Start** and a
   **Finish**. Number/letter keys are shortcuts. Press **Send course** when done. If the
   fairness check can't find a route it bounces once — press again to force it.
   Everyone else sees a "someone is building" screen (no peeking).
3. **Beat (60s)** — everyone except the builder spawns at Start and races to the Finish, all at
   once, seeing each other. Hazards send you back to Start; the clock keeps running. The
   builder watches.
4. **Results** — the builder scores Fairness (best when ~half finish) + Creativity (piece
   variety) + Star votes from the beaters. Beaters score for finishing and speed.
5. Repeat for `Config.ROUNDS` rounds, rotating the builder, then final standings.

### The 15 pieces
Block, Ledge, Ice, Spike, Lava, Saw, Bounce, Belt → / ←, Mover ↔ / ↕, Crumble, Fan, Boost →,
Star. Plus Start and Finish markers.

## Publishing to Roblox
File → Publish to Roblox As… → create a new experience. Set it to your genre, allow the player
count you want, and set it Public when ready. No external services or HTTP are used, so nothing
else needs configuring.

## Tuning (all in `src/shared/Config.lua`)
- **Feel:** `WALK_SPEED`, `JUMP_HEIGHT`, and `workspace.Gravity` (set in `Arena.lua`, currently 110).
  Jump height should clear ~1 cell so single steps are easy and 2-cell climbs need a Bounce.
- **Grid / scale:** `COLS`, `ROWS`, `CELL`, `LANE_DEPTH`, `ORIGIN`.
- **Timings:** `BUILD_TIME`, `BEAT_TIME`, `ROUNDS`, `MIN_PLAYERS`.
- **Effects:** `BOUNCE_VELOCITY`, `CONVEYOR_SPEED`, `BOOST_VELOCITY`, `FAN_LIFT`, `MOVER_*`, `CRUMBLE_*`.

## Juice — effects & sound

**Visuals (work out of the box, no uploads):**
- **Confetti** erupts at the Finish flag each time someone crosses it, and rains over the
  lobby on the final win (`src/server/Effects.lua`). Colours are `Config.CONFETTI`.
- **Piece glow + particles:** bounce pads sparkle green, fans blow a visible updraft, lava
  glows and throws embers, boosts and stars shimmer, and Start/Finish are lit. Added in
  `CourseService.decorate`. These use the engine's built-in sparkle texture and `PointLight`s,
  so nothing needs an asset id.
- **Player trails:** each racer leaves a short motion trail in their player colour.

> Lots of lit pieces at once costs some performance. If a huge course ever feels heavy,
> trim the `light(...)` calls in `CourseService.decorate` — the particles are cheap, the
> lights are the expensive part.

**Sound.** All game cues route through one place: `Config.SOUNDS` (ids) + the client's
`playSfx`. Cues are wired for: placing/erasing a piece, your build turn, submitting, the race
start, grabbing a star, finishing, dying to a hazard, the round summary, casting a vote, and
the win. Roblox *already* plays built-in footstep/jump/landing sounds on every character, so
movement has audio immediately.

The extra cues ship **silent on purpose** (every id is `0`). Roblox's audio-privacy rules mean
an uploaded sound only plays if your experience is allowed to use it, so dropping in random ids
usually won't work — picking your own takes about a minute:

1. In Studio: **View → Toolbox → Creator Store → Audio**, or browse
   [create.roblox.com/store/audio](https://create.roblox.com/store/audio).
2. Find a free SFX, click it, copy its **Asset ID** (the number).
3. Paste it into the matching key in `src/shared/Config.lua` → `Config.SOUNDS`
   (e.g. `collect = 1234567890`). Set `Config.MUSIC_ID` for looped background music.
4. Press Play. A bad or disallowed id simply stays silent — it never errors — so experiment
   freely. Tune overall loudness with `Config.SOUND_VOLUME`.

## Known rough edges (worth testing first)
- **Camera** is a fixed side-on shot framing the whole board; `Config`/`ClientMain` distance may
  need a nudge for your screen.
- **Moving platforms** carry riders via a downward raycast each frame — solid, but fast movers can
  feel slippery; tune `MOVER_TIME`/`MOVER_RANGE`.
- **Conveyors** nudge the character's position along X; keep `CONVEYOR_SPEED` modest.
- Hazards are overlap-based (non-collidable), matching the original design — you fall *through*
  lava/spikes and die on contact, rather than standing on them.
