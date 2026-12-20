import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compactGameMaster, formsOf, dexIndex, isCompactGm, familyOf, GM_VERSION, GM_URL } from '../src/core/gm.js';
import { compactText } from '../src/core/text.js';
import { syntheticGameMaster, syntheticText, CPM } from './synthetic.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('compacts species, forms, size bounds and coefficients', () => {
	const gm = compactGameMaster(syntheticGameMaster(), { minSpecies: 1 });
	assert.equal(Object.keys(gm.species).length, 3);
	assert.deepEqual(Object.keys(gm.species.TESTMON.f).sort(), ['', 'GIANT'], 'costume equal to base is dropped');
	assert.deepEqual(gm.species.TESTMON.f[''], [1.0, 20.0, 2.5, 1.75, 150, 120, 140, 'NORMAL', 1.5, 0.5]);
	assert.deepEqual(gm.species.TESTMON.f.GIANT, [2.0, 50.0, 6.25, 3.1, 200, 150, 160, 'NORMAL/FLYING', 3.0, 0.9]);
	// no weightStdDev → w/8; no EXTENDED template → 1.75 / 1.5 / 0.5 × height
	assert.deepEqual(gm.species.FAKEON.f[''], [0.5, 8.0, 1.0, 0.875, 100, 100, 100, 'WATER', 0.75, 0.25]);
	assert.equal(gm.species.MR_FAKE.dex, 9003);
	// size showcases the game knows (contest limits of the POKEMON_SIZE metric), once each
	assert.deepEqual(gm.coef, { h: 800, w: 150, iv: 50, xxlAdj: 1, xxlBonus: 178, rankings: ['MAX'] });
	assert.deepEqual(gm.cpm, CPM);
	assert.ok(isCompactGm(gm));
});

test('refuses too few species (format guard)', () => {
	assert.throws(() => compactGameMaster(syntheticGameMaster()), /only 3 species/);
});

test('forms and dex lookup', () => {
	const gm = compactGameMaster(syntheticGameMaster(), { minSpecies: 1 });
	assert.deepEqual(formsOf(gm, 'TESTMON').map(f => f.form), ['', 'GIANT']);
	assert.deepEqual(dexIndex(gm).get(9002), ['FAKEON']);
	assert.deepEqual(formsOf(gm, 'NOSUCHMON'), [], 'a species the game data does not have');
	for (const id of ['constructor', '__proto__', 'toString']) assert.deepEqual(formsOf(gm, id), [], `${id}: no species, though every object has one`);
});

/**
 * The game master's odd corners: a species listed only by its forms (NORMAL instead of a base
 * entry), templates without the numbers needed, stats left out, no contest settings, and zeros
 * where a number is needed (0 means as little as missing: no size or weight is 0).
 */
