import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, shuffle } from '../src/exercises/draw.js';

const levels = ['baja', 'media', 'alta'];
const bank = [
	...Array.from({ length: 5 }, (_, i) => ({ id: `b${i}`, level: 'baja' })),
	...Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, level: 'media' })),
	...Array.from({ length: 2 }, (_, i) => ({ id: `a${i}`, level: 'alta' })),
];
const count = (items, level) => items.filter((item) => item.level === level).length;

test('saca cuántos se piden de cada nivel, ordenados por nivel', () => {
	const drawn = draw(bank, { baja: 3, media: 4, alta: 1 }, { levels });
	assert.deepEqual([count(drawn, 'baja'), count(drawn, 'media'), count(drawn, 'alta')], [3, 4, 1]);
	assert.deepEqual(
		drawn.map((item) => item.level),
		[...Array(3).fill('baja'), ...Array(4).fill('media'), 'alta'],
	);
	assert.equal(new Set(drawn.map((item) => item.id)).size, drawn.length, 'sin repetidos en un mismo sorteo');
});

test('si un nivel tiene menos de los pedidos, salen todos', () => {
	const drawn = draw(bank, { baja: 3, media: 4, alta: 5 }, { levels });
	assert.equal(count(drawn, 'alta'), 2);
});

test('un nivel sin cantidad no saca ninguno', () => {
	const drawn = draw(bank, { media: 2 }, { levels });
	assert.deepEqual([count(drawn, 'baja'), count(drawn, 'media'), count(drawn, 'alta')], [0, 2, 0]);
});

test('los obligatorios salen siempre y ocupan un hueco de su nivel', () => {
	for (let i = 0; i < 20; i++) {
		const drawn = draw(bank, { baja: 1, media: 2, alta: 1 }, { levels, required: ['b4', 'm5'] });
		const ids = drawn.map((item) => item.id);
		assert.ok(ids.includes('b4') && ids.includes('m5'));
		assert.equal(count(drawn, 'baja'), 1);
		assert.equal(count(drawn, 'media'), 2);
	}
});

test('un obligatorio de un nivel con cantidad 0 sale igualmente', () => {
	const drawn = draw(bank, { baja: 0 }, { levels, required: ['b2'] });
	assert.deepEqual(drawn.map((item) => item.id), ['b2']);
});

test('el sorteo varía y cubre todo el banco', () => {
	const seen = new Set();
	for (let i = 0; i < 200; i++) for (const item of draw(bank, { baja: 2 }, { levels })) seen.add(item.id);
	assert.equal(seen.size, 5);
});

test('barajar no pierde ni repite elementos', () => {
	const items = [1, 2, 3, 4, 5, 6];
	assert.deepEqual([...shuffle(items)].sort(), items);
	assert.deepEqual(items, [1, 2, 3, 4, 5, 6], 'no cambia la lista original');
});
