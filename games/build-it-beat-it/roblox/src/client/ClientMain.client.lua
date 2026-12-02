--!strict
-- Client: side-on camera, HUD, the build palette + placement, and the lobby,
-- results, voting and game-over panels. Lives at StarterPlayer.StarterPlayerScripts.Client

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Pieces = require(Shared:WaitForChild("Pieces"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local me = Players.LocalPlayer
local playerGui = me:WaitForChild("PlayerGui")

local SoundService = game:GetService("SoundService")
local Debris = game:GetService("Debris")

local CELL = Config.CELL
local boardW = Config.COLS * CELL
local boardH = Config.ROWS * CELL
local centerX = Config.ORIGIN.X + boardW / 2
local centerY = Config.ORIGIN.Y - boardH / 2

-- ---------- audio ----------
-- Each game cue is an asset id in Config.SOUNDS; a 0 / bad id just stays silent.
local sfxFolder = Instance.new("Folder")
sfxFolder.Name = "BIBSfx"
sfxFolder.Parent = SoundService

local function playSfx(key: string)
	local id = Config.SOUNDS[key]
	if not id or id == 0 then return end
	local s = Instance.new("Sound")
	s.SoundId = "rbxassetid://" .. tostring(id)
	s.Volume = Config.SOUND_VOLUME or 0.5
	s.Parent = sfxFolder
	s:Play()
	s.Ended:Connect(function() s:Destroy() end)
	Debris:AddItem(s, 6)
end

-- optional looped background music
if Config.MUSIC_ID and Config.MUSIC_ID > 0 then
	local music = Instance.new("Sound")
	music.Name = "BIBMusic"
	music.SoundId = "rbxassetid://" .. tostring(Config.MUSIC_ID)
	music.Looped = true
	music.Volume = (Config.SOUND_VOLUME or 0.5) * 0.4
	music.Parent = sfxFolder
	music:Play()
end

-- ---------- state ----------
local state = {
	phase = "lobby",
	round = 0,
	maxRounds = Config.ROUNDS,
	builderUserId = 0,
	builderName = "",
	hostUserId = 0,
	budget = Config.PIECE_BUDGET,
	used = 0,
	tool = Pieces.ID.BLOCK,
	timeLeft = 0,
}
local function isBuilder(): boolean return state.builderUserId == me.UserId end
local function isHost(): boolean return state.hostUserId == me.UserId end

-- ---------- tiny UI helpers ----------
local FONT = Enum.Font.GothamBold
local FONT_REG = Enum.Font.Gotham
local function new(class: string, props: { [string]: any }, kids: { Instance }?): Instance
	local inst = Instance.new(class)
	for k, v in props do (inst :: any)[k] = v end
	if kids then for _, c in kids do c.Parent = inst end end
	return inst
end
local COL = {
	bg = Color3.fromRGB(16, 20, 32), panel = Color3.fromRGB(22, 28, 44),
	line = Color3.fromRGB(42, 51, 80), fg = Color3.fromRGB(238, 242, 255),
	muted = Color3.fromRGB(147, 160, 196), accent = Color3.fromRGB(54, 224, 200),
	violet = Color3.fromRGB(124, 92, 255), hot = Color3.fromRGB(255, 92, 138),
	warn = Color3.fromRGB(255, 207, 92),
}

local gui = new("ScreenGui", { Name = "BIBui", ResetOnSpawn = false, IgnoreGuiInset = true,
	ZIndexBehavior = Enum.ZIndexBehavior.Global, Parent = playerGui })

-- top bar
local topBar = new("Frame", { Name = "Top", Parent = gui, BackgroundColor3 = COL.panel,
	BackgroundTransparency = 0.1, Size = UDim2.new(1, -24, 0, 46), Position = UDim2.new(0, 12, 0, 10),
	BorderSizePixel = 0 }, { new("UICorner", { CornerRadius = UDim.new(0, 12) }) })
local brand = new("TextLabel", { Parent = topBar, BackgroundTransparency = 1, Font = FONT,
	Text = "BUILD IT. BEAT IT.", TextColor3 = COL.fg, TextSize = 18, TextXAlignment = Enum.TextXAlignment.Left,
	Size = UDim2.new(0.4, 0, 1, 0), Position = UDim2.new(0, 14, 0, 0) })
local phaseLabel = new("TextLabel", { Parent = topBar, BackgroundTransparency = 1, Font = FONT_REG,
	Text = "Lobby", TextColor3 = COL.muted, TextSize = 14, Size = UDim2.new(0.4, 0, 1, 0),
	Position = UDim2.new(0.3, 0, 0, 0) })
local timerLabel = new("TextLabel", { Parent = topBar, BackgroundTransparency = 1, Font = FONT,
	Text = "", TextColor3 = COL.fg, TextSize = 22, TextXAlignment = Enum.TextXAlignment.Right,
	Size = UDim2.new(0.3, -14, 1, 0), Position = UDim2.new(0.7, 0, 0, 0) })

-- generic centered panel
local function makePanel(name: string): Frame
	return new("Frame", { Name = name, Parent = gui, Visible = false, BackgroundColor3 = COL.bg,
		BackgroundTransparency = 0.08, Size = UDim2.new(0, 460, 0, 420),
		Position = UDim2.new(0.5, -230, 0.5, -210), BorderSizePixel = 0 },
		{ new("UICorner", { CornerRadius = UDim.new(0, 16) }),
		  new("UIStroke", { Color = COL.line, Thickness = 1 }) }) :: Frame
end

-- ===== Lobby panel =====
local lobby = makePanel("Lobby")
new("TextLabel", { Parent = lobby, BackgroundTransparency = 1, Font = FONT, Text = "BUILD IT.\nBEAT IT.",
	TextColor3 = COL.fg, TextSize = 40, Size = UDim2.new(1, -40, 0, 110), Position = UDim2.new(0, 20, 0, 24) })
local lobbySub = new("TextLabel", { Parent = lobby, BackgroundTransparency = 1, Font = FONT_REG,
	Text = "One player builds a course. Everyone else races to beat it. Hardest-but-fair course wins.",
	TextColor3 = COL.muted, TextSize = 15, TextWrapped = true, Size = UDim2.new(1, -48, 0, 60),
	Position = UDim2.new(0, 24, 0, 140) })
local lobbyList = new("Frame", { Parent = lobby, BackgroundTransparency = 1, Size = UDim2.new(1, -48, 0, 120),
	Position = UDim2.new(0, 24, 0, 206) }, { new("UIListLayout", { Padding = UDim.new(0, 6),
	SortOrder = Enum.SortOrder.LayoutOrder }) })
local startBtn = new("TextButton", { Parent = lobby, Font = FONT, Text = "Start game", TextColor3 = Color3.fromRGB(4, 37, 32),
	TextSize = 16, BackgroundColor3 = COL.accent, Size = UDim2.new(0, 180, 0, 44),
	Position = UDim2.new(0.5, -90, 1, -60), AutoButtonColor = true },
	{ new("UICorner", { CornerRadius = UDim.new(0, 12) }) }) :: TextButton
local lobbyWait = new("TextLabel", { Parent = lobby, BackgroundTransparency = 1, Font = FONT_REG,
	Text = "Waiting for the host to start…", TextColor3 = COL.muted, TextSize = 13,
	Size = UDim2.new(1, 0, 0, 20), Position = UDim2.new(0, 0, 1, -30) })

-- ===== Build spectator overlay =====
local waitBuild = new("Frame", { Name = "WaitBuild", Parent = gui, Visible = false, BackgroundColor3 = COL.bg,
	BackgroundTransparency = 0.02, Size = UDim2.new(1, 0, 1, 0), BorderSizePixel = 0 })
local wbTitle = new("TextLabel", { Parent = waitBuild, BackgroundTransparency = 1, Font = FONT,
	Text = "Someone is building…", TextColor3 = COL.fg, TextSize = 30, Size = UDim2.new(1, -40, 0, 50),
	Position = UDim2.new(0, 20, 0.4, -25) })
local wbTimer = new("TextLabel", { Parent = waitBuild, BackgroundTransparency = 1, Font = FONT,
	Text = "30", TextColor3 = COL.accent, TextSize = 64, Size = UDim2.new(1, 0, 0, 80),
	Position = UDim2.new(0, 0, 0.5, 0) })
new("TextLabel", { Parent = waitBuild, BackgroundTransparency = 1, Font = FONT_REG,
	Text = "No peeking. You'll play their course in a moment.", TextColor3 = COL.muted, TextSize = 15,
	Size = UDim2.new(1, -40, 0, 30), Position = UDim2.new(0, 20, 0.62, 0) })

-- ===== Beat HUD =====
local beatHud = new("TextLabel", { Name = "BeatHud", Parent = gui, Visible = false, BackgroundTransparency = 1,
	Font = FONT_REG, Text = "Reach the Finish flag!", TextColor3 = COL.fg, TextSize = 16,
	Size = UDim2.new(1, 0, 0, 24), Position = UDim2.new(0, 0, 0, 62) })

-- ===== Build palette =====
local palette = new("Frame", { Name = "Palette", Parent = gui, Visible = false, BackgroundColor3 = COL.panel,
	BackgroundTransparency = 0.05, Size = UDim2.new(1, -24, 0, 92), Position = UDim2.new(0, 12, 1, -102),
	BorderSizePixel = 0 }, { new("UICorner", { CornerRadius = UDim.new(0, 12) }) })
local scroller = new("ScrollingFrame", { Parent = palette, BackgroundTransparency = 1, Size = UDim2.new(1, -220, 1, -12),
	Position = UDim2.new(0, 8, 0, 6), CanvasSize = UDim2.new(0, 0, 0, 0), AutomaticCanvasSize = Enum.AutomaticSize.X,
	ScrollBarThickness = 4, ScrollingDirection = Enum.ScrollingDirection.X },
	{ new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6),
		VerticalAlignment = Enum.VerticalAlignment.Center }) })
