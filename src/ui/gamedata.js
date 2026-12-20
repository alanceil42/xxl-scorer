// Game data in the browser: fetch the game master from its source (or the host's gm.json),
// compact, check, cache.
//
// Every copy the page uses (a fresh compaction, the host's file, an imported or a stored one) goes
// through cleanCompactGm first: only the fields the page knows, each checked. A new copy from the
// same source is compared with the last good one (compareGm); one that lost species or moves, or
// moved a figure too far, is held back: the last good copy stays in use, the held one waits for
// "Take it anyway", and the debug report records that it was taken.
import { compactGameMaster, cleanCompactGm, compareGm, gmSource, GM_VERSION } from '../core/gm.js';
import { compactText, textUrl } from '../core/text.js';
import { kv } from './db.js';

const DAY = 24 * 3600 * 1000;
export const DEFAULT_CHECK_DAYS = 7;

/** config.json "gmCheckDays": how often to ask upstream for new game data. */
export function checkInterval(config) {
	const d = Number(config.gmCheckDays ?? DEFAULT_CHECK_DAYS);
	return (Number.isFinite(d) && d > 0 ? d : DEFAULT_CHECK_DAYS) * DAY;
}

/** Cheap fingerprint of a response body, to skip re-compacting an unchanged file. */
function fingerprint(s) {
	let h = 0x811c9dc5;
	const step = Math.max(1, Math.floor(s.length / 200000));	// sample ~200k chars
	for (let i = 0; i < s.length; i += step) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
	return `${s.length}:${(h >>> 0).toString(16)}`;
}

/** The most a game data file may weigh before it is parsed (the game master is ~20 MB). */
const MAX_BYTES = 200 * 1024 * 1024;

/**
 * The browser revalidates with its own HTTP cache (ETag, If-None-Match): cache: 'no-cache' costs a
 * 304 when nothing changed. Pages can't read GitHub's ETag cross-origin, hence the fingerprint.
 */
async function fetchText(url) {
	const r = await fetch(url, { cache: 'no-cache' });
	if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
	if (Number(r.headers?.get('content-length')) > MAX_BYTES) throw new Error(`${url}: too big`);
	const s = await r.text();
	if (s.length > MAX_BYTES) throw new Error(`${url}: too big`);
	return s;
}

/** A stored copy with its data checked again; null when it no longer passes. */
function checkedCopy(stored, clean) {
	if (!stored || !stored.data) return null;
	try {
		return { ...stored, data: clean(stored.data) };
	} catch {
		return null;
	}
}

/**
 * @param {object} o  compare: a game data copy (not a text table), held back against the last good
 *   one of the same source when compareGm finds problems
 */
async function cached(key, url, compact, { force = false, offline = false, maxAge = DEFAULT_CHECK_DAYS * DAY, usable = () => true, clean = x => x, compare = false } = {}) {
	// a copy from another source (another URL) counts as none, fresh or not: it is not what the
	// site is set to use. So does one compacted by an older version of the page that lacks what
	// this one needs (usable), unless there is nothing else
	const stored = checkedCopy(await kv.get(key), clean);
	const same = stored && stored.url === url ? stored : null;
	const c = same && usable(same.data) ? same : null;
	const heldKey = `${key}-held`;
	const held = compare ? await kv.get(heldKey) : null;
	const withHeld = r => (held && held.url === url && r.state !== 'updated' && r.state !== 'new' ? { ...r, held: { problems: held.problems, changed: held.changed } } : r);
	if (offline && !c && same) return withHeld({ ...same, state: 'stale' });
	if (c && !force && Date.now() - c.checked < maxAge) return withHeld({ ...c, state: 'fresh' });
	if (offline) return c ? withHeld({ ...c, state: 'stale' }) : null;
	try {
		const body = await fetchText(url);
		const fp = fingerprint(body);
		const now = Date.now();
		if (c && c.fp === fp) {
			const next = { ...c, checked: now };
			await kv.set(key, next);
			return withHeld({ ...next, state: 'unchanged' });
		}
		if (c && held && held.url === url && held.fp === fp) {
			// the source still offers the copy held back: still held
			const next = { ...c, checked: now };
			await kv.set(key, next);
			return withHeld({ ...next, state: 'held' });
		}
		const data = clean(compact(JSON.parse(body)));
		const next = { data, fp, url, checked: now, changed: now };
		if (compare && c) {
			const { problems, changes } = compareGm(c.data, data);
			if (problems.length) {
				await kv.set(heldKey, { ...next, problems });
				const kept = { ...c, checked: now };
				await kv.set(key, kept);
				return { ...kept, state: 'held', held: { problems, changed: now } };
			}
			next.changes = changes;
		} else if (compare && stored && stored.data) {
			// another source's copy: what differs is the sources, listed and not held against
			const { problems, changes } = compareGm(stored.data, data);
			next.changes = [...problems, ...changes];
		}
		await kv.set(key, next);
		if (compare && held) await kv.set(heldKey, null);
		return { ...next, state: same ? 'updated' : 'new' };
	} catch (err) {
		// an older copy beats none
		if (same) return withHeld({ ...(c || same), state: 'stale', error: String(err.message || err) });
		throw err;
	}
}

