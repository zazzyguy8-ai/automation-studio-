--!strict
-- Spawns the 3D course from the authoritative grid and runs every piece's
-- behaviour during the beat phase. Lives at ServerScriptService.Server.CourseService

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Pieces = require(Shared:WaitForChild("Pieces"))
local Arena = require(script.Parent:WaitForChild("Arena"))

local ID = Pieces.ID
local CELL = Config.CELL
local COLS = Config.COLS

local SPARKLE = "rbxasset://textures/particles/sparkles_main.dds"

local CourseService = {}

local cellParts: { [number]: BasePart } = {}  -- key -> part
local movers: { { part: BasePart, last: Vector3, delta: Vector3 } } = {}
local saws: { BasePart } = {}
local crumbleState: { [number]: string } = {}  -- key -> "idle"|"falling"|"gone"
local collectedStars: { [number]: boolean } = {}
local boostDebounce: { [Player]: number } = {}
local bounceDebounce: { [Player]: number } = {}

local active = false
local hb: RBXScriptConnection? = nil
local activeGrid: any = nil
local activeStart: any = nil
local activeFinish: any = nil
local hooks: any = nil

local function key(row: number, col: number): number
	return row * COLS + col
end
local function idAt(row: number, col: number): number
	local r = activeGrid and activeGrid[row]
	if not r then return 0 end
	return r[col] or 0
end

-- ---------- juice: lights + ambient particles on a piece ----------
local function light(parent: BasePart, color: Color3, brightness: number, range: number)
	local l = Instance.new("PointLight")
	l.Color = color
	l.Brightness = brightness
	l.Range = range
	l.Parent = parent
end

local function emitter(parent: BasePart, props: { [string]: any })
	local e = Instance.new("ParticleEmitter")
	e.Texture = SPARKLE
	for k, v in props do
		(e :: any)[k] = v
	end
	e.Parent = parent
end

