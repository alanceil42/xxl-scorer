import { cleanText } from './text.js';

// Game master: compact the game master (PokeMiners' layout) into the small shape the page uses.
// tools/build-gm.sh implements the same compaction in jq; tests/gm.test.js keeps them identical.
//
// The game master comes from a source the page doesn't control (a fork kept by one person, say),
// so it is data only and trusted for nothing: parsed with JSON.parse, every id checked before it
// becomes a key (gameId: never "__proto__" or "constructor"), every number checked for its type
// and bounds, everything else dropped. cleanCompactGm() does the same for a compact file (a
// server's gm.json, an imported one, a stored copy), and compareGm() holds back a new copy that
// lost species or moves, or moved a figure too far, against the last good one.

/** Where the game master comes from: config.json "gmSource" picks one by its name. */
export const GM_SOURCES = Object.freeze({
	alexelgt: Object.freeze({ name: 'alexelgt (GitHub)', url: 'https://raw.githubusercontent.com/alexelgt/game_masters/refs/heads/master/GAME_MASTER.json' }),
	pokeminers: Object.freeze({ name: 'PokeMiners (GitHub)', url: 'https://raw.githubusercontent.com/PokeMiners/game_masters/master/latest/latest.json' }),
});
/** The source used when config.json names none (or one not in GM_SOURCES). */
export const DEFAULT_GM_SOURCE = 'alexelgt';
export const gmSource = name => GM_SOURCES[typeof name === 'string' && Object.hasOwn(GM_SOURCES, name) ? name : DEFAULT_GM_SOURCE];
/** The default source's URL. */
export const GM_URL = gmSource().url;
export const XXL_BONUS = 178;	// not in the game master
export const MIN_SPECIES = 900;	// format change guard
/**
 * Version of the compact shape. 2 added each species' evolution family (fam). Each species'
 * evolutions (evo) came later without a new version: the page doesn't use them, and a copy
 * without them stays as good for it; a reader that needs them checks that they are there.
 */
export const GM_VERSION = 2;

/**
 * species: {POKEMONID: {dex, fam, f: {form: Row}, evo?: {form: [target]}, evoCandy?: {form: [n]},
 * evoGender?: {form: [gender]}, evoItem?, evoCond?, mega?: [id], megaStats?: {id: [atk, def, sta]}}}; fam is the evolution
 * family as the game master names it, without "FAMILY_" (Gourgeist: "PUMPKABOO"). A copy from
 * before version 2 lacks it; use familyOf(). evo: what each form evolves into, only forms that
 * evolve; a target is the species, plus "/FORM" when it is a form other than the base
 * (Meowth: {"": ["PERSIAN"], ALOLA: ["PERSIAN/ALOLA"], GALARIAN: ["PERRSERKER"]}). Mega
 * evolutions are not in it; mega: the species' mega and primal evolutions, from any of its
 * forms, without "TEMP_EVOLUTION_" and sorted (Charizard: ["MEGA_X", "MEGA_Y"], Groudon:
 * ["PRIMAL"]). megaStats: the base stats while mega evolved, [atk, def, sta] as a row's ATK, DEF
 * and STA, per mega as mega names it (Glalie: {MEGA: [252, 168, 190]}); a mega evolved Pokémon
 * shows the CP these give. Only megas the game master gives stats for, from the first form that
 * gives them; a copy from before megaStats lacks it. evoCandy: the candy each of evo's evolutions costs, in evo's order (Stufful:
 * {"": [400]}); null where the game asks for an item instead of candy (Gimmighoul's coins); a copy
 * from before evoCandy lacks it. evoGender: the gender each of evo's evolutions needs, in evo's
 * order, "MALE", "FEMALE" or null for either (Kirlia: {"": [null, "MALE"]}: Gardevoir from
 * either, Gallade from males only); only forms with at least one such evolution have it, and a
 * copy from before evoGender lacks it. evoItem: the item each of evo's evolutions needs besides candy
 * (or a lure module nearby), in evo's order, without "ITEM_" ("GEN4_EVOLUTION_STONE" for a
 * Sinnoh Stone, "TROY_DISK_GLACIAL"), null for none; only forms with at least one such evolution.
 * evoCond: what else each of evo's evolutions needs, in evo's order, a list of codes or null for
 * nothing (Eevee: Vaporeon null, Espeon ["BUDDY", "KM:10", "DAY", "QUEST:BUDDY_EVOLUTION_WALK:10"]);
 * see conditions(). An evolution with no gender, item or condition, next to another such one,
 * is up to chance in the game (Eevee's first three, Wurmple, Clamperl); only forms with at least
 * one condition have it, and a copy from before evoCond lacks it.
 * cls: the species' class as the game master names it, without "POKEMON_CLASS_": "LEGENDARY",
 * "MYTHIC" or "ULTRA_BEAST"; species without a class don't have it, nor does a copy from before.
 * movesApart: where one form evolves by gender into two forms
 * of one species (Espurr: Meowstic, Meowstic/FEMALE), the forms among them whose moves differ
 * from the first's ("" for the base), sorted (Meowstic: ["FEMALE"]); forms that differ in stats
 * have their own row anyway. third: what the second charged move costs to unlock, [candy,
 * stardust] (Chandelure: [75, 75000]), from the first form that says. megaMove: each mega's own
 * charged move, as moves names it, per mega with one. megaLv4: the levels a mega at Mega Level 4
 * adds to its CP, for species that have Mega Level 4. None of these is used by the page; they are
 * there for other tools reading gm.json.
 *
 * Next to species, also for other tools: moves, {MOVEID: ["TYPE", power, energyDelta,
 * durationMs]} for gyms and raids (mega moves too, by the id megaMove names; a few move ids are
 * numbers in the game master's own field, so the id is the template's); upgrade, the power-up
 * table (candy, dust: per half level from level 1; xl: XL candy per half level from xlFrom;
 * perLevel: power-ups per level; shadow, purified: [candy, stardust] multipliers); battle, the
 * attack multipliers (stab, shadowAtk, shadowDef, megaSame, megaOther; megaMove: the mega move's
 * by Mega Level from 0; megaMoveFrom: the Mega Level from which a mega has its move). Each field
 * of upgrade and battle only when the game master gives it; a copy from before lacks them all.
 *
 * Row layout, one per species form:
 * [heightM, weightKg, weightStdDevKg, xxlMaxM, baseAtk, baseDef, baseSta, "TYPE/TYPE2", xlMaxM, xsMinM]
 * xlMaxM is the XXL floor, xsMinM the XXS ceiling (xsLowerBound: below it, XXS). A stored copy
 * from before xsMinM existed lacks it; use xsMin(row).
 * @typedef {[number, number, number, number, number, number, number, string, number, number?]} Row
 */
