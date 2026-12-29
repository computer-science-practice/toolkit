import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from '../../src/ai/figures/tree.js';
import { walk } from '../../src/ai/game.js';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';

const draw = (/** @type {any} */ d, lang = 'es') => drawDiagram(diagramSchema.parse(d), /** @type {'es'} */ (lang));

test('árbol: la descripción y la rama podada', () => {
	const d = { tipo: 'arbol', raiz: { t: 'max', v: 3, h: [{ t: 'min', v: 3, h: [{ v: 3 }, { v: 5 }] }, { t: 'min', v: 2, h: [{ v: 2 }, { v: 9, quita: true }] }] } };
	assert.equal(draw(d).text, 'Árbol. 3 (MAX, 3): 3; 2. 3 (MIN, 3): 3; 5. 2 (MIN, 2): 2; 9 (rama podada).');
	assert.match(draw(d).svg, /ia-corte/);
	assert.match(draw({ tipo: 'arbol', raiz: { n: 'Humedad|Humidity', h: [{ n: 'sí|yes', e: 'alta|high' }] }, forma: 'caja' }, 'en').text, /Humidity: yes \(branch high\)/);
});

test('árbol: los nodos de una misma fila no se pisan', () => {
	let seed = 3;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const build = (/** @type {number} */ depth) => /** @type {any} */ ({ n: 'N'.repeat(1 + Math.floor(random() * 6)), ...(depth && random() > 0.2 ? { h: Array.from({ length: 1 + Math.floor(random() * 3) }, () => build(depth - 1)) } : {}) });
	for (let i = 0; i < 200; i++) {
		const root = build(4);
		const places = layout(root, 'es');
		/** @type {Record<number, { x: number; w: number }[]>} */
		const rows = {};
		for (const { path, depth } of walk(root)) (rows[depth] ??= []).push(places[path]);
		for (const row of Object.values(rows)) row.reduce((a, b) => (assert.ok(b.x - b.w >= a.x + a.w + 1, `se pisan en ${JSON.stringify(root)}`), b));
	}
});

test('tablero: obstáculos, camino y casillas de fuera', () => {
	const { text } = draw({ tipo: 'tablero', filas: ['S.#', '..G'], camino: [[0, 0], [0, 1], [1, 1], [2, 1]], notas: { '1,0': 2 } });
	assert.match(text, /Fila 1: S, libre, obstáculo\. Fila 2: libre, libre, G\. Camino: \(1, 1\), \(1, 2\), \(2, 2\), \(3, 2\)\. Números: \(2, 1\) 2\./);
	assert.throws(() => draw({ tipo: 'tablero', filas: ['..'], camino: [[2, 0]] }), /fuera/);
	assert.throws(() => draw({ tipo: 'tablero', filas: ['..', '.'] }), /medir lo mismo/);
});

test('red neuronal: pesos y sesgos de neuronas que existen', () => {
	const d = { tipo: 'neuronal', capas: [['x1', 'x2'], ['y']], pesos: { '0.0-0': 0.5, '0.1-0': '-1' }, sesgos: { '1.0': 1 }, notas: ['entrada|input', 'salida|output'] };
	assert.equal(draw(d).text, 'Red neuronal. Capa 1 (entrada): x1, x2. Capa 2 (salida): y. Pesos: x1 a y 0,5; x2 a y −1. Sesgos: y 1.');
	assert.throws(() => draw({ tipo: 'neuronal', capas: [['a'], ['b']], pesos: { '0.1-0': 1 } }), /No existe la neurona 0\.1/);
});

test('red de conceptos: flechas y tablas', () => {
	const d = { tipo: 'conceptos', nodos: { a: { en: [0, 1], nombre: 'cuadro|painting' }, b: { en: [0, 0], nombre: 'obra|work' } }, arcos: ['a -> b: es un|is a'], tablas: [{ en: [1, 0], titulo: 'P(A)', filas: [['sí|yes', 0.2]] }] };
	assert.equal(draw(d, 'en').text, 'Concept network. painting, work. painting → work (is a). Table P(A): yes, 0,2.');
	assert.throws(() => draw({ ...d, arcos: ['a -> c'] }), /no existe/);
	assert.throws(() => draw({ ...d, arcos: ['a, b'] }), /mal escrita/);
});

test('mapa: un grafo con la heurística, en los dos idiomas', () => {
	const { text, svg } = draw({ tipo: 'mapa', vertices: { A: [0, 0], B: [1, 0] }, aristas: 'A-B:4', heuristica: { A: 3, B: 0 }, etiquetas: { A: 'inicio|start' } }, 'en');
	assert.match(text, /Edges: A–B \(weight 4\)\. Labels: A: start\. Heuristic: A: 3, B: 0\./);
	assert.match(svg, /^<div class="grafo"><svg/);
});