local toolButtons: { [number]: TextButton } = {}
local spinIcons: { { part: BasePart, speed: number } } = {}

local function selectTool(id: number)
	state.tool = id
	for tid, btn in toolButtons do
		local on = tid == id
		local st = btn:FindFirstChildOfClass("UIStroke")
		if st then st.Color = on and COL.accent or COL.line st.Thickness = on and 2 or 1 end
	end
end

-- a small 3D model of a piece, centred at the origin, for the palette icon
local function makePieceModel(id: number): BasePart
	local def = Pieces.get(id)
	local p: BasePart
	if def and def.collect then
		local b = Instance.new("Part") b.Shape = Enum.PartType.Ball b.Size = Vector3.new(1.7, 1.7, 1.7) p = b
	elseif def and def.saw then
		local cy = Instance.new("Part") cy.Shape = Enum.PartType.Cylinder cy.Size = Vector3.new(0.5, 2, 2) p = cy
	elseif def and def.name == "Ledge" then
		local b = Instance.new("Part") b.Size = Vector3.new(2.3, 0.7, 2.3) p = b
	elseif def and def.name == "Spike" then
		local w = Instance.new("WedgePart") w.Size = Vector3.new(2, 2, 1) p = w
	else
		local b = Instance.new("Part") b.Size = Vector3.new(2, 2, 2) p = b
	end
	p.Anchored = true
	p.CFrame = CFrame.new(0, 0, 0)
	if def then
		p.Color = def.color
		p.Material = def.material
	else
		p.Color = COL.hot
		p.Material = Enum.Material.SmoothPlastic
	end
	return p