function edgeGameMaster() {
	const mon = (tid, p) => ({ templateId: tid, data: { pokemonSettings: { pokedexHeightM: 1.2, pokedexWeightKg: 30, type: 'POKEMON_TYPE_ROCK', stats: { baseAttack: 120, baseDefense: 110, baseStamina: 130 }, ...p } } });
	const ext = (id, sizeSettings) => ({ templateId: `EXTENDED_V0000_POKEMON_${id}`, data: { pokemonExtendedSettings: { uniqueId: id, sizeSettings } } });
	return [
		mon('V9004_POKEMON_EDGEMON_NORMAL', { pokemonId: 'EDGEMON', form: 'EDGEMON_NORMAL', familyId: 'FAMILY_EDGEMON',
			evolutionBranch: [{ evolution: 'STATLESS', form: 'STATLESS_NORMAL', candyCost: 25 }, { temporaryEvolution: 'TEMP_EVOLUTION_MEGA' }] }),
		mon('V9004_POKEMON_EDGEMON_COSTUME', { pokemonId: 'EDGEMON', form: 'EDGEMON_COSTUME', familyId: 'FAMILY_EDGEMON' }),
		mon('V9004_POKEMON_EDGEMON_ZETA', { pokemonId: 'EDGEMON', form: 'EDGEMON_ZETA', pokedexHeightM: 1.4, familyId: 'FAMILY_EDGEMON',
			evolutionBranch: [{ evolution: 'STATLESS', form: 'STATLESS_ZETA', candyCost: 50 }, { evolution: 'STATLESS', form: 'STATLESS_ZETA', candyCost: 99 },
				{ evolution: 'ZEROMON', evolutionItemRequirement: 'ITEM_X', evolutionItemRequirementCost: 999 }],
			tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA_Y', stats: { baseAttack: 250, baseDefense: 180 } }, { tempEvoId: 'TEMP_EVOLUTION_MEGA', stats: { baseAttack: 0, baseDefense: 1, baseStamina: 1 } }, { stats: { baseAttack: 7 } }] }),
		mon('V9004_POKEMON_EDGEMON_ALPHA', { pokemonId: 'EDGEMON', form: 'EDGEMON_ALPHA', pokedexHeightM: 1.3, familyId: 'FAMILY_EDGEMON', pokemonClass: 'POKEMON_CLASS_LEGENDARY',
			tempEvoOverrides: [{ tempEvoId: 'TEMP_EVOLUTION_MEGA_Y', stats: { baseAttack: 999, baseDefense: 999, baseStamina: 999 } }, { tempEvoId: 'TEMP_EVOLUTION_MEGA', stats: { baseAttack: 260, baseDefense: 170, baseStamina: 190 } }] }),
		mon('V9005_POKEMON_STATLESS', { pokemonId: 'STATLESS', stats: { baseAttack: 90 }, familyId: 'FAMILY_EDGEMON' }),
		mon('V9006_POKEMON_NOHEIGHT', { pokemonId: 'NOHEIGHT', pokedexHeightM: undefined }),
		mon('V9007_POKEMON_NOSTATS', { pokemonId: 'NOSTATS', stats: undefined }),
		{ templateId: 'V9008_POKEMON_NOSETTINGS', data: {} },
		mon('X9009_POKEMON_NOTAMON', { pokemonId: 'NOTAMON' }),
		mon('V9010_POKEMON_ZEROMON', { pokemonId: 'ZEROMON', weightStdDev: 0, pokemonClass: 'POKEMON_CLASS_ULTRA_BEAST' }),
		ext('ZEROMON', { xxlUpperBound: 2.2, xlUpperBound: 0, xsLowerBound: 0 }),
		mon('V9011_POKEMON_ZEROBOUND', { pokemonId: 'ZEROBOUND' }),
		ext('ZEROBOUND', { xxlUpperBound: 0, xlUpperBound: 1.9 }),
		mon('V9012_POKEMON_ZEROHEIGHT', { pokemonId: 'ZEROHEIGHT', pokedexHeightM: 0 }),
		mon('V9013_POKEMON_ZEROWEIGHT', { pokemonId: 'ZEROWEIGHT', pokedexWeightKg: 0 }),
		mon('V9015_POKEMON_TWINMON', { pokemonId: 'TWINMON', evolutionBranch: [{ evolution: 'ZEROMON', form: 'ZEROMON_NORMAL', candyCost: 400 }] }),
		mon('V9015_POKEMON_TWINMON_NORMAL', { pokemonId: 'TWINMON', form: 'TWINMON_NORMAL', evolutionBranch: [{ evolution: 'ZEROMON', form: 'ZEROMON_NORMAL', candyCost: 400 }] }),
		mon('V9015_POKEMON_TWINMON_ODD', { pokemonId: 'TWINMON', form: 'TWINMON_ODD', evolutionBranch: [{ evolution: 'ZEROBOUND', candyCost: 0 }] }),
		// same targets as the base, but another price: kept apart
		mon('V9016_POKEMON_PRICEMON', { pokemonId: 'PRICEMON', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 50 }] }),
		mon('V9016_POKEMON_PRICEMON_NORMAL', { pokemonId: 'PRICEMON', form: 'PRICEMON_NORMAL', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 25 }] }),
		// gender: one branch for either, one for one gender; and a gender per form, twice for the base
		mon('V9017_POKEMON_SPLITMON', { pokemonId: 'SPLITMON', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 100 },
			{ evolution: 'ZEROBOUND', candyCost: 100, genderRequirement: 'MALE', evolutionItemRequirement: 'ITEM_X' }] }),
		mon('V9017_POKEMON_SPLITMON_NORMAL', { pokemonId: 'SPLITMON', form: 'SPLITMON_NORMAL', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 100 },
			{ evolution: 'ZEROBOUND', candyCost: 100, genderRequirement: 'MALE', evolutionItemRequirement: 'ITEM_X' }] }),
		mon('V9018_POKEMON_FORMMON', { pokemonId: 'FORMMON', evolutionBranch: [{ evolution: 'ZEROMON', form: 'ZEROMON_NORMAL', candyCost: 50, genderRequirement: 'MALE' },
			{ evolution: 'ZEROMON', form: 'ZEROMON_FEMALE', candyCost: 50, genderRequirement: 'FEMALE' }] }),
		mon('V9018_POKEMON_FORMMON_NORMAL', { pokemonId: 'FORMMON', form: 'FORMMON_NORMAL', evolutionBranch: [{ evolution: 'ZEROMON', form: 'ZEROMON_NORMAL', candyCost: 50, genderRequirement: 'FEMALE' }] }),
		// a gender picks the form, and the forms differ in moves alone (one pair) or not at all
		mon('V9019_POKEMON_MOVEMON', { pokemonId: 'MOVEMON', quickMoves: ['A_FAST'], cinematicMoves: ['B'] }),
		mon('V9019_POKEMON_MOVEMON_NORMAL', { pokemonId: 'MOVEMON', form: 'MOVEMON_NORMAL', quickMoves: ['A_FAST'], cinematicMoves: ['B'] }),
		mon('V9019_POKEMON_MOVEMON_FEMALE', { pokemonId: 'MOVEMON', form: 'MOVEMON_FEMALE', quickMoves: ['A_FAST'], cinematicMoves: ['C'], eliteCinematicMove: ['B'] }),
		mon('V9019_POKEMON_MOVEMON_SAME', { pokemonId: 'MOVEMON', form: 'MOVEMON_SAME', cinematicMoves: ['B'], quickMoves: ['A_FAST'] }),
		mon('V9020_POKEMON_PREMON', { pokemonId: 'PREMON', evolutionBranch: [{ evolution: 'MOVEMON', form: 'MOVEMON_NORMAL', candyCost: 50, genderRequirement: 'MALE' },
			{ evolution: 'MOVEMON', form: 'MOVEMON_FEMALE', candyCost: 50, genderRequirement: 'FEMALE' }] }),
		mon('V9020_POKEMON_PREMON_NORMAL', { pokemonId: 'PREMON', form: 'PREMON_NORMAL', evolutionBranch: [{ evolution: 'MOVEMON', form: 'MOVEMON_NORMAL', candyCost: 50, genderRequirement: 'MALE' },
			{ evolution: 'MOVEMON', form: 'MOVEMON_FEMALE', candyCost: 50, genderRequirement: 'FEMALE' }] }),
		mon('V9021_POKEMON_SAMEPRE', { pokemonId: 'SAMEPRE', evolutionBranch: [{ evolution: 'MOVEMON', form: 'MOVEMON_NORMAL', candyCost: 50, genderRequirement: 'MALE' },
			{ evolution: 'MOVEMON', form: 'MOVEMON_SAME', candyCost: 50, genderRequirement: 'FEMALE' }] }),
		mon('V9022_POKEMON_LUREMON', { pokemonId: 'LUREMON', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 25, lureItemRequirement: 'ITEM_TROY_DISK_GLACIAL' }] }),
		// conditions: by chance (none), buddy walk by day with a quest, a quest not found, a new key
		mon('V9023_POKEMON_CONDMON', { pokemonId: 'CONDMON', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 25 },
			{ evolution: 'ZEROBOUND', candyCost: 25, mustBeBuddy: true, kmBuddyDistanceRequirement: 10.0, onlyDaytime: true, priority: 100,
				questDisplay: [{ questRequirementTemplateId: 'CONDMON_EVOLUTION_QUEST' }] },
			{ evolution: 'STATLESS', candyCost: 25, questDisplay: [{ questRequirementTemplateId: 'MISSING_QUEST' }], onlyFullMoon: false },
			{ evolution: 'TWINMON', candyCost: 25, onlyInTheRain: true, evolutionLikelihoodWeight: 99 }] }),
		mon('V9023_POKEMON_CONDMON_NORMAL', { pokemonId: 'CONDMON', form: 'CONDMON_NORMAL', evolutionBranch: [{ evolution: 'ZEROMON', candyCost: 25 },
			{ evolution: 'ZEROBOUND', candyCost: 25, mustBeBuddy: true, kmBuddyDistanceRequirement: 10.0, onlyDaytime: true, priority: 100,
				questDisplay: [{ questRequirementTemplateId: 'CONDMON_EVOLUTION_QUEST' }] },
			{ evolution: 'STATLESS', candyCost: 25, questDisplay: [{ questRequirementTemplateId: 'MISSING_QUEST' }], onlyFullMoon: false },
			{ evolution: 'TWINMON', candyCost: 25, onlyInTheRain: true, evolutionLikelihoodWeight: 99 }] }),
		{ templateId: 'CONDMON_EVOLUTION_QUEST', data: { templateId: 'CONDMON_EVOLUTION_QUEST', evolutionQuestTemplate: {
			questTemplateId: 'CONDMON_EVOLUTION_QUEST', questType: 'QUEST_BUDDY_EVOLUTION_WALK', goals: [{ target: 10 }] } } },
		mon('V9014_POKEMON_ZEROATTACK', { pokemonId: 'ZEROATTACK', stats: { baseAttack: 0, baseDefense: 110, baseStamina: 130 } }),
		{ templateId: 'PLAYER_LEVEL_SETTINGS', data: { playerLevel: { cpMultiplier: CPM } } },
	];
}

