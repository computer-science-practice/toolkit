// @ts-check
// Tablas para completar: qué casillas son huecos y si lo escrito en cada una vale. Una casilla es un texto; si empieza por
// `?`, es un hueco y lo que sigue es su solución: `?1`. Varias soluciones, con `|`: `?0|1`. `?*` acepta cualquier cosa, y
// `?X`, un valor indiferente (X, x o -). Sin dependencias del navegador.
import { readNumber } from './numbers.js';

export const isGap = (/** @type {string} */ cell) => cell.startsWith('?');
export const answersOf = (/** @type {string} */ cell) => cell.slice(1).split('|');

const BASES = { bin: 2, hex: 16, dec: 10 };
const plain = (/** @type {string} */ value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[−–]/g, '-').replace(/\s+/g, '').toLowerCase();

/**
 * ¿Vale lo escrito en un hueco? `kind`: `bit`, `bin` y `hex` (con sus ceros de delante), `dec` o `texto`.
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
		if (kind in BASES) {
			const base = BASES[/** @type {keyof typeof BASES} */ (kind)];
			const [got, wanted] = [readNumber(value, base), readNumber(answer, base)];
			if (got && wanted) return got.num * wanted.den === wanted.num * got.den && (kind === 'dec' || got.digits.length === wanted.digits.length);
		}
		return text === plain(answer);
	});
}