export const ROW = Object.freeze({ H: 0, W: 1, WSD: 2, XXL_MAX: 3, ATK: 4, DEF: 5, STA: 6, TYPES: 7, XL_MAX: 8, XS_MIN: 9 });

/** The XXS ceiling of a row, in m (half the average height for nearly all species). */
export const xsMin = row => row[ROW.XS_MIN] ?? row[ROW.H] * 0.5;

const round8 = x => Math.round(x * 1e8) / 1e8;

// Bounds of the numbers taken from the game data: far wider than any real value, so only a
// broken or hostile file is cut
const POS = 1e-9, SIZE = 1000, KG = 100000, STAT = 1000, CANDY = 1e6, DUST = 1e9, FACTOR = 100;

const ID = /^[A-Z0-9_]{1,64}$/;
/**
 * An id from the game data (species, form, move, mega, item, type) as a string, or null when it is
 * none: A-Z, 0-9 and _, at most 64 characters, so "__proto__", "constructor" and their like never
 * become a key. A whole number is taken as its digits (a few ids are numbers), up to 2^53 - 1: jq
 * writes bigger ones with an exponent, and tools/build-gm.sh must read them alike.
 */
export function gameId(x) {
	const s = Number.isSafeInteger(x) && x >= 0 ? String(x) : x;
	return typeof s === 'string' && ID.test(s) ? s : null;
}
/** An id that is already a string (a compact file's): the same check, no conversion. */
const idStr = x => (typeof x === 'string' && ID.test(x) ? x : null);
/** A number from the game data within [lo, hi], else null (a string, NaN, out of bounds). */
const num = (x, lo, hi) => (typeof x === 'number' && x >= lo && x <= hi ? x : null);
/** A list of such numbers, all of them good, or null. */
const nums = (a, lo, hi, min = 1) => (Array.isArray(a) && a.length >= min && a.length <= 500 && a.every(x => num(x, lo, hi) !== null) ? a.slice() : null);
/** An id after the prefix the game master puts before it ("POKEMON_TYPE_FIRE" → "FIRE"). */
const strip = (x, prefix) => (typeof x === 'string' ? gameId(x.startsWith(prefix) ? x.slice(prefix.length) : x) : null);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const list = x => (Array.isArray(x) ? x : []);
/** An object's own entries, none when it is no object. */
const entries = x => (isObj(x) ? Object.entries(x) : []);
/** An object without its null fields; null when none is left. */
function dense(o) {
	const out = {};
	for (const [k, v] of Object.entries(o)) if (v !== null) out[k] = v;
	return Object.keys(out).length ? out : null;
}

/** A form's name without its species ("MEOWTH_ALOLA" → "ALOLA"), "" for none, null for no id. */
function formName(pid, f) {
	if (f == null || f === '' || f === false) return '';
	const s = gameId(f);
	return s === null ? null : (s.startsWith(pid) ? s.slice(pid.length) : s).replace(/^_/, '');
}

