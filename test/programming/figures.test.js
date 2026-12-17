// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeFlow, drawFlow } from '../../src/programming/figures/flow.js';
import { memoryAt } from '../../src/programming/figures/memory.js';
import { pairLines } from '../../src/programming/figures/parallel.js';
import { drawTrace, traceRows } from '../../src/programming/figures/trace.js';
import * as interpreter from '../../src/programming/language/index.js';

const text = (/** @type {string} */ value) => ({ es: value, en: value });
const steps = [
	{ entrada: text('Leer n') },
	{ si: text('¿Es par?'), entonces: [{ accion: text('Partir') }], sino: [{ mientras: text('¿Queda?'), hacer: [{ accion: text('Restar') }] }] },
	{ si: text('¿Sobra?'), entonces: [{ repetir: [{ accion: text('Tirar') }], mientras: text('¿Más?') }] },
	{ salida: text('Escribir "n" & más') },
];

/** Los rectángulos que ocupan las figuras de un diagrama. @param {string} svg */
function boxes(svg) {
	const shapes = [...svg.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)].map(([, x, y, w, h]) => [+x, +y, +x + +w, +y + +h]);
	for (const [, d] of svg.matchAll(/<g class="flujo-(?:dato|pregunta)"><path d="([^"]+)"/g)) {
		const points = [...d.matchAll(/([\d.-]+) ([\d.-]+)/g)].map(([, x, y]) => [+x, +y]);
		const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
		shapes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
	}
	return shapes;
}

test('en un diagrama, nada se sale del dibujo ni tapa otra cosa', () => {
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		const svg = drawFlow(steps, lang);
		const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)?.map(Number) ?? [];
		const shapes = boxes(svg);
		assert.equal(shapes.length, 11);
		for (const [left, top, right, bottom] of shapes) assert.ok(left >= 0 && top >= 0 && right <= width && bottom <= height);
		for (const [, d] of svg.matchAll(/flujo-linea" d="([^"]+)"/g)) {
			for (const [, x, y] of d.matchAll(/([\d.-]+) ([\d.-]+)/g)) assert.ok(+x >= 0 && +x <= width && +y >= 0 && +y <= height);
		}
		shapes.forEach((a, index) => shapes.slice(index + 1).forEach((b) => assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${a} y ${b}`)));
	}
});

test('el diagrama se describe con palabras', () => {
	assert.equal(describeFlow([{ entrada: text('Leer n') }, { accion: text('Sumar 1') }], 'es'), 'Diagrama de flujo. Inicio. Entrada: Leer n. Acción: Sumar 1. Fin.');
	assert.match(describeFlow(steps, 'es'), /Pregunta: ¿Es par\? Si la respuesta es sí: \[Acción: Partir\.\] Si es no: \[Pregunta: ¿Queda\? Mientras/);
	assert.match(drawFlow(steps, 'es'), /Escribir &quot;n&quot; &amp; más/);
});

test('un diagrama mal escrito no se dibuja', () => {
	assert.throws(() => drawFlow([], 'es'));
	assert.throws(() => drawFlow([{ si: text('¿Es par?'), entonces: [] }], 'es'));
	assert.throws(() => drawFlow([/** @type {any} */ ({ accion: { es: 'Solo español' } })], 'en'));
	assert.throws(() => drawFlow([/** @type {any} */ ({ acción: text('Mal escrito') })], 'es'));
});

test('los grupos del código en paralelo cubren los dos programas', () => {
	const { pseudocode, c, rows } = pairLines(['a', 'b'], ['x', 'y', 'z'], '0:1 2:2', 'prueba');
	assert.equal(rows, 2);
	assert.deepEqual(pseudocode, [{ number: 1, lines: [] }, { number: 2, lines: ['a', 'b'] }]);
	assert.deepEqual(c, [{ number: 1, lines: ['x'] }, { number: 2, lines: ['y', 'z'] }]);
	assert.throws(() => pairLines(['a'], ['x', 'y'], '1:1', 'prueba'), /suman 1 líneas de C y el programa tiene 2/);
	assert.throws(() => pairLines(['a'], ['x'], '1-1', 'prueba'));
});

test('la tabla de seguimiento enseña las variables después de cada línea', () => {
	const source = '#include <stdio.h>\nint main(void) {\n  int a = 2, b;\n  b = a;\n  a = 5;\n  printf("%d\\n", b);\n  return 0;\n}\n';
	const { names, rows } = traceRows(source, 'c');
	assert.deepEqual(names, ['a', 'b']);
	const seen = rows.map(({ line, values, output }) => [line, ...values.map(({ value, changed }) => `${value}${changed ? '*' : ''}`), output]);
	assert.deepEqual(seen, [[3, '2*', 'null', ''], [4, '2', '2*', ''], [5, '5*', '2', ''], [6, '5', '2', '2\n'], [7, '5', '2', '']]);
	assert.match(drawTrace(source, 'c', 'es'), /sin valor/);
	assert.throws(() => traceRows('#include <stdio.h>\nint main(void) { int a; printf("%d", a); return 0; }', 'c'));
});

test('el dibujo de la memoria se describe con palabras', () => {
	const source = '#include <stdio.h>\nvoid zero(int *p) {\n*p = 0;\n}\nint main() {\nint a = 5, v[2] = { 1 };\nchar c;\nzero(&a);\nreturn 0;\n}';
	assert.match(memoryAt(source, 'c', 'es', { line: 3 }, interpreter), /aria-label="Memoria\. main: a = 5; v = \[1, 0\]; c = sin valor\. zero: p = apunta a a\."/);
	assert.throws(() => memoryAt(source, 'c', 'es', { line: 3, time: 2 }, interpreter), /no pasa 2 veces/);
});

test('memoria: en una lista doble, los nodos salen en orden y las flechas de vuelta van por encima', () => {
	const source = `#include <stdio.h>
#include <stdlib.h>
typedef struct node { int item; struct node *next; struct node *prev; } tNode;
int main() {
tNode *first = malloc(sizeof(tNode)), *last = malloc(sizeof(tNode)), *fresh = malloc(sizeof(tNode));
first->item = 3; first->prev = NULL; first->next = last;
last->item = 8; last->next = NULL; last->prev = first;
fresh->item = 5; fresh->next = last; fresh->prev = first;
printf("%d", fresh->item);
free(first); free(last); free(fresh);
return 0;
}
`;
	const svg = memoryAt(source, 'c', 'es', { line: 9 }, interpreter);
	const at = (/** @type {string} */ value) => [...(new RegExp(`x="([\\d.]+)" y="([\\d.]+)" text-anchor="middle">${value}<`).exec(svg) ?? [])].slice(1).map(Number);
	const [three, eight, five] = [at('3'), at('8'), at('5')];
	assert.ok(three[0] < eight[0] && three[1] === eight[1] && five[1] > three[1]);
	// La de vuelta, con esquinas: sale por la derecha y entra por arriba.
	assert.equal((svg.match(/Q/g) ?? []).length, 3);
	assert.doesNotMatch(svg, /NaN|undefined|="-|[ML ]-\d/);
});
