// @ts-check
// Tablas para completar: qué casillas son huecos y si lo escrito en cada una vale. Una casilla es un texto; si empieza por
// `?`, es un hueco y lo que sigue es su solución: `?1`. Varias soluciones, con `|`: `?0|1`. `?*` acepta cualquier cosa, y
// `?X`, un valor indiferente (X, x o -). Sin dependencias del navegador.
import { checkValue, readValue, sameList } from '../ai/numbers.js';
import { readNumber } from './numbers.js';

export const isGap = (/** @type {string} */ cell) => cell.startsWith('?');
export const answersOf = (/** @type {string} */ cell) => cell.slice(1).split('|');

const BASES = { bin: 2, hex: 16, dec: 10 };
const plain = (/** @type {string} */ value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[−–]/g, '-').replace(/\s+/g, '').toLowerCase();
/** La coma y el punto valen igual entre dos cifras: 1,01 y 1.01. */
const oneComma = (/** @type {string} */ text) => text.replace(/(\d)\.(?=\d)/g, '$1,');

/** Un entero en decimal, o en hexadecimal con `0x` o `h`. @param {string} text */
function integerOf(text) {
	const m = /^(-?)(?:0x([\da-f]+)|(\d[\da-f]*)h|(\d+))$/.exec(text);
	return m && (m[1] ? -1n : 1n) * BigInt(m[4] ?? `0x${m[2] ?? m[3]}`);
}

/**
 * ¿Vale lo escrito en un hueco? `kind`: `bit`, `bin` y `hex` (con sus ceros de delante), `dec`, `num` (un número; si no es entero,
 * con un 1 % de margen), `lista` (nombres en orden), `conjunto` (en cualquier orden), `valor` (un entero, en decimal o en hexadecimal con `0x`), `valor` (un entero, en decimal o en hexadecimal con `0x`) o `texto`.
 * @param {string} value
 * @param {string} cell
 * @param {string} [kind]
 */
export function checkCell(value, cell, kind = 'bit') {
	const text = plain(value);
	if (!text) return false;
	return answersOf(cell).some((answer) => {
		if (answer === '*') return true;
		if (/^x$/i.test(answer)) return ['x', '-', '*'].includes(text);
		if (kind === 'lista' || kind === 'conjunto') return sameList(value, answer, kind === 'lista');
		if (kind === 'num') {
			const wanted = readValue(answer);
			if (wanted !== null) return checkValue(value, wanted).correct;
		}
		if (kind === 'valor') {
			const [got, wanted] = [integerOf(text), integerOf(plain(answer))];
			if (got !== null && wanted !== null) return got === wanted;
		}
		if (kind in BASES) {
			const base = BASES[/** @type {keyof typeof BASES} */ (kind)];
			const [got, wanted] = [readNumber(value, base), readNumber(answer, base)];
			if (got && wanted) return got.num * wanted.den === wanted.num * got.den && (kind === 'dec' || got.digits.length === wanted.digits.length);
		}
		return oneComma(text) === oneComma(plain(answer));
	});
}
