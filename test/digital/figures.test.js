import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';

const draw = (/** @type {any} */ d, lang = 'es') => drawDiagram(diagramSchema.parse(d), /** @type {'es'} */ (lang));

test('circuito de una función: una puerta por operación, sin repetir las iguales', () => {
	const { svg, text } = draw({ tipo: 'circuito', variables: ['a', 'b', 'c'], funciones: { f: "a'b + a'c" } });
	assert.equal(text, 'Circuito con puertas lógicas. Puerta 1: NOT con entrada a. Puerta 2: AND con entradas puerta 1 y b. Puerta 3: AND con entradas puerta 1 y c. Puerta 4: OR con entradas puerta 2 y puerta 3. f es la salida de la puerta 4.');
	assert.equal(svg.match(/dig-union/g)?.length, 1);
	const nand = draw({ tipo: 'circuito', variables: ['a', 'b'], funciones: { f: "(ab)'" }, negadas: true }, 'en').text;
	assert.match(nand, /Gate 1: NAND with inputs a and b\. f is the output of gate 1\./);
});

test('funciones intermedias', () => {
	const { svg } = draw({ tipo: 'circuito', variables: ['a', 'b'], funciones: { x: 'ab', f: "x + a'" }, salidas: ['f'] });
	assert.match(svg, />x<\/text>/);
});

test('circuito con bloques: errores de los cables', () => {
	const base = { tipo: 'circuito', descripcion: 'x', piezas: { x: { tipo: 'entrada', en: [0, 0] }, r: { tipo: 'bloque', nombre: 'R', izquierda: ['e:E'], derecha: ['s:S'], reloj: true, en: [1, 0] }, y: { tipo: 'salida', en: [2, 0] } } };
	assert.match(draw({ ...base, cables: [{ de: 'x', a: 'r.e', bits: 8 }, 'r.s > y'] }).svg, /dig-bus/);
	assert.throws(() => draw({ ...base, cables: ['x > r.q'] }), /no dice bien el pin/);
	assert.throws(() => draw({ ...base, cables: ['z > r.e'] }), /no existe la pieza/);
	assert.throws(() => draw({ ...base, cables: ['x > r.e', 'r.s > r.e'] }), /llegan dos cables/);
	assert.throws(() => draw({ tipo: 'circuito', piezas: base.piezas }), /descripcion/);
});

test('mapa de Karnaugh: los grupos que dan la vuelta se abren por el borde', () => {
	const { svg, text } = draw({ tipo: 'karnaugh', variables: ['a', 'b', 'c', 'd'], unos: [0, 2, 8, 10], indiferentes: [5], grupos: ["b'd'"] });
	assert.equal(svg.match(/dig-relleno/g)?.length, 4);
	assert.equal(text, "Mapa de Karnaugh de a, b, c, d. Unos en 0000, 0010, 1000, 1010. Indiferentes en 0101. Grupos: b'd'.");
	assert.throws(() => draw({ tipo: 'karnaugh', variables: ['a', 'b'], unos: [], grupos: ['a+b'] }), /no es un producto/);
});

test('cronograma', () => {
	const { text } = draw({ tipo: 'cronograma', ciclos: 4, senales: [{ nombre: 'D', v: '01.0' }, { nombre: 'R', bus: true, v: ['0A', '.', '?', '1'] }] });
	assert.equal(text, 'Cronograma de 4 ciclos. D: 0 1 1 0. R: 0A, 0A, ?, 1.');
	assert.throws(() => draw({ tipo: 'cronograma', ciclos: 1, senales: [{ nombre: 'R', bus: true, v: ['un valor larguísimo'] }] }), /no cabe/);
});

test('grafo de estados: Moore, Mealy y arcos que se juntan', () => {
	const moore = draw({ tipo: 'grafo', estados: { E0: { salida: '0' }, E1: { salida: '1' } }, arcos: [{ de: 'E0', a: 'E1', si: '01' }, { de: 'E0', a: 'E1', si: '11' }, { de: 'E1', a: 'E1' }] }, 'en');
	assert.equal(moore.text, 'State graph. It starts at E0. E0 (output 0): on 01, 11 goes to E1. E1 (output 1): stays.');
	assert.match(draw({ tipo: 'grafo', estados: { A: {} }, arcos: [{ de: 'A', a: 'A', si: '1', salida: '0' }] }).text, /con 1\/0 se queda/);
});

test('diagrama ASM', () => {
	const { text, svg } = draw({ tipo: 'asm', nodos: { a: { texto: 'E0\nR ← 0', en: [0, 0] }, p: { tipo: 'pregunta', texto: 'x', en: [0, 1] } }, flujos: [['a', 'p'], { de: 'p', a: 'a', guarda: '0' }] });
	assert.match(text, /x: si 0, pasa a E0/);
	assert.doesNotMatch(svg, /\[0\]/);
});
