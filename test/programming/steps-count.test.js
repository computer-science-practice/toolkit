// @ts-check
// Recuento de pasos: lo que se cuenta, la fórmula comprobada y los dos dibujos.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { counter, drawGrowth, drawSteps } from '../../src/programming/figures/steps.js';

/** Un programa que lee n, y una opción, y prepara un vector: eso no cuenta. @param {string} functions @param {string} call */
const c = (functions, call) => `#include <stdio.h>\n${functions}\nint main() {\nint v[1100], n, k = 0, i;\nscanf("%d %d", &n, &k);\nfor (i = 0; i < n; i++) { v[i] = i; if (k == 1) v[i] = n - i; }\n${call}\nreturn 0;\n}\n`;
const SUM = `int sum(int v[], int n) {
  int total = 0;
  int i = 0;
  while (i < n) {
    total = total + v[i];
    i++;
  }
  return total;
}`;
const LINEAR = 'int find(int v[], int n, int x) {\nint i;\nfor (i = 0; i < n; i++) {\nif (v[i] == x) return i;\n}\nreturn -1;\n}';
const BINARY = 'int find(int v[], int n, int x) {\nint low = 0, high = n - 1, middle;\nwhile (low <= high) {\nmiddle = (low + high) / 2;\nif (v[middle] == x) return middle;\nif (v[middle] < x) low = middle + 1;\nelse high = middle - 1;\n}\nreturn -1;\n}';
const SORT = `void swap(int *a, int *b) {
  int kept = *a;
  *a = *b;
  *b = kept;
}
void sort(int v[], int n) {
  int i, j;
  for (i = 1; i < n; i++) {
    for (j = i; j > 0 && v[j - 1] > v[j]; j--) {
      swap(&v[j - 1], &v[j]);
    }
  }
}`;

