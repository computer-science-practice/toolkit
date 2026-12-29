// @ts-check
// Cantidades con unidades: "3,2 mA", "0,0032 A", "3,2·10^-3 A", "5 N/C". Se leen como las escribe un estudiante y se
// comparan por lo que valen, no por cómo están escritas. No usa nada del navegador.
//
// Una unidad es un factor (a unidades del SI) y sus dimensiones: [m, kg, s, A, K, mol, cd].

/** @typedef {{ factor: number; dim: number[]; tag: string }} Unit */

const D = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0) => [m, kg, s, A, K, mol, cd];

/** Símbolo → [factor, dimensiones, admite prefijos, marca]. La marca separa unidades con las mismas dimensiones que no son lo mismo. */
const UNITS = /** @type {Record<string, [number, number[], boolean, string?]>} */ ({
	m: [1, D(1), true],
	g: [1e-3, D(0, 1), true],
	s: [1, D(0, 0, 1), true],
	A: [1, D(0, 0, 0, 1), true],
	K: [1, D(0, 0, 0, 0, 1), false],
	mol: [1, D(0, 0, 0, 0, 0, 1), false],
	cd: [1, D(0, 0, 0, 0, 0, 0, 1), false],
	Hz: [1, D(0, 0, -1), true, 'Hz'],
	N: [1, D(1, 1, -2), true],
	Pa: [1, D(-1, 1, -2), true],
	J: [1, D(2, 1, -2), true],
	eV: [1.602176634e-19, D(2, 1, -2), true],
	W: [1, D(2, 1, -3), true, 'W'],
	VA: [1, D(2, 1, -3), true, 'VA'],
	var: [1, D(2, 1, -3), true, 'var'],
	VAr: [1, D(2, 1, -3), true, 'var'],
	Wh: [3600, D(2, 1, -2), true],
	C: [1, D(0, 0, 1, 1), true],
	Ah: [3600, D(0, 0, 1, 1), true],
	V: [1, D(2, 1, -3, -1), true],
	F: [1, D(-2, -1, 4, 2), true],
	Ω: [1, D(2, 1, -3, -2), true],
	S: [1, D(-2, -1, 3, 2), true],
	Wb: [1, D(2, 1, -2, -1), true],
	T: [1, D(0, 1, -2, -1), true],
	H: [1, D(2, 1, -2, -2), true],
	L: [1e-3, D(3), true],
	l: [1e-3, D(3), true],
	min: [60, D(0, 0, 1), false],
	h: [3600, D(0, 0, 1), false],
	rad: [1, D(), true, 'rad'],
	'°': [Math.PI / 180, D(), false, 'rad'],
	bit: [1, D(), true, 'bit'],
	b: [1, D(), true, 'bit'],
	dB: [1, D(), false, 'dB'],
	'%': [0.01, D(), false],
});

const PREFIXES = /** @type {Record<string, number>} */ ({ f: 1e-15, p: 1e-12, n: 1e-9, µ: 1e-6, m: 1e-3, c: 1e-2, d: 1e-1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12 });

/** Otras formas de escribir un símbolo. */
const ALIASES = /** @type {[RegExp, string][]} */ ([
	[/\u2126/g, 'Ω'],
	[/\u03bc/g, 'µ'],
	[/º/g, '°'],
	[/(?:ohmios?|ohms?)/gi, 'Ω'],
	[/(?:grados?|degrees?|deg)/gi, '°'],
	[/bits/g, 'bit'],
	[/bps/g, 'bit/s'],
]);

