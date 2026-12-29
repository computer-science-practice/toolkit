import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dibujarGrafica } from '../src/figures/graph.js';

const svgHeight = (html) => Number(html.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)[1]);
const wave = { descripcion: 'Una onda', x: [0, 40], y: [-40, 40], paso: [10, 20], curvas: [{ f: 'sin(x)' }] };

test('alto fija la altura de los ejes de una gráfica', () => {
	assert.equal(svgHeight(dibujarGrafica({ ...wave, alto: 200 }, 'es')), 256);
	assert.ok(svgHeight(dibujarGrafica(wave, 'es')) > 500);
});