end

local function addToolButton(id: number, label: string)
	local btn = new("TextButton", { Parent = scroller, BackgroundColor3 = Color3.fromRGB(13, 18, 32),
		Size = UDim2.new(0, 72, 1, -4), Text = "", AutoButtonColor = true, LayoutOrder = id },
		{ new("UICorner", { CornerRadius = UDim.new(0, 10) }), new("UIStroke", { Color = COL.line, Thickness = 1 }) }) :: TextButton

	if id == Pieces.ID.EMPTY then
		new("TextLabel", { Parent = btn, BackgroundTransparency = 1, Font = FONT, Text = "✕",
			TextColor3 = COL.hot, TextSize = 30, Size = UDim2.new(1, 0, 1, -18), Position = UDim2.new(0, 0, 0, 2) })
	else
		local vf = new("ViewportFrame", { Parent = btn, BackgroundTransparency = 1,
			Size = UDim2.new(1, -8, 1, -22), Position = UDim2.new(0, 4, 0, 4),
			Ambient = Color3.fromRGB(200, 204, 214), LightColor = Color3.fromRGB(255, 255, 255),
			LightDirection = Vector3.new(-1, -1.2, -0.8) }) :: ViewportFrame
		local vcam = Instance.new("Camera")
		vcam.Parent = vf
		vf.CurrentCamera = vcam
		vcam.CFrame = CFrame.lookAt(Vector3.new(2.3, 2.0, 3.0), Vector3.new(0, 0, 0))
		local model = makePieceModel(id)
		model.Parent = vf
		local def = Pieces.get(id)
		if def and (def.collect or def.saw) then
			table.insert(spinIcons, { part = model, speed = def.saw and 2.6 or 1.1 })
		end
	end

	new("TextLabel", { Parent = btn, BackgroundTransparency = 1, Font = FONT_REG, Text = label,
		TextColor3 = COL.muted, TextSize = 10, Size = UDim2.new(1, -4, 0, 16), Position = UDim2.new(0, 2, 1, -18),
		TextTruncate = Enum.TextTruncate.AtEnd })

	btn.MouseButton1Click:Connect(function() selectTool(id) end)
	toolButtons[id] = btn
end

for _, p in Pieces.List do
	addToolButton(p.id, p.name)
end
addToolButton(Pieces.ID.EMPTY, "Erase")

-- palette right-side controls
local budgetLabel = new("TextLabel", { Parent = palette, BackgroundTransparency = 1, Font = FONT,
	Text = "0/70", TextColor3 = COL.fg, TextSize = 14, Size = UDim2.new(0, 90, 0, 24),
	Position = UDim2.new(1, -206, 0, 8), TextXAlignment = Enum.TextXAlignment.Left })
local clearBtn = new("TextButton", { Parent = palette, Font = FONT, Text = "Clear", TextColor3 = COL.fg, TextSize = 13,
	BackgroundColor3 = COL.panel, Size = UDim2.new(0, 70, 0, 40), Position = UDim2.new(1, -206, 1, -48),
	AutoButtonColor = true }, { new("UICorner", { CornerRadius = UDim.new(0, 10) }),
	new("UIStroke", { Color = COL.line, Thickness = 1 }) }) :: TextButton