const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** `10⁻³` → `10^-3`. @param {string} text */
const plainPowers = (text) => text.replace(/[⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (p) => `^${[...p].map((c) => (c === '⁻' ? '-' : c === '⁺' ? '' : SUPERSCRIPTS.indexOf(c))).join('')}`);

/** Una unidad simple, con prefijo o sin él. `u` vale por `µ`. @param {string} symbol @returns {Unit | null} */
export function simpleUnit(symbol) {
	const direct = UNITS[symbol];
	if (direct) return { factor: direct[0], dim: direct[1], tag: direct[3] ?? '' };
	const prefix = PREFIXES[symbol[0] === 'u' ? 'µ' : symbol[0]];
	const unit = UNITS[symbol.slice(1)];
	if (!prefix || !unit || !unit[2]) return null;
	return { factor: prefix * unit[0], dim: unit[1], tag: unit[3] ?? '' };
}

/** Una unidad compuesta: `V/m`, `N·m^2/C^2`, `kg m/s2`, `V/(m·s)`. @param {string} text @returns {Unit | null} */
export function parseUnit(text) {
	let factor = 1;
	const dim = D();
	/** @type {Record<string, number>} */
	const tags = {};
	const tokens = plainPowers(text).match(/[A-Za-zµΩ°%]+|\^?\(?[-−+]?\d+\)?|[·*/()\s]|./gu) ?? [];
	let sign = 1;
	let inside = 0;
	let group = 1;
	/** @type {{ unit: Unit; power: number } | null} */
	let last = null;
	let count = 0;
	const apply = (/** @type {Unit} */ unit, /** @type {number} */ power) => {
		factor *= unit.factor ** power;
		unit.dim.forEach((d, i) => (dim[i] += d * power));
		if (unit.tag) tags[unit.tag] = (tags[unit.tag] ?? 0) + power;
	};
	for (const token of tokens) {
		if (/^\s+$/.test(token)) continue;
		if (token === '·' || token === '*') {
			if (!last) return null;
			last = null;
			sign = 1;
		} else if (token === '/') {
			last = null;
			sign = -1;
		} else if (token === '(') {
			if (inside || last) return null;
			inside = 1;
			group = sign;
			sign = 1;
		} else if (token === ')') {
			if (!inside) return null;
			inside = 0;
			group = 1;
			sign = 1;
		} else if (/\d/.test(token)) {
			const power = Number(token.replace(/[()^+]/g, '').replace('−', '-'));
			// Un 1 suelto: `1/s`.
			if (!last) {
				if (power !== 1 || token.startsWith('^') || count) return null;
				continue;
			}
			if (last.power !== Math.sign(last.power)) return null;
			apply(last.unit, last.power * power - last.power);
			last = { unit: last.unit, power: last.power * power || 2 };
		} else {
			const unit = simpleUnit(token);
			if (!unit) return null;
			const power = sign * group;
			apply(unit, power);
			last = { unit, power };
			sign = 1;
			count++;
		}
	}
	if (inside || !count) return null;
	const tag = Object.keys(tags).filter((t) => tags[t] !== 0).sort().join(' ');
	return { factor, dim, tag };
}

/** Un factor de un número: `3,2`, `10^-3`, `π`, `√2`. */
const FACTOR = /^\s*(?:(?=[\d.,])(\d+(?:[  \u202f]\d{3})+(?!\d)|\d+)?([.,]\d+)?(?:[eE]([-−+]?\d+))?|(π|pi(?![a-z]))|(?:√|sqrt|raiz)\s*\(?\s*(\d+(?:[.,]\d+)?)\s*\)?)(?:\s*\^\s*\(?\s*([-−+]?\d+)\s*\)?)?/;

/** Lee el número del principio. @param {string} text @returns {{ value: number; rest: string } | null} */
export function parseNumber(text) {
	let rest = text.trimStart();
	let negative = false;
	const sign = /^[-−–+]\s*/.exec(rest);
	if (sign) {
		negative = sign[0][0] !== '+';
		rest = rest.slice(sign[0].length);
	}
	let value = 1;
	let operator = '·';
	for (;;) {
		const m = FACTOR.exec(rest);
		if (!m || (m[1] === undefined && m[2] === undefined && !m[4] && !m[5])) return null;
		let factor = m[4] ? Math.PI : m[5] ? Math.sqrt(Number(m[5].replace(',', '.'))) : Number(`${(m[1] ?? '0').replace(/\D/g, '')}${(m[2] ?? '').replace(',', '.')}`);
		if (m[3]) factor *= 10 ** Number(m[3].replace('−', '-'));
		if (m[6]) factor **= Number(m[6].replace('−', '-'));
		value = operator === '/' ? value / factor : value * factor;
		rest = rest.slice(m[0].length);
		// Sigue el número si detrás del signo hay otra cifra; si no, empieza la unidad.
		const next = /^\s*(?:([·*×/])|[xX](?=\s*10\s*\^))\s*(?=[\d√π]|pi(?![a-z])|sqrt)/.exec(rest);
		if (next && !/^\s*[·*]?\s*1\s*\/\s*[a-zA-Zµ]/.test(rest)) {
			operator = next[1] === '/' ? '/' : '·';
			rest = rest.slice(next[0].length);
		} else if (/^\s*(?:π|pi(?![a-z])|√)/.test(rest)) operator = '·';
		else break;
	}
	return { value: negative ? -value : value, rest };
}

/**
 * Una cantidad: el número y su unidad (o ninguna).
 * @param {string} text
 * @returns {{ value: number; unit: Unit | null } | { error: 'number' | 'unit'; detail: string }}
 */
export function parseQuantity(text) {
	let clean = plainPowers(text.trim());
	for (const [from, to] of ALIASES) clean = clean.replace(from, to);
	const number = parseNumber(clean);
	if (!number || !Number.isFinite(number.value)) return { error: 'number', detail: text.trim() };
	const rest = number.rest.replace(/^\s*[·*]\s*/, '').trim();
	if (!rest) return { value: number.value, unit: null };
	const unit = parseUnit(rest);
	if (!unit) return { error: 'unit', detail: rest };
	return { value: number.value * unit.factor, unit };
}

/**
 * Corrige una cantidad. `reason` dice qué falla: `number` o `unit-unknown` (no se entiende), `missing` (falta la unidad),
 * `extra` (sobra), `dimension` (es de otra magnitud), `asked` (se pide en otra unidad), `sign`, `prefix` (una potencia de diez) o `close` (cerca).
 * @param {string} text
 * @param {{ answer: string; tolerance?: number; asked?: string }} exercise
 * @returns {{ correct: boolean; reason?: string; detail?: string }}
 */
export function checkQuantity(text, { answer, tolerance = 0.01, asked }) {
	const wanted = parseQuantity(answer);
	if ('error' in wanted) throw new Error(`La solución "${answer}" no se entiende (${wanted.detail}).`);
	const given = parseQuantity(text);
	if ('error' in given) return { correct: false, reason: given.error === 'unit' ? 'unit-unknown' : 'number', detail: given.detail };
	const near = (/** @type {number} */ a, /** @type {number} */ b, t = tolerance) => Math.abs(a - b) <= t * Math.abs(b) * (1 + 1e-9) + 1e-300;
	if (wanted.unit && !given.unit) return given.value === 0 && wanted.value === 0 ? { correct: true } : { correct: false, reason: 'missing' };
	const none = { dim: D(), tag: '' };
	const [a, b] = [given.unit ?? none, wanted.unit ?? none];
	if (a.dim.some((d, i) => d !== b.dim[i]) || clash(a.tag, b.tag)) return { correct: false, reason: wanted.unit ? 'dimension' : 'extra' };
	if (near(given.value, wanted.value)) {
		if (asked) {
			const unit = parseUnit(asked);
			if (unit && given.unit && Math.abs(given.unit.factor / unit.factor - 1) > 1e-9) return { correct: false, reason: 'asked', detail: asked };
		}
		return { correct: true };
	}
	if (near(-given.value, wanted.value)) return { correct: false, reason: 'sign' };
	if (given.value && wanted.value) {
		const power = Math.log10(Math.abs(given.value / wanted.value));
		if (Math.round(power) !== 0 && Math.abs(power - Math.round(power)) < Math.log10(1 + tolerance)) return { correct: false, reason: 'prefix' };
	}
	if (near(given.value, wanted.value, Math.max(0.04, 3 * tolerance))) return { correct: false, reason: 'close' };
	return { correct: false };
}

/** Marcas que no se pueden cambiar entre sí. Sin marca (`1/s`, `J/s`, un número) vale por `Hz`, `rad/s` o `W`, pero no por `VA` ni `var`. */
function clash(/** @type {string} */ a, /** @type {string} */ b) {
	if (a === b) return false;
	if (!a || !b) return !['Hz', 'rad', 'W', 'bit'].includes(a || b);
	return true;
}
