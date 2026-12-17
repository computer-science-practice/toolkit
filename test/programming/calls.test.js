// @ts-check
// Árbol de llamadas: las llamadas que hace el programa, y un dibujo en el que nada se tapa.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { callTree, drawCalls } from '../../src/programming/figures/calls.js';
import * as interpreter from '../../src/programming/language/index.js';

/** @typedef {import('../../src/programming/language/run.js').Made} Made */

/** @param {string} functions @param {string} body */
const c = (functions, body) => `#include <stdio.h>\n#include <stdlib.h>\ntypedef struct node { int value; struct node *next; } tNode;\n${functions}\nint main() {\n${body}\nreturn 0;\n}\n`;
const FIB = 'int fib(int n) {\nif (n < 2) return n;\nreturn fib(n - 1) + fib(n - 2);\n}';
const HANOI = "void move(int n, char a, char b, char c) {\nif (n > 0) { move(n - 1, a, c, b); move(n - 1, c, b, a); }\n}";

/** El árbol en una línea: `f(2)=1[f(1)=1 f(0)=0]`. @param {Made} call @returns {string} */
const short = ({ name, args, result, calls }) => `${name}(${args.join(',')})${result === null ? '' : `=${result}`}${calls.length ? `[${calls.map(short).join(' ')}]` : ''}`;
/** @param {string} source @param {{ name?: string; input?: string; time?: number }} [options] @param {'c' | 'pseudocode'} [language] */
const tree = (source, options = {}, language = 'c') => short(callTree(source, language, options, interpreter));
/** @param {string} source @param {import('../../src/programming/figures/calls.js').Options} [options] @param {'es' | 'en'} [lang] */
const draw = (source, options = {}, lang = 'es') => drawCalls(source, 'c', lang, options, interpreter);
const count = (/** @type {string} */ svg, /** @type {RegExp} */ pattern) => [...svg.matchAll(pattern)].length;

test('las llamadas, en orden, con lo que reciben y lo que devuelven', () => {
	assert.equal(tree(c(FIB, 'printf("%d", fib(3));')), 'fib(3)=2[fib(2)=1[fib(1)=1 fib(0)=0] fib(1)=1]');
	assert.equal(tree(c(HANOI, "move(1, 'A', 'B', 'C');")), "move(1,'A','B','C')[move(0,'A','C','B') move(0,'C','B','A')]");
	// Lo que se calcula antes de llamar no cuelga de la llamada.
	assert.equal(tree(c('int f(int n) { return n <= 0 ? 0 : f(f(n - 1)); }'.replace(/return .*/, 'if (n <= 0) return 0; return f(f(n - 1)); }'), 'f(1);')), 'f(1)=0[f(0)=0 f(0)=0]');
});

test('vectores, punteros y parámetros de salida salen con su nombre', () => {
	assert.equal(tree(c('int sum(int v[], int n) { if (n == 0) return 0; return v[n - 1] + sum(v, n - 1); }', 'int v[2] = { 3, 4 }; printf("%d", sum(v, 2));')), 'sum(v,2)=7[sum(v,1)=3[sum(v,0)=0]]');
	assert.equal(tree(c('int length(tNode *l) { if (l == NULL) return 0; return 1 + length(l->next); }', 'tNode a = { 5, NULL }; printf("%d", length(&a));')), 'length(l)=1[length(NULL)=0]');
	const pseudo = 'action count(in n: integer, inout total: integer)\nif n > 0 then\ntotal := total + 1;\ncount(n - 1, total);\nend if\nend action\nalgorithm a\nvar\nt: integer;\nend var\nt := 0;\ncount(2, t);\nend algorithm\n';
	assert.equal(tree(pseudo, {}, 'pseudocode'), 'count(2,total)[count(1,total)[count(0,total)]]');
});