/** The kv key of the game data copy for this config.json: the host's gm.json or the source's. */
const gmKey = config => (config.gm && config.gm !== 'upstream' && config.gm !== 'off' ? 'gm-host' : 'gm');

/**
 * @param {{gm: string, gmSource?: string, lang: string, gmCheckDays?: number}} config  gm: "upstream" |
 *   "off" | URL of a gm.json; gmSource: where "upstream" fetches from (GM_SOURCES in gm.js)
 * @returns {Promise<{gm: object, text: object, info: object}>}  info.held: a newer copy held back,
 *   with its problems; info.changes: what the last update changed; info.override: the last copy
 *   taken anyway
 */
export async function loadGameData(config, { force = false } = {}) {
	const lang = config.lang || 'en';
	const mode = config.gm || 'upstream';
	const offline = mode === 'off';
	const maxAge = checkInterval(config);
	const override = (await kv.get('gm-override')) || undefined;
	const info = (r, source) => ({ source, state: r.state, changed: r.changed, checked: r.checked, error: r.error, held: r.held, changes: r.changes, override });
	if (mode !== 'upstream' && !offline) {
		// Self-hosted gm.json with text tables included (tools/build-gm.sh -l)
		const url = new URL(mode, location.href).href;
		const r = await cached('gm-host', url, x => x, { force, maxAge, clean: cleanCompactGm, compare: true });
		if (!r.data.text || !r.data.text[lang]) throw new Error(`${url} has no text table for "${lang}" (build it with -l ${lang})`);
		return { gm: r.data, text: r.data.text[lang], info: info(r, url) };
	}
	const src = gmSource(config.gmSource);
	const imported = checkedCopy(await kv.get('gm-import'), cleanCompactGm);
	const g = imported && !force ? { ...imported, state: 'imported' }
		: await cached('gm', src.url, x => compactGameMaster(x, { source: { url: src.url, etag: '' } }),
			{ force, offline, maxAge, usable: d => d && d.v === GM_VERSION, clean: cleanCompactGm, compare: true });
	const t = await cached(`text-${lang}`, textUrl(lang), x => compactText(x), { force, offline, maxAge });
	if (!g || !t) throw new Error(offline ? 'No game data stored yet; import a file' : 'Game data unavailable');
	const text = (g.data.text && g.data.text[lang]) || t.data;
	return { gm: g.data, text, info: { ...info(g, imported && !force ? 'imported file' : src.name), error: g.error || t.error } };
}

/**
 * "Take it anyway": the copy held back becomes the one in use; the debug report keeps when and
 * what it held back (gm-override). False when there is none.
 */
export async function takeHeldGameData(config) {
	const key = gmKey(config);
	const held = await kv.get(`${key}-held`);
	if (!held || !held.data) return false;
	const { problems, ...copy } = held;
	await kv.set(key, { ...copy, checked: Date.now() });
	await kv.set(`${key}-held`, null);
	await kv.set('gm-override', { at: Date.now(), url: held.url, problems });
	return true;
}

/** A file picked by the user: a full game master, or a compact gm.json. */
export async function importGameData(file) {
	if (file.size > MAX_BYTES) throw new Error('File too big for game data');
	const json = JSON.parse(await file.text());
	let data;
	if (Array.isArray(json)) data = cleanCompactGm(compactGameMaster(json, { source: { url: file.name, etag: 'import' } }));
	else {
		try {
			data = cleanCompactGm(json);
		} catch {
			throw new Error('Neither a game master nor a gm.json');
		}
	}
	const now = Date.now();
	await kv.set('gm-import', { data, fp: 'import', url: file.name, checked: now, changed: now });
	return data;
}

export async function dropImportedGameData() {
	await kv.set('gm-import', null);
}
