import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, drawFinal, shuffle } from '../src/exercises/draw.js';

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

describe('drawFinal', () => {
	const finalLevels = ['media', 'alta'];
	const finalBank = Array.from({ length: 10 }, (_, t) =>
		['media', 'alta'].flatMap((level) => Array.from({ length: 6 }, (_, i) => ({ id: `t${t + 1}-${level}-${i}`, level, topic: t + 1 }))),
	).flat();
	const counts = { media: 5, alta: 5 };
	const perTopic = (items) =>
		items.reduce((map, item) => map.set(item.topic, (map.get(item.topic) ?? 0) + 1), new Map());

	test('con diez temas, una pregunta de cada uno, 5 medias y 5 altas', () => {
		for (let run = 0; run < 50; run++) {
			const drawn = drawFinal(finalBank, counts, { topics: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], levels: finalLevels });
			assert.equal(drawn.length, 10);
			assert.deepEqual([...perTopic(drawn).values()], Array(10).fill(1));
			assert.deepEqual([count(drawn, 'media'), count(drawn, 'alta')], [5, 5]);
			assert.deepEqual(drawn.map((item) => item.topic), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'ordenadas por tema');
		}
	});

	test('con menos temas, el reparto es lo más igualado posible', () => {
		for (let run = 0; run < 50; run++) {
			const drawn = drawFinal(finalBank, counts, { topics: [2, 5, 9], levels: finalLevels });
			assert.equal(drawn.length, 10);
			assert.deepEqual([...perTopic(drawn).values()].sort(), [3, 3, 4]);
			assert.ok(drawn.every((item) => [2, 5, 9].includes(item.topic)));
			assert.deepEqual([count(drawn, 'media'), count(drawn, 'alta')], [5, 5]);
			assert.equal(new Set(drawn.map((item) => item.id)).size, 10, 'sin repetidos');
		}
	});

	test('con un solo tema, todas de ese tema', () => {
		const drawn = drawFinal(finalBank, counts, { topics: [7], levels: finalLevels });
		assert.equal(drawn.length, 10);
		assert.ok(drawn.every((item) => item.topic === 7));
	});

	test('si a un tema le faltan de un nivel, usa otro nivel del mismo tema', () => {
		const small = [
			{ id: 'a', level: 'media', topic: 1 },
			{ id: 'b', level: 'media', topic: 1 },
		];
		const drawn = drawFinal(small, { media: 0, alta: 2 }, { topics: [1], levels: finalLevels });
		assert.deepEqual(drawn.map((item) => item.id).sort(), ['a', 'b']);
	});

	test('sin temas elegidos, o elegidos sin ejercicios, no saca nada', () => {
		assert.deepEqual(drawFinal(finalBank, counts, { topics: [], levels: finalLevels }), []);
		assert.deepEqual(drawFinal(finalBank, counts, { topics: [42], levels: finalLevels }), []);
	});
});