/** A form's moves, all kinds, sorted and joined: equal strings, equal moves. */
const movesKey = p => [...list(p.quickMoves), ...list(p.cinematicMoves), ...list(p.eliteQuickMove), ...list(p.eliteCinematicMove)].map(x => gameId(x) ?? '?').sort().join(',');

/** A form's mega and primal evolutions, as mega stores them ("MEGA", "MEGA_X", "PRIMAL"). */
function megas(p) {
	const ids = [...list(p.tempEvoOverrides).map(o => isObj(o) ? o.tempEvoId : null), ...list(p.evolutionBranch).map(b => isObj(b) ? b.temporaryEvolution : null)];
	return ids.map(x => strip(x, 'TEMP_EVOLUTION_')).filter(Boolean);
}

/**
 * One form's evolutions as evo stores them, in the game master's order, their candy costs as
 * evoCandy does and the gender each needs as evoGender does (a target listed twice: its first
 * entry). A branch whose target or form is no id is left out.
 */
function evolutions(p, quests) {
	const out = [], candy = [], gender = [], item = [], cond = [];
	for (const b of list(p.evolutionBranch)) {
		const e = isObj(b) ? gameId(b.evolution) : null;
		if (!e) continue;	// a mega evolution
		const form = formName(e, b.form);
		if (form === null) continue;
		const t = form && form !== 'NORMAL' ? `${e}/${form}` : e;
		if (out.includes(t)) continue;
		out.push(t);
		candy.push(num(b.candyCost, 1, CANDY));
		gender.push(gameId(b.genderRequirement));
		item.push(strip(b.evolutionItemRequirement, 'ITEM_') ?? strip(b.lureItemRequirement, 'ITEM_'));
		cond.push(conditions(b, quests));
	}
	return { out, candy, gender, item, cond };
}

// A branch's keys that are no condition of their own (or have their own field: evoGender, evoItem)
const NOT_CONDITIONS = new Set(['evolution', 'form', 'candyCost', 'candyCostPurified', 'priority',
	'noCandyCostViaTrade', 'evolutionLikelihoodWeight', 'genderRequirement', 'evolutionItemRequirement',
	'evolutionItemRequirementCost', 'lureItemRequirement', 'obPurificationEvolutionCandyCost']);
const KNOWN_CONDITIONS = ['mustBeBuddy', 'kmBuddyDistanceRequirement', 'onlyDaytime', 'onlyNighttime',
	'onlyDuskPeriod', 'onlyFullMoon', 'onlyUpsideDown', 'evolutionMoveRequirement', 'questDisplay'];
const KEY = /^[A-Za-z0-9_]{1,64}$/;
/** One code of evoCond, as conditions() writes them. */
const COND = /^[A-Za-z0-9_:.]{1,200}$/;

/**
 * What else a branch needs besides candy, a gender and an item, as evoCond stores it: "BUDDY",
 * "KM:10" (walked as buddy), "DAY", "NIGHT", "DUSK", "FULL_MOON", "UPSIDE_DOWN", "MOVE:<move>",
 * "QUEST:<type without QUEST_>:<goal>" (or "QUEST:<template>" when the quest isn't found), in this
 * order, then any other key the game adds, by its name (sorted), so a new kind of condition is
 * never read as none. null for none.
 */
function conditions(b, quests) {
	const c = [];
	if (b.mustBeBuddy) c.push('BUDDY');
	const km = num(b.kmBuddyDistanceRequirement, POS, CANDY);
	if (km !== null) c.push(`KM:${km}`);
	if (b.onlyDaytime) c.push('DAY');
	if (b.onlyNighttime) c.push('NIGHT');
	if (b.onlyDuskPeriod) c.push('DUSK');
	if (b.onlyFullMoon) c.push('FULL_MOON');
	if (b.onlyUpsideDown) c.push('UPSIDE_DOWN');
	const move = gameId(b.evolutionMoveRequirement);
	if (move) c.push(`MOVE:${move}`);
	for (const q of list(b.questDisplay)) {
		const id = isObj(q) ? gameId(q.questRequirementTemplateId) : null;
		if (!id) continue;
		const t = quests.get(id);
		const type = t && strip(t.questType, 'QUEST_');
		const goal = t && isObj(list(t.goals)[0]) ? num(t.goals[0].target, 0, DUST) : null;
		c.push(type ? `QUEST:${type}:${goal ?? ''}` : `QUEST:${id}`);
	}
	for (const k of Object.keys(b).sort()) if (!NOT_CONDITIONS.has(k) && !KNOWN_CONDITIONS.includes(k) && KEY.test(k) && b[k] != null && b[k] !== false) c.push(k);
	return c.length ? c : null;
}