local submitBtn = new("TextButton", { Parent = palette, Font = FONT, Text = "Send course ✓",
	TextColor3 = Color3.fromRGB(4, 37, 32), TextSize = 13, BackgroundColor3 = COL.accent,
	Size = UDim2.new(0, 120, 0, 40), Position = UDim2.new(1, -128, 1, -48), AutoButtonColor = true },
	{ new("UICorner", { CornerRadius = UDim.new(0, 10) }) }) :: TextButton

-- ===== Results panel =====
local results = makePanel("Results")
results.Size = UDim2.new(0, 480, 0, 460)
results.Position = UDim2.new(0.5, -240, 0.5, -230)
local resTitle = new("TextLabel", { Parent = results, BackgroundTransparency = 1, Font = FONT, Text = "Round summary",
	TextColor3 = COL.fg, TextSize = 24, Size = UDim2.new(1, -40, 0, 40), Position = UDim2.new(0, 20, 0, 18) })
local resBody = new("TextLabel", { Parent = results, BackgroundTransparency = 1, Font = FONT_REG, Text = "",
	TextColor3 = COL.muted, TextSize = 15, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top,
	Size = UDim2.new(1, -40, 0, 130), Position = UDim2.new(0, 20, 0, 64) })
local rateRow = new("Frame", { Parent = results, BackgroundTransparency = 1, Size = UDim2.new(1, -40, 0, 50),
	Position = UDim2.new(0, 20, 0, 200) }, { new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal,
	Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Center }) })
local rateLabel = new("TextLabel", { Parent = results, BackgroundTransparency = 1, Font = FONT_REG,
	Text = "Rate this course", TextColor3 = COL.muted, TextSize = 13, Size = UDim2.new(1, -40, 0, 18),
	Position = UDim2.new(0, 20, 0, 184) })
local resBoard = new("TextLabel", { Parent = results, BackgroundTransparency = 1, Font = FONT_REG, Text = "",
	TextColor3 = COL.fg, TextSize = 15, TextYAlignment = Enum.TextYAlignment.Top, TextXAlignment = Enum.TextXAlignment.Left,
	Size = UDim2.new(1, -40, 0, 150), Position = UDim2.new(0, 20, 1, -170) })
local votedThisRound = false
for s = 1, 5 do
	local star = new("TextButton", { Parent = rateRow, Font = FONT, Text = "★", TextSize = 34,
		TextColor3 = Color3.fromRGB(51, 64, 95), BackgroundTransparency = 1, Size = UDim2.new(0, 40, 1, 0) }) :: TextButton
	star.MouseButton1Click:Connect(function()
		if votedThisRound then return end
		votedThisRound = true
		Remotes.Vote:FireServer({ stars = s })
		playSfx("vote")
		for i, btn in rateRow:GetChildren() do
			if btn:IsA("TextButton") then
				btn.TextColor3 = (tonumber(btn.LayoutOrder) or 0) <= s and COL.warn or Color3.fromRGB(51, 64, 95)
			end
		end
	end)
	star.LayoutOrder = s
end

-- ===== Game over panel =====
local over = makePanel("Over")
local overTitle = new("TextLabel", { Parent = over, BackgroundTransparency = 1, Font = FONT, Text = "🏆 Winner",
	TextColor3 = COL.fg, TextSize = 28, Size = UDim2.new(1, -40, 0, 46), Position = UDim2.new(0, 20, 0, 24) })
local overBoard = new("TextLabel", { Parent = over, BackgroundTransparency = 1, Font = FONT_REG, Text = "",
	TextColor3 = COL.fg, TextSize = 16, TextYAlignment = Enum.TextYAlignment.Top, TextXAlignment = Enum.TextXAlignment.Left,
	Size = UDim2.new(1, -40, 1, -120), Position = UDim2.new(0, 20, 0, 84) })
new("TextLabel", { Parent = over, BackgroundTransparency = 1, Font = FONT_REG, Text = "A new game starts shortly…",
	TextColor3 = COL.muted, TextSize = 13, Size = UDim2.new(1, 0, 0, 20), Position = UDim2.new(0, 0, 1, -34) })

-- ===== toast =====
local toast = new("TextLabel", { Name = "Toast", Parent = gui, BackgroundColor3 = COL.bg, BackgroundTransparency = 0.1,
	Font = FONT, Text = "", TextColor3 = COL.fg, TextSize = 15, Size = UDim2.new(0, 320, 0, 36),
	Position = UDim2.new(0.5, -160, 0, 64), Visible = false },
	{ new("UICorner", { CornerRadius = UDim.new(0, 10) }), new("UIStroke", { Color = COL.line, Thickness = 1 }) }) :: TextLabel
