import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';

const draw = (figure, lang = 'es') => drawDiagram(diagramSchema.parse(figure), lang);

test('árbol de procesos', () => {
	const tree = { tipo: 'procesos', raiz: { nombre: 'bash', nota: '10', hijos: [{ nombre: 'padre|parent', hijos: [{ nombre: 'a' }, { nombre: 'b' }] }, { nombre: 'wc' }] } };
	assert.equal(draw(tree).text, 'Árbol de procesos. bash (10) crea padre, wc. padre crea a, b.');
	assert.equal(draw({ tipo: 'procesos', raiz: { nombre: 'P' } }, 'en').text, 'Process tree. P.');
});

test('del nombre al inodo y a los bloques', () => {
	const file = { tipo: 'archivo', carpetas: [{ nombre: 'musica', entradas: [['a', '12'], ['b', '12']] }], inodos: [{ n: '12', datos: ['2 enlaces|2 links'], bloques: ['40', '41'] }] };
	assert.equal(draw(file, 'en').text, 'musica: a → inode 12, b → inode 12. Inode 12 (2 links): blocks 40, 41.');
	assert.throws(() => draw({ ...file, carpetas: [{ nombre: 'x', entradas: [['a', '9']] }] }), /un inodo que no está/);
});

test('esperas', () => {
	const waits = { tipo: 'esperas', procesos: { P1: [0, 0], P2: [2, 0] }, recursos: { A: { en: [1, 0], copias: 2 } }, arcos: [['P1', 'A'], ['A', 'P2']] };
	assert.equal(draw(waits).text, 'De A hay 2. P1 pide A. P2 tiene A.');
	assert.throws(() => draw({ ...waits, arcos: [['P1', 'Z']] }), /algo que no está/);
});

test('ciclos con otras cabeceras', () => {
	assert.equal(draw({ tipo: 'ciclos', cabeceras: '7 0', filas: [{ nombre: 'M0', v: '7 7' }] }).text, 'Por columnas. M0: 1 (7): 7, 2 (0): 7.');
});