/** The fields of upgrade and battle, each with its check: the compaction's and cleanCompactGm's. */
const PAIR = a => (Array.isArray(a) && a.length === 2 ? nums(a, 0.01, FACTOR) : null);
const UPGRADE = Object.freeze({
	perLevel: x => num(x, 1, 10),
	candy: x => nums(x, 0, CANDY),
	dust: x => nums(x, 0, DUST),
	xl: x => nums(x, 0, CANDY),
	xlFrom: x => num(x, 1, 100),
	shadow: PAIR,
	purified: PAIR,
});
const BATTLE = Object.freeze({
	stab: x => num(x, 0.01, FACTOR),
	shadowAtk: x => num(x, 0.01, FACTOR),
	shadowDef: x => num(x, 0.01, FACTOR),
	megaSame: x => num(x, 0.01, FACTOR),
	megaOther: x => num(x, 0.01, FACTOR),
	megaMove: x => nums(x, 0.01, FACTOR),
	megaMoveFrom: x => num(x, 0, 10),
});
/** The fields of o that pass their check in checks; null when none does. */
const checked = (o, checks) => dense(Object.fromEntries(Object.entries(checks).map(([k, f]) => [k, Object.hasOwn(o, k) ? f(o[k]) : null])));

/** A move's figures, [type, power, energyDelta, durationMs], or null. */
function moveRow(type, power, energy, ms) {
	const r = [idStr(type), num(power, 0, 10000), num(energy, -100, 100), num(ms, 1, 60000)];
	return r.includes(null) ? null : r;
}

/**
 * @param {Array<{templateId: string, data: any}>} all  the parsed game master
 * @param {{minSpecies?: number, source?: object, now?: string}} [opt]
 */
