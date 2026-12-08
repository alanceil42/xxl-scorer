// The debug report: one JSON file with what the page saw, for a bug report. The user saves it
// and decides where it goes (a chat, an issue); the page never sends it anywhere.
//
// It carries state, not input: no screenshots, no thumbnails, no embedded images of any kind.
// Every string that is a data: URL is replaced, whatever the field, so a new field that holds
// a picture can't slip in unnoticed. Error messages are cut short, since an error can quote
// what it failed on (a backup's text, say).
//
// Pure functions only; the page collects the browser's facts (src/ui/debug.js). Shared with
// catch-triage, which copies this file as it is: nothing here knows about Pokémon rows.

export const REPORT_VERSION = 1;
export const LOG_MAX = 50;	// errors kept, the newest last
export const MESSAGE_MAX = 500;	// characters of one error message, room for a few stack frames
const STRING_MAX = 2000;	// any other string in the report
const DATA_URL = /^\s*data:/i;	// a whole string that is one
const EMBEDDED = /\bdata:[\w.+-]*\/?[\w.+-]*[;,][^\s)"']*/gi;	// one inside a longer string

/**
 * An error message as the log keeps it: one line, no data: URLs, at most MESSAGE_MAX characters.
 * @param {unknown} msg
 */
export function cleanMessage(msg) {
	let s = String(msg ?? '').replace(/\s+/g, ' ').trim();
	s = s.replace(EMBEDDED, '[data URL]');
	return s.length > MESSAGE_MAX ? `${s.slice(0, MESSAGE_MAX - 1)}…` : s;
}

/**
 * The log with one entry added: {at, source, message}, the oldest dropped beyond LOG_MAX. The
 * same message from the same source within a second counts once (an error in a loop).
 * @param {Array<{at: number, source: string, message: string, n?: number}>} log
 * @param {string} source e.g. 'error', 'rejection', 'banner'
 * @param {unknown} message
 * @param {number} [now]
 */
export function addEntry(log, source, message, now = Date.now()) {
	const list = Array.isArray(log) ? log.filter(isEntry) : [];
	const entry = { at: now, source: cleanMessage(source).slice(0, 20) || 'error', message: cleanMessage(message) };
	const last = list[list.length - 1];
	if (last && last.source === entry.source && last.message === entry.message && now - last.at < 1000) {
		return [...list.slice(0, -1), { ...last, at: now, n: (last.n || 1) + 1 }];
	}
	list.push(entry);
	return list.slice(-LOG_MAX);
}

/**
 * A log as read back from storage, which may hold anything: entries of the expected shape, the
 * newest LOG_MAX.
 * @param {unknown} list
 */
export function cleanLog(list) {
	return Array.isArray(list) ? list.filter(isEntry).slice(-LOG_MAX) : [];
}

/**
 * A URL as the log keeps it: the page's own files by name, anything else (another site, a
 * browser extension) by scheme, host and file name, which is what tells them apart.
 * @param {unknown} url
 * @param {string} [origin] the page's own, e.g. 'https://example.org'
 */
