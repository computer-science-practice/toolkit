// @ts-check
// Programas de C en varios archivos. Van todos en un mismo texto, cada uno detrás de una línea con su nombre:
//
//     //// pila.h
//     …
//     //// pila.c
//     …
//     //// main.c
//
// Se hace como un compilador: cada `.c` se lee y se comprueba por su cuenta, con los `.h` que incluye, y al final
// se unen. Así, lo que falta en un archivo falta de verdad. Las líneas son siempre las del texto entero.
import { parseC } from './c.js';
import { check } from './check.js';
import { ProgramError } from './errors.js';

/** @typedef {import('./ast.js').Program} Program */
/** @typedef {import('./ast.js').Function} Function */
/**
 * @typedef {object} File
 * @property {string} name
 * @property {number} line La línea de su nombre en el texto entero.
 * @property {number} start Dónde empieza lo que lleva dentro.
 * @property {number} end
 */

const MARK = /^\/\/\/\/ +([\w-]+\.[ch])[ \t]*$/gm;

/**
 * Los archivos de un texto, si empieza con el nombre de uno; si no, `null`: es un programa normal.
 * @param {string} source @returns {File[] | null}
 */
export function splitFiles(source) {
	const marks = [...source.matchAll(MARK)];
	if (marks.length === 0 || source.slice(0, marks[0].index).trim() !== '') return null;
	return marks.map((mark, index) => ({
		name: mark[1],
		line: source.slice(0, mark.index).split('\n').length,
		start: Math.min(mark.index + mark[0].length + 1, source.length),
		end: marks[index + 1]?.index ?? source.length,
	}));
}

/** Los errores que salen cuando a un archivo le falta un `#include`. */
const MISSING_INCLUDE = ['expected', 'expected-type', 'expected-name', 'missing', 'outside-main', 'undeclared', 'undeclared-guess', 'unknown-function', 'unknown-function-guess', 'unknown-type', 'unknown-type-guess'];

/**
 * Si en la línea del error hay un nombre que está en un `.h` sin incluir, el problema es ese.
 * @param {ProgramError} error @param {string} source @param {File[]} files @param {File} file @param {Map<string, number>} included
 */
function explain(error, source, files, file, included) {
	const line = source.split('\n')[error.line - 1];
	if (error.code === 'duplicate') {
		const header = files.find(({ name, start, end }) => (included.get(name) ?? 0) > 1 && error.line > lineAt(source, start) - 1 && error.line <= lineAt(source, end));
		return header ? new ProgramError('header-twice', error, { header: header.name, file: file.name }) : error;
	}
	if (!MISSING_INCLUDE.includes(error.code) || error.line <= file.line) return error;
	for (const { name, start, end } of files) {
		if (!name.endsWith('.h') || included.has(name)) continue;
		const names = declared(source.slice(start, end));
		const found = [...line.matchAll(/[A-Za-z_]\w*/g)].find(([word]) => names.has(word));
		if (found) return new ProgramError('needs-own-include', { line: error.line, column: found.index + 1 }, { name: found[0], header: name });
	}
	return error;
}

/** Los nombres que da un `.h`: sus tipos, sus funciones, sus constantes y los valores de sus enumerados. @param {string} text */
function declared(text) {
	const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
	const words = (/** @type {RegExp} */ pattern) => [...code.matchAll(pattern)].map(([, word]) => word);
	const values = words(/\benum\b[^{;]*\{([^}]*)\}/g).flatMap((list) => list.split(',').map((value) => value.trim()));
	return new Set([...words(/\btypedef\b[^;{]*?(\w+)\s*;/g), ...words(/\}\s*(\w+)\s*;/g), ...words(/#\s*define[ \t]+(\w+)/g), ...words(/(\w+)\s*\(/g), ...values]);
}

const lineAt = (/** @type {string} */ source, /** @type {number} */ index) => source.slice(0, index).split('\n').length;

/**
 * Lee y comprueba un programa en varios archivos. @param {string} source @param {File[]} files
 * @returns {{ program: Program | null; errors: ProgramError[]; warnings: ProgramError[] }}
 */
export function analyzeFiles(source, files) {
	const repeated = files.find(({ name }, index) => files.findIndex((other) => other.name === name) !== index);
	if (repeated) throw new ProgramError('file-repeated', { line: repeated.line, column: 1 }, { file: repeated.name });

	const units = files.filter(({ name }) => name.endsWith('.c')).map((file) => {
		/** @type {Map<string, number>} */
		const included = new Map();
		try {
			return { file, included, program: parseC(source, { file, files, included }) };
		} catch (error) {
			throw error instanceof ProgramError ? explain(error, source, files, file, included) : error;
		}
	});
	const main = units.filter(({ program }) => program.main);
	if (main.length === 0) throw new ProgramError('no-main', { line: 1, column: 1 });
	if (main.length > 1) throw new ProgramError('main-twice', main[1].program.body.position, { file: main[0].file.name, other: main[1].file.name });

	/** @type {ProgramError[]} */
	const errors = [];
	/** @type {ProgramError[]} */
	const warnings = [];
	// Lo que cada archivo deja ver a los demás: las funciones y las constantes sin `static`.
	/** @type {Map<string, { made?: Function; file: string }>} */
	const shared = new Map();
	for (const { file, program } of units) {
		for (const made of [...program.functions.filter(({ body }) => body), ...program.constants]) {
			if (made.hidden) continue;
			const known = shared.get(made.name);
			if (known && known.file !== file.name) errors.push(new ProgramError('link-twice', made.position, { name: made.name, file: known.file, other: file.name }));
			else shared.set(made.name, { ...('body' in made ? { made } : {}), file: file.name });
		}
	}
	let globals = 0;
	for (const { file, included, program } of units) {
		const elsewhere = new Map([...shared].flatMap(([name, { made, file: owner }]) => (made && owner !== file.name ? [[name, made]] : [])));
		const found = check(program, { elsewhere, globals });
		globals += program.constants.length;
		const explained = found.errors.map((error) => explain(error, source, files, file, included));
		// Si falta un `#include`, lo demás de ese archivo suele venir de ahí.
		const missing = explained.find(({ code }) => code === 'needs-own-include');
		errors.push(...(missing ? [missing] : explained));
		warnings.push(...found.warnings);
	}
	const [{ program: first }] = main;
	const all = units.map(({ program }) => program);
	/** @type {Program} */
	const program = {
		...first,
		constants: all.flatMap(({ constants }) => constants),
		enums: all.flatMap(({ enums }) => enums),
		functions: all.flatMap(({ functions }) => functions),
		includes: new Set(all.flatMap(({ includes }) => [...includes])),
		warnings: [],
		compound: all.some(({ compound }) => compound),
	};
	// Lo de un `.h` sale una vez, aunque lo incluyan varios archivos.
	const once = (/** @type {ProgramError[]} */ list) => [...new Map(list.map((error) => [`${error.code} ${error.line} ${error.column}`, error])).values()];
	return { program, errors: once(errors), warnings: once(warnings).sort((a, b) => a.line - b.line || a.column - b.column) };
}