export function compactGameMaster(all, opt = {}) {
	if (!Array.isArray(all)) throw new Error('game master: expected a JSON array of templates');
	const T = all.filter(t => isObj(t) && typeof t.templateId === 'string' && isObj(t.data));
	/** The first template of this id, its field k; {} for none. */
	const data = (id, k) => {
		const t = T.find(x => x.templateId === id);
		return t && isObj(t.data[k]) ? t.data[k] : {};
	};
	// size bounds and evolution quests by id: Maps, so no id from the file becomes a key
	const size = new Map();
	for (const t of T) {
		const e = t.data.pokemonExtendedSettings;
		const k = isObj(e) && (gameId(e.form) ?? gameId(e.uniqueId));
		if (k && isObj(e.sizeSettings) && num(e.sizeSettings.xxlUpperBound, POS, SIZE) !== null) size.set(k, e.sizeSettings);
	}
	// the evolution quests (Sylveon's buddy hearts), for evoCond
	const quests = new Map();
	for (const t of T) {
		const q = t.data.evolutionQuestTemplate;
		if (isObj(q) && gameId(q.questTemplateId)) quests.set(gameId(q.questTemplateId), q);
	}
	const species = {};
	for (const t of T) {
		if (!/^V\d{4}_POKEMON_/.test(t.templateId)) continue;
		const p = t.data.pokemonSettings;
		if (!isObj(p)) continue;
		const pid = gameId(p.pokemonId);
		const st = isObj(p.stats) ? p.stats : {};
		const h = num(p.pokedexHeightM, POS, SIZE), w = num(p.pokedexWeightKg, POS, KG), atk = num(st.baseAttack, 1, STAT);
		if (!pid || h === null || w === null || atk === null) continue;
		const form = formName(pid, p.form);
		if (form === null) continue;
		const types = [p.type, p.type2].map(x => strip(x, 'POKEMON_TYPE_')).filter(Boolean).join('/');
		const sz = size.get(gameId(p.form) ?? pid) || size.get(pid) || {};
		const row = [
			h,
			w,
			num(p.weightStdDev, POS, KG) ?? w / 8,
			num(sz.xxlUpperBound, POS, SIZE) ?? h * 1.75,
			atk,
			num(st.baseDefense, 1, STAT) ?? 0,
			num(st.baseStamina, 1, STAT) ?? 0,
			types,
			num(sz.xlUpperBound, POS, SIZE) ?? h * 1.5,
			num(sz.xsLowerBound, POS, SIZE) ?? h * 0.5,
		];
		const sp = Object.hasOwn(species, pid) ? species[pid] : (species[pid] = { dex: Number(t.templateId.slice(1, 5)), f: {} });
		const fam = strip(p.familyId, 'FAMILY_'), cls = strip(p.pokemonClass, 'POKEMON_CLASS_');
		if (fam && !sp.fam) sp.fam = fam;
		if (cls && !sp.cls) sp.cls = cls;
		sp.f[form] = row;
		const evo = evolutions(p, quests);
		if (evo.out.length) {
			(sp.evo || (sp.evo = {}))[form] = evo.out;
			(sp.evoCandy || (sp.evoCandy = {}))[form] = evo.candy;
			if (evo.gender.some(Boolean)) (sp.evoGender || (sp.evoGender = {}))[form] = evo.gender;
			if (evo.item.some(Boolean)) (sp.evoItem || (sp.evoItem = {}))[form] = evo.item;
			if (evo.cond.some(Boolean)) (sp.evoCond || (sp.evoCond = {}))[form] = evo.cond;
		}
		const mega = megas(p);
		if (mega.length) sp.mega = [...new Set([...(sp.mega || []), ...mega])].sort();
		for (const o of list(p.tempEvoOverrides)) {
			const id = isObj(o) ? strip(o.tempEvoId, 'TEMP_EVOLUTION_') : null;
			if (!id) continue;
			const ms = isObj(o.stats) ? o.stats : {};
			const a = num(ms.baseAttack, 1, STAT);
			if (a !== null) {
				const m = sp.megaStats || (sp.megaStats = {});
				if (!m[id]) m[id] = [a, num(ms.baseDefense, 1, STAT) ?? 0, num(ms.baseStamina, 1, STAT) ?? 0];
			}
			const move = gameId(o.specialMove);
			if (move) {
				const m = sp.megaMove || (sp.megaMove = {});
				if (!m[id]) m[id] = move;
			}
		}
		const third = isObj(p.thirdMove) ? [num(p.thirdMove.candyToUnlock, 0, CANDY), num(p.thirdMove.stardustToUnlock, 0, DUST)] : [null];
		if (!sp.third && !third.includes(null)) sp.third = third;
	}
	// Drop forms identical to the base (costumes etc.)
	for (const sp of Object.values(species)) {
		const base = sp.f[''] || sp.f.NORMAL;
		const same = r => JSON.stringify(r) === JSON.stringify(base);
		for (const k of Object.keys(sp.f)) {
			const keep = k === '' || (k === 'NORMAL' && sp.f[''] === undefined) || !same(sp.f[k]);
			if (!keep) delete sp.f[k];
		}
		// the base's template comes twice (POKEMON_X and POKEMON_X_NORMAL): one copy of its evo
		if (sp.evo && sp.evo.NORMAL && sp.evo[''] && JSON.stringify(sp.evo.NORMAL) === JSON.stringify(sp.evo[''])
			&& JSON.stringify(sp.evoCandy.NORMAL) === JSON.stringify(sp.evoCandy[''])
			&& JSON.stringify(sp.evoGender && sp.evoGender.NORMAL) === JSON.stringify(sp.evoGender && sp.evoGender[''])
			&& JSON.stringify(sp.evoItem && sp.evoItem.NORMAL) === JSON.stringify(sp.evoItem && sp.evoItem[''])
			&& JSON.stringify(sp.evoCond && sp.evoCond.NORMAL) === JSON.stringify(sp.evoCond && sp.evoCond[''])) {
			delete sp.evo.NORMAL;
			delete sp.evoCandy.NORMAL;
			if (sp.evoGender) delete sp.evoGender.NORMAL;
			if (sp.evoItem) delete sp.evoItem.NORMAL;
			if (sp.evoCond) delete sp.evoCond.NORMAL;
		}
	}
	// forms an evolution picks by gender, apart by their moves alone
	const pokemon = T.filter(t => /^V\d{4}_POKEMON_/.test(t.templateId) && isObj(t.data.pokemonSettings)).map(t => t.data.pokemonSettings);
	const movesOf = new Map();
	for (const p of pokemon) {
		const k = gameId(p.form) ?? gameId(p.pokemonId);
		if (k) movesOf.set(k, movesKey(p));
	}
	for (const p of pokemon) {
		const by = new Map();
		for (const b of list(p.evolutionBranch)) {
			const e = isObj(b) && b.genderRequirement ? gameId(b.evolution) : null;
			if (e) by.set(e, [...(by.get(e) || []), b]);
		}
		for (const [id, bs] of by) {
			const keys = [...new Set(bs.map(b => gameId(b.form) ?? id))];
			if (keys.length < 2 || !Object.hasOwn(species, id)) continue;
			for (const k of keys.slice(1)) {
				if (movesOf.get(k) === movesOf.get(keys[0])) continue;
				const f = formName(id, k);
				const apart = new Set([...(species[id].movesApart || []), f === 'NORMAL' ? '' : f]);
				species[id].movesApart = [...apart].sort();
			}
		}
	}
	// the species with Mega Level 4, and the levels it adds
	for (const t of T) {
		if (!/^MEGA_EVOLUTION_LEVEL_4_/.test(t.templateId)) continue;
		const s = t.data.megaEvoLevelSettings;
		const pid = isObj(s) ? gameId(s.pokemonId) : null;
		const add = pid && isObj(s.effects) ? num(s.effects.selfCpBoostAdditionalLevel, 0, 10) : null;
		if (add !== null && Object.hasOwn(species, pid) && species[pid].megaLv4 === undefined) species[pid].megaLv4 = add;
	}
	const count = Object.keys(species).length;
	const min = opt.minSpecies ?? MIN_SPECIES;
	if (count < min) throw new Error(`game master: only ${count} species parsed (expected ≥ ${min}); format changed?`);
	if (!T.some(t => t.templateId === 'PLAYER_LEVEL_SETTINGS')) throw new Error('game master: PLAYER_LEVEL_SETTINGS missing');
	const cpm = nums(data('PLAYER_LEVEL_SETTINGS', 'playerLevel').cpMultiplier, POS, 2, 50);
	if (!cpm) throw new Error('game master: no CP multipliers in PLAYER_LEVEL_SETTINGS');
	// moves for gyms and raids: V0013_MOVE_WRAP, VM_MOVE_<the mega move>; the id from the template
	const moves = {};
	for (const t of T) {
		const m = /^(?:V\d{4}_MOVE_|VM_MOVE_)(.+)$/.exec(t.templateId);
		const id = m && gameId(m[1]);
		const s = id && t.data.moveSettings;
		if (!isObj(s) || moves[id]) continue;
		const r = moveRow(strip(s.pokemonType, 'POKEMON_TYPE_'), s.power ?? 0, s.energyDelta ?? 0, s.durationMs);
		if (r) moves[id] = r;
	}
	const up = data('POKEMON_UPGRADE_SETTINGS', 'pokemonUpgrades');
	const upgrade = checked({
		perLevel: up.upgradesPerLevel, candy: up.candyCost, dust: up.stardustCost, xl: up.xlCandyCost,
		xlFrom: up.xlCandyMinPokemonLevel, shadow: [up.shadowCandyMultiplier, up.shadowStardustMultiplier],
		purified: [up.purifiedCandyMultiplier, up.purifiedStardustMultiplier],
	}, UPGRADE);
	const bs = data('BATTLE_SETTINGS', 'battleSettings'), me = data('MEGA_EVO_SETTINGS', 'megaEvoSettings');
	const battle = checked({
		stab: bs.sameTypeAttackBonusMultiplier, shadowAtk: bs.shadowPokemonAttackBonusMultiplier,
		shadowDef: bs.shadowPokemonDefenseBonusMultiplier, megaSame: me.attackBoostFromMegaSameType,
		megaOther: me.attackBoostFromMegaDifferentType,
		megaMove: Array.isArray(me.tempEvoSpecialAttackBoosts) ? me.tempEvoSpecialAttackBoosts.map(b => (isObj(b) ? b.gymsAndRaidsMultiplier : null)) : null,
		megaMoveFrom: me.minLevelForSpecialMove,
	}, BATTLE);
	const cs = data('CONTEST_SETTINGS', 'contestSettings');
	const c0 = list(cs.contestScoreCoefficient)[0];
	const c = isObj(c0) && isObj(c0.pokemonSize) ? c0.pokemonSize : {};
	// which size showcases the game knows: MAX (biggest), MIN (smallest)
	const rankings = [...new Set(list(cs.contestLimits).map(l => isObj(l) && l.contestMetric).filter(m => isObj(m) && m.pokemonMetric === 'POKEMON_SIZE')
		.map(m => gameId(m.rankingStandard)).filter(Boolean))].sort();
	const out = {
		v: GM_VERSION,
		generated: opt.now || new Date().toISOString(),
		source: opt.source || { url: GM_URL, etag: '' },
		coef: {
			h: num(c.heightCoefficient, 0, 1e4) ?? 800,
			w: num(c.weightCoefficient, 0, 1e4) ?? 150,
			iv: num(c.ivCoefficient, 0, 1e4) ?? 50,
			xxlAdj: num(c.xxlAdjustmentFactor, 0, FACTOR) ?? 1,
			xxlBonus: XXL_BONUS,
			rankings,
		},
		cpm: cpm.map(round8),
		species,
		moves,
	};
	if (upgrade) out.upgrade = upgrade;
	if (battle) out.battle = battle;
	return out;
}