-- Give each special piece some visible life so the arena reads as a real game.
local function decorate(p: BasePart, def: any, id: number)
	if def.bounce then
		light(p, Color3.fromRGB(76, 217, 138), 1.6, CELL * 1.4)
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(120, 255, 180)),
			Lifetime = NumberRange.new(0.5, 0.9),
			Rate = 10,
			Speed = NumberRange.new(5, 9),
			SpreadAngle = Vector2.new(18, 18),
			Acceleration = Vector3.new(0, 10, 0),
			Size = NumberSequence.new(0.5, 0),
			Transparency = NumberSequence.new(0.2, 1),
			EmissionDirection = Enum.NormalId.Top,
		})
	elseif def.fan then
		light(p, Color3.fromRGB(120, 200, 255), 1.2, CELL * 1.6)
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(200, 230, 255)),
			Lifetime = NumberRange.new(0.6, 1.0),
			Rate = 26,
			Speed = NumberRange.new(16, 24),
			SpreadAngle = Vector2.new(10, 10),
			Acceleration = Vector3.new(0, 20, 0),
			Size = NumberSequence.new(0.7, 0.1),
			Transparency = NumberSequence.new(0.3, 1),
			EmissionDirection = Enum.NormalId.Top,
		})
	elseif def.boost then
		light(p, Color3.fromRGB(255, 207, 92), 1.6, CELL * 1.3)
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(255, 225, 140)),
			Lifetime = NumberRange.new(0.4, 0.7),
			Rate = 14,
			Speed = NumberRange.new(10, 16),
			SpreadAngle = Vector2.new(12, 12),
			Size = NumberSequence.new(0.5, 0),
			Transparency = NumberSequence.new(0.2, 1),
			EmissionDirection = Enum.NormalId.Right,
		})
	elseif def.collect then
		light(p, Color3.fromRGB(255, 221, 102), 2, CELL * 1.5)
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(255, 240, 170)),
			Lifetime = NumberRange.new(0.6, 1.1),
			Rate = 12,
			Speed = NumberRange.new(1, 3),
			SpreadAngle = Vector2.new(180, 180),
			Size = NumberSequence.new(0.6, 0),
			Transparency = NumberSequence.new(0.1, 1),
			LightEmission = 1,
		})
	elseif def.saw then
		-- spinning blade: a tight cold-metal spark ring, no glow
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(220, 230, 255)),
			Lifetime = NumberRange.new(0.2, 0.4),
			Rate = 18,
			Speed = NumberRange.new(6, 12),
			SpreadAngle = Vector2.new(160, 160),
			Size = NumberSequence.new(0.35, 0),
			Transparency = NumberSequence.new(0.2, 1),
			LightEmission = 0.7,
		})
	elseif def.kill then
		-- lava/spike glow + rising embers
		light(p, Color3.fromRGB(255, 96, 60), 1.4, CELL * 1.3)
		emitter(p, {
			Color = ColorSequence.new(Color3.fromRGB(255, 140, 70)),
			Lifetime = NumberRange.new(0.6, 1.2),
			Rate = 10,
			Speed = NumberRange.new(3, 7),
			SpreadAngle = Vector2.new(25, 25),
			Acceleration = Vector3.new(0, 8, 0),
			Size = NumberSequence.new(0.5, 0),
			Transparency = NumberSequence.new(0.3, 1),
			EmissionDirection = Enum.NormalId.Top,
		})
	elseif id == ID.FINISH then
		light(p, Color3.fromRGB(255, 255, 255), 2, CELL * 1.8)
		emitter(p, {
			Color = ColorSequence.new({
				ColorSequenceKeypoint.new(0, Color3.fromRGB(120, 255, 200)),
				ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 255, 255)),
			}),
			Lifetime = NumberRange.new(0.8, 1.4),
			Rate = 16,
			Speed = NumberRange.new(2, 5),
			SpreadAngle = Vector2.new(180, 180),
			Size = NumberSequence.new(0.7, 0),
			Transparency = NumberSequence.new(0.1, 1),
			LightEmission = 0.8,
		})
	elseif id == ID.START then
		light(p, Color3.fromRGB(120, 200, 255), 1.2, CELL * 1.4)
	end
end

-- ---------- spawning (used live during the build phase) ----------
local function makeCellPart(row: number, col: number, id: number): BasePart?
	local def = Pieces.get(id)
	if not def then return nil end
	local pos = Config.cellToWorld(row, col)
	local p: BasePart

	if def.collect then
		local ball = Instance.new("Part")
		ball.Shape = Enum.PartType.Ball
		ball.Size = Vector3.new(CELL * 0.5, CELL * 0.5, CELL * 0.5)
		p = ball
	elseif def.saw then
		local cyl = Instance.new("Part")
		cyl.Shape = Enum.PartType.Cylinder
		cyl.Size = Vector3.new(0.6, CELL * 0.95, CELL * 0.95)
		p = cyl
	else
		local b = Instance.new("Part")
		b.Size = Vector3.new(CELL - 0.3, CELL - 0.3, Config.LANE_DEPTH)
		p = b
	end

	p.Name = "Cell_" .. row .. "_" .. col
	p.Anchored = true
	p.Color = def.color
	p.Material = def.material
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth

	-- collidability: only true solids collide. Hazards/fan/star/markers are pass-through,
	-- so touching them is detected by cell overlap rather than by standing on them.
	local collide = (def.solid == true)
	p.CanCollide = collide
	p.CanQuery = true

	if def.ice then
		p.CustomPhysicalProperties = PhysicalProperties.new(0.7, 0.02, 0.5)
	end
	if def.saw then
		p.CFrame = CFrame.new(pos) * CFrame.Angles(0, 0, math.rad(90))
		p.Color = def.color
	else
		p.Position = pos
	end
	if def.marker then
		p.Transparency = 0.25
	end

	decorate(p, def, id)

	local arena = workspace:FindFirstChild("Arena")
	p.Parent = arena or workspace
	return p
