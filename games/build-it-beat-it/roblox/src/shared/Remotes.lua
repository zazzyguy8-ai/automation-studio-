--!strict
-- Central RemoteEvent registry. The server (requiring this first) creates the
-- folder of events; clients wait for it. Lives at ReplicatedStorage.Shared.Remotes

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local EVENT_NAMES = {
	-- client -> server
	"Place",          -- {row, col, pieceId}  (builder places/replaces a cell)
	"Erase",          -- {row, col}
	"ClearBuild",     -- {}
	"SubmitCourse",   -- {allowImpossible}
	"Vote",           -- {stars}
	"SetReady",       -- {ready}
	"RequestStart",   -- {}  (host asks to start the game)
	-- server -> client
	"Phase",          -- {phase, round, maxRounds, builderUserId, builderName, useTimer}
	"Timer",          -- {timeLeft}
	"CellChanged",    -- {row, col, pieceId}  (echo so the builder HUD can track budget)
	"BuildReset",     -- {}
	"Reject",         -- {reason}            (course submission bounced)
	"RejectFair",     -- {}                  (looks impossible; press submit again to force)
	"Scoreboard",     -- {players = {{name, pts, userId, color}}}
	"RoundResult",    -- {builderName, completions, n, fairPts, creativePts, votePts, total}
	"GameOver",       -- {standings}
	"Toast",          -- {msg}
	"Collected",      -- {count}             (you grabbed a star)
	"Finished",       -- {time}              (you reached the finish)
	"Died",           -- {}                  (a hazard sent you back to Start)
}

local folder: Folder
if RunService:IsServer() then
	folder = ReplicatedStorage:FindFirstChild("Remotes") :: Folder
	if not folder then
		folder = Instance.new("Folder")
		folder.Name = "Remotes"
		for _, name in EVENT_NAMES do
			local ev = Instance.new("RemoteEvent")
			ev.Name = name
			ev.Parent = folder
		end
		folder.Parent = ReplicatedStorage
	end
else
	folder = ReplicatedStorage:WaitForChild("Remotes") :: Folder
end

local Remotes: { [string]: RemoteEvent } = {}
for _, name in EVENT_NAMES do
	Remotes[name] = folder:WaitForChild(name) :: RemoteEvent
end

return Remotes