/** Pokédex number → species ids (usually one). */
export function dexIndex(gm) {
	const idx = new Map();
	for (const [id, sp] of Object.entries(gm.species)) {
		if (!idx.has(sp.dex)) idx.set(sp.dex, []);
		idx.get(sp.dex).push(id);
	}
	return idx;
}

/** All forms of a species as [{form, row}], base first. */
export function formsOf(gm, id) {
	// own entries only: "constructor" is no species, though every object has one
	const sp = Object.hasOwn(gm.species, id) ? gm.species[id] : null;
	if (!sp) return [];
	return Object.entries(sp.f)
		.sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
		.map(([form, row]) => ({ form, row }));
}

/** A species' evolution family; the species itself when the game data doesn't say. */
export const familyOf = (gm, id) => (Object.hasOwn(gm.species, id) && gm.species[id].fam) || `#${id}`;

const TARGET = /^[A-Z0-9_]{1,64}(\/[A-Z0-9_]{1,64})?$/;
const TYPES = /^([A-Z0-9_]{1,64}(\/[A-Z0-9_]{1,64})?)?$/;
const isForm = k => k === '' || ID.test(k);
// a row's fields: [lo, hi] for the numbers; TYPES for the types
const ROW_CHECK = [[POS, SIZE], [POS, KG], [POS, KG], [POS, SIZE], [1, STAT], [0, STAT], [0, STAT], null, [POS, SIZE], [POS, SIZE]];
/** A copy of a row whose every field passes, or null. 8 to 10 fields: older copies have fewer. */
function cleanRow(r) {
	if (!Array.isArray(r) || r.length < 8 || r.length > ROW_CHECK.length) return null;
	const ok = r.every((x, i) => (ROW_CHECK[i] ? num(x, ...ROW_CHECK[i]) !== null : typeof x === 'string' && TYPES.test(x)));
	return ok ? r.slice() : null;
}
const BAD = Symbol('bad');
/** {form: [element]}: a copy when every form and element passes, undefined when absent, BAD otherwise. */
function formLists(m, el) {
	if (m === undefined) return undefined;
	if (!isObj(m)) return BAD;
	const out = {};
	for (const [k, v] of Object.entries(m)) {
		if (!isForm(k) || !Array.isArray(v) || v.length > 50 || !v.every(el)) return BAD;
		out[k] = v.map(x => (Array.isArray(x) ? x.slice() : x));
	}
	return out;
}
const EVO = Object.freeze({
	evo: x => typeof x === 'string' && TARGET.test(x),
	evoCandy: x => x === null || num(x, 1, CANDY) !== null,
	evoGender: x => x === null || idStr(x) !== null,
	evoItem: x => x === null || idStr(x) !== null,
	evoCond: x => x === null || (Array.isArray(x) && x.length <= 20 && x.every(c => typeof c === 'string' && COND.test(c))),
});
/** {id: value}: the entries whose id and value pass, a copy; null for none. */
function idMap(m, value) {
	const out = {};
	for (const [k, v] of entries(m)) {
		const x = idStr(k) && value(v);
		if (x !== null && x !== undefined && x !== false) out[k] = x;
	}
	return Object.keys(out).length ? out : null;
}

