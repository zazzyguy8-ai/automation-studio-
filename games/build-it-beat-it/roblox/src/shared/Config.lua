--!strict
-- Shared configuration: grid, arena placement, timings, budget and tuning.
-- Lives at ReplicatedStorage.Shared.Config

local Config = {}

-- Grid (a side-on 2.5D lane: columns = X distance, rows = Y height)
Config.COLS = 26
Config.ROWS = 15
Config.CELL = 6           -- stud size of one grid cell
Config.LANE_DEPTH = 5     -- how deep (Z) the playable lane is

-- World placement: cell (row, col) maps to a world position.
-- Row 0 is the TOP of the board, Col 0 is the LEFT.
Config.ORIGIN = Vector3.new(0, 100, 0)  -- top-left cell corner; high enough to clear a default baseplate

-- Round flow (seconds)
Config.BUILD_TIME = 30
Config.BEAT_TIME = 60
Config.INTERMISSION = 6
Config.RESULTS_TIME = 12
Config.MIN_PLAYERS = 1          -- 1 lets you test solo; set to 2 for real parties
Config.ROUNDS = 5               -- builders rotate; game ends after this many rounds

-- Build limits
Config.PIECE_BUDGET = 70        -- max non-marker pieces per course

-- Character tuning (applied to each Humanoid)
Config.WALK_SPEED = 20
Config.JUMP_HEIGHT = 12         -- studs; ~2 cells so single-cell climbs are easy

-- Effect tuning
Config.BOUNCE_VELOCITY = 95     -- upward stud/s on a bounce pad
Config.CONVEYOR_SPEED = 16      -- stud/s a belt pushes along X
Config.BOOST_VELOCITY = 70      -- stud/s burst from a boost pad
Config.FAN_LIFT = 42            -- upward stud/s held while inside a fan column
Config.MOVER_RANGE = 2.4        -- cells a moving platform travels
Config.MOVER_TIME = 2.2         -- seconds for one leg of a mover's trip
Config.CRUMBLE_DELAY = 0.45     -- seconds after a step before a crumble block falls
Config.CRUMBLE_RESPAWN = 3.5    -- seconds before it comes back

-- Scoring
Config.SCORE_FAIR_MAX = 50
Config.SCORE_CREATIVE_MAX = 25
Config.SCORE_VOTE_MAX = 25
Config.SCORE_FINISH_BASE = 10   -- a beater gets this for finishing
Config.SCORE_SPEED_DIVISOR = 3  -- plus floor((BEAT_TIME - time)/divisor)

-- Convert a grid cell to the centre of that cell in world space.
function Config.cellToWorld(row: number, col: number): Vector3
	local o = Config.ORIGIN
	local x = o.X + col * Config.CELL + Config.CELL / 2
	local y = o.Y - row * Config.CELL - Config.CELL / 2
	return Vector3.new(x, y, o.Z)
end

-- Convert a world position to the nearest grid cell (row, col). May be out of range.
function Config.worldToCell(pos: Vector3): (number, number)
	local o = Config.ORIGIN
	local col = math.floor((pos.X - o.X) / Config.CELL)
	local row = math.floor((o.Y - pos.Y) / Config.CELL)
	return row, col
end

function Config.inBounds(row: number, col: number): boolean
	return row >= 0 and row < Config.ROWS and col >= 0 and col < Config.COLS
end

return Config
