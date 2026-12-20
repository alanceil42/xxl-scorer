#!/usr/bin/env bash
# build-gm.sh — build the compact game data file (gm.json) that xxl-scorer reads.
#
# Same output as src/core/gm.js + src/core/text.js in the browser; tests/gm.test.js keeps the
# two identical. Use it on a self-hosted server (see contrib/systemd/) and point config.json's
# "gm" at the result.
#
# Usage:  tools/build-gm.sh [-s SOURCE] [-o OUTPUT] [-l LANGS] [-g GAME_MASTER] [-t TEXT_DIR] [-f]
#   -s SOURCE       where the game master comes from: alexelgt (default) or pokeminers
#   -o OUTPUT       where to write (default: ./gm.json); replaced atomically, only on success
#   -l LANGS        game languages to include text tables for, comma separated (e.g. en,de)
#   -g GAME_MASTER  use this game master file instead of downloading it
#   -t TEXT_DIR     read i18n_<language>.json from this directory instead of downloading
#   -f              write even if the new file lost species or moves against OUTPUT, or moved a
#                   base stat or a move's figure further than the page accepts (listed on stderr);
#                   an OUTPUT from another source is never held against (its differences listed)
#
# Environment: MIN_SPECIES (default 900) — refuse output with fewer species (format guard).
# Exit codes: 0 written; 3 refused against OUTPUT (kept as it was); anything else an error.
# Needs: bash, curl, jq (≥ 1.6)
#
# The game master is data from a source this script doesn't control: jq only reads it, every id
# must be A-Z, 0-9 and _ (at most 64), every number a number within bounds, and only the fields
# below are copied.

set -euo pipefail

TEXT_URL="https://raw.githubusercontent.com/PokeMiners/pogo_assets/master/Texts/Latest%20APK/JSON"
MIN_SPECIES="${MIN_SPECIES:-900}"
# HTTPS only (also after redirects), bounded size and time: the game master is ~20 MB
fetch() { curl -fsSL --proto '=https' --proto-redir '=https' --max-filesize 209715200 --max-time 600 "$@"; }

# the same names and addresses as GM_SOURCES in src/core/gm.js
source_url() {
	case "$1" in
		alexelgt) echo "https://raw.githubusercontent.com/alexelgt/game_masters/refs/heads/master/GAME_MASTER.json" ;;
		pokeminers) echo "https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json" ;;
		*) echo "unknown source: $1 (known: alexelgt, pokeminers)" >&2; return 1 ;;
	esac
}

src_name="alexelgt"
out="gm.json"
langs=""
gm_src=""
text_dir=""
force=0
while getopts "s:o:l:g:t:fh" opt; do
	case "$opt" in
		s) src_name="$OPTARG" ;;
		o) out="$OPTARG" ;;
		l) langs="$OPTARG" ;;
		g) gm_src="$OPTARG" ;;
		t) text_dir="$OPTARG" ;;
		f) force=1 ;;
		*) sed -n '2,20p' "$0" >&2; exit 2 ;;
	esac
done
GM_URL="$(source_url "$src_name")"

lang_file() {
	case "$1" in
		en) echo english ;;
		de) echo german ;;
		*) echo "unknown language: $1 (known: en, de)" >&2; return 1 ;;
	esac
}

# with a template: macOS mktemp ignores $TMPDIR without one
tmp="$(mktemp -d "${TMPDIR:-/tmp}/build-gm.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

etag="local"
if [[ -z "$gm_src" ]]; then
	fetch --compressed -D "$tmp/headers" -o "$tmp/latest.json" "$GM_URL"
	gm_src="$tmp/latest.json"
	etag="$(grep -i '^etag:' "$tmp/headers" | tr -d '\r"' | awk '{print $2}' || true)"