/** A species of a compact file, every field checked; null when it has no good form. */
function cleanSpecies(sp) {
	if (!isObj(sp) || !Number.isInteger(sp.dex) || sp.dex < 1 || sp.dex > 9999) return null;
	const f = {};
	for (const [k, r] of entries(sp.f)) {
		const row = isForm(k) && cleanRow(r);
		if (row) f[k] = row;
	}
	if (!Object.keys(f).length) return null;
	const out = { dex: sp.dex };
	if (idStr(sp.fam)) out.fam = sp.fam;
	if (idStr(sp.cls)) out.cls = sp.cls;
	out.f = f;
	// the evolution fields go together (one list per evolution in each): all of them or none
	const evo = Object.fromEntries(Object.keys(EVO).map(k => [k, formLists(sp[k], EVO[k])]));
	if (!Object.values(evo).includes(BAD)) for (const [k, v] of Object.entries(evo)) if (v !== undefined) out[k] = v;
	const mega = Array.isArray(sp.mega) && sp.mega.length <= 20 && sp.mega.every(idStr) ? sp.mega.slice() : null;
	if (mega) out.mega = mega;
	const megaStats = idMap(sp.megaStats, r => Array.isArray(r) && r.length === 3 && num(r[0], 1, STAT) !== null && nums(r, 0, STAT));
	if (megaStats) out.megaStats = megaStats;
	if (Array.isArray(sp.movesApart) && sp.movesApart.length <= 20 && sp.movesApart.every(k => typeof k === 'string' && isForm(k))) out.movesApart = sp.movesApart.slice();
	if (Array.isArray(sp.third) && sp.third.length === 2 && num(sp.third[0], 0, CANDY) !== null && num(sp.third[1], 0, DUST) !== null) out.third = sp.third.slice();
	const megaMove = idMap(sp.megaMove, idStr);
	if (megaMove) out.megaMove = megaMove;
	if (num(sp.megaLv4, 0, 10) !== null) out.megaLv4 = sp.megaLv4;
	return out;
}

/**
 * A compact file (a server's gm.json, an imported one, a stored copy) as a fresh copy of only
 * the fields this file describes, each checked as the compaction checks it: an id that is no
 * id, a number that is no number or out of bounds, and anything unknown are dropped, a species
 * without a good form with them. Text tables are checked by cleanText. Throws for a file that is
 * no compact game data.
 */