end

function CourseService.setCell(row: number, col: number, id: number)
	local k = key(row, col)
	local old = cellParts[k]
	if old then
		old:Destroy()
		cellParts[k] = nil
	end
	if id ~= 0 then
		local p = makeCellPart(row, col, id)
		if p then
			cellParts[k] = p
		end
	end
end

function CourseService.clearAll()
	CourseService.deactivate()
	for _, p in cellParts do
		p:Destroy()
	end
	cellParts = {}
	table.clear(crumbleState)
	table.clear(collectedStars)
end

-- ---------- beat-phase behaviour ----------
local function triggerCrumble(k: number, part: BasePart)
	if crumbleState[k] == "falling" or crumbleState[k] == "gone" then return end
	crumbleState[k] = "falling"
	task.delay(Config.CRUMBLE_DELAY, function()
		if not part.Parent then return end
		crumbleState[k] = "gone"
		part.CanCollide = false
		part.Transparency = 0.7
		task.delay(Config.CRUMBLE_RESPAWN, function()
			if not part.Parent then return end
			crumbleState[k] = "idle"
			part.CanCollide = true
			part.Transparency = 0
		end)
	end)
end

local function respawn(player: Player, char: Model)
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then return end
	root.CFrame = Arena.startCFrame(activeStart)
	root.AssemblyLinearVelocity = Vector3.zero
	if hooks and hooks.onDeath then hooks.onDeath(player) end
end

local function groundedCellId(root: BasePart): (number, number, number)
	-- cell just under the feet
	local footPos = root.Position - Vector3.new(0, 3.2, 0)
	local r, cfoot = Config.worldToCell(footPos)
	return idAt(r, cfoot), r, cfoot
end

local function step(dt: number)
	-- update movers' deltas and spin saws
	for _, m in movers do
		local pos = m.part.Position
		m.delta = pos - m.last
		m.last = pos
	end
	for _, s in saws do
		s.CFrame = s.CFrame * CFrame.Angles(math.rad(540 * dt), 0, 0)
	end

	for _, player in Players:GetPlayers() do
		if not (hooks and hooks.isBeater(player)) then continue end
		local char = player.Character
		if not char then continue end
		local hum = char:FindFirstChildOfClass("Humanoid")
		local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if not hum or not root or hum.Health <= 0 then continue end

		local bodyR, bodyC = Config.worldToCell(root.Position)
		local bodyId = idAt(bodyR, bodyC)

		-- finish
		if activeFinish and bodyR == activeFinish.row and bodyC == activeFinish.col then
			if hooks.onFinish then hooks.onFinish(player) end
			continue
		end
		-- hazards (overlapping a kill cell: sample body, head and feet)
		local hazardHit = false
		local headR, headC = Config.worldToCell(root.Position + Vector3.new(0, 1.5, 0))
		local footR0, footC0 = Config.worldToCell(root.Position - Vector3.new(0, 3.2, 0))
		for _, cell in { { bodyR, bodyC }, { headR, headC }, { footR0, footC0 } } do
			local def = Pieces.get(idAt(cell[1], cell[2]))
			if def and def.kill then hazardHit = true end
		end
		if hazardHit then
			respawn(player, char)
			continue
		end
		-- stars
		if bodyId == ID.STAR then
			local k = key(bodyR, bodyC)
			if not collectedStars[k] then
				collectedStars[k] = true
				local p = cellParts[k]
				if p then p.Transparency = 1 p.CanQuery = false end
				if hooks.onCollect then hooks.onCollect(player) end
			end
		end
		-- fan lift (while body is inside a fan column cell)
		if bodyId == ID.FAN then
			local v = root.AssemblyLinearVelocity
			root.AssemblyLinearVelocity = Vector3.new(v.X, Config.FAN_LIFT, 0)
		end

		local grounded = hum.FloorMaterial ~= Enum.Material.Air
		local footId, footR, footC = groundedCellId(root)

		if grounded then
			-- belts: nudge position along X
			if footId == ID.CONVR then
				root.CFrame = root.CFrame + Vector3.new(Config.CONVEYOR_SPEED * dt, 0, 0)
			elseif footId == ID.CONVL then
				root.CFrame = root.CFrame - Vector3.new(Config.CONVEYOR_SPEED * dt, 0, 0)
			end
			-- boost pad (debounced)
			if footId == ID.BOOST then
				local now = os.clock()
				if (now - (boostDebounce[player] or 0)) > 0.4 then
					boostDebounce[player] = now
					local v = root.AssemblyLinearVelocity
					root.AssemblyLinearVelocity = Vector3.new(Config.BOOST_VELOCITY, v.Y, 0)
				end
			end
			-- bounce pad (debounced)
			if footId == ID.BOUNCE then
				local now = os.clock()
				if (now - (bounceDebounce[player] or 0)) > 0.3 then
					bounceDebounce[player] = now
					local v = root.AssemblyLinearVelocity
					root.AssemblyLinearVelocity = Vector3.new(v.X, Config.BOUNCE_VELOCITY, 0)
				end
			end
			-- crumble: trigger the block under the feet
			if footId == ID.CRUMBLE then
				local k = key(footR, footC)
				local p = cellParts[k]
				if p then triggerCrumble(k, p) end
			end
		end

		-- carried by a moving platform (raycast straight down)
		local rp = RaycastParams.new()
		rp.FilterType = Enum.RaycastFilterType.Include
		local moverParts = {}
		for _, m in movers do table.insert(moverParts, m.part) end
		rp.FilterDescendantsInstances = moverParts
		if #moverParts > 0 then
			local hit = workspace:Raycast(root.Position, Vector3.new(0, -4, 0), rp)
			if hit and hit.Instance then
				for _, m in movers do
					if m.part == hit.Instance then
						root.CFrame = root.CFrame + m.delta
						break
					end
				end
			end
		end
	end