test('evolutions per form: species, "/FORM" for other forms, no megas, no doubles', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.EDGEMON.evo, { NORMAL: ['STATLESS'], ZETA: ['STATLESS/ZETA', 'ZEROMON'] });
	assert.deepEqual(gm.species.TWINMON.evo, { '': ['ZEROMON'], ODD: ['ZEROBOUND'] }, 'the base once, though its template comes twice');
	assert.equal(gm.species.STATLESS.evo, undefined, 'a form that doesn\'t evolve: no evo');
	assert.deepEqual(gm.species.EDGEMON.mega, ['MEGA', 'MEGA_Y'], 'megas from the branches and the overrides of every form, once, sorted');
	assert.equal(gm.species.TWINMON.mega, undefined, 'no mega: no field');
	assert.ok(isCompactGm(gm));
});

test('stats while mega evolved: per mega, the first form that gives them, none without attack', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.EDGEMON.megaStats, { MEGA_Y: [250, 180, 0], MEGA: [260, 170, 190] },
		'MEGA_Y from ZETA (ALPHA\'s comes later), MEGA from ALPHA (ZETA\'s has no attack), no id: skipped');
	assert.equal(gm.species.TWINMON.megaStats, undefined, 'no mega: no field');
});

test('candy per evolution, in evo\'s order: the first of a doubled target, null for an item or 0', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.EDGEMON.evoCandy, { NORMAL: [25], ZETA: [50, null] });
	assert.deepEqual(gm.species.TWINMON.evoCandy, { '': [400], ODD: [null] }, 'the base once, a cost of 0 counts as missing');
	assert.deepEqual(gm.species.PRICEMON.evo, { '': ['ZEROMON'], NORMAL: ['ZEROMON'] }, 'another price: the NORMAL copy stays');
	assert.deepEqual(gm.species.PRICEMON.evoCandy, { '': [50], NORMAL: [25] });
	assert.equal(gm.species.STATLESS.evoCandy, undefined, 'a form that doesn\'t evolve: no evoCandy');
});

