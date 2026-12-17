// @ts-check
// Pruebas de los programas de una carpeta: los de `src/programs/` de cada asignatura y los de ejemplo de toolkit.
// En la asignatura, `test/programs.test.js` es solo esto:
//
//     import { testPrograms } from '@computer-science-practice/toolkit/programming/testing.js';
//
//     testPrograms(new URL('../src/programs', import.meta.url));
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { drawMemory } from './figures/memory.js';
import { highlight, highlightLines } from './language/highlight.js';
import { splitFiles } from './language/files.js';
import { analyze, execute } from './language/index.js';

/** @typedef {{ name: string; c: string | null; pseudocode: string | null; inputs: string[] }} Program */

/** El texto de un archivo, si está. @param {string} path */
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/**
 * Los programas de una carpeta: `nombre.c` y `nombre.pseudo`, o uno de los dos, y en `nombre.in` los datos de
 * cada caso, separados por `---`. Con un idioma en el nombre (`nombre.es.c`), los datos pueden ser comunes a los dos.
 * @param {URL} folder @returns {Program[]}
 */
export function programsIn(folder) {
	const path = fileURLToPath(folder);
	const files = readdirSync(path, { recursive: true, encoding: 'utf8' }).filter((file) => /\.(c|pseudo)$/.test(file));
	return [...new Set(files.map((file) => file.replace(/\.(c|pseudo)$/, '')))].sort().map((name) => {
		const base = join(path, name);
		return {
			name,
			c: read(`${base}.c`),
			pseudocode: read(`${base}.pseudo`),
			inputs: (read(`${base}.in`) ?? read(`${base.replace(/\.(es|en)$/, '')}.in`) ?? '').split('---\n'),
		};
	});
}

/** El programa en cada lenguaje en que está. @param {Program} program @returns {[string, import('./language/ast.js').Language][]} */
export const versions = ({ c, pseudocode }) => [...(c === null ? [] : [/** @type {[string, 'c']} */ ([c, 'c'])]), ...(pseudocode === null ? [] : [/** @type {[string, 'pseudocode']} */ ([pseudocode, 'pseudocode'])])];

/** El compilador de C del sistema, si hay. */
export const compiler = ['cc', 'gcc', 'clang'].find((name) => spawnSync(name, ['--version']).status === 0);

/** Compila un programa, en uno o en varios archivos, y devuelve cómo ejecutarlo con unos datos. @param {string} source @returns {(input: string) => string} */
export function compile(source) {
	const folder = mkdtempSync(join(tmpdir(), 'programa-'));
	const files = (splitFiles(source) ?? [{ name: 'main.c', start: 0, end: source.length }]).map(({ name, start, end }) => ({ path: join(folder, name), text: source.slice(start, end) }));
	for (const { path, text } of files) writeFileSync(path, text);
	execFileSync(/** @type {string} */ (compiler), ['-std=c11', '-O0', '-ffp-contract=off', '-w', '-o', join(folder, 'main'), ...files.map(({ path }) => path).filter((path) => path.endsWith('.c'))]);
	return (input) => spawnSync(join(folder, 'main'), { input, encoding: 'utf8', timeout: 10_000 }).stdout;
}

/** Ejecuta un programa que tiene que estar bien. @param {string} source @param {import('./language/ast.js').Language} language @param {string} [input] */
export function output(source, language, input = '') {
	const { program, errors } = analyze(source, language);
	if (!program) throw errors[0];
	const result = execute(program, { input });
	if (result.error) throw result.error;
	return result.output;
}

// Los reales se comparan con los decimales que escribe C (`writeReal` escribe siempre las cifras justas); el
// salto de línea del final no cuenta.
const REAL = /-?\d+\.\d+/g;

/** @param {string} pseudocode @param {string} c @param {string} input */
function same(pseudocode, c, input) {
	const message = `con la entrada ${JSON.stringify(input)}:\n${pseudocode}\n---\n${c}`;
	assert.equal(pseudocode.trimEnd().replace(REAL, '#'), c.trimEnd().replace(REAL, '#'), message);
	const ours = pseudocode.match(REAL) ?? [];
	(c.match(REAL) ?? []).forEach((number, index) => {
		const decimals = number.split('.')[1].length;
		// Medio punto del último decimal, y un poco más por si C usa `float`.
		assert.ok(Math.abs(Number(number) - Number(ours[index])) <= 0.5 * 10 ** -decimals + Math.abs(Number(number)) * 1e-6, message);
	});
}

/** El dibujo de la memoria en cada paso: nada se sale. @param {string} source @param {import('./language/ast.js').Language} language @param {string} input */
function drawSteps(source, language, input) {
	const { program } = analyze(source, language);
	assert.ok(program);
	if (!program.compound) return;
	const { steps } = execute(program, { input, record: 60 });
	steps.forEach(({ memory }, index) => {
		assert.ok(memory);
		const svg = drawMemory(memory, 'es', steps[index - 1]?.memory ?? null);
		const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)?.map(Number) ?? [];
		for (const [, x, y, w, h] of svg.matchAll(/<rect [^>]*x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)) assert.ok(+x >= 0 && +y >= 0 && +x + +w <= width && +y + +h <= height);
		assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
	});
}

/**
 * Las pruebas de cada programa: en C da lo mismo que un compilador (si el sistema tiene uno) y en pseudocódigo, lo
 * mismo que en C; además se colorea sin perder nada y se dibuja su memoria.
 * @param {URL} folder
 */
export function testPrograms(folder) {
	const programs = programsIn(folder);
	test('hay programas que probar', () => assert.ok(programs.length > 0));
	for (const program of programs) {
		const { name, c, pseudocode, inputs } = program;
		if (c !== null) {
			test(`${name}.c: igual que el compilador`, { skip: compiler ? false : 'no hay compilador de C' }, () => {
				const run = compile(c);
				for (const input of inputs) assert.equal(output(c, 'c', input), run(input), `con la entrada ${JSON.stringify(input)}`);
			});
		}
		if (pseudocode !== null) {
			test(c === null ? `${name}: el pseudocódigo se ejecuta sin errores` : `${name}: pseudocódigo y C dan lo mismo`, () => {
				for (const input of inputs) {
					const ours = output(pseudocode, 'pseudocode', input);
					if (c !== null) same(ours, output(c, 'c', input), input);
				}
			});
		}
		test(`${name}: se colorea y se dibuja`, () => {
			for (const [source, language] of versions(program)) {
				assert.equal(highlight(source, language).map(({ text }) => text).join(''), source);
				assert.equal(highlightLines(source, language).length, source.split('\n').length);
				drawSteps(source, language, inputs[0]);
			}
		});
	}
}
