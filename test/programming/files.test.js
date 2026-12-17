// @ts-check
// Programas de C en varios archivos: cada uno se comprueba con lo que incluye, y las líneas son las del texto entero.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitFiles } from '../../src/programming/language/files.js';
import { highlight, highlightLines } from '../../src/programming/language/highlight.js';
import { analyze, execute } from '../../src/programming/language/index.js';

const HEADER = `//// pila.h
#ifndef PILA_H
#define PILA_H
typedef struct pila tPila;
tPila *crear(void);
void borrar(tPila *p);
#endif
`;
const BODY = `//// pila.c
#include <stdlib.h>
#include "pila.h"
struct pila { int cima; };
tPila *crear(void) {
  tPila *p = malloc(sizeof(tPila));
  p->cima = 0;
  return p;
}
void borrar(tPila *p) { free(p); }
`;
const main = (/** @type {string} */ body) => `//// main.c\n#include "pila.h"\nint main(void) {\n${body}\nreturn 0;\n}\n`;
const codes = (/** @type {string} */ source) => analyze(source, 'c').errors.map(({ code, line }) => [code, line]);

test('se parte por los nombres; sin ellos es un programa normal', () => {
	assert.deepEqual(splitFiles(HEADER + BODY)?.map(({ name, line }) => [name, line]), [['pila.h', 1], ['pila.c', 8]]);
	assert.equal(splitFiles('int main() { return 0; }\n//// otro.c\n'), null);
	assert.equal(splitFiles('/// main.c\n'), null);
	assert.deepEqual(splitFiles('//// main.c')?.map(({ start, end }) => [start, end]), [[11, 11]]);
});

test('da igual en qué orden estén', () => {
	const good = main('tPila *p = crear();\nborrar(p);');
	for (const source of [HEADER + BODY + good, good + HEADER + BODY, BODY + good + HEADER]) {
		const { program, errors, warnings } = analyze(source, 'c');
		assert.deepEqual([errors, warnings], [[], []]);
		assert.ok(program);
		assert.equal(execute(program).error, null);
	}
});

test('un tipo del que solo se sabe el nombre no enseña sus campos', () => {
	const at = (HEADER + BODY).split('\n').length + 2;
	assert.deepEqual(codes(HEADER + BODY + main('tPila *p = crear();\np->cima = 3;')), [['record-unknown', at + 2]]);
	assert.deepEqual(codes(HEADER + BODY + main('tPila p;')), [['record-unknown', at + 1]]);
});

test('lo que tiene static solo se ve en su archivo', () => {
	const hidden = '//// a.c\nstatic int f(void) { return 1; }\n';
	assert.deepEqual(codes(`${hidden}//// main.c\nint f(void);\nint main(void) { return f(); }`), [['prototype-only', 5]]);
	assert.deepEqual(codes(`${hidden}//// main.c\nstatic int f(void) { return 2; }\nint main(void) { return f(); }`), []);
	assert.deepEqual(codes('static int f(void) { return 1; }\nint main(void) { return f(); }'), [['outside-main', 1]]);
});

test('el prototipo tiene que ser como la función del otro archivo', () => {
	assert.deepEqual(codes('//// a.c\nint f(int n) { return n; }\n//// main.c\nint f(double n);\nint main(void) { return f(2); }'), [['prototype-mismatch', 4]]);
});

test('si falta un #include, solo sale ese error', () => {
	const source = HEADER + BODY + main('tPila *p = crear();\nborrar(p);').replace('#include "pila.h"', '');
	assert.deepEqual(codes(source).map(([code]) => code), ['needs-own-include']);
});

test('el error de un .h sale una sola vez', () => {
	assert.deepEqual(codes('//// a.h\n#define N 0.5\nint f(int v[N]);\n//// a.c\n#include "a.h"\n//// main.c\n#include "a.h"\nint main(void) { return 0; }').length, 1);
});

test('el paso a paso entra en los demás archivos, con sus líneas', () => {
	const { program } = analyze(main('tPila *p = crear();\nborrar(p);') + HEADER + BODY, 'c');
	assert.ok(program);
	const { steps } = execute(program, { record: 50 });
	assert.ok(steps.some(({ line }) => line > 15) && steps[steps.length - 1].line < 8);
});

test('el nombre de cada archivo se colorea', () => {
	const source = HEADER + BODY;
	assert.deepEqual(highlight(source, 'c').filter(({ kind }) => kind === 'file').map(({ text }) => text), ['//// pila.h', '//// pila.c']);
	assert.match(highlightLines(source, 'c')[0], /^<span class="codigo-file">\/\/\/\/ pila\.h<\/span>$/);
	assert.ok(highlight('//// pila.h', 'pseudocode').every(({ kind }) => kind !== 'file'));
});
