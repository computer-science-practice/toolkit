import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alphaBeta, below, minimax } from '../../src/ai/game.js';

const leaf = (/** @type {number} */ v) => ({ v });
const tree = (/** @type {any[]} */ ...h) => ({ t: /** @type {const} */ ('max'), h });
const min = (/** @type {number[]} */ ...v) => ({ t: /** @type {const} */ ('min'), h: v.map(leaf) });

test('minimax: el valor de cada nodo', () => {
	assert.deepEqual(minimax(tree(min(3, 12, 8), min(2, 4, 6), min(14, 5, 2))), { '': 3, 0: 3, '0.0': 3, '0.1': 12, '0.2': 8, 1: 2, '1.0': 2, '1.1': 4, '1.2': 6, 2: 2, '2.0': 14, '2.1': 5, '2.2': 2 });
	assert.equal(minimax({ t: 'azar', p: [0.9, 0.1], h: [leaf(2), leaf(3)] })[''], 2.1);
	assert.equal(minimax({ t: 'azar', h: [leaf(2), leaf(5)] })[''], 3.5);
	assert.throws(() => minimax({ t: 'azar', p: [0.9, 0.2], h: [leaf(2), leaf(3)] }), /no suman 1/);
	assert.throws(() => minimax({ t: 'max', h: [{ n: 'B' }] }), /ni hijos ni valor/);
});

test('alfa-beta: qué ramas quita, también con el corte por igualdad', () => {
	assert.deepEqual(alphaBeta(tree(min(3, 12, 8), min(2, 4, 6), min(14, 5, 2))).cut, ['1.1', '1.2']);
	assert.deepEqual(alphaBeta(tree(min(3, 5), min(3, 9))).cut, ['1.1']);
	assert.throws(() => alphaBeta({ t: 'azar', h: [leaf(1), leaf(2)] }), /azar/);
});

test('alfa-beta da siempre el valor del minimax', () => {
	let seed = 7;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const build = (/** @type {number} */ depth, /** @type {'max' | 'min'} */ t) => /** @type {any} */ (depth === 0 ? leaf(Math.floor(random() * 20) - 10) : { t, h: Array.from({ length: 2 + Math.floor(random() * 2) }, () => build(depth - 1, t === 'max' ? 'min' : 'max')) });
	for (let i = 0; i < 300; i++) {
		const root = build(1 + (i % 4), i % 2 ? 'max' : 'min');
		assert.equal(alphaBeta(root).value, minimax(root)['']);
	}
});

test('una rama que cuelga de otra', () => {
	assert.ok(below('1.0.2', ['1.0']));
	assert.ok(below('1.0', ['1.0']));
	assert.ok(!below('1.01', ['1.0']));
	assert.ok(!below('1', ['1.0']));
});
