// @ts-check
// Los formatos de `printf` y `scanf`: `%d`, `%u`, `%f`, `%lf`, `%c` y `%s`, con anchura y decimales en
// `printf`. Escribe igual que C, también al redondear.
import { ProgramError } from './errors.js';

/**
 * @typedef {{ kind: 'text'; text: string } | { kind: 'space' } | Conversion} FormatPart
 * @typedef {object} Conversion
 * @property {'value'} kind
 * @property {'d' | 'u' | 'f' | 'lf' | 'c' | 's'} letter
 * @property {string} text Como está escrito: `%.2f`.
 * @property {string} flags
 * @property {number} width
 * @property {number | null} precision
 */

/**
 * @param {string} format @param {'printf' | 'scanf'} name
 * @param {import('./errors.js').Position} position
 */
export function parseFormat(format, name, position) {
	/** @type {FormatPart[]} */
	const parts = [];
	// Para C, un texto acaba en su primer `\0`.
	const pattern = /%([-+ 0#]*)(\d*|\*)(?:\.(\d*|\*))?(hh|h|ll|l|L|z|j|t)?(.?)|[^%]+/gsu;
	for (const [text, flags, width, precision, size = '', letter] of format.split('\0')[0].matchAll(pattern)) {
		if (letter === undefined) {
			if (name === 'printf') parts.push({ kind: 'text', text });
			else for (const piece of text.match(/\s+|\S+/g) ?? []) parts.push(/\s/.test(piece) ? { kind: 'space' } : { kind: 'text', text: piece });
			continue;
		}
		if (text === '%%') {
			parts.push({ kind: 'text', text: '%' });
			continue;
		}
		const full = size + (letter === 'i' && name === 'printf' ? 'd' : letter);
		if (!['d', 'u', 'f', 'lf', 'c', 's'].includes(full)) {
			// `100% seguro`: el espacio dice que no se quería poner un formato.
			const known = !flags.includes(' ') && /^[diouxXeEfFgGaAcspn]$/.test(letter);
			throw new ProgramError(known ? 'format-outside' : 'format-unknown', position, { text });
		}
		if (flags.includes(' ')) throw new ProgramError('format-unknown', position, { text });
		// Al leer, la anchura solo sirve en los textos: `%19s` lee 19 letras como mucho.
		const plain = name === 'scanf' && (flags !== '' || (width !== '' && full !== 's') || precision !== undefined);
		if (plain || width === '*' || precision === '*' || flags.includes('#') || (precision !== undefined && !['f', 'lf'].includes(full))) {
			// `%.2f` al leer es un fallo habitual: en `scanf` no se ponen decimales.
			throw new ProgramError(plain && precision !== undefined ? 'scanf-precision' : 'format-outside', position, { text });
		}
		parts.push({
			kind: 'value', letter: /** @type {Conversion['letter']} */ (full), text, flags,
			width: Number(width), precision: precision === undefined ? null : Number(precision),
		});
	}
	return parts;
}

/** Dónde empiezan las marcas de los bytes sueltos, en la zona de uso privado de Unicode. */
const BYTES = 0xf700;
const JOINED = /[\uf7c2-\uf7df][\uf780-\uf7bf]|[\uf7e0-\uf7ef][\uf780-\uf7bf]{2}|[\uf7f0-\uf7f4][\uf780-\uf7bf]{3}/g;

/** Une los bytes sueltos que ya forman una letra. @param {string} text */
export const joinBytes = (text) => text.replace(JOINED, (bytes) => new TextDecoder().decode(Uint8Array.from(bytes, (byte) => byte.charCodeAt(0) - BYTES)));

/** Un valor ya convertido, según su formato. @param {Conversion} part @param {number | string} value */
export function formatValue(part, value) {
	const { letter, flags, width, precision } = part;
	let sign = '';
	let body;
	// Una letra con tilde son varios `char`: cada uno se marca, y `joinBytes` los une al escribirlos seguidos.
	if (letter === 'c') body = String.fromCodePoint(Number(value) < 0 ? BYTES + (Number(value) & 255) : Number(value));
	else if (letter === 's') body = String(value);
	else {
		const number = Number(value);
		if (number < 0 || Object.is(number, -0)) sign = '-';
		else if (flags.includes('+') && letter !== 'u') sign = '+';
		body = letter === 'd' || letter === 'u' ? String(Math.abs(number)) : fixed(number, precision ?? 6);
	}
	// C cuenta la anchura en bytes: una letra con tilde ocupa dos.
	const space = Math.max(0, width - new TextEncoder().encode(sign + body).length);
	if (flags.includes('-')) return sign + body + ' '.repeat(space);
	if (flags.includes('0') && !['c', 's'].includes(letter) && /\d/.test(body)) return sign + '0'.repeat(space) + body;
	return ' '.repeat(space) + sign + body;
}

/**
 * El valor absoluto de un real con unos decimales, redondeando su valor exacto como hace C (`toFixed` de
 * JavaScript redondea los empates hacia arriba; C, al par). @param {number} value @param {number} decimals
 */
function fixed(value, decimals) {
	if (!Number.isFinite(value)) return Number.isNaN(value) ? 'nan' : 'inf';
	const view = new DataView(new ArrayBuffer(8));
	view.setFloat64(0, Math.abs(value));
	const bits = view.getBigUint64(0);
	const exponent = Number(bits >> 52n);
	const fraction = bits & ((1n << 52n) - 1n);
	// value = mantissa · 2^power
	const mantissa = exponent === 0 ? fraction : fraction | (1n << 52n);
	const power = BigInt(Math.max(exponent, 1) - 1075);
	let scaled = mantissa * 10n ** BigInt(decimals);
	if (power >= 0n) {
		scaled <<= power;
	} else {
		const rest = scaled & ((1n << -power) - 1n);
		const half = 1n << (-power - 1n);
		scaled >>= -power;
		if (rest > half || (rest === half && (scaled & 1n) === 1n)) scaled++;
	}
	const digits = scaled.toString().padStart(decimals + 1, '0');
	return decimals === 0 ? digits : `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}