export function shortUrl(url, origin = '') {
	const s = String(url ?? '');
	const m = /^([a-z][\w+.-]*:\/\/[^/?#]*)([^?#]*)/i.exec(s);
	if (!m) return s;
	const file = m[2].split('/').pop();
	return origin && m[1] === origin ? (file || '/') : `${m[1]}/${file ? `…/${file}` : ''}`;
}

/**
 * The first frames of a stack, one line: "fn@file:line:col < ...", URLs shortened. Takes both
 * Safari's and Firefox's form (fn@url:l:c) and Chrome's ("    at fn (url:l:c)").
 * @param {unknown} stack
 * @param {string} [origin]
 * @param {number} [frames]
 */
export function stackFrames(stack, origin = '', frames = 4) {
	const out = [];
	for (const raw of String(stack ?? '').split('\n')) {
		const line = raw.trim();
		let fn, where;
		let m = /^at (?:(.+?) \()?(.+?)\)?$/.exec(line);
		if (m) [fn, where] = [m[1] || '', m[2]];
		else if ((m = /^(.*?)@(.+)$/.exec(line))) [fn, where] = [m[1], m[2]];
		else continue;
		const loc = /^(.*?)((?::\d+){1,2})$/.exec(where);
		const place = loc ? shortUrl(loc[1], origin) + loc[2] : shortUrl(where, origin);
		out.push(`${fn || '?'}@${place}`);
		if (out.length >= frames) break;
	}
	return out.join(' < ');
}

/**
 * An uncaught error event as one log line: what went wrong, where, which element fired it when
 * it wasn't the window (a script, image or stylesheet that failed to load, or an inline module
 * whose imports failed), and the stack.
 * @param {{message?: string, filename?: string, lineno?: number, colno?: number,
 *   error?: unknown, target?: {tag: string, type?: string, src?: string} | null}} e
 * @param {string} [origin]
 */
export function describeError(e, origin = '') {
	const t = e.target;
	const err = e.error && typeof e.error === 'object' ? /** @type {any} */ (e.error) : null;
	let what = e.message || (err && err.message ? `${err.name || 'Error'}: ${err.message}` : '');
	if (!what && t) {
		const kind = `${t.tag}${t.type ? ` type=${t.type}` : ''}`;
		// a module fires this at its element when one of its imports failed, too
		const imports = t.tag === 'script' && t.type === 'module';
		what = t.src ? `could not load ${kind} ${shortUrl(t.src, origin)}${imports ? ' or an import' : ''}`
			: `error event on inline ${kind}${imports ? ': an import failed' : ''}`;
	}
	if (!what) what = 'error event without message or element';
	const parts = [what];
	const frames = err ? stackFrames(err.stack, origin) : '';
	const place = e.filename ? `${shortUrl(e.filename, origin)}:${e.lineno || 0}:${e.colno || 0}` : '';
	if (place && !frames.split(' < ')[0].endsWith(`@${place}`)) parts.push(`at ${place}`);
	if (frames) parts.push(frames);
	return parts.join(' | ');
}

/**
 * The reason of a rejected promise as one log line: an Error with its stack, an Event (an
 * IndexedDB request or a failed load rejects with one) by its type, target and the target's
 * error, anything else as text.
 * @param {unknown} r
 * @param {string} [origin]
 */
export function describeReason(r, origin = '') {
	if (r && typeof r === 'object') {
		const o = /** @type {any} */ (r);
		if (typeof o.message === 'string') {
			const frames = stackFrames(o.stack, origin);
			return `${o.name || 'Error'}: ${o.message}${frames ? ` | ${frames}` : ''}`;
		}
		if (typeof o.type === 'string' && 'target' in o) {
			const tg = o.target;
			const name = tg && tg.constructor && tg.constructor.name || 'unknown';
			const te = tg && tg.error;
			return `${o.type} event from ${name}${te ? `: ${te.name || 'Error'}: ${te.message || ''}` : ''}`;
		}
		try { return `${o.constructor && o.constructor.name || 'object'} ${JSON.stringify(o)}`; } catch { /* below */ }
	}
	return r === undefined ? 'rejected without a reason' : String(r);
}

/**
 * What the page's Content Security Policy blocked, as one log line (a browser extension or
 * content blocker injecting a script shows here, not as an error).
 * @param {{directive?: string, blocked?: string, file?: string, line?: number, sample?: string}} v
 * @param {string} [origin]
 */
export function describeViolation(v, origin = '') {
	const blocked = !v.blocked ? 'something' : /^[a-z-]+$/i.test(v.blocked) ? v.blocked : shortUrl(v.blocked, origin);
	let s = `${v.directive || 'policy'} blocked ${blocked}`;
	if (v.file) s += ` at ${shortUrl(v.file, origin)}:${v.line || 0}`;
	if (v.sample) s += ` "${String(v.sample).slice(0, 40)}"`;
	return s;
}

/**
 * A message with the page's state at that moment appended: "msg [hidden, offline, 1.9]".
 * @param {string} message
 * @param {Array<string|false|null|undefined>} state
 */
export function withState(message, state) {
	const s = state.filter(Boolean);
	return s.length ? `${message} [${s.join(', ')}]` : message;
}

/** A stored log entry of the expected shape. */
function isEntry(e) {
	return !!e && typeof e === 'object' && Number.isFinite(e.at) && typeof e.source === 'string' && typeof e.message === 'string';
}

/**
 * A copy with every data: URL replaced, keys named in `drop` left out, long strings cut,
 * non-JSON values (functions, undefined) left out, Sets and Maps as arrays and objects.
 * @param {unknown} value
 * @param {{drop?: string[]}} [opts]
 */
export function scrub(value, opts = {}) {
	const drop = new Set(opts.drop || []);
	// only the objects on the path from the root: one object shared by two fields (a row's
	// reading and what the page showed both hold the same bars) is copied twice, a cycle is cut
	const path = new WeakSet();
	const walk = v => {
		if (typeof v === 'string') {
			if (DATA_URL.test(v)) return '[data URL removed]';
			const w = v.replace(EMBEDDED, '[data URL]');
			return w.length > STRING_MAX ? `${w.slice(0, STRING_MAX)}…` : w;
		}
		if (typeof v === 'number') return Number.isFinite(v) ? v : String(v);
		if (v === null || typeof v === 'boolean') return v;
		if (typeof v !== 'object') return undefined;
		if (path.has(v)) return '[cycle]';
		path.add(v);
		let out;
		if (v instanceof Set) out = [...v].map(walk);
		else if (Array.isArray(v)) out = v.map(x => { const w = walk(x); return w === undefined ? null : w; });
		else {
			out = {};
			for (const [k, x] of Object.entries(v instanceof Map ? Object.fromEntries(v) : v)) {
				if (drop.has(k)) continue;
				const w = walk(x);
				if (w !== undefined) out[k] = w;
			}
		}
		path.delete(v);
		return out;
	};
	return walk(value);
}

/**
 * The report. `sections` are the app's own (settings, rows, …), scrubbed like everything else.
 * @param {{app: string, build?: object|null, env?: object, layout?: object, errors?: Array,
 *   sections?: object, drop?: string[], now?: Date}} p
 */
export function makeReport({ app, build = null, env = {}, layout = {}, errors = [], sections = {}, drop = [], now = new Date() }) {
	return scrub({
		app,
		kind: 'debug-report',
		v: REPORT_VERSION,
		made: now.toISOString(),
		build,
		env,
		layout,
		...sections,
		errors: cleanLog(errors),
	}, { drop });
}

/**
 * Which rows go in: the ticked ones, or all when none is ticked.
 * @template R
 * @param {R[]} rows
 * @param {Set<string>|string[]} ticked ids
 * @param {(r: R) => string} [idOf]
 * @returns {{included: 'ticked'|'all', total: number, list: R[]}}
 */
export function pickRows(rows, ticked, idOf = r => r.id) {
	const ids = new Set(ticked || []);
	const list = ids.size ? rows.filter(r => ids.has(idOf(r))) : rows;
	return { included: ids.size ? 'ticked' : 'all', total: rows.length, list };
}

/**
 * The file's name: <app>-debug-<local date>.json.
 * @param {string} app
 * @param {Date} [d]
 */
export function reportFileName(app, d = new Date()) {
	const p = n => String(n).padStart(2, '0');
	return `${app}-debug-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}
