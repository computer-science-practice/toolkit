import assert from 'node:assert/strict';
import { test } from 'node:test';
import figura from '../src/figures/index.js';
import { dibujarGrafo } from '../src/figures/grafos/dibujo.js';
import { leerAristas, leerGrafo } from '../src/figures/grafos/grafo.js';

const vertices = { A: [0, 0], B: [1, 0], C: [1, 1] };

test('aristas: con y sin peso, lazos y errores', () => {
	assert.deepEqual(leerAristas('A-B:4 B-C C-C:2.5'), [{ de: 'A', a: 'B', peso: 4 }, { de: 'B', a: 'C' }, { de: 'C', a: 'C', peso: 2.5 }]);
	assert.deepEqual(leerAristas(''), []);
	assert.throws(() => leerAristas('A B'), /mal escrita/);
	assert.throws(() => leerGrafo({ vertices, aristas: 'A-Z' }), /no existe/);
});

test('descripción para quien no ve el dibujo', () => {
	const es = dibujarGrafo({ vertices, aristas: 'A-B:4 B-C', resaltar: 'B-A', marcar: 'C' }, 'es');
	assert.match(es, /aria-label="Grafo\. Vértices: A, B, C\. Aristas: A–B \(peso 4\), B–C\. Resaltadas: A–B\. Vértices marcados: C\."/);
	const en = dibujarGrafo({ vertices, aristas: 'A-B', dirigido: true }, 'en');
	assert.match(en, /aria-label="Directed graph\. Vertices: A, B, C\. Arcs: A to B\."/);
});

test('solo se resalta lo que existe', () => {
	assert.throws(() => dibujarGrafo({ vertices, aristas: 'A-B', resaltar: 'A-C' }, 'es'), /no existe/);
	assert.throws(() => dibujarGrafo({ vertices, aristas: 'A-B', dirigido: true, resaltar: 'B-A' }, 'es'), /no existe/);
	assert.throws(() => dibujarGrafo({ vertices, marcar: 'Z' }, 'es'), /no existe/);
	const doble = dibujarGrafo({ vertices, aristas: 'A-B A-B', resaltar: 'A-B' }, 'es');
	assert.equal(doble.match(/arista resaltada/g)?.length, 1, 'de dos iguales, solo una');
});

test('heurística: un número dentro del vértice, que también se lee', () => {
	const html = dibujarGrafo({ vertices, aristas: 'A-B:4 B-C:2', heuristica: { A: 6, B: 1.5, C: 0 }, etiquetas: { A: '0' } }, 'es');
	assert.equal(html.match(/class="heuristica"/g)?.length, 3);
	assert.match(html, /Etiquetas: A: 0\. Heurística: A: 6, B: 1,5, C: 0\."/);
	assert.doesNotMatch(html, /NaN|undefined/);
	assert.throws(() => dibujarGrafo({ vertices, heuristica: { Z: 1 } }, 'es'), /no existe/);
});

test('en los ejercicios: un grafo, varios juntos y el error dice dónde', () => {
	const grafo = { vertices, aristas: 'A-B' };
	const opciones = /** @type {const} */ ({ lang: 'es', where: 'prueba.yaml' });
	assert.match(figura({ grafo }, opciones), /^<figure class="grafo/);
	assert.equal(figura({ grafos: [grafo, grafo] }, opciones).match(/<figure/g)?.length, 2);
	assert.throws(() => figura({ grafo: { vertices, aristas: 'A-Z' } }, opciones), /prueba\.yaml/);
});