export function cleanCompactGm(x) {
	const cpm = isCompactGm(x) && nums(x.cpm, POS, 2, 50);
	if (!cpm) throw new Error('not a gm.json');
	const species = {};
	for (const [id, sp] of Object.entries(x.species)) {
		const c = idStr(id) && cleanSpecies(sp);
		if (c) species[id] = c;
	}
	if (!Object.keys(species).length) throw new Error('not a gm.json: no species');
	const coef = {};
	for (const k of ['h', 'w', 'iv', 'xxlBonus']) if (num(x.coef[k], 0, 1e4) !== null) coef[k] = x.coef[k];
	if (num(x.coef.xxlAdj, 0, FACTOR) !== null) coef.xxlAdj = x.coef.xxlAdj;
	if (Array.isArray(x.coef.rankings)) coef.rankings = x.coef.rankings.filter(idStr);
	const str = (s, n) => (typeof s === 'string' && s.length <= n ? s : '');
	const out = {
		v: x.v,
		generated: str(x.generated, 64),
		source: { url: str(x.source && x.source.url, 500), etag: str(x.source && x.source.etag, 200) },
		coef,
		cpm,
		species,
	};
	const moves = idMap(x.moves, r => (Array.isArray(r) && r.length === 4 ? moveRow(...r) : null));
	if (x.moves !== undefined) out.moves = moves || {};
	const upgrade = isObj(x.upgrade) && checked(x.upgrade, UPGRADE);
	if (upgrade) out.upgrade = upgrade;
	const battle = isObj(x.battle) && checked(x.battle, BATTLE);
	if (battle) out.battle = battle;
	if (isObj(x.text)) {
		out.text = {};
		for (const [lang, t] of Object.entries(x.text)) if (/^[a-z]{2,3}$/.test(lang) && isObj(t)) out.text[lang] = cleanText(t);
	}
	return out;
}

/**
 * The bounds compareGm holds a new copy to, [share of the old figure, points]: a change past both
 * is a problem, not a change. Wide enough for the game's own rebalancing (a raid move from 70 to
 * 130 power), so only a gross error holds a copy back.
 */
export const GM_BOUNDS = Object.freeze({ stat: [0.5, 10], power: [1, 40], energy: [1, 40], durationMs: [1, 1000] });
const far = (a, b, [rel, abs]) => Math.abs(b - a) > Math.max(abs, rel * Math.abs(a));
const few = ids => (ids.length > 5 ? `${ids.slice(0, 5).join(', ')} and ${ids.length - 5} more` : ids.join(', '));

/**
 * What a new copy of the game data changes against the last good one. problems hold it back: a
 * species or move gone, a base stat or a move's figure moved by more than GM_BOUNDS allows (so
 * many points and so much of the old figure). changes are the rest, for an update note. Moves
 * only when both copies have them. Meant for two copies of one source: against another source's
 * copy the problems are differences between the sources, and the caller lists them as changes.
 * @returns {{problems: string[], changes: string[]}}
 */
export function compareGm(old, next) {
	const problems = [], changes = [];
	const gone = Object.keys(old.species).filter(id => !Object.hasOwn(next.species, id));
	if (gone.length) problems.push(`${gone.length} species gone: ${few(gone)}`);
	const added = Object.keys(next.species).filter(id => !Object.hasOwn(old.species, id));
	if (added.length) changes.push(`${added.length} new species: ${few(added)}`);
	const STATS = [[ROW.ATK, 'attack'], [ROW.DEF, 'defence'], [ROW.STA, 'stamina']];
	for (const [id, sp] of Object.entries(next.species)) {
		const was = Object.hasOwn(old.species, id) ? old.species[id].f : {};
		for (const [form, row] of Object.entries(sp.f)) {
			if (!Object.hasOwn(was, form)) continue;
			for (const [i, name] of STATS) {
				if (row[i] === was[form][i]) continue;
				const line = `${id}${form ? `/${form}` : ''} ${name} ${was[form][i]} → ${row[i]}`;
				(far(was[form][i], row[i], GM_BOUNDS.stat) ? problems : changes).push(line);
			}
		}
	}
	if (old.moves && next.moves) {
		const goneM = Object.keys(old.moves).filter(id => !Object.hasOwn(next.moves, id));
		if (goneM.length) problems.push(`${goneM.length} moves gone: ${few(goneM)}`);
		const addedM = Object.keys(next.moves).filter(id => !Object.hasOwn(old.moves, id));
		if (addedM.length) changes.push(`${addedM.length} new moves: ${few(addedM)}`);
		const FIGS = [[1, 'power', GM_BOUNDS.power], [2, 'energy', GM_BOUNDS.energy], [3, 'duration', GM_BOUNDS.durationMs]];
		for (const [id, m] of Object.entries(next.moves)) {
			if (!Object.hasOwn(old.moves, id)) continue;
			const w = old.moves[id];
			if (m[0] !== w[0]) problems.push(`${id} type ${w[0]} → ${m[0]}`);
			for (const [i, name, bound] of FIGS) {
				if (m[i] === w[i]) continue;
				(far(w[i], m[i], bound) ? problems : changes).push(`${id} ${name} ${w[i]} → ${m[i]}`);
			}
		}
	} else if (old.moves) problems.push('no moves');
	return { problems, changes };
}

/** Basic shape check for a compact file read from storage or a server (any version so far). */
export function isCompactGm(x) {
	return !!(x && Number.isInteger(x.v) && x.v >= 1 && x.v <= GM_VERSION && x.coef && Array.isArray(x.cpm) && x.cpm.length >= 50 && x.species && typeof x.species === 'object');
}
