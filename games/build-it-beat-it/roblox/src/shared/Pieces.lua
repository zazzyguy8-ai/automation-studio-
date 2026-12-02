--!strict
-- The piece catalogue, shared by server (spawning + behaviour) and client (palette).
-- Lives at ReplicatedStorage.Shared.Pieces
-- id numbers MUST stay stable: they travel over the network and define courses.

export type Piece = {
	id: number,
	name: string,
	category: string,     -- "solid" | "hazard" | "effect" | "collectible" | "marker"
	color: Color3,
	material: Enum.Material,
	-- behaviour hints read by CourseService:
	solid: boolean?,      -- collidable floor/wall
	kill: boolean?,       -- touching it sends you back to Start
	ice: boolean?,        -- low friction
	bounce: boolean?,     -- launches you up
	conveyor: number?,    -- -1 left, +1 right
	boost: number?,       -- +1 right burst
	mover: string?,       -- "h" or "v"
	fan: boolean?,        -- upward column
	crumble: boolean?,    -- falls away after a step
	saw: boolean?,        -- spinning hazard
	collect: boolean?,    -- star
	marker: string?,      -- "start" | "finish"
}

local function c(r: number, g: number, b: number): Color3
	return Color3.fromRGB(r, g, b)
end

local Pieces = {}

Pieces.ID = {
	EMPTY = 0, BLOCK = 1, LEDGE = 2, ICE = 3, SPIKE = 4, LAVA = 5, SAW = 6,
	BOUNCE = 7, CONVR = 8, CONVL = 9, MOVEH = 10, MOVEV = 11, CRUMBLE = 12,
	FAN = 13, BOOST = 14, STAR = 15, START = 16, FINISH = 17,
}

-- Ordered list the palette renders (markers + eraser handled in UI separately).
Pieces.List = {
	{ id = 1,  name = "Block",    category = "solid",       color = c(57, 69, 107),  material = Enum.Material.SmoothPlastic, solid = true },
	{ id = 2,  name = "Ledge",    category = "solid",       color = c(138, 106, 68), material = Enum.Material.WoodPlanks,    solid = true },
	{ id = 3,  name = "Ice",      category = "effect",      color = c(170, 220, 255),material = Enum.Material.Ice,           solid = true, ice = true },
	{ id = 4,  name = "Spike",    category = "hazard",      color = c(201, 211, 238),material = Enum.Material.DiamondPlate,  kill = true },
	{ id = 5,  name = "Lava",     category = "hazard",      color = c(255, 90, 30),  material = Enum.Material.Neon,          kill = true },
	{ id = 6,  name = "Saw",      category = "hazard",      color = c(174, 184, 214),material = Enum.Material.Metal,         kill = true, saw = true },
	{ id = 7,  name = "Bounce",   category = "effect",      color = c(76, 217, 138), material = Enum.Material.Neon,          solid = true, bounce = true },
	{ id = 8,  name = "Belt →",   category = "effect",      color = c(54, 224, 200), material = Enum.Material.Metal,         solid = true, conveyor = 1 },
	{ id = 9,  name = "Belt ←",   category = "effect",      color = c(54, 224, 200), material = Enum.Material.Metal,         solid = true, conveyor = -1 },
	{ id = 10, name = "Mover ↔",  category = "effect",      color = c(124, 92, 255), material = Enum.Material.Neon,          solid = true, mover = "h" },
	{ id = 11, name = "Mover ↕",  category = "effect",      color = c(124, 92, 255), material = Enum.Material.Neon,          solid = true, mover = "v" },
	{ id = 12, name = "Crumble",  category = "effect",      color = c(150, 120, 90), material = Enum.Material.Slate,         solid = true, crumble = true },
	{ id = 13, name = "Fan",      category = "effect",      color = c(27, 39, 64),   material = Enum.Material.Metal,         fan = true },
	{ id = 14, name = "Boost →",  category = "effect",      color = c(255, 207, 92), material = Enum.Material.Neon,          solid = true, boost = 1 },
	{ id = 15, name = "Star",     category = "collectible", color = c(255, 207, 92), material = Enum.Material.Neon,          collect = true },
	{ id = 16, name = "Start",    category = "marker",      color = c(76, 217, 138), material = Enum.Material.Neon,          marker = "start" },
	{ id = 17, name = "Finish",   category = "marker",      color = c(238, 242, 255),material = Enum.Material.Neon,          marker = "finish" },
}

local byId: { [number]: Piece } = {}
for _, p in Pieces.List do
	byId[p.id] = p :: any
end
Pieces.ById = byId

function Pieces.get(id: number): Piece?
	return byId[id]
end

-- Does this piece count against the build budget? (everything but markers)
function Pieces.countsToBudget(id: number): boolean
	local p = byId[id]
	return p ~= nil and p.category ~= "marker"
end

return Pieces
