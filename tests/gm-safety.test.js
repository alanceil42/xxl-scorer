// Game data from a source the page doesn't control: ids that would reach Object.prototype,
// numbers that are strings or out of bounds, unknown fields; the new move, power-up and battle
// fields; and the check that holds back a copy that lost species or moved a figure too far.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compactGameMaster, cleanCompactGm, compareGm, gameId, gmSource, GM_SOURCES, GM_URL, DEFAULT_GM_SOURCE } from '../src/core/gm.js';
import { cleanText } from '../src/core/text.js';
import { syntheticGameMaster, CPM } from './synthetic.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const mon = (tid, p) => ({ templateId: tid, data: { pokemonSettings: { pokedexHeightM: 1, pokedexWeightKg: 10, type: 'POKEMON_TYPE_FIRE', stats: { baseAttack: 100, baseDefense: 100, baseStamina: 100 }, ...p } } });

/** A game master with the new fields, and hostile entries next to good ones. */
function hostileGameMaster() {
	return [
		...syntheticGameMaster(),
		mon('V9030_POKEMON_GOODMON', { pokemonId: 'GOODMON', familyId: 'FAMILY___proto__', thirdMove: { candyToUnlock: 75, stardustToUnlock: 75000 },
			tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA', stats: { baseAttack: 300, baseDefense: 200, baseStamina: 150 }, specialMove: 'TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON' },
				{ tempEvoId: '__proto__', specialMove: 'X' }, { tempEvoId: 'TEMP_EVOLUTION_MEGA_X', specialMove: 'constructor' }, 7],
			evolutionBranch: [{ evolution: '__proto__', candyCost: 25 }, { evolution: 'TESTMON', form: 'toString', candyCost: 25 }, { evolution: 'FAKEON', candyCost: '50', genderRequirement: '__proto__' }, 'x'] }),
		mon('V9031_POKEMON___proto__', { pokemonId: '__proto__', familyId: 'FAMILY_EVIL' }),
		mon('V9032_POKEMON_CONSTRUCTOR', { pokemonId: 'constructor' }),
		mon('V9033_POKEMON_EVILFORM', { pokemonId: 'EVILFORM', form: '__proto__' }),
		mon('V9034_POKEMON_STRINGMON', { pokemonId: 'STRINGMON', pokedexHeightM: '1', stats: { baseAttack: 100 } }),
		mon('V9035_POKEMON_HUGEMON', { pokemonId: 'HUGEMON', stats: { baseAttack: 1e9 } }),
		mon('V9038_POKEMON_NOSTATS', { pokemonId: 'NOSTATS', stats: 5 }),
		mon('V9036_POKEMON_ODDMON', { pokemonId: 'ODDMON', stats: { baseAttack: 100, baseDefense: '9' }, type2: 42, thirdMove: { candyToUnlock: -1 } }),
		{ templateId: 'EXTENDED_V9030_POKEMON_GOODMON', data: { pokemonExtendedSettings: { uniqueId: '__proto__', sizeSettings: { xxlUpperBound: 9 } } } },
		{ templateId: 'V0001_MOVE_EMBER_FAST', data: { moveSettings: { movementId: 'EMBER_FAST', pokemonType: 'POKEMON_TYPE_FIRE', power: 10, energyDelta: 10, durationMs: 1000 } } },
		{ templateId: 'V0002_MOVE_SPLASH_FAST', data: { moveSettings: { movementId: 617, pokemonType: 'POKEMON_TYPE_WATER', durationMs: 1730 } } },
		{ templateId: 'V0003_MOVE___proto__', data: { moveSettings: { pokemonType: 'POKEMON_TYPE_FIRE', power: 1, durationMs: 1 } } },
		{ templateId: 'V0004_MOVE_BADMOVE', data: { moveSettings: { pokemonType: 'POKEMON_TYPE_FIRE', power: '90', durationMs: 1 } } },
		{ templateId: 'VM_MOVE_TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON', data: { moveSettings: { pokemonType: 'POKEMON_TYPE_GHOST', power: 145, energyDelta: -100, durationMs: 2500 } } },
		{ templateId: 'MEGA_EVOLUTION_LEVEL_4_V9030_POKEMON_GOODMON', data: { megaEvoLevelSettings: { level: 4, pokemonId: 'GOODMON', effects: { selfCpBoostAdditionalLevel: 2 } } } },
		{ templateId: 'MEGA_EVOLUTION_LEVEL_4_V9031_POKEMON_EVIL', data: { megaEvoLevelSettings: { pokemonId: '__proto__', effects: { selfCpBoostAdditionalLevel: 2 } } } },
		{ templateId: 'POKEMON_UPGRADE_SETTINGS', data: { pokemonUpgrades: { upgradesPerLevel: 2, candyCost: [1, 1, 2], stardustCost: [200, 'x'], xlCandyCost: [10, 12],
			xlCandyMinPokemonLevel: 40, shadowCandyMultiplier: 1.2, shadowStardustMultiplier: 1.2, purifiedCandyMultiplier: 0.9 } } },
		{ templateId: 'BATTLE_SETTINGS', data: { battleSettings: { sameTypeAttackBonusMultiplier: 1.2, shadowPokemonAttackBonusMultiplier: 1.2, shadowPokemonDefenseBonusMultiplier: 0.8333333 } } },
		{ templateId: 'MEGA_EVO_SETTINGS', data: { megaEvoSettings: { attackBoostFromMegaSameType: 1.3, attackBoostFromMegaDifferentType: 1.1, minLevelForSpecialMove: 1,
			tempEvoSpecialAttackBoosts: [1, 1, 1.1, 1.2, 1.3].map(m => ({ gymsAndRaidsMultiplier: m })) } } },
		null, 5, { templateId: 7 }, { templateId: 'V9037_POKEMON_NODATA' },
	];
}