end

function CourseService.activate(grid: any, startCell: any, finishCell: any, h: any)
	activeGrid = grid
	activeStart = startCell
	activeFinish = finishCell
	hooks = h
	table.clear(crumbleState)
	table.clear(collectedStars)
	table.clear(boostDebounce)
	table.clear(bounceDebounce)
	movers = {}
	saws = {}

	-- wire up movers and saws from the live parts
	for k, part in cellParts do
		local row = math.floor(k / COLS)
		local col = k % COLS
		local id = idAt(row, col)
		local def = Pieces.get(id)
		if def and def.mover then
			local origin = part.Position
			local range = Config.MOVER_RANGE * CELL
			local goal
			if def.mover == "h" then
				goal = { CFrame = CFrame.new(origin + Vector3.new(range, 0, 0)) }
				part.CFrame = CFrame.new(origin - Vector3.new(range, 0, 0))
			else
				goal = { CFrame = CFrame.new(origin + Vector3.new(0, range, 0)) }
				part.CFrame = CFrame.new(origin - Vector3.new(0, range, 0))
			end
			local info = TweenInfo.new(Config.MOVER_TIME, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true)
			local tw = TweenService:Create(part, info, goal)
			tw:Play()
			table.insert(movers, { part = part, last = part.Position, delta = Vector3.zero })
		elseif def and def.saw then
			table.insert(saws, part)
		end
		if def and def.crumble then
			crumbleState[k] = "idle"
		end
	end

	active = true
	hb = RunService.Heartbeat:Connect(function(dt)
		if active then step(dt) end
	end)
end

function CourseService.deactivate()
	active = false
	if hb then hb:Disconnect() hb = nil end
	-- reset crumble visuals
	for k, _ in crumbleState do
		local p = cellParts[k]
		if p then p.CanCollide = true p.Transparency = 0 end
	end
	table.clear(crumbleState)
	table.clear(collectedStars)
	movers = {}
	saws = {}
end

return CourseService