fi
now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# --- game master ---
jq -c --arg now "$now" --arg etag "$etag" --arg url "$GM_URL" --argjson min "$MIN_SPECIES" '
	# the checks of gm.js, by the same names
	def isobj: type == "object";
	def list: if type == "array" then . else [] end;
	def idstr: if type == "string" and test("^[A-Z0-9_]{1,64}$") then . else null end;
	# gameId: a whole number as its digits (+ 0 writes 617.0 as 617, as JavaScript does)
	def gid: (if type == "number" and . >= 0 and . == floor and . <= 9007199254740991
		then (. + 0 | tostring) else . end) | idstr;
	def num($lo; $hi): if type == "number" and . >= $lo and . <= $hi then . else null end;
	def nums($lo; $hi; $min): if type == "array" and length >= $min and length <= 500
		and all(.[]; type == "number" and . >= $lo and . <= $hi) then . else null end;
	def nums($lo; $hi): nums($lo; $hi; 1);
	def strip($p): if type == "string" then (if startswith($p) then .[($p | length):] else . end | gid) else null end;
	# a value JavaScript counts as true: not null, false, 0 or ""
	def t: . != null and . != false and . != 0 and . != "";
	def dense: with_entries(select(.value != null)) | if length > 0 then . else null end;
	def uniq: reduce .[] as $x ([]; if index([$x]) then . else . + [$x] end);
	# a form without its species ("MEOWTH_ALOLA" → "ALOLA"), "" for none, null for no id
	def formname($pid): if . == null or . == "" or . == false then ""
		else gid | if . == null then null
			else (if startswith($pid) then .[($pid | length):] else . end) | ltrimstr("_") end end;
	# bounds: POS SIZE KG STAT CANDY DUST FACTOR of gm.js
	def POS: 1e-9; def SIZE: 1000; def KG: 100000; def STAT: 1000; def CANDY: 1000000;
	def DUST: 1000000000; def FACTOR: 100;

	# what else a branch needs besides candy, a gender and an item, as gm.js conditions()
	def conds($q):
		. as $b
		| [ (if ($b.mustBeBuddy | t) then "BUDDY" else empty end),
			(($b.kmBuddyDistanceRequirement | num(POS; CANDY)) as $km
				| if $km != null then "KM:\($km + 0)" else empty end),
			(if ($b.onlyDaytime | t) then "DAY" else empty end),
			(if ($b.onlyNighttime | t) then "NIGHT" else empty end),
			(if ($b.onlyDuskPeriod | t) then "DUSK" else empty end),
			(if ($b.onlyFullMoon | t) then "FULL_MOON" else empty end),
			(if ($b.onlyUpsideDown | t) then "UPSIDE_DOWN" else empty end),
			(($b.evolutionMoveRequirement | gid) as $m | if $m != null then "MOVE:\($m)" else empty end),
			($b.questDisplay | list | .[] | (if isobj then .questRequirementTemplateId | gid else null end)
				| select(. != null)
				| . as $id | $q[$id] as $qt
				| (if $qt then $qt.questType | strip("QUEST_") else null end) as $type
				| (if $qt and ($qt.goals | list | .[0] | isobj) then $qt.goals[0].target | num(0; DUST)
					else null end) as $goal
				| if $type != null then "QUEST:\($type):\(if $goal == null then "" else $goal + 0 end)"
					else "QUEST:\($id)" end),
			($b | to_entries | sort_by(.key)[]
				| select(.key | IN("evolution", "form", "candyCost", "candyCostPurified", "priority",
					"noCandyCostViaTrade", "evolutionLikelihoodWeight", "genderRequirement",
					"evolutionItemRequirement", "evolutionItemRequirementCost", "lureItemRequirement",
					"obPurificationEvolutionCandyCost", "mustBeBuddy", "kmBuddyDistanceRequirement",
					"onlyDaytime", "onlyNighttime", "onlyDuskPeriod", "onlyFullMoon", "onlyUpsideDown",
					"evolutionMoveRequirement", "questDisplay") | not)
				| select(.key | test("^[A-Za-z0-9_]{1,64}$"))
				| select(.value != null and .value != false) | .key) ]
		| if length > 0 then . else null end;

	# a form'"'"'s moves, all kinds, sorted and joined, as gm.js movesKey()
	def moveskey: [ (.quickMoves | list)[], (.cinematicMoves | list)[], (.eliteQuickMove | list)[],
		(.eliteCinematicMove | list)[] ] | map(gid // "?") | sort | join(",");

	# the templates: objects with a string id and an object of data
	[ .[] | select(isobj and (.templateId | type) == "string" and (.data | isobj)) ] as $T
	# the data of the first template of this id, its field $k; {} for none
	| def tdata($id; $k): (first($T[] | select(.templateId == $id)) // { data: {} }) | .data[$k]
		| if isobj then . else {} end;

	# The evolution quests (Sylveon: buddy hearts), for evoCond
	([ $T[] | .data.evolutionQuestTemplate | select(isobj)
		| (.questTemplateId | gid) as $k | select($k != null) | { key: $k, value: . } ] | from_entries) as $quests

	# Absolute size bounds (m) per species/form, from the EXTENDED_* templates
	| ([ $T[] | .data.pokemonExtendedSettings | select(isobj)
		| ((.form | gid) // (.uniqueId | gid)) as $k
		| select($k != null and (.sizeSettings | isobj) and (.sizeSettings.xxlUpperBound | num(POS; SIZE)) != null)
		| { key: $k, value: .sizeSettings } ] | from_entries) as $size

	| [ $T[] | select(.templateId | test("^V[0-9]{4}_POKEMON_")) | .data.pokemonSettings | select(isobj) ] as $pokemon

	# One row per species/form:
	# [height m, weight kg, weight σ, XXL max m, atk, def, sta, types, XL max m, XS min m]
	| [ $T[]
		| select(.templateId | test("^V[0-9]{4}_POKEMON_"))
		| .templateId as $tid
		| .data.pokemonSettings | select(isobj)
		| (.pokemonId | gid) as $pid
		| (if .stats | isobj then .stats else {} end) as $st
		| (.pokedexHeightM | num(POS; SIZE)) as $h
		| (.pokedexWeightKg | num(POS; KG)) as $w
		| ($st.baseAttack | num(1; STAT)) as $atk
		| select($pid != null and $h != null and $w != null and $atk != null)
		| (.form | formname($pid)) as $form
		| select($form != null)
		| ($size[(.form | gid) // $pid] // $size[$pid] // {}) as $sz
		| (reduce ((.evolutionBranch | list)[] | select(isobj)
				| (.evolution | gid) as $e | select($e != null)
				| (.form | formname($e)) as $tf | select($tf != null)
				| { t: (if $tf != "" and $tf != "NORMAL" then "\($e)/\($tf)" else $e end),
					c: (.candyCost | num(1; CANDY)),
					g: (.genderRequirement | gid),
					i: ((.evolutionItemRequirement | strip("ITEM_")) // (.lureItemRequirement | strip("ITEM_"))),
					k: conds($quests) }) as $b
			([]; if any(.[]; .t == $b.t) then . else . + [$b] end)) as $evo
		| {
			id: $pid,
			dex: ($tid[1:5] | tonumber),
			fam: (.familyId | strip("FAMILY_")),
			cls: (.pokemonClass | strip("POKEMON_CLASS_")),
			form: $form,
			# its mega and primal evolutions: "MEGA", "MEGA_X", "PRIMAL"
			mega: ([ ((.tempEvoOverrides | list)[] | if isobj then .tempEvoId else null end),
				((.evolutionBranch | list)[] | if isobj then .temporaryEvolution else null end) ]
				| map(strip("TEMP_EVOLUTION_") | select(. != null))),
			# per mega: the stats while mega evolved ([atk, def, sta]) and its own move
			temp: [ (.tempEvoOverrides | list)[] | select(isobj)
				| (.tempEvoId | strip("TEMP_EVOLUTION_")) as $id | select($id != null)
				| (if .stats | isobj then .stats else {} end) as $ms
				| { id: $id,
					stats: (($ms.baseAttack | num(1; STAT)) as $a | if $a == null then null
						else [$a, (($ms.baseDefense | num(1; STAT)) // 0), (($ms.baseStamina | num(1; STAT)) // 0)] end),
					move: (.specialMove | gid) } ],
			third: (if .thirdMove | isobj
				then [(.thirdMove.candyToUnlock | num(0; CANDY)), (.thirdMove.stardustToUnlock | num(0; DUST))]
				else [null] end),
			evo: $evo,
			row: [
				$h,
				$w,
				((.weightStdDev | num(POS; KG)) // ($w / 8)),
				(($sz.xxlUpperBound | num(POS; SIZE)) // ($h * 1.75)),
				$atk,
				(($st.baseDefense | num(1; STAT)) // 0),
				(($st.baseStamina | num(1; STAT)) // 0),
				([.type, .type2] | map(strip("POKEMON_TYPE_") | select(. != null)) | join("/")),
				(($sz.xlUpperBound | num(POS; SIZE)) // ($h * 1.5)),
				(($sz.xsLowerBound | num(POS; SIZE)) // ($h * 0.5))
			]
		} ] as $rows

	# Group by species: a species keeps the first dex, family, class, mega stats, mega move and
	# unlock cost it is given, and the last row and evolutions per form
	| (reduce $rows[] as $r ({};
		(if .[$r.id] == null then .[$r.id] = { dex: $r.dex, f: {} } else . end)
		| (if $r.fam != null and .[$r.id].fam == null then .[$r.id].fam = $r.fam else . end)
		| (if $r.cls != null and .[$r.id].cls == null then .[$r.id].cls = $r.cls else . end)
		| .[$r.id].f[$r.form] = $r.row
		| (if ($r.evo | length) > 0 then .[$r.id].evo[$r.form] = ($r.evo | map(.t))
			| .[$r.id].evoCandy[$r.form] = ($r.evo | map(.c))
			| (if any($r.evo[]; .g != null) then .[$r.id].evoGender[$r.form] = ($r.evo | map(.g)) else . end)
			| (if any($r.evo[]; .i != null) then .[$r.id].evoItem[$r.form] = ($r.evo | map(.i)) else . end)
			| (if any($r.evo[]; .k != null) then .[$r.id].evoCond[$r.form] = ($r.evo | map(.k)) else . end)
			else . end)
		| (if ($r.mega | length) > 0 then .[$r.id].mega = ((.[$r.id].mega // []) + $r.mega | unique) else . end)
		| reduce ($r.temp[] | select(.stats != null)) as $m (.;
			if .[$r.id].megaStats[$m.id] == null then .[$r.id].megaStats[$m.id] = $m.stats else . end)
		| reduce ($r.temp[] | select(.move != null)) as $m (.;
			if .[$r.id].megaMove[$m.id] == null then .[$r.id].megaMove[$m.id] = $m.move else . end)
		| (if .[$r.id].third == null and all($r.third[]; . != null) then .[$r.id].third = $r.third else . end))
	# drop forms identical to the base (costumes etc.)
	| with_entries(
		.value.f as $f
		| ($f[""] // $f["NORMAL"]) as $base
		| .value.f = ($f | with_entries(select(
			.key == "" or (.key == "NORMAL" and ($f[""] == null)) or .value != $base)))
		# the base template comes twice (X and X_NORMAL): one copy of its evolutions
		| if .value.evo.NORMAL != null and .value.evo.NORMAL == .value.evo[""]
			and .value.evoCandy.NORMAL == .value.evoCandy[""]
			and .value.evoGender.NORMAL == .value.evoGender[""]
			and .value.evoItem.NORMAL == .value.evoItem[""]
			and .value.evoCond.NORMAL == .value.evoCond[""]
		then del(.value.evo.NORMAL) | del(.value.evoCandy.NORMAL)
			| if .value.evoGender then del(.value.evoGender.NORMAL) else . end
			| if .value.evoItem then del(.value.evoItem.NORMAL) else . end
			| if .value.evoCond then del(.value.evoCond.NORMAL) else . end
		else . end
	)) as $species0

	# forms an evolution picks by gender, apart by their moves alone (as gm.js: movesApart)
	| (reduce ($pokemon[] | ((.form | gid) // (.pokemonId | gid)) as $k | select($k != null)
			| { k: $k, m: moveskey }) as $p ({}; .[$p.k] = $p.m)) as $movesOf
	| (reduce ($pokemon[]
			| [ (.evolutionBranch | list)[] | select(isobj and (.genderRequirement | t))
				| { e: (.evolution | gid), k: .form } | select(.e != null) ] as $bs
			| ($bs | map(.e) | uniq)[] as $id
			| ([ $bs[] | select(.e == $id) | ((.k | gid) // $id) ] | uniq) as $keys
			| select(($keys | length) > 1 and $species0[$id] != null)
			| $keys[1:][] | select($movesOf[.] != $movesOf[$keys[0]])
			| { id: $id, form: (formname($id) | if . == "NORMAL" then "" else . end) }) as $a
		($species0; .[$a.id].movesApart = ((.[$a.id].movesApart // []) + [$a.form] | unique)))

	# the species with Mega Level 4, and the levels it adds
	| reduce ($T[] | select(.templateId | test("^MEGA_EVOLUTION_LEVEL_4_"))
			| .data.megaEvoLevelSettings | select(isobj)
			| (.pokemonId | gid) as $pid | select($pid != null and (.effects | isobj))
			| (.effects.selfCpBoostAdditionalLevel | num(0; 10)) as $add | select($add != null)
			| { id: $pid, add: $add }) as $m
		(.; if .[$m.id] != null and .[$m.id].megaLv4 == null then .[$m.id].megaLv4 = $m.add else . end)
	| . as $species

	| if ($species | length) < $min then
		error("only \($species | length) species parsed (expected ≥ \($min)); format changed?")
	else . end
	| if any($T[]; .templateId == "PLAYER_LEVEL_SETTINGS") then . else
		error("PLAYER_LEVEL_SETTINGS missing") end
	| (tdata("PLAYER_LEVEL_SETTINGS"; "playerLevel").cpMultiplier | nums(POS; 2; 50)) as $cpm
	| if $cpm == null then error("no CP multipliers in PLAYER_LEVEL_SETTINGS") else . end

	# moves for gyms and raids: V0013_MOVE_WRAP, VM_MOVE_<the mega move>; the id from the template
	| (reduce ($T[]
			| (.templateId | capture("^(?:V[0-9]{4}_MOVE_|VM_MOVE_)(?<id>.+)$") | .id | gid) as $id
			| select($id != null)
			| .data.moveSettings | select(isobj)
			| [ (.pokemonType | strip("POKEMON_TYPE_")),
				((if .power == null then 0 else .power end) | num(0; 10000)),
				((if .energyDelta == null then 0 else .energyDelta end) | num(-100; 100)),
				(.durationMs | num(1; 60000)) ]
			| select(all(.[]; . != null)) | { id: $id, r: . }) as $m
		({}; if .[$m.id] == null then .[$m.id] = $m.r else . end)) as $moves

	| def pair: if type == "array" and length == 2 then nums(0.01; FACTOR) else null end;
	tdata("POKEMON_UPGRADE_SETTINGS"; "pokemonUpgrades") as $up
	| ({ perLevel: ($up.upgradesPerLevel | num(1; 10)), candy: ($up.candyCost | nums(0; CANDY)),
		dust: ($up.stardustCost | nums(0; DUST)), xl: ($up.xlCandyCost | nums(0; CANDY)),
		xlFrom: ($up.xlCandyMinPokemonLevel | num(1; 100)),
		shadow: ([$up.shadowCandyMultiplier, $up.shadowStardustMultiplier] | pair),
		purified: ([$up.purifiedCandyMultiplier, $up.purifiedStardustMultiplier] | pair) } | dense) as $upgrade
	| tdata("BATTLE_SETTINGS"; "battleSettings") as $bs
	| tdata("MEGA_EVO_SETTINGS"; "megaEvoSettings") as $me
	| ({ stab: ($bs.sameTypeAttackBonusMultiplier | num(0.01; FACTOR)),
		shadowAtk: ($bs.shadowPokemonAttackBonusMultiplier | num(0.01; FACTOR)),
		shadowDef: ($bs.shadowPokemonDefenseBonusMultiplier | num(0.01; FACTOR)),
		megaSame: ($me.attackBoostFromMegaSameType | num(0.01; FACTOR)),
		megaOther: ($me.attackBoostFromMegaDifferentType | num(0.01; FACTOR)),
		megaMove: (if ($me.tempEvoSpecialAttackBoosts | type) == "array"
			then $me.tempEvoSpecialAttackBoosts | map(if isobj then .gymsAndRaidsMultiplier else null end)
				| nums(0.01; FACTOR)
			else null end),
		megaMoveFrom: ($me.minLevelForSpecialMove | num(0; 10)) } | dense) as $battle

	| tdata("CONTEST_SETTINGS"; "contestSettings") as $cs
	| ($cs.contestScoreCoefficient | list | .[0]) as $c0
	| (if ($c0 | isobj) and ($c0.pokemonSize | isobj) then $c0.pokemonSize else {} end) as $coef
	# which size showcases the game knows: MAX (biggest), MIN (smallest)
	| ([ $cs.contestLimits | list | .[] | (if isobj then .contestMetric else null end)
		| select(isobj and .pokemonMetric == "POKEMON_SIZE") | .rankingStandard | gid
		| select(. != null) ] | unique) as $rankings

	| {
		v: 2,
		generated: $now,
		source: { url: $url, etag: $etag },
		coef: {
			h: (($coef.heightCoefficient | num(0; 10000)) // 800),
			w: (($coef.weightCoefficient | num(0; 10000)) // 150),
			iv: (($coef.ivCoefficient | num(0; 10000)) // 50),
			xxlAdj: (($coef.xxlAdjustmentFactor | num(0; FACTOR)) // 1),
			xxlBonus: 178,
			rankings: $rankings
		},
		cpm: [ $cpm[] | . * 1e8 | round / 1e8 ],
		species: $species,
		moves: $moves
	}
	| if $upgrade then .upgrade = $upgrade else . end
	| if $battle then .battle = $battle else . end
' "$gm_src" > "$tmp/gm.json"

# --- against the last good file, as compareGm in src/core/gm.js holds back a copy in the page ---
if [[ -s "$out" ]] && jq -e '(.species | type) == "object"' "$out" > /dev/null 2>&1; then
	jq -r --slurpfile old "$out" '
		# bounds: GM_BOUNDS in gm.js, [share of the old figure, points]
		def far($a; $b; $bound): (($b - $a) | fabs) > ([$bound[1], $bound[0] * ($a | fabs)] | max);
		# a figure as JavaScript writes it (70.0 as 70)
		def n: if type == "number" then . + 0 else . end;
		def few: if length > 5 then "\(.[:5] | join(", ")) and \(length - 5) more" else join(", ") end;
		$old[0] as $o | . as $n
		| ($o.species | keys_unsorted | map(select(. as $id | $n.species | has($id) | not))) as $gone
		| (if ($gone | length) > 0 then "\($gone | length) species gone: \($gone | few)" else empty end),
		($n.species | to_entries[] | .key as $id | ($o.species[$id].f // {}) as $was
			| .value.f | to_entries[] | .key as $form | .value as $row | select($was | has($form))
			| ([4, "attack"], [5, "defence"], [6, "stamina"]) as [$i, $name]
			| select($row[$i] != $was[$form][$i] and far($was[$form][$i]; $row[$i]; [0.5, 10]))
			| "\($id)\(if $form != "" then "/\($form)" else "" end) \($name) \($was[$form][$i] | n) → \($row[$i] | n)"),
		(if ($o.moves | type) == "object" and ($n.moves | type) == "object" then
			($o.moves | keys_unsorted | map(select(. as $id | $n.moves | has($id) | not))) as $goneM
			| (if ($goneM | length) > 0 then "\($goneM | length) moves gone: \($goneM | few)" else empty end),
			($n.moves | to_entries[] | .key as $id | $o.moves[$id] as $w | select($w != null) | .value as $m
				| (if $m[0] != $w[0] then "\($id) type \($w[0]) → \($m[0])" else empty end),
				(([1, "power", [1, 40]], [2, "energy", [1, 40]], [3, "duration", [1, 1000]]) as [$i, $name, $b]
					| select($m[$i] != $w[$i] and far($w[$i]; $m[$i]; $b))
					| "\($id) \($name) \($w[$i] | n) → \($m[$i] | n)"))
		elif ($o.moves | type) == "object" then "no moves" else empty end)
	' "$tmp/gm.json" > "$tmp/problems"
	old_url="$(jq -r '.source.url // "" | strings' "$out")"
	if [[ -s "$tmp/problems" && "$old_url" != "$GM_URL" ]]; then
		# another source's copy: what differs is the sources, not an error; listed, not held
		echo "The source changed (${old_url:-unknown} → $GM_URL); beyond the bounds against $out:" >&2
		sed 's/^/  /' "$tmp/problems" >&2
	elif [[ -s "$tmp/problems" ]]; then
		if ((force)); then
			echo "Written anyway (-f), against $out:" >&2
			sed 's/^/  /' "$tmp/problems" >&2
		else
			echo "Refused: against $out, the new game data from $src_name has" >&2
			sed 's/^/  /' "$tmp/problems" >&2
			echo "$out is kept. Check the source; -f writes it anyway." >&2
			exit 3
		fi
	fi
fi

# --- text tables ---
echo '{}' > "$tmp/text.json"
IFS=',' read -r -a lang_list <<< "$langs"
for lang in "${lang_list[@]}"; do
	[[ -n "$lang" ]] || continue
	name="$(lang_file "$lang")"
	src="${text_dir:+$text_dir/i18n_$name.json}"
	if [[ -z "$src" ]]; then
		src="$tmp/i18n_$name.json"
		fetch --compressed -o "$src" "$TEXT_URL/i18n_$name.json"
	fi
	jq -c --arg lang "$lang" --slurpfile acc "$tmp/text.json" '
		.data as $d
		| (reduce range(0; ($d | length) - 1; 2) as $i ({}; .[$d[$i]] = $d[$i + 1])) as $kv
		| {
			names: ($kv | with_entries(select(.key | test("^pokemon_name_[0-9]{4}$")) | select(.value != null and .value != "")
				| .key |= (.[13:] | tonumber | tostring))),
			temp: (reduce ($kv | to_entries[] | select(.key | test("^pokemon_name_[0-9]{4}_[0-9]{4}$"))
				| select(.value != null and .value != "")) as $e
				({}; .[$e.key[13:17] | tonumber | tostring] += [$e.value])),
			caught: ($kv | with_entries(select(.key | IN("appraise_v2_caught", "appraise_v2_date_uncached_loc",
				"appraise_v2_dateless_caught", "appraise_v2_dateless_uncached_loc")))),
			hp: ($kv.general_hp // "HP"),
			kg: ($kv.general_kg // "kg"),
			m: ($kv.general_m // "m")
		}
		| if (.names | length) < 100 or (.caught.appraise_v2_caught == null) then
			error("text table \($lang): species names or caught line missing; format changed?")
		else . end
		| . as $t | $acc[0] + { ($lang): $t }
	' "$src" > "$tmp/text.next.json"
	mv "$tmp/text.next.json" "$tmp/text.json"
done

if [[ -n "$langs" ]]; then
	jq -c --slurpfile text "$tmp/text.json" '. + { text: $text[0] }' "$tmp/gm.json" > "$tmp/out.json"
else
	mv "$tmp/gm.json" "$tmp/out.json"
fi

count="$(jq '.species | length' "$tmp/out.json")"
mv "$tmp/out.json" "$out.tmp.$$"
mv "$out.tmp.$$" "$out"
echo "Wrote $out: $count species from $src_name, languages: ${langs:-none}, $(wc -c < "$out") bytes" >&2
