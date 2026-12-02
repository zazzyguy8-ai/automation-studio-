--!strict
-- Authoritative fairness check: is there a plausible route from Start to Finish?
-- Same heuristic as the web prototype. Lives at ReplicatedStorage.Shared.Reachability
-- `grid` is a table grid[row][col] = pieceId, rows/cols 0-based. `start`/`finish`
-- are {row=?, col=?}.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Pieces = require(Shared:WaitForChild("Pieces"))

local ID = Pieces.ID
local COLS, ROWS = Config.COLS, Config.ROWS

local HAZARD = { [ID.SPIKE] = true, [ID.LAVA] = true, [ID.SAW] = true }

local function isStaticSolid(t: number): boolean
	return t == ID.BLOCK or t == ID.ICE or t == ID.CRUMBLE or t == ID.CONVR
		or t == ID.CONVL or t == ID.BOOST or t == ID.BOUNCE
end
local function isSupport(t: number): boolean
	return isStaticSolid(t) or t == ID.LEDGE or t == ID.MOVEH or t == ID.MOVEV
end

local Reachability = {}

function Reachability.check(grid: any, start: any, finish: any): boolean
	if not start or not finish then
		return false
	end
	local function g(r: number, cc: number): number
		local row = grid[r]
		if not row then return 0 end
		return row[cc] or 0
	end
	local function stand(r: number, cc: number): boolean
		if r < 0 or r >= ROWS or cc < 0 or cc >= COLS then return false end
		local here = g(r, cc)
		if isStaticSolid(here) or HAZARD[here] then return false end
		if here == ID.MOVEH or here == ID.MOVEV then return false end
		if r + 1 >= ROWS then return true end
		local below = g(r + 1, cc)
		return isSupport(below) or below == ID.BOUNCE or below == ID.FAN
	end

	local function key(r: number, cc: number): number
		return r * COLS + cc
	end

	-- seed: first standable cell at or just below the Start marker
	local seed: { { number } } = {}
	for dr = 0, 2 do
		local rr = start.row + dr
		if stand(rr, start.col) then
			table.insert(seed, { rr, start.col })
			break
		end
	end
	if #seed == 0 then
		table.insert(seed, { start.row, start.col })
	end

	local seen: { [number]: boolean } = {}
	local q: { { number } } = {}
	for _, rc in seed do
		seen[key(rc[1], rc[2])] = true
		table.insert(q, rc)
	end

	local MAXUP, MAXDOWN, MAXGAP, BOOSTUP = 3, 9, 4, 7
	local function nearFinish(r: number, cc: number): boolean
		return math.abs(r - finish.row) <= 2 and math.abs(cc - finish.col) <= 1
	end

	local head = 1
	while head <= #q do
		local cur = q[head]
		head += 1
		local r, cc = cur[1], cur[2]
		if nearFinish(r, cc) then
			return true
		end
		local boosted = false
		for rr = r, math.min(r + 1, ROWS - 1) do
			local tt = g(rr, cc)
			if tt == ID.BOUNCE or tt == ID.FAN then
				boosted = true
			end
		end
		local up = boosted and BOOSTUP or MAXUP
		for nc = cc - MAXGAP, cc + MAXGAP do
			for nr = r - up, r + MAXDOWN do
				if not (nr == r and nc == cc) and stand(nr, nc) then
					local dx = math.abs(nc - cc)
					local climb = r - nr
					local ok
					if climb <= 0 then
						ok = dx <= MAXGAP
					elseif boosted then
						ok = climb <= BOOSTUP and dx <= MAXGAP
					else
						ok = climb <= MAXUP and dx <= (MAXGAP - climb + 1)
					end
					if ok then
						local k = key(nr, nc)
						if not seen[k] then
							seen[k] = true
							table.insert(q, { nr, nc })
						end
					end
				end
			end
		end
	end
	return false
end

-- Count distinct non-marker piece types used (creativity signal).
function Reachability.variety(grid: any): number
	local set: { [number]: boolean } = {}
	for r = 0, ROWS - 1 do
		local row = grid[r]
		if row then
			for cc = 0, COLS - 1 do
				local t = row[cc]
				if t and t ~= 0 and t ~= ID.START and t ~= ID.FINISH then
					set[t] = true
				end
			end
		end
	end
	local n = 0
	for _ in set do
		n += 1
	end
	return n
end

return Reachability
