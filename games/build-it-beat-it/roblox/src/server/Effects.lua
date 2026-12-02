--!strict
-- Visual effects that every client sees: confetti bursts and celebratory flashes.
-- Uses only built-in engine textures, so nothing needs an uploaded asset.
-- Lives at ServerScriptService.Server.Effects

local Debris = game:GetService("Debris")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Effects = {}

local SPARKLE = "rbxasset://textures/particles/sparkles_main.dds"

-- A colourful confetti burst at a world position.
function Effects.confetti(pos: Vector3, amount: number?)
	local anchor = Instance.new("Part")
	anchor.Anchored = true
	anchor.CanCollide = false
	anchor.CanQuery = false
	anchor.Transparency = 1
	anchor.Size = Vector3.new(1, 1, 1)
	anchor.CFrame = CFrame.new(pos)

	local n = amount or 36
	for _, col in Config.CONFETTI do
		local e = Instance.new("ParticleEmitter")
		e.Texture = SPARKLE
		e.Color = ColorSequence.new(col)
		e.Lifetime = NumberRange.new(1.4, 2.6)
		e.Speed = NumberRange.new(16, 36)
		e.SpreadAngle = Vector2.new(180, 180)
		e.Rotation = NumberRange.new(0, 360)
		e.RotSpeed = NumberRange.new(-220, 220)
		e.Acceleration = Vector3.new(0, -45, 0)
		e.Size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.7),
			NumberSequenceKeypoint.new(1, 0.2),
		})
		e.Transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0),
			NumberSequenceKeypoint.new(0.75, 0),
			NumberSequenceKeypoint.new(1, 1),
		})
		e.Rate = 0
		e.Parent = anchor
		e:Emit(n)
	end

	local light = Instance.new("PointLight")
	light.Color = Color3.fromRGB(255, 240, 200)
	light.Brightness = 6
	light.Range = 26
	light.Parent = anchor

	anchor.Parent = workspace
	Debris:AddItem(anchor, 4)
end

-- A sustained shower (used at the big win), spread across a width.
function Effects.celebrate(center: Vector3, width: number)
	for i = -2, 2 do
		local p = center + Vector3.new(i * (width / 5), 10, 0)
		task.delay((i + 2) * 0.12, function()
			Effects.confetti(p, 48)
		end)
	end
end

return Effects