test('gender per evolution, in evo\'s order: null for either; only where one needs a gender', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.SPLITMON.evo, { '': ['ZEROMON', 'ZEROBOUND'] }, 'the base once, though its template comes twice');
	assert.deepEqual(gm.species.SPLITMON.evoGender, { '': [null, 'MALE'] });
	assert.deepEqual(gm.species.FORMMON.evo, { '': ['ZEROMON', 'ZEROMON/FEMALE'], NORMAL: ['ZEROMON'] }, 'the gender picks the form');
	assert.deepEqual(gm.species.FORMMON.evoGender, { '': ['MALE', 'FEMALE'], NORMAL: ['FEMALE'] }, 'another gender: the NORMAL copy stays');
	for (const id of ['EDGEMON', 'TWINMON', 'PRICEMON', 'STATLESS']) assert.equal(gm.species[id].evoGender, undefined, `${id}: no gender needed, no field`);
});

test('the item an evolution needs, in evo\'s order: "ITEM_" dropped, a lure too, null for none', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.EDGEMON.evoItem, { ZETA: [null, 'X'] }, 'the doubled target: its first entry\'s (none)');
	assert.deepEqual(gm.species.SPLITMON.evoItem, { '': [null, 'X'] }, 'the base once');
	assert.deepEqual(gm.species.LUREMON.evoItem, { '': ['TROY_DISK_GLACIAL'] });
	for (const id of ['TWINMON', 'PRICEMON', 'FORMMON', 'STATLESS']) assert.equal(gm.species[id].evoItem, undefined, `${id}: no item, no field`);
});