test('game master sources: alexelgt by default, PokeMiners by its name, anything else the default', () => {
	assert.equal(DEFAULT_GM_SOURCE, 'alexelgt');
	assert.equal(gmSource().url, GM_URL);
	assert.equal(gmSource('pokeminers'), GM_SOURCES.pokeminers);
	for (const x of ['nope', 'constructor', '__proto__', 5]) assert.equal(gmSource(x), GM_SOURCES.alexelgt, String(x));
	assert.match(GM_SOURCES.alexelgt.url, /^https:\/\/raw\.githubusercontent\.com\/alexelgt\/game_masters\//);
});

test('ids: A-Z, 0-9 and _ only, at most 64; whole numbers as digits', () => {
	for (const x of ['MEGA', 'MR_MIME', '617', 617]) assert.equal(gameId(x), String(x));
	for (const x of ['__proto__', 'constructor', 'toString', '', 'A'.repeat(65), 'A B', -1, 1.5, 1e70, null, {}, ['A']]) assert.equal(gameId(x), null, String(x));
});

test('hostile ids never become keys: nothing reaches Object.prototype, bad entries are dropped', () => {
	const gm = compactGameMaster(hostileGameMaster(), { minSpecies: 1 });
	assert.equal({}.fam, undefined, 'Object.prototype untouched');
	assert.equal(Object.prototype.f, undefined);
	assert.deepEqual(Object.keys(gm.species).sort(), ['FAKEON', 'GOODMON', 'MR_FAKE', 'ODDMON', 'TESTMON']);
	const g = gm.species.GOODMON;
	assert.equal(g.fam, undefined, '"FAMILY___proto__" is no family id');
	assert.deepEqual(g.evo, { '': ['FAKEON'] }, '__proto__ and a lowercase form left out');
	assert.deepEqual(g.evoCandy, { '': [null] }, 'a candy cost as a string counts as none');
	assert.equal(g.evoGender, undefined);
	assert.deepEqual(g.mega, ['MEGA', 'MEGA_X']);
	assert.deepEqual(g.megaStats, { MEGA: [300, 200, 150] });
	assert.deepEqual(g.megaMove, { MEGA: 'TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON' }, 'constructor is no move');
	assert.deepEqual(g.third, [75, 75000]);
	assert.equal(g.megaLv4, 2);
	assert.equal(g.f[''][3], 1.75, 'a size bound under "__proto__" is used for nobody');
	assert.deepEqual(gm.species.ODDMON.f[''].slice(4, 8), [100, 0, 0, 'FIRE'], 'a defence as a string: missing; type2 a number: none');
	assert.equal(gm.species.ODDMON.third, undefined);
	assert.deepEqual(gm.moves, { EMBER_FAST: ['FIRE', 10, 10, 1000], SPLASH_FAST: ['WATER', 0, 0, 1730], TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON: ['GHOST', 145, -100, 2500] },
		'the id from the template; no power or energy is 0; a power as a string: the move is left out');
	assert.deepEqual(gm.upgrade, { perLevel: 2, candy: [1, 1, 2], xl: [10, 12], xlFrom: 40, shadow: [1.2, 1.2] }, 'a list with a string and a half pair are left out');
	assert.deepEqual(gm.battle, { stab: 1.2, shadowAtk: 1.2, shadowDef: 0.8333333, megaSame: 1.3, megaOther: 1.1, megaMove: [1, 1, 1.1, 1.2, 1.3], megaMoveFrom: 1 });
	assert.deepEqual(cleanCompactGm(gm), gm, 'a compaction passes its own check unchanged');
});

test('without the new templates: no upgrade or battle, an empty moves list', () => {
	const gm = compactGameMaster(syntheticGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.moves, {});
	assert.ok(!('upgrade' in gm) && !('battle' in gm));
	assert.throws(() => compactGameMaster(syntheticGameMaster().map(t => (t.templateId === 'PLAYER_LEVEL_SETTINGS' ? { ...t, data: { playerLevel: { cpMultiplier: ['x'] } } } : t)), { minSpecies: 1 }), /no CP multipliers/);
});

test('a compact file is copied field by field: hostile keys, bad numbers and unknown fields dropped', () => {
	const gm = compactGameMaster(hostileGameMaster(), { minSpecies: 1 });
	const evil = JSON.parse(JSON.stringify(gm));
	evil.species = JSON.parse(`{"__proto__": {"dex": 1, "f": {"": [1, 1, 1, 1, 1, 1, 1, "X", 1, 1]}}, ${JSON.stringify(evil.species).slice(1)}`);
	Object.assign(evil.species, {
		constructor: { dex: 1, f: { '': gm.species.TESTMON.f[''] } },
		BADDEX: { dex: 'x', f: { '': gm.species.TESTMON.f[''] } },
		BADROWS: { dex: 5, f: { '': [1, 1, 1, 1, 1, 1, 1, '<img>', 1, 1], A: [1, 2], B: 'x', __proto__: [1] } },
	});
	evil.species.GOODMON.evoCandy[''] = ['x'];
	evil.species.GOODMON.extra = '<script>';
	evil.species.FAKEON.f.toString = gm.species.FAKEON.f[''];
	evil.species.FAKEON.megaStats = { MEGA: [1, 2], OK: [10, 20, 30] };
	evil.species.FAKEON.mega = ['MEGA', 'bad'];
	evil.species.FAKEON.third = [1];
	evil.species.FAKEON.megaLv4 = 99;
	evil.moves.__proto__ = ['FIRE', 1, 1, 1];
	evil.moves.BAD = ['FIRE', '1', 1, 1];
	evil.upgrade.candy = 'x';
	evil.battle = { stab: 1e9, shadowAtk: 1.2 };
	evil.text = { en: { names: { 1: 'One', x: 'Bad', 2: 5 }, temp: { 6: ['Mega X'], 7: 'x' }, caught: { appraise_v2_caught: 'This {0}', other: 'x' }, hp: 5 }, 'en<': {}, de: 'x' };
	evil.coef.xxlAdj = 'x';
	evil.coef.rankings = ['MAX', '__proto__'];
	const c = cleanCompactGm(evil);
	assert.deepEqual(Object.keys(c.species).sort(), ['FAKEON', 'GOODMON', 'MR_FAKE', 'ODDMON', 'TESTMON']);
	assert.equal(c.species.GOODMON.evo, undefined, 'the evolution fields go together');
	assert.equal(c.species.GOODMON.extra, undefined);
	assert.deepEqual(Object.keys(c.species.FAKEON.f), ['']);
	assert.deepEqual(c.species.FAKEON.megaStats, { OK: [10, 20, 30] });
	for (const k of ['mega', 'third', 'megaLv4']) assert.equal(c.species.FAKEON[k], undefined, k);
	assert.deepEqual(Object.keys(c.moves).sort(), Object.keys(gm.moves).sort());
	assert.equal(c.upgrade.candy, undefined);
	assert.deepEqual(c.battle, { shadowAtk: 1.2 });
	assert.deepEqual(c.text, { en: { names: { 1: 'One' }, temp: { 6: ['Mega X'] }, caught: { appraise_v2_caught: 'This {0}' }, hp: 'HP', kg: 'kg', m: 'm' } });
	assert.ok(!('xxlAdj' in c.coef));
	assert.deepEqual(c.coef.rankings, ['MAX']);
	assert.equal(Object.getPrototypeOf(c.species), Object.prototype);
	for (const bad of [null, { ...gm, cpm: CPM.map(() => 'x') }, { ...gm, species: { __x: {} } }]) assert.throws(() => cleanCompactGm(bad), /not a gm\.json/);
	const old = { ...gm, generated: 5, source: null };
	delete old.moves;
	delete old.upgrade;
	const o = cleanCompactGm(old);
	assert.ok(!('moves' in o) && !('upgrade' in o), 'a copy from before them');
	assert.deepEqual([o.generated, o.source], ['', { url: '', etag: '' }]);
	assert.deepEqual(cleanText(null), { names: {}, temp: {}, caught: {}, hp: 'HP', kg: 'kg', m: 'm' });
});

test('compareGm: species or moves gone and figures moved too far are problems, the rest changes', () => {
	const old = compactGameMaster(hostileGameMaster(), { minSpecies: 1 });
	assert.deepEqual(compareGm(old, old), { problems: [], changes: [] });
	const next = structuredClone(old);
	delete next.species.MR_FAKE;
	next.species.NEWMON = next.species.FAKEON;
	next.species.TESTMON.f[''][4] = 155;	// 150 → 155: a change
	next.species.TESTMON.f.GIANT[5] = 300;	// 150 → 300: a problem (more than 50 %)
	delete next.moves.EMBER_FAST;
	next.moves.NEW_FAST = ['FIRE', 1, 1, 1];
	next.moves.SPLASH_FAST = ['FIRE', 5, 0, 1730];
	next.moves.TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON = ['GHOST', 300, -100, 2400];
	const r = compareGm(old, next);
	assert.deepEqual(r.problems, ['1 species gone: MR_FAKE', 'TESTMON/GIANT defence 150 → 300', '1 moves gone: EMBER_FAST',
		'SPLASH_FAST type WATER → FIRE', 'TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON power 145 → 300']);
	assert.deepEqual(r.changes, ['1 new species: NEWMON', 'TESTMON attack 150 → 155', '1 new moves: NEW_FAST', 'SPLASH_FAST power 0 → 5',
		'TEMP_EVOLUTION_MEGA_V9030_POKEMON_GOODMON duration 2500 → 2400']);
	const noMoves = { ...old };
	delete noMoves.moves;
	assert.deepEqual(compareGm(old, noMoves).problems, ['no moves']);
	assert.deepEqual(compareGm(noMoves, old), { problems: [], changes: [] }, 'an old copy without moves: moves not compared');
	const seven = { ...old, species: { ...old.species, A1: old.species.FAKEON, A2: old.species.FAKEON } };
	assert.equal(compareGm(seven, { ...old, species: {} }).problems[0], '7 species gone: TESTMON, FAKEON, MR_FAKE, GOODMON, ODDMON and 2 more');
});

function haveJq() {
	try { execFileSync('jq', ['--version']); return true; } catch { return false; }
}

test('tools/build-gm.sh: the hostile set as the JS compaction; sources by name; refuses what compareGm holds back', { skip: !haveJq() && 'jq not installed' }, () => {
	const dir = mkdtempSync(join(tmpdir(), 'xxl-gm-safety-'));
	const build = (...args) => spawnSync('bash', [join(root, 'tools/build-gm.sh'), ...args], { env: { ...process.env, MIN_SPECIES: '1' }, encoding: 'utf8' });
	try {
		const js = compactGameMaster(hostileGameMaster(), { minSpecies: 1 });
		writeFileSync(join(dir, 'hostile.json'), JSON.stringify(hostileGameMaster()));
		const out = join(dir, 'gm.json');
		let r = build('-s', 'pokeminers', '-o', out, '-g', join(dir, 'hostile.json'));
		assert.equal(r.status, 0, r.stderr);
		const sh = JSON.parse(readFileSync(out, 'utf8'));
		for (const k of ['v', 'coef', 'cpm', 'species', 'moves', 'upgrade', 'battle']) assert.deepEqual(sh[k], js[k], k);
		assert.equal(sh.source.url, GM_SOURCES.pokeminers.url);
		assert.equal({}.fam, undefined);
		assert.equal(build('-s', 'nope', '-o', out, '-g', join(dir, 'hostile.json')).status, 1, 'an unknown source');

		// a next game master that loses a species and a move, and moves figures too far
		const next = hostileGameMaster().filter(t => !(t && (t.templateId === 'V9003_POKEMON_MR_FAKE' || t.templateId === 'V0001_MOVE_EMBER_FAST')));
		const giant = next.find(t => t && t.templateId === 'V9001_POKEMON_TESTMON_GIANT');
		giant.data = structuredClone(giant.data);
		giant.data.pokemonSettings.stats.baseDefense = 300;
		next.push({ templateId: 'V0002_MOVE_SPLASH_FAST', data: { moveSettings: { pokemonType: 'POKEMON_TYPE_FIRE', durationMs: 1730 } } });
		next.splice(next.findIndex(t => t && t.templateId === 'V0002_MOVE_SPLASH_FAST'), 1);
		writeFileSync(join(dir, 'next.json'), JSON.stringify(next));
		const problems = compareGm(js, compactGameMaster(next, { minSpecies: 1 })).problems;
		assert.equal(problems.length, 4, problems.join('\n'));
		const before = readFileSync(out, 'utf8');
		r = build('-s', 'pokeminers', '-o', out, '-g', join(dir, 'next.json'));
		assert.equal(r.status, 3, r.stderr);
		for (const p of problems) assert.ok(r.stderr.includes(`  ${p}\n`), `${p}\n${r.stderr}`);
		assert.equal(readFileSync(out, 'utf8'), before, 'the last good file is kept');
		r = build('-s', 'pokeminers', '-f', '-o', out, '-g', join(dir, 'next.json'));
		assert.equal(r.status, 0, r.stderr);
		assert.match(r.stderr, /Written anyway/);
		// against another source's copy: the differences are listed, nothing held back
		writeFileSync(out, before);
		r = build('-o', out, '-g', join(dir, 'next.json'));
		assert.equal(r.status, 0, r.stderr);
		assert.match(r.stderr, /The source changed/);
		for (const p of problems) assert.ok(r.stderr.includes(`  ${p}\n`), p);
		assert.equal(JSON.parse(readFileSync(out, 'utf8')).species.MR_FAKE, undefined);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
