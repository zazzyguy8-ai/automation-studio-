--!strict
-- The authoritative game loop: lobby, builder rotation, build/beat/results phases,
-- scoring and voting. Lives at ServerScriptService.Server.GameManager

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Pieces = require(Shared:WaitForChild("Pieces"))
local Reachability = require(Shared:WaitForChild("Reachability"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local Arena = require(script.Parent:WaitForChild("Arena"))
local CourseService = require(script.Parent:WaitForChild("CourseService"))
local Effects = require(script.Parent:WaitForChild("Effects"))

local ID = Pieces.ID
local COLORS = {
	Color3.fromRGB(54, 224, 200), Color3.fromRGB(255, 92, 138), Color3.fromRGB(255, 207, 92),
	Color3.fromRGB(124, 92, 255), Color3.fromRGB(76, 217, 138), Color3.fromRGB(255, 159, 69),
	Color3.fromRGB(92, 200, 255), Color3.fromRGB(224, 124, 255),
}

-- ---------------- state ----------------
type PlayerRec = { player: Player, name: string, pts: number, color: Color3, joinIndex: number }
local recs: { [number]: PlayerRec } = {}   -- userId -> rec
local joinSeq = 0

local grid: any = {}
local startCell: any = nil
local finishCell: any = nil
local usedBudget = 0

local phase = "lobby"
local round = 0
local builder: Player? = nil
local builderIndex = 0
local timeLeft = 0

local beatStart = 0
local finishes: { [number]: number } = {}    -- userId -> finish time
local collected: { [number]: number } = {}    -- userId -> stars
local votes: { [number]: number } = {}         -- voterUserId -> stars (this round)
local courseVariety = 0
local roundResult: any = nil
local allowImpossibleNext = false
local startSignal = false

-- ---------------- grid helpers ----------------
local function freshGrid()
	grid = {}
	for r = 0, Config.ROWS - 1 do
		grid[r] = {}
		for c = 0, Config.COLS - 1 do
			grid[r][c] = 0
		end
	end
	startCell = nil
	finishCell = nil
	usedBudget = 0
end

local function recountBudget()
	local n = 0
	for r = 0, Config.ROWS - 1 do
		for c = 0, Config.COLS - 1 do
			if Pieces.countsToBudget(grid[r][c]) then n += 1 end
		end
	end
	usedBudget = n
end

-- ---------------- player ordering ----------------
local function orderedPlayers(): { Player }
	local list = {}
	for _, rec in recs do table.insert(list, rec) end
	table.sort(list, function(a, b) return a.joinIndex < b.joinIndex end)
	local out = {}
	for _, rec in list do table.insert(out, rec.player) end
	return out
end

local function hostPlayer(): Player?
	local ordered = orderedPlayers()
	return ordered[1]
end

-- ---------------- leaderstats (Roblox's native top-right board) ----------------
local function ensureLeaderstats(player: Player): IntValue
	local ls = player:FindFirstChild("leaderstats")
	if not ls then
		ls = Instance.new("Folder")
		ls.Name = "leaderstats"
		ls.Parent = player
	end
	local pts = ls:FindFirstChild("Points") :: IntValue?
	if not pts then
		pts = Instance.new("IntValue")
		pts.Name = "Points"
		pts.Parent = ls
	end
	return pts
end

-- ---------------- networking helpers ----------------
local function broadcastScoreboard()
	local list = {}
	for _, rec in recs do
		table.insert(list, { name = rec.name, pts = rec.pts, userId = rec.player.UserId, color = rec.color })
		local pts = ensureLeaderstats(rec.player)
		pts.Value = rec.pts
	end
	table.sort(list, function(a, b) return a.pts > b.pts end)
	Remotes.Scoreboard:FireAllClients({ players = list })
end

local function broadcastPhase()
	local host = hostPlayer()
	Remotes.Phase:FireAllClients({
		phase = phase,
		round = round,
		maxRounds = Config.ROUNDS,
		builderUserId = builder and builder.UserId or 0,
		builderName = builder and (recs[builder.UserId] and recs[builder.UserId].name or builder.Name) or "",
		hostUserId = host and host.UserId or 0,
		useTimer = true,
		budget = Config.PIECE_BUDGET,
	})
end

local function toast(msg: string)
	Remotes.Toast:FireAllClients({ msg = msg })
end

-- ---------------- players ----------------
local function isBeater(player: Player): boolean
	return phase == "beat" and builder ~= nil and player ~= builder and finishes[player.UserId] == nil
end

local function tuneCharacter(char: Model)
	local hum = char:FindFirstChildOfClass("Humanoid") or char:WaitForChild("Humanoid", 5)
	if hum and hum:IsA("Humanoid") then
		hum.UseJumpPower = false
		hum.JumpHeight = Config.JUMP_HEIGHT
		hum.WalkSpeed = Config.WALK_SPEED
	end
end

local function teleport(player: Player, cf: CFrame)
	local char = player.Character
	if not char then return end
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root then
		root.CFrame = cf
		root.AssemblyLinearVelocity = Vector3.zero
	end
end

local function onPlayerAdded(player: Player)
	joinSeq += 1
	recs[player.UserId] = {
		player = player, name = player.Name, pts = 0,
		color = COLORS[((joinSeq - 1) % #COLORS) + 1], joinIndex = joinSeq,
	}
	player.CharacterAdded:Connect(function(char)
		tuneCharacter(char)
		-- a fresh character during beat (respawned by death elsewhere) goes to lobby if not a beater
		task.wait(0.1)
		if phase ~= "beat" then
			teleport(player, Arena.lobbyCFrame())
		end
	end)
	broadcastScoreboard()
	broadcastPhase()
	Remotes.Toast:FireClient(player, { msg = "Welcome! " .. (#orderedPlayers() < Config.MIN_PLAYERS and "Waiting for players…" or "Host can start the game.") })
end

local function onPlayerRemoving(player: Player)
	recs[player.UserId] = nil
	finishes[player.UserId] = nil
	if builder == player and (phase == "build" or phase == "beat") then
		toast("The builder left — moving on")
	end
	broadcastScoreboard()
end

-- ---------------- build phase input ----------------
local function applyPlace(player: Player, row: number, col: number, id: number)
	if phase ~= "build" or player ~= builder then return end
	if not Config.inBounds(row, col) then return end
	local def = Pieces.get(id)
	if not def then return end

	local cur = grid[row][col]
	if def.marker == "start" then
		if startCell then grid[startCell.row][startCell.col] = 0 CourseService.setCell(startCell.row, startCell.col, 0) end
		startCell = { row = row, col = col }
	elseif def.marker == "finish" then
		if finishCell then grid[finishCell.row][finishCell.col] = 0 CourseService.setCell(finishCell.row, finishCell.col, 0) end
		finishCell = { row = row, col = col }
	else
		-- budget only when filling an empty cell
		if cur == 0 and Pieces.countsToBudget(id) and usedBudget >= Config.PIECE_BUDGET then
			Remotes.Toast:FireClient(player, { msg = "Piece budget full" })
			return
		end
	end
	-- clear marker refs if we overwrote one
	if cur == ID.START then startCell = nil end
	if cur == ID.FINISH then finishCell = nil end

	grid[row][col] = id
	CourseService.setCell(row, col, id)
	recountBudget()
	Remotes.CellChanged:FireClient(player, { row = row, col = col, pieceId = id, used = usedBudget })
end

local function applyErase(player: Player, row: number, col: number)
	if phase ~= "build" or player ~= builder then return end
	if not Config.inBounds(row, col) then return end
	local cur = grid[row][col]
	if cur == ID.START then startCell = nil end
	if cur == ID.FINISH then finishCell = nil end
	grid[row][col] = 0
	CourseService.setCell(row, col, 0)
	recountBudget()
	Remotes.CellChanged:FireClient(player, { row = row, col = col, pieceId = 0, used = usedBudget })
end

Remotes.Place.OnServerEvent:Connect(function(player, data)
	if typeof(data) ~= "table" then return end
	applyPlace(player, tonumber(data.row) or -1, tonumber(data.col) or -1, tonumber(data.pieceId) or 0)
end)
Remotes.Erase.OnServerEvent:Connect(function(player, data)
	if typeof(data) ~= "table" then return end
	applyErase(player, tonumber(data.row) or -1, tonumber(data.col) or -1)
end)
Remotes.ClearBuild.OnServerEvent:Connect(function(player)
	if phase ~= "build" or player ~= builder then return end
	for r = 0, Config.ROWS - 1 do
		for c = 0, Config.COLS - 1 do
			if grid[r][c] ~= 0 then CourseService.setCell(r, c, 0) end
		end
	end
	freshGrid()
	Remotes.BuildReset:FireClient(player, {})
end)

local submittedThisBuild = false
Remotes.SubmitCourse.OnServerEvent:Connect(function(player, data)
	if phase ~= "build" or player ~= builder then return end
	local allowImpossible = typeof(data) == "table" and data.allowImpossible == true
	if not startCell or not finishCell then
		Remotes.Reject:FireClient(player, { reason = "Place a Start and a Finish" })
		return
	end
	if usedBudget < 1 then
		Remotes.Reject:FireClient(player, { reason = "Place at least one piece" })
		return
	end
	local fair = Reachability.check(grid, startCell, finishCell)
	if not fair and not allowImpossible then
		Remotes.RejectFair:FireClient(player, {})
		return
	end
	courseVariety = Reachability.variety(grid)
	submittedThisBuild = true
end)

Remotes.Vote.OnServerEvent:Connect(function(player, data)
	if typeof(data) ~= "table" then return end
	if phase ~= "results" or not roundResult then return end
	if player == builder then return end
	if votes[player.UserId] then return end
	local stars = math.clamp(math.floor(tonumber(typeof(data) == "table" and data.stars or 0) or 0), 1, 5)
	votes[player.UserId] = stars
	-- recompute vote points live
	local total, n = 0, 0
	for _, s in votes do total += s n += 1 end
	local avg = n > 0 and total / n or 0
	local newVote = math.round(avg / 5 * Config.SCORE_VOTE_MAX)
	local brec = builder and recs[builder.UserId]
	if brec then
		brec.pts += (newVote - roundResult.votePts)
	end
	roundResult.votePts = newVote
	roundResult.avgStars = avg
	roundResult.total = roundResult.fairPts + roundResult.creativePts + newVote
	Remotes.RoundResult:FireAllClients(roundResult)
	broadcastScoreboard()
end)

Remotes.RequestStart.OnServerEvent:Connect(function(player)
	if phase ~= "lobby" then return end
	if player ~= hostPlayer() then return end
	if #orderedPlayers() < Config.MIN_PLAYERS then
		Remotes.Toast:FireClient(player, { msg = "Need more players" })
		return
	end
	startSignal = true
end)

-- ---------------- phase helpers ----------------
local function setPhase(p: string)
	phase = p
	broadcastPhase()
end

local function countdown(seconds: number, breakFn: (() -> boolean)?)
	timeLeft = seconds
	while timeLeft > 0 do
		if breakFn and breakFn() then break end
		Remotes.Timer:FireAllClients({ timeLeft = timeLeft })
		local dt = 0.2
		task.wait(dt)
		timeLeft -= dt
	end
	timeLeft = math.max(0, timeLeft)
	Remotes.Timer:FireAllClients({ timeLeft = timeLeft })
end

-- ---------------- scoring ----------------
local function scoreRound()
	local beaters = {}
	for _, p in orderedPlayers() do
		if p ~= builder then table.insert(beaters, p) end
	end
	local n = #beaters
	local completions = 0
	for _, p in beaters do
		if finishes[p.UserId] then completions += 1 end
	end
	local rate = n > 0 and completions / n or 0
	local fairness = math.max(0, 1 - math.abs(rate - 0.5) * 2)
	if completions == 0 then fairness = 0 end
	if n > 0 and completions == n then fairness = 0.25 end
	local fairPts = math.round(fairness * Config.SCORE_FAIR_MAX)
	local creativePts = math.min(Config.SCORE_CREATIVE_MAX, courseVariety * 3)

	-- beater points for finishing + speed
	for _, p in beaters do
		local t = finishes[p.UserId]
		if t then
			local earned = Config.SCORE_FINISH_BASE + math.max(0, math.floor((Config.BEAT_TIME - t) / Config.SCORE_SPEED_DIVISOR))
			local rec = recs[p.UserId]
			if rec then rec.pts += earned end
		end
	end
	local brec = builder and recs[builder.UserId]
	if brec then brec.pts += fairPts + creativePts end

	roundResult = {
		builderName = builder and (recs[builder.UserId] and recs[builder.UserId].name or builder.Name) or "?",
		builderUserId = builder and builder.UserId or 0,
		completions = completions, n = n,
		fairPts = fairPts, creativePts = creativePts, votePts = 0, avgStars = 0,
		total = fairPts + creativePts,
	}
	Remotes.RoundResult:FireAllClients(roundResult)
	broadcastScoreboard()
end

-- ---------------- round lifecycle ----------------
local function pickBuilder()
	local ordered = orderedPlayers()
	if #ordered == 0 then return end
	builderIndex = (builderIndex % #ordered) + 1
	builder = ordered[builderIndex]
end

local function runBuildPhase()
	CourseService.clearAll()
	freshGrid()
	submittedThisBuild = false
	allowImpossibleNext = false
	setPhase("build")
	-- everyone to lobby; builder gets the editor (client-side), others an overlay
	for _, p in orderedPlayers() do
		teleport(p, Arena.lobbyCFrame())
	end
	countdown(Config.BUILD_TIME, function()
		return submittedThisBuild
	end)
	-- if the timer ran out without a submit, force whatever exists (if valid)
	if not submittedThisBuild then
		if startCell and finishCell and usedBudget >= 1 then
			courseVariety = Reachability.variety(grid)
			submittedThisBuild = true
		end
	end
end

local function runBeatPhase(): boolean
	if not (startCell and finishCell) then
		toast("No course this round — skipping")
		return false
	end
	setPhase("beat")
	finishes = {}
	collected = {}
	-- teleport beaters to start, builder watches from lobby
	for _, p in orderedPlayers() do
		if p == builder then
			teleport(p, Arena.lobbyCFrame())
		else
			teleport(p, Arena.startCFrame(startCell))
		end
	end
	beatStart = os.clock()
	CourseService.activate(grid, startCell, finishCell, {
		isBeater = isBeater,
		onFinish = function(p)
			if finishes[p.UserId] then return end
			finishes[p.UserId] = os.clock() - beatStart
			Remotes.Finished:FireClient(p, { time = finishes[p.UserId] })
			toast(recs[p.UserId] and recs[p.UserId].name .. " finished!" or "Finished!")
			if finishCell then
				Effects.confetti(Config.cellToWorld(finishCell.row, finishCell.col) + Vector3.new(0, 3, 0), 40)
			end
			teleport(p, Arena.lobbyCFrame())
		end,
		onCollect = function(p)
			collected[p.UserId] = (collected[p.UserId] or 0) + 1
			Remotes.Collected:FireClient(p, { count = collected[p.UserId] })
		end,
		onDeath = function(p)
			Remotes.Died:FireClient(p, {})
		end,
	})
	countdown(Config.BEAT_TIME, function()
		-- end early if every beater has finished
		local beaters = 0
		local done = 0
		for _, p in orderedPlayers() do
			if p ~= builder then
				beaters += 1
				if finishes[p.UserId] then done += 1 end
			end
		end
		return beaters > 0 and done >= beaters
	end)
	CourseService.deactivate()
	return true
end

local function runResultsPhase()
	setPhase("results")
	votes = {}
	scoreRound()
	countdown(Config.RESULTS_TIME)
end

local function mainLoop()
	Arena.build()
	-- lobby: wait for host to start
	setPhase("lobby")
	while true do
		-- (re)enter lobby until enough players and host starts
		while not (startSignal and #orderedPlayers() >= Config.MIN_PLAYERS) do
			task.wait(0.3)
			-- auto-start a solo test session after a short wait
			if #orderedPlayers() >= Config.MIN_PLAYERS and Config.MIN_PLAYERS == 1 and not startSignal then
				-- let the host press start; no forced auto-start
			end
		end
		startSignal = false

		-- reset scores for a new game
		for _, rec in recs do rec.pts = 0 end
		builderIndex = 0
		broadcastScoreboard()

		for r = 1, Config.ROUNDS do
			round = r
			if #orderedPlayers() == 0 then break end
			pickBuilder()
			broadcastPhase()
			runBuildPhase()
			local played = runBeatPhase()
			if played then
				runResultsPhase()
			end
		end

		-- game over
		setPhase("over")
		local standings = {}
		for _, rec in recs do
			table.insert(standings, { name = rec.name, pts = rec.pts, userId = rec.player.UserId, color = rec.color })
		end
		table.sort(standings, function(a, b) return a.pts > b.pts end)
		Remotes.GameOver:FireAllClients({ standings = standings })
		local lob = Arena.lobbyCFrame()
		Effects.celebrate(lob.Position + Vector3.new(0, 6, 0), 30)
		task.delay(1.6, function() Effects.celebrate(lob.Position + Vector3.new(0, 6, 0), 30) end)
		countdown(Config.RESULTS_TIME)
		setPhase("lobby")
	end
end

-- ---------------- boot ----------------
Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)
for _, p in Players:GetPlayers() do onPlayerAdded(p) end

task.spawn(mainLoop)