local toastThread: thread? = nil
local function showToast(msg: string)
	toast.Text = msg
	toast.Visible = true
	if toastThread then task.cancel(toastThread) end
	toastThread = task.delay(1.6, function() toast.Visible = false end)
end

-- ---------- camera ----------
local cam = workspace.CurrentCamera
local boardCam = false
local function setBoardCamera(on: boolean)
	boardCam = on
	if on then
		cam.CameraType = Enum.CameraType.Scriptable
		cam.FieldOfView = 55
		local dist = math.max(boardW, boardH) * 1.15
		cam.CFrame = CFrame.lookAt(Vector3.new(centerX, centerY, dist), Vector3.new(centerX, centerY, 0))
	else
		cam.CameraType = Enum.CameraType.Custom
		cam.FieldOfView = 70
	end
end

-- ---------- build placement ----------
local hover = Instance.new("Part")
hover.Anchored = true
hover.CanCollide = false
hover.CanQuery = false
hover.Transparency = 0.5
hover.Material = Enum.Material.Neon
hover.Color = COL.accent
hover.Size = Vector3.new(CELL - 0.2, CELL - 0.2, Config.LANE_DEPTH + 0.6)
hover.Parent = workspace
hover.Transparency = 1

local function buildPlane(): BasePart?
	local arena = workspace:FindFirstChild("Arena")
	return arena and arena:FindFirstChild("BuildPlane") :: BasePart?
end

local function screenToCell(pos: Vector2): (number?, number?)
	local plane = buildPlane()
	if not plane then return nil, nil end
	local ray = cam:ViewportPointToRay(pos.X, pos.Y)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { plane }
	local hit = workspace:Raycast(ray.Origin, ray.Direction * 2000, params)
	if not hit then return nil, nil end
	local r, c = Config.worldToCell(hit.Position)
	if not Config.inBounds(r, c) then return nil, nil end
	return r, c
end

local painting = false
local eraseDrag = false
local lastKey = ""
local function placeAt(r: number, c: number, erase: boolean)
	local k = r .. "_" .. c
	if k == lastKey then return end
	lastKey = k
	if erase or state.tool == Pieces.ID.EMPTY then
		Remotes.Erase:FireServer({ row = r, col = c })
	else
		Remotes.Place:FireServer({ row = r, col = c, pieceId = state.tool })
	end
end

local function canBuild(): boolean
	return state.phase == "build" and isBuilder()
end

UserInputService.InputBegan:Connect(function(input, gp)
	if gp or not canBuild() then return end
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
		painting = true
		eraseDrag = state.tool == Pieces.ID.EMPTY
		lastKey = ""
		local r, c = screenToCell(input.Position)
		if r then placeAt(r, c :: number, eraseDrag) end
	elseif input.UserInputType == Enum.UserInputType.MouseButton2 then
		local r, c = screenToCell(UserInputService:GetMouseLocation())
		if r then lastKey = "" placeAt(r, c :: number, true) end
	end
end)
UserInputService.InputChanged:Connect(function(input)
	if not canBuild() then return end
	if input.UserInputType == Enum.UserInputType.MouseMovement or input.UserInputType == Enum.UserInputType.Touch then
		local r, c = screenToCell(input.Position)
		if r then
			hover.Position = Config.cellToWorld(r, c :: number)
			hover.Transparency = 0.5
			hover.Color = state.tool == Pieces.ID.EMPTY and COL.hot or (Pieces.get(state.tool) and Pieces.get(state.tool).color or COL.accent)
			if painting then placeAt(r, c :: number, eraseDrag) end
		else
			hover.Transparency = 1
		end
	end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch then
		painting = false
	end
end)

-- keyboard shortcuts for pieces (desktop)
local KEYCODE_TO_ID = {
	[Enum.KeyCode.One] = 1, [Enum.KeyCode.Two] = 2, [Enum.KeyCode.Three] = 3, [Enum.KeyCode.Four] = 4,
	[Enum.KeyCode.Five] = 5, [Enum.KeyCode.Six] = 6, [Enum.KeyCode.Seven] = 7, [Enum.KeyCode.Eight] = 8,
	[Enum.KeyCode.Nine] = 9, [Enum.KeyCode.Q] = 10, [Enum.KeyCode.E] = 12, [Enum.KeyCode.F] = 17,
	[Enum.KeyCode.R] = 13, [Enum.KeyCode.T] = 14, [Enum.KeyCode.Y] = 15, [Enum.KeyCode.X] = 0,
}
UserInputService.InputBegan:Connect(function(input, gp)
	if gp or not canBuild() then return end
	local id = KEYCODE_TO_ID[input.KeyCode]
	if id ~= nil then selectTool(id) end
end)

submitBtn.MouseButton1Click:Connect(function()
	Remotes.SubmitCourse:FireServer({ allowImpossible = submitBtn:GetAttribute("force") == true })
	playSfx("submit")
end)
clearBtn.MouseButton1Click:Connect(function() Remotes.ClearBuild:FireServer() end)
startBtn.MouseButton1Click:Connect(function() Remotes.RequestStart:FireServer() end)