const total = (/** @type {string} */ source, /** @type {number} */ n, /** @type {{ name?: string; input?: string }} */ options = {}) => counter(source, 'c', options).count(n).total;
/** Las filas de la tabla: lo que pone cada celda. @param {string} html */
const rows = (html) => [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map(([, row]) => [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map(([, cell]) => cell.replace(/<[^>]+>/g, '').trim()));
const count = (/** @type {string} */ html, /** @type {RegExp} */ pattern) => [...html.matchAll(pattern)].length;

test('cada instrucción y cada condición es un paso; lo de fuera de la función no cuenta', () => {
	const program = c(SUM, 'printf("%d", sum(v, n));');
	for (const n of [0, 1, 7, 100]) assert.equal(total(program, n), 3 * n + 4);
	assert.deepEqual([...counter(program, 'c', {}).count(4).counts], [[3, 1], [4, 1], [5, 5], [6, 4], [7, 4], [9, 1]]);
	// El `for`: empezar, n + 1 condiciones y n incrementos; y la condición de dentro.
	assert.equal(total(c(LINEAR, 'find(v, n, -5);'), 6), 1 + 7 + 6 + 6 + 1);
	assert.equal(total(c('int f(int n) { for (;;) { n--; if (n < 0) break; } return n; }', 'f(n);'), 0), 4);
	assert.equal(total(c('int f(int n) { do { n--; } while (n > 0); return n; }', 'f(n);'), 5), 11);
});

test('cuentan las funciones a las que llama, y todas las llamadas de una recursiva', () => {
	// Con el vector al revés, cada comprobación lleva a un cambio: 3 pasos más.
	const program = c(SORT, 'sort(v, n);');
	const swaps = (/** @type {number} */ n) => (n * (n - 1)) / 2;
	for (const n of [2, 3, 10]) {
		const outer = 1 + n + (n - 1);
		assert.equal(total(program, n, { name: 'sort', input: '{n} 1' }), outer + (n - 1) * 2 + swaps(n) * 6);
		assert.equal(total(program, n, { name: 'sort', input: '{n} 0' }), outer + (n - 1) * 2);
	}
	assert.equal(total(c('int fact(int n) {\nif (n <= 1) return 1;\nreturn n * fact(n - 1);\n}', 'fact(n); fact(0);'), 5), 12);
	assert.throws(() => total(program, 3), /el programa tiene 2 funciones/);
	assert.throws(() => total(program, 3, { name: 'other' }), /no tiene ninguna función "other"/);
	assert.throws(() => total(program, 3, { name: 'sort', input: '5' }), /falta "\{n\}"/);
	assert.throws(() => total(c(SUM, 'if (n > 5) sum(v, n);'), 3), /con n = 3 no se llama/);
});

test('la tabla: una fila por línea, con los totales y la fórmula', () => {
	const html = drawSteps(c(SUM, 'sum(v, n);'), 'c', 'es', { tamanos: [4, 8, 16], formula: '3n + 4' });
	const table = rows(html);
	assert.deepEqual(table[0], ['Línea', 'n = 4', 'n = 8', 'n = 16']);
	assert.deepEqual(table[4], ['while (i &lt; n) {', '5', '9', '17']);
	assert.deepEqual(table[9], ['}', '', '', '']);
	assert.deepEqual(table.at(-1), ['Pasos', '16', '28', '52']);
	assert.equal(table.length, 1 + 9 + 1);
	assert.match(html, /class="katex/);
	// Una línea a la que no se llega sale con 0, no vacía.
	assert.deepEqual(rows(drawSteps(c(LINEAR, 'find(v, n, 0);'), 'c', 'es', { tamanos: [4] }))[6], ['return -1;', '0']);
	// Con las funciones a las que llama, en el orden del programa.
	assert.equal(count(drawSteps(c(SORT, 'sort(v, n);'), 'c', 'en', { funcion: 'sort', tamanos: [4], entrada: '{n} 1' }), /<tbody>/g), 2);
});

test('una fórmula que no cuadra no se publica', () => {
	const program = c(SUM, 'sum(v, n);');
	const table = (/** @type {Partial<import('../../src/programming/figures/steps.js').TableOptions>} */ options) => () => drawSteps(program, 'c', 'es', { tamanos: [4, 8], ...options });
	assert.throws(table({ formula: '3n + 5' }), /con n = 4, "3n \+ 5" da 17 y se han contado 16/);
	// Acierta en los tamaños de la tabla, pero no en los de en medio.
	assert.throws(table({ formula: '3n + 4 + (n-4)(n-8)' }), /con n = 5/);
	assert.throws(table({ formula: 'raiz(n - 5)' }));
	assert.throws(table({ tamanos: [] }), /faltan los tamaños/);
	assert.throws(table({ tamanos: [1, 1000], formula: '3n + 4' }), /demasiados tamaños/);
	assert.throws(table({ oculta: [5] }), /no se puede ocultar "5"/);
	assert.throws(table({ oculta: ['formula'] }), /no se puede ocultar "formula"/);
	assert.throws(table(/** @type {any} */ ({ tamaños: [3] })), /no existe la opción "tamaños"/);
	const halves = c('int halves(int n) {\nint times = 0;\nwhile (n > 1) {\nn = n / 2;\ntimes++;\n}\nreturn times;\n}', 'halves(n);');
	assert.throws(() => drawSteps(halves, 'c', 'es', { tamanos: [4, 8], formula: '3log(n; 2) + 3' }), /con n = 5/);
	assert.match(drawSteps(halves, 'c', 'es', { tamanos: [4, 8, 1024], formula: '3log(n; 2) + 3', soloEsos: true }), /33/);
});

test('lo que se oculta no está en la página', () => {
	const program = c(SUM, 'sum(v, n);');
	const html = drawSteps(program, 'c', 'es', { tamanos: [4, 50], formula: '3n + 4', oculta: [50, 'total', 'formula'] });
	assert.doesNotMatch(html, /154|>51<|>16<|3\\,n/);
	assert.deepEqual(rows(html)[4], ['while (i &lt; n) {', '5', '?']);
	assert.deepEqual(rows(html).at(-1), ['Pasos', '?', '?']);
});

test('en pseudocódigo también', () => {
	const source = 'function sum(n: integer): integer\nvar\ni, total: integer;\nend var\ntotal := 0;\nfor i := 1 to n do\ntotal := total + i;\nend for\nreturn total;\nend function\n\nalgorithm a\nvar\nn: integer;\nend var\nn := readInteger();\nwriteInteger(sum(n));\nend algorithm\n';
	const table = rows(drawSteps(source, 'pseudocode', 'es', { tamanos: [3, 6], formula: '2n + 4' }));
	assert.deepEqual(table.slice(5, 8), [['total := 0;', '1', '1'], ['for i := 1 to n do', '5', '8'], ['total := total + i;', '3', '6']]);
	assert.deepEqual(table.at(-2), ['end function', '', '']);
});

test('la gráfica: líneas, marcas y datos', () => {
	const linear = { source: c(LINEAR, 'find(v, n, -5);'), language: /** @type {const} */ ('c'), etiqueta: { es: 'Lineal', en: 'Linear' } };
	const binary = { source: c(BINARY, 'find(v, n, -5);'), language: /** @type {const} */ ('c'), etiqueta: 'Binaria' };
	const svg = drawGrowth([linear, binary], 'es', { hasta: 32 });
	assert.equal(count(svg, /class="crecimiento-linea"/g), 2);
	assert.equal(count(svg, /class="crecimiento-nombre"/g), 2);
	assert.match(svg, /Lineal: n = 1, 6; n = 32, 99\. Binaria: n = 1, /);
	assert.deepEqual(rows(svg).at(-1)?.slice(0, 2), ['32', '99']);
	const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)?.map(Number) ?? [];
	for (const [, d] of svg.matchAll(/crecimiento-linea" d="([^"]+)"/g)) for (const [, x, y] of d.matchAll(/([\d.-]+) ([\d.-]+)/g)) assert.ok(+x >= 0 && +x <= width && +y >= 0 && +y <= height);
	assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
	// Dos líneas que acaban juntas: los nombres van a la leyenda.
	const together = drawGrowth([linear, { ...linear, etiqueta: 'Otra' }], 'en', { hasta: 10, datos: false });
	assert.equal(count(together, /class="crecimiento-nombre"/g), 0);
	assert.match(together, /crecimiento-leyenda.*Linear.*Otra/s);
	assert.doesNotMatch(together, /<details>/);
	assert.throws(() => drawGrowth([], 'es', { hasta: 10 }), /caben de 1 a 4/);
	assert.throws(() => drawGrowth([linear], 'es', { hasta: 1 }), /mayor que "desde"/);
	assert.throws(() => drawGrowth([{ ...linear, etiqueta: '' }], 'es', { hasta: 9 }), /falta "etiqueta"/);
});
