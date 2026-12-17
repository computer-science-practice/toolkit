// @ts-check
// Las funciones de las bibliotecas de C que están disponibles: en qué archivo se declaran, qué reciben y
// qué devuelven. Las ejecuta `run.js`.
import { C, pointerC, VOID } from './types.js';

/** @typedef {import('./types.js').Type} Type */

const TEXT = pointerC(C.char);
const READ_TEXT = pointerC(C.char, true);
const ANY = pointerC(VOID);

/** @type {Record<string, { header: string; takes: Type[]; gives: Type }>} */
export const LIBRARY = {
	strlen: { header: 'string.h', takes: [READ_TEXT], gives: C.int },
	strcpy: { header: 'string.h', takes: [TEXT, READ_TEXT], gives: TEXT },
	strcat: { header: 'string.h', takes: [TEXT, READ_TEXT], gives: TEXT },
	strcmp: { header: 'string.h', takes: [READ_TEXT, READ_TEXT], gives: C.int },
	toupper: { header: 'ctype.h', takes: [C.int], gives: C.int },
	tolower: { header: 'ctype.h', takes: [C.int], gives: C.int },
	isalpha: { header: 'ctype.h', takes: [C.int], gives: C.int },
	isdigit: { header: 'ctype.h', takes: [C.int], gives: C.int },
	isspace: { header: 'ctype.h', takes: [C.int], gives: C.int },
	isupper: { header: 'ctype.h', takes: [C.int], gives: C.int },
	islower: { header: 'ctype.h', takes: [C.int], gives: C.int },
	malloc: { header: 'stdlib.h', takes: [C.int], gives: ANY },
	realloc: { header: 'stdlib.h', takes: [ANY, C.int], gives: ANY },
	free: { header: 'stdlib.h', takes: [ANY], gives: VOID },
	abs: { header: 'stdlib.h', takes: [C.int], gives: C.int },
	getchar: { header: 'stdio.h', takes: [], gives: C.int },
	assert: { header: 'assert.h', takes: [C.int], gives: VOID },
	fgets: { header: 'stdio.h', takes: [TEXT, C.int, ANY], gives: TEXT },
};

const between = (/** @type {number} */ code, /** @type {string} */ from, /** @type {string} */ to) => code >= from.charCodeAt(0) && code <= to.charCodeAt(0);
const lower = (/** @type {number} */ code) => between(code, 'a', 'z');
const upper = (/** @type {number} */ code) => between(code, 'A', 'Z');

/** Las que reciben un carácter. Las que preguntan dan 1 o 0. @type {Record<string, (code: number) => number>} */
export const CHARACTERS = {
	toupper: (code) => (lower(code) ? code - 32 : code),
	tolower: (code) => (upper(code) ? code + 32 : code),
	isalpha: (code) => Number(lower(code) || upper(code)),
	isdigit: (code) => Number(between(code, '0', '9')),
	isspace: (code) => Number(code === 32 || (code >= 9 && code <= 13)),
	isupper: (code) => Number(upper(code)),
	islower: (code) => Number(lower(code)),
};