-- ---------- show/hide by phase ----------
local function hideAll()
	lobby.Visible = false
	waitBuild.Visible = false
	beatHud.Visible = false
	palette.Visible = false
	results.Visible = false
	over.Visible = false
	hover.Transparency = 1
end

local function renderLobbyList(players: { any })
	for _, ch in lobbyList:GetChildren() do
		if ch:IsA("TextLabel") then ch:Destroy() end
	end
	for _, p in players do
		new("TextLabel", { Parent = lobbyList, BackgroundColor3 = COL.panel, BackgroundTransparency = 0.2,
			Font = FONT_REG, Text = "  " .. p.name .. (p.userId == me.UserId and "  (you)" or ""),
			TextColor3 = COL.fg, TextSize = 14, TextXAlignment = Enum.TextXAlignment.Left,
			Size = UDim2.new(1, 0, 0, 28) }, { new("UICorner", { CornerRadius = UDim.new(0, 8) }) })
	end
end
local lastScoreboard: { any } = {}

-- ===== live standings leaderboard (always-on, top-right) =====
local lbWidth = 214
local lb = new("Frame", { Name = "Standings", Parent = gui, BackgroundColor3 = COL.panel,
	BackgroundTransparency = 0.08, Size = UDim2.new(0, lbWidth, 0, 60), Position = UDim2.new(1, -lbWidth - 12, 0, 66),
	BorderSizePixel = 0, AutomaticSize = Enum.AutomaticSize.Y },
	{ new("UICorner", { CornerRadius = UDim.new(0, 12) }), new("UIStroke", { Color = COL.line, Thickness = 1 }),
	  new("UIListLayout", { Padding = UDim.new(0, 2), SortOrder = Enum.SortOrder.LayoutOrder }),
	  new("UIPadding", { PaddingTop = UDim.new(0, 8), PaddingBottom = UDim.new(0, 8),
		PaddingLeft = UDim.new(0, 8), PaddingRight = UDim.new(0, 8) }) }) :: Frame
local lbHeader = new("Frame", { Parent = lb, BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 22),
	LayoutOrder = 0 })
new("TextLabel", { Parent = lbHeader, BackgroundTransparency = 1, Font = FONT, Text = "STANDINGS",
	TextColor3 = COL.fg, TextSize = 13, TextXAlignment = Enum.TextXAlignment.Left,
	Size = UDim2.new(1, -56, 1, 0) })
local lbRound = new("TextLabel", { Parent = lbHeader, BackgroundColor3 = COL.violet, BackgroundTransparency = 0.15,
	Font = FONT, Text = "R0/5", TextColor3 = COL.fg, TextSize = 12, Size = UDim2.new(0, 52, 1, 0),
	Position = UDim2.new(1, -52, 0, 0) }, { new("UICorner", { CornerRadius = UDim.new(0, 8) }) }) :: TextLabel
local lbRows = new("Frame", { Parent = lb, BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 0),
	AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = 1 },
	{ new("UIListLayout", { Padding = UDim.new(0, 3), SortOrder = Enum.SortOrder.LayoutOrder }) })

local function refreshLeaderboard()
	lbRound.Text = "R" .. math.max(0, state.round) .. "/" .. state.maxRounds
	for _, ch in lbRows:GetChildren() do
		if ch:IsA("Frame") or ch:IsA("TextLabel") then ch:Destroy() end
	end
	for i, p in lastScoreboard do
		local isB = p.userId == state.builderUserId and state.builderUserId ~= 0
		local isMe = p.userId == me.UserId
		local row = new("Frame", { Parent = lbRows, BackgroundColor3 = isB and COL.violet or Color3.fromRGB(13, 18, 32),
			BackgroundTransparency = isB and 0.55 or 0.35, Size = UDim2.new(1, 0, 0, 26), LayoutOrder = i },
			{ new("UICorner", { CornerRadius = UDim.new(0, 7) }) }) :: Frame
		new("TextLabel", { Parent = row, BackgroundTransparency = 1, Font = FONT, Text = tostring(i),
			TextColor3 = COL.muted, TextSize = 12, Size = UDim2.new(0, 16, 1, 0), Position = UDim2.new(0, 4, 0, 0) })
		new("Frame", { Parent = row, BackgroundColor3 = p.color or COL.accent, Size = UDim2.new(0, 8, 0, 8),
			Position = UDim2.new(0, 22, 0.5, -4) }, { new("UICorner", { CornerRadius = UDim.new(1, 0) }) })
		new("TextLabel", { Parent = row, BackgroundTransparency = 1, Font = isMe and FONT or FONT_REG,
			Text = (isB and "🔨 " or "") .. p.name .. (isMe and " (you)" or ""),
			TextColor3 = isMe and COL.accent or COL.fg, TextSize = 12, TextXAlignment = Enum.TextXAlignment.Left,
			TextTruncate = Enum.TextTruncate.AtEnd, Size = UDim2.new(1, -86, 1, 0), Position = UDim2.new(0, 36, 0, 0) })
		new("TextLabel", { Parent = row, BackgroundTransparency = 1, Font = FONT, Text = tostring(p.pts),
			TextColor3 = COL.warn, TextSize = 13, TextXAlignment = Enum.TextXAlignment.Right,
			Size = UDim2.new(0, 40, 1, 0), Position = UDim2.new(1, -44, 0, 0) })
	end
	if #lastScoreboard == 0 then
		new("TextLabel", { Parent = lbRows, BackgroundTransparency = 1, Font = FONT_REG, Text = "Waiting…",
			TextColor3 = COL.muted, TextSize = 12, Size = UDim2.new(1, 0, 0, 22), LayoutOrder = 1 })
	end
