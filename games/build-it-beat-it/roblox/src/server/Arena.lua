--!strict
-- Builds the static world: the ground floor, the invisible build plane used for
-- placement raycasts, the lane walls that keep players in the 2.5D plane, and the
-- lobby. Lives at ServerScriptService.Server.Arena

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Arena = {}

local function configureWorldOnce()
	workspace.Gravity = 110
	workspace.FallenPartsDestroyHeight = -500
	Lighting.Ambient = Color3.fromRGB(60, 66, 90)
	Lighting.OutdoorAmbient = Color3.fromRGB(70, 78, 105)
	Lighting.Brightness = 2
	Lighting.ClockTime = 15.5
end

local CELL = Config.CELL
local COLS, ROWS = Config.COLS, Config.ROWS
local boardW = COLS * CELL
local boardH = ROWS * CELL
local centerX = Config.ORIGIN.X + boardW / 2
local centerY = Config.ORIGIN.Y - boardH / 2
local bottomY = Config.ORIGIN.Y - boardH

local function part(props: { [string]: any }): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in props do
		(p :: any)[k] = v
	end
	return p
end

function Arena.build(): Folder
	configureWorldOnce()
	local existing = workspace:FindFirstChild("Arena")
	if existing then
		existing:Destroy()
	end
	-- remove the default Studio baseplate/spawn so it doesn't cut through the board
	local base = workspace:FindFirstChild("Baseplate")
	if base then base:Destroy() end
	for _, d in workspace:GetDescendants() do
		if d:IsA("SpawnLocation") and d.Name ~= "LobbySpawn" then
			d:Destroy()
		end
	end
	local folder = Instance.new("Folder")
	folder.Name = "Arena"

	-- Backboard (visual depth behind the lane)
	local back = part({
		Name = "Backboard",
		Size = Vector3.new(boardW + CELL * 2, boardH + CELL * 2, 1),
		Position = Vector3.new(centerX, centerY, -Config.LANE_DEPTH / 2 - 1),
		Color = Color3.fromRGB(14, 18, 30),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	back.Parent = folder

	-- Faint grid lines on the backboard, so the builder sees the cells
	local gridGui = Instance.new("SurfaceGui")
	gridGui.Face = Enum.NormalId.Front
	gridGui.CanvasSize = Vector2.new(COLS * 24, ROWS * 24)
	gridGui.Parent = back
	for ccol = 0, COLS do
		local line = Instance.new("Frame")
		line.BackgroundColor3 = Color3.fromRGB(30, 38, 58)
		line.BorderSizePixel = 0
		line.Size = UDim2.new(0, 1, 1, 0)
		line.Position = UDim2.new(ccol / COLS, 0, 0, 0)
		line.Parent = gridGui
	end
	for rrow = 0, ROWS do
		local line = Instance.new("Frame")
		line.BackgroundColor3 = Color3.fromRGB(30, 38, 58)
		line.BorderSizePixel = 0
		line.Size = UDim2.new(1, 0, 0, 1)
		line.Position = UDim2.new(0, 0, rrow / ROWS, 0)
		line.Parent = gridGui
	end

	-- Invisible build plane for client raycasts (named so the client can find it)
	local plane = part({
		Name = "BuildPlane",
		Size = Vector3.new(boardW, boardH, 0.2),
		Position = Vector3.new(centerX, centerY, 0),
		Transparency = 1,
		CanCollide = false,
	})
	plane.Parent = folder

	-- Ground floor beneath the lane: falling lands here (only lava/hazards kill)
	local floor = part({
		Name = "GroundFloor",
		Size = Vector3.new(boardW + CELL * 4, CELL, Config.LANE_DEPTH + 2),
		Position = Vector3.new(centerX, bottomY - CELL / 2, 0),
		Color = Color3.fromRGB(22, 29, 48),
		Material = Enum.Material.SmoothPlastic,
	})
	floor.Parent = folder

	-- Lane walls (invisible) keep players in the Z plane
	for _, z in { Config.LANE_DEPTH / 2 + 0.5, -Config.LANE_DEPTH / 2 - 0.5 } do
		local wall = part({
			Name = "LaneWall",
			Size = Vector3.new(boardW + CELL * 4, boardH + CELL * 4, 1),
			Position = Vector3.new(centerX, centerY, z),
			Transparency = 1,
			CanCollide = true,
		})
		wall.Parent = folder
	end

	-- Side caps so you can't run off the ends
	for _, x in { Config.ORIGIN.X - 0.5, Config.ORIGIN.X + boardW + 0.5 } do
		local cap = part({
			Name = "EndCap",
			Size = Vector3.new(1, boardH + CELL * 4, Config.LANE_DEPTH + 2),
			Position = Vector3.new(x, centerY, 0),
			Transparency = 1,
			CanCollide = true,
		})
		cap.Parent = folder
	end

	-- Lobby pad in front of the board where players wait between rounds
	local lobby = part({
		Name = "LobbyPad",
		Size = Vector3.new(40, 1, 20),
		Position = Vector3.new(centerX, bottomY + 2, Config.LANE_DEPTH / 2 + 24),
		Color = Color3.fromRGB(30, 38, 60),
		Material = Enum.Material.SmoothPlastic,
	})
	lobby.Parent = folder

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "LobbySpawn"
	spawn.Anchored = true
	spawn.Size = Vector3.new(8, 1, 8)
	spawn.Position = lobby.Position + Vector3.new(0, 1, 0)
	spawn.Neutral = true
	spawn.Duration = 0
	spawn.Transparency = 1
	spawn.CanCollide = false
	spawn.Parent = folder

	folder.Parent = workspace
	return folder
end

-- Where a beater spawns for a given Start cell.
function Arena.startCFrame(startCell: any): CFrame
	local pos = Config.cellToWorld(startCell.row, startCell.col)
	return CFrame.new(pos + Vector3.new(0, CELL, 0))
end

function Arena.lobbyCFrame(): CFrame
	local lobby = workspace:FindFirstChild("Arena") and workspace.Arena:FindFirstChild("LobbyPad")
	if lobby then
		return (lobby :: Part).CFrame * CFrame.new(0, 4, 0)
	end
	return CFrame.new(centerX, bottomY + 6, Config.LANE_DEPTH / 2 + 24)
end

-- A perch for the builder to watch from during the beat phase.
function Arena.perchCFrame(): CFrame
	return CFrame.new(centerX, centerY, Config.LANE_DEPTH / 2 + 30)
end

return Arena