test('what else an evolution needs, in evo\'s order: codes, a quest by its goal, new keys by name', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(gm.species.CONDMON.evo, { '': ['ZEROMON', 'ZEROBOUND', 'STATLESS', 'TWINMON'] }, 'the base once');
	assert.deepEqual(gm.species.CONDMON.evoCond, { '': [null, ['BUDDY', 'KM:10', 'DAY', 'QUEST:BUDDY_EVOLUTION_WALK:10'],
		['QUEST:MISSING_QUEST'], ['onlyInTheRain']] }, 'none (chance), walk by day, a quest not found, a key the game added');
	for (const id of ['EDGEMON', 'TWINMON', 'SPLITMON', 'LUREMON', 'FORMMON']) assert.equal(gm.species[id].evoCond, undefined, `${id}: no condition, no field`);
});

test('forms a gender picks that differ in moves alone: movesApart on the target species', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(Object.keys(gm.species.MOVEMON.f), [''], 'same row: the forms are dropped');
	assert.deepEqual(gm.species.MOVEMON.movesApart, ['FEMALE'], 'FEMALE differs from the first target; SAME (moves in another order) does not');
	assert.deepEqual(gm.species.PREMON.evo, { '': ['MOVEMON', 'MOVEMON/FEMALE'] });
	for (const id of ['FORMMON', 'SPLITMON', 'ZEROMON', 'ZEROBOUND', 'PREMON']) assert.equal(gm.species[id].movesApart, undefined, `${id}: no field`);
});

test('a species listed only by its forms: NORMAL stands in for the base, its costume is dropped', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(Object.keys(gm.species.EDGEMON.f).sort(), ['ALPHA', 'NORMAL', 'ZETA']);
	assert.deepEqual(formsOf(gm, 'EDGEMON').map(f => f.form), ['ALPHA', 'NORMAL', 'ZETA'], 'no base entry: forms by name');
	assert.equal(gm.species.EDGEMON.dex, 9004);
});

test('evolution families: from familyId without "FAMILY_"; a species without one is its own', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.equal(gm.v, GM_VERSION);
	assert.equal(gm.species.EDGEMON.fam, 'EDGEMON');
	assert.equal(gm.species.STATLESS.fam, 'EDGEMON', 'an evolution: the family of its base');
	assert.equal(gm.species.ZEROMON.fam, undefined);
	assert.equal(familyOf(gm, 'STATLESS'), 'EDGEMON');
	assert.equal(familyOf(gm, 'ZEROMON'), '#ZEROMON');
	assert.equal(familyOf(gm, 'constructor'), '#constructor');
});

test('class: from pokemonClass without "POKEMON_CLASS_", from any form; none, no field', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.equal(gm.species.EDGEMON.cls, 'LEGENDARY', 'given on one form only');
	assert.equal(gm.species.ZEROMON.cls, 'ULTRA_BEAST');
	assert.equal(gm.species.STATLESS.cls, undefined);
	assert.ok(!('cls' in gm.species.TWINMON));
});

test('templates without height, weight or attack are skipped; missing defence and stamina are 0', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	assert.deepEqual(Object.keys(gm.species).sort(), ['CONDMON', 'EDGEMON', 'FORMMON', 'LUREMON', 'MOVEMON', 'PREMON', 'PRICEMON', 'SAMEPRE', 'SPLITMON', 'STATLESS', 'TWINMON', 'ZEROBOUND', 'ZEROMON'], 'a height, weight or attack of 0 too');
	assert.deepEqual(gm.species.STATLESS.f[''].slice(4, 8), [90, 0, 0, 'ROCK']);
});