test('entran las que se llaman en círculo y no las auxiliares', () => {
	const mutual = c('int isOdd(int n);\nint isEven(int n) { if (n == 0) return 1; return isOdd(n - 1); }\nint isOdd(int n) { if (n == 0) return 0; return isEven(n - 1); }', 'isEven(2); isOdd(1);');
	assert.equal(tree(mutual, { name: 'isEven' }), 'isEven(2)=1[isOdd(1)=1[isEven(0)=1]]');
	assert.throws(() => tree(mutual), /hay 2 funciones recursivas/);
	const helpers = c('int less(int n) { return n - 1; }\nint down(int n) { if (n == 0) return 0; return down(less(n)); }\nint start(int n) { return down(n); }', 'start(1); start(2);');
	assert.equal(tree(helpers), 'down(1)=0[down(0)=0]');
	assert.equal(tree(helpers, { time: 2 }), 'down(2)=0[down(1)=0[down(0)=0]]');
	assert.throws(() => tree(helpers, { time: 3 }), /no llama 3 veces/);
	assert.throws(() => tree(helpers, { name: 'start' }), /no es una función recursiva/);
});

test('un programa que falla o un árbol demasiado grande no se dibujan', () => {
	assert.throws(() => tree(c('int f(int n) { return f(n - 1); }', 'f(1);')), /too-deep/);
	assert.throws(() => tree(c(FIB, 'fib(7);')), /hace 41 llamadas y caben 31/);
	assert.throws(() => draw(c(FIB, 'fib(3);'), { resalta: 'fib(9)' }), /"fib\(9\)" no está/);
	assert.throws(() => draw(c(FIB, 'fib(3);'), /** @type {any} */ ({ resaltar: 'fib(1)' })), /no existe la opción "resaltar"/);
});

test('guardar las llamadas no cambia lo que hace el programa', () => {
	const { program } = interpreter.analyze(readFileSync(new URL('./programs/recursion.c', import.meta.url), 'utf8'), 'c');
	assert.ok(program);
	const [plain, kept] = [interpreter.execute(program), interpreter.execute(program, { calls: true })];
	assert.equal(plain.output, kept.output);
	assert.deepEqual(plain.calls, []);
	assert.ok(kept.calls.length > 12);
});

test('nada se tapa ni se sale, con una línea o con dos', () => {
	const programs = [
		...[0, 1, 2, 3, 4, 5, 6].map((n) => /** @type {const} */ ([c(FIB, `fib(${n});`), 2 * [1, 1, 2, 3, 5, 8, 13][n] - 1])),
		...[0, 1, 2, 3, 4].map((n) => /** @type {const} */ ([c(HANOI, `move(${n}, 'A', 'B', 'C');`), 2 ** (n + 1) - 1])),
		/** @type {const} */ ([c('int cut(int n, int k) { if (n <= 0) return 100000 * k; if (k == 2) return cut(n - 3, 0); return cut(n - 1, 0) + cut(n - 2, 2) + cut(n - 9, 1); }', 'cut(3, 1);'), 11]),
	];
	for (const [source, calls] of programs) {
		const svg = draw(source);
		const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)?.map(Number) ?? [];
		const boxes = [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)].map(([, x, y, w, h]) => [+x, +y, +x + +w, +y + +h]);
		assert.equal(boxes.length, calls);
		assert.equal(count(svg, /<li>/g), calls);
		assert.equal(count(svg, /<path /g), calls - 1);
		for (const [left, top, right, bottom] of boxes) assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height);
		boxes.forEach((a, index) => boxes.slice(index + 1).forEach((b) => assert.ok(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1], `${a} y ${b}`)));
		assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
	}
});

test('el dibujo: resaltadas, casos base, cuentas y la misma información en una lista', () => {
	const source = c(FIB, 'fib(4);');
	const svg = draw(source, { resalta: 'fib(2)' });
	assert.equal(count(svg, /llamadas-resaltada/g), 2);
	assert.equal(count(svg, /llamadas-base/g), 5);
	assert.match(svg, /9 llamadas · 4 niveles · fib\(2\): 2 veces · Borde discontinuo: caso base/);
	assert.match(svg, /<ul class="sr-only"><li>fib\(4\), devuelve 3<ul><li>fib\(3\), devuelve 2<ul>/);
	assert.match(draw(source, {}, 'en'), /9 calls · 4 levels · Dashed border: base case/);
	const hidden = draw(source, { resultados: false, cuenta: false, resalta: 'fib(2)' });
	assert.doesNotMatch(hidden, /→|devuelve|9 llamadas|2 veces/);
	assert.match(draw(c(FIB, 'fib(1);')), /1 llamada · 1 nivel ·/);
});