end

local function applyPhase()
	hideAll()
	phaseLabel.Text = ({ lobby = "Lobby", build = "Build", beat = "Beat", results = "Scores", over = "Finished" })[state.phase] or state.phase
	if state.phase ~= "build" and state.phase ~= "beat" then
		setBoardCamera(false)
	end
	votedThisRound = false

	if state.phase == "lobby" then
		setBoardCamera(false)
		lobby.Visible = true
		renderLobbyList(lastScoreboard)
		startBtn.Visible = isHost()
		lobbyWait.Visible = not isHost()
	elseif state.phase == "build" then
		if isBuilder() then
			setBoardCamera(true)
			palette.Visible = true
			submitBtn:SetAttribute("force", false)
			selectTool(state.tool)
		else
			setBoardCamera(false)
			waitBuild.Visible = true
			wbTitle.Text = (state.builderName or "Someone") .. " is building…"
		end
	elseif state.phase == "beat" then
		setBoardCamera(true)
		beatHud.Visible = true
		beatHud.Text = isBuilder() and "Watch them tackle your course 😈" or "Reach the Finish flag!"
	elseif state.phase == "results" then
		setBoardCamera(false)
		results.Visible = true
		local amBeater = state.builderUserId ~= me.UserId
		rateRow.Visible = amBeater
		rateLabel.Visible = amBeater
	elseif state.phase == "over" then
		setBoardCamera(false)
		over.Visible = true
	end
	lb.Visible = (state.phase == "build" or state.phase == "beat" or state.phase == "results")
	refreshLeaderboard()
end

-- ---------- player nametags ----------
local idColor: { [number]: Color3 } = {}
local function colorFor(userId: number): Color3
	return idColor[userId] or COL.accent
end
-- a colour-coded motion trail behind the character's root
local function attachTrail(char: Model, color: Color3)
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not root then return end
	if root:FindFirstChild("BIBtrailA") then return end
	local a0 = Instance.new("Attachment")
	a0.Name = "BIBtrailA"
	a0.Position = Vector3.new(0, 1.2, 0)
	a0.Parent = root
	local a1 = Instance.new("Attachment")
	a1.Name = "BIBtrailB"
	a1.Position = Vector3.new(0, -1.4, 0)
	a1.Parent = root
	local trail = Instance.new("Trail")
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Lifetime = 0.35
	trail.MinLength = 0.1
	trail.LightEmission = 0.5
	trail.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.2),
		NumberSequenceKeypoint.new(1, 1),
	})
	trail.Color = ColorSequence.new(color)
	trail.Parent = root
end

local function attachNametag(plr: Player)
	local function onChar(char: Model)
		local head = char:WaitForChild("Head", 5)
		if not head then return end
		local old = head:FindFirstChild("BIBname")
		if old then old:Destroy() end
		local bb = new("BillboardGui", { Name = "BIBname", Parent = head, Adornee = head,
			Size = UDim2.new(0, 120, 0, 24), StudsOffset = Vector3.new(0, 2.6, 0),
			AlwaysOnTop = true, MaxDistance = 500 })
		new("TextLabel", { Parent = bb, BackgroundTransparency = 1, Font = FONT, Text = plr.Name,
			TextColor3 = colorFor(plr.UserId), TextSize = 14, Size = UDim2.new(1, 0, 1, 0),
			TextStrokeTransparency = 0.4 })
		attachTrail(char, colorFor(plr.UserId))
		-- jump sound for the local player only
		if plr == me then
			local hum = char:FindFirstChildOfClass("Humanoid") or char:WaitForChild("Humanoid", 5)
			if hum and hum:IsA("Humanoid") then
				hum.Jumping:Connect(function(active)
					if active then playSfx("jump") end
				end)
			end
		end
	end
	if plr.Character then onChar(plr.Character) end
	plr.CharacterAdded:Connect(onChar)
end
for _, plr in Players:GetPlayers() do attachNametag(plr) end
Players.PlayerAdded:Connect(attachNametag)