test('a 0 where a size or weight is needed counts as missing', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
	const [h, w] = [1.2, 30];
	assert.deepEqual(gm.species.ZEROMON.f[''], [h, w, w / 8, 2.2, 120, 110, 130, 'ROCK', h * 1.5, h * 0.5], 'σ, XL max and XS min of 0');
	assert.deepEqual(gm.species.ZEROBOUND.f[''], [h, w, w / 8, h * 1.75, 120, 110, 130, 'ROCK', h * 1.5, h * 0.5],
		'an XXL max of 0: the size settings are not used at all');
});

test('no contest settings: the known coefficients, no size showcases', () => {
	const gm = compactGameMaster(edgeGameMaster(), { minSpecies: 1, now: '2026-10-21T00:00:00Z', source: { url: 'local', etag: 'x' } });
	assert.deepEqual(gm.coef, { h: 800, w: 150, iv: 50, xxlAdj: 1, xxlBonus: 178, rankings: [] });
	assert.equal(gm.generated, '2026-10-21T00:00:00Z');
	assert.deepEqual(gm.source, { url: 'local', etag: 'x' });
});

test('not a game master: refused', () => {
	assert.throws(() => compactGameMaster({ templates: [] }), /expected a JSON array/);
	assert.throws(() => compactGameMaster(edgeGameMaster().slice(0, -1), { minSpecies: 1 }), /PLAYER_LEVEL_SETTINGS missing/);
});

test('a compact file from storage or a server: shape check', () => {
	const gm = compactGameMaster(syntheticGameMaster(), { minSpecies: 1 });
	assert.ok(isCompactGm(gm));
	assert.ok(isCompactGm({ ...gm, v: 1 }), 'a copy from before evolution families');
	for (const bad of [null, {}, { ...gm, v: GM_VERSION + 1 }, { ...gm, v: '2' }, { ...gm, coef: null }, { ...gm, cpm: gm.cpm.slice(0, 49) }, { ...gm, species: 'x' }]) {
		assert.equal(isCompactGm(bad), false, JSON.stringify(bad)?.slice(0, 40));
	}
});

function haveJq() {
	try { execFileSync('jq', ['--version']); return true; } catch { return false; }
}

test('tools/build-gm.sh writes the same as the JS compaction', { skip: !haveJq() && 'jq not installed' }, () => {
	const dir = mkdtempSync(join(tmpdir(), 'xxl-gm-'));
	try {
		// the odd corners first, without text tables
		writeFileSync(join(dir, 'edge.json'), JSON.stringify(edgeGameMaster()));
		execFileSync('bash', [join(root, 'tools/build-gm.sh'), '-o', join(dir, 'edge-gm.json'), '-g', join(dir, 'edge.json')],
			{ env: { ...process.env, MIN_SPECIES: '1' }, stdio: 'pipe' });
		const edgeSh = JSON.parse(readFileSync(join(dir, 'edge-gm.json'), 'utf8'));
		const edgeJs = compactGameMaster(edgeGameMaster(), { minSpecies: 1 });
		for (const k of ['v', 'coef', 'cpm', 'species', 'moves', 'upgrade', 'battle']) assert.deepEqual(edgeSh[k], edgeJs[k], `edge: ${k}`);

		writeFileSync(join(dir, 'latest.json'), JSON.stringify(syntheticGameMaster()));
		writeFileSync(join(dir, 'i18n_english.json'), JSON.stringify(syntheticText('en')));
		writeFileSync(join(dir, 'i18n_german.json'), JSON.stringify(syntheticText('de')));
		execFileSync('bash', [join(root, 'tools/build-gm.sh'), '-o', join(dir, 'gm.json'), '-l', 'en,de',
			'-g', join(dir, 'latest.json'), '-t', dir], { env: { ...process.env, MIN_SPECIES: '1' }, stdio: 'pipe' });
		const sh = JSON.parse(readFileSync(join(dir, 'gm.json'), 'utf8'));
		const js = compactGameMaster(syntheticGameMaster(), { minSpecies: 1 });
		for (const k of ['v', 'coef', 'cpm', 'species', 'moves', 'upgrade', 'battle']) assert.deepEqual(sh[k], js[k], k);
		assert.equal(sh.source.url, GM_URL, 'the default source, as gm.js');
		assert.deepEqual(sh.text.en, compactText(syntheticText('en')));
		assert.deepEqual(sh.text.de, compactText(syntheticText('de')));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