-- ---------- remote wiring ----------
Remotes.Phase.OnClientEvent:Connect(function(data)
	local oldPhase = state.phase
	state.phase = data.phase
	state.round = data.round
	state.maxRounds = data.maxRounds
	state.builderUserId = data.builderUserId
	state.builderName = data.builderName
	state.hostUserId = data.hostUserId
	state.budget = data.budget or state.budget
	applyPhase()
	if data.phase ~= oldPhase then
		if data.phase == "build" and isBuilder() then
			playSfx("build")
		elseif data.phase == "beat" then
			playSfx("beat")
		elseif data.phase == "results" then
			playSfx("round")
		end
	end
end)
Remotes.Timer.OnClientEvent:Connect(function(data)
	state.timeLeft = data.timeLeft
	if state.phase == "beat" then
		timerLabel.Text = string.format("%.1f", math.max(0, data.timeLeft))
		timerLabel.TextColor3 = data.timeLeft < 10 and COL.hot or COL.fg
	elseif state.phase == "build" then
		timerLabel.Text = tostring(math.max(0, math.ceil(data.timeLeft)))
		wbTimer.Text = tostring(math.max(0, math.ceil(data.timeLeft)))
	else
		timerLabel.Text = ""
	end
end)
Remotes.CellChanged.OnClientEvent:Connect(function(data)
	if data.used ~= nil then
		state.used = data.used
		budgetLabel.Text = state.used .. "/" .. state.budget
	end
	if data.pieceId ~= nil then
		playSfx((data.pieceId == 0) and "erase" or "place")
	end
end)
Remotes.BuildReset.OnClientEvent:Connect(function()
	state.used = 0
	budgetLabel.Text = "0/" .. state.budget
end)
Remotes.Reject.OnClientEvent:Connect(function(data)
	showToast(data.reason or "Can't submit yet")
end)
Remotes.RejectFair.OnClientEvent:Connect(function()
	submitBtn:SetAttribute("force", true)
	submitBtn.Text = "Send anyway ⚠"
	showToast("No route found — press again to force it")
end)
Remotes.Scoreboard.OnClientEvent:Connect(function(data)
	lastScoreboard = data.players
	for _, p in data.players do idColor[p.userId] = p.color end
	for _, plr in Players:GetPlayers() do
		local char = plr.Character
		local head = char and char:FindFirstChild("Head")
		local bb = head and head:FindFirstChild("BIBname")
		local lbl = bb and bb:FindFirstChildOfClass("TextLabel")
		if lbl then (lbl :: TextLabel).TextColor3 = colorFor(plr.UserId) end
	end
	if state.phase == "lobby" then renderLobbyList(lastScoreboard) end
	refreshLeaderboard()
end)
Remotes.RoundResult.OnClientEvent:Connect(function(r)
	resTitle.Text = "Round over — " .. (r.builderName or "?") .. "'s course"
	resBody.Text = string.format(
		"Completed by %d / %d\nFairness  +%d\nCreativity  +%d\nPlayer votes (%.1f★)  +%d\n\n%s's round total:  +%d",
		r.completions, r.n, r.fairPts, r.creativePts, r.avgStars or 0, r.votePts, r.builderName or "?", r.total)
	local board = ""
	for i, p in lastScoreboard do
		board ..= string.format("%d.  %s   —   %d\n", i, p.name, p.pts)
	end
	resBoard.Text = board
end)
Remotes.GameOver.OnClientEvent:Connect(function(data)
	local w = data.standings[1]
	overTitle.Text = w and ("🏆 " .. w.name .. " wins!") or "Game over"
	local board = ""
	for i, p in data.standings do
		board ..= string.format("%d.  %s   —   %d\n", i, p.name, p.pts)
	end
	overBoard.Text = board
	playSfx("win")
end)
Remotes.Toast.OnClientEvent:Connect(function(data) showToast(data.msg) end)
Remotes.Collected.OnClientEvent:Connect(function(data)
	showToast("⭐ " .. data.count)
	playSfx("collect")
end)
Remotes.Finished.OnClientEvent:Connect(function(data)
	showToast(string.format("Finished in %.1fs!", data.time))
	playSfx("finish")
end)
Remotes.Died.OnClientEvent:Connect(function()
	playSfx("death")
end)

-- keep the scriptable camera pinned every frame (defends against resets on respawn)
RunService.RenderStepped:Connect(function(dt)
	if boardCam then
		local dist = math.max(boardW, boardH) * 1.15
		cam.CFrame = CFrame.lookAt(Vector3.new(centerX, centerY, dist), Vector3.new(centerX, centerY, 0))
		cam.CameraType = Enum.CameraType.Scriptable
	end
	-- gently spin the animated palette icons (star, saw)
	for _, ic in spinIcons do
		ic.part.CFrame = ic.part.CFrame * CFrame.Angles(0, dt * ic.speed, 0)
	end
end)

applyPhase()
