import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, drawFinal, drawNext, shuffle } from '../src/exercises/draw.js';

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

describe('drawNext', () => {
	const nextBank = [
		...Array.from({ length: 30 }, (_, i) => ({ id: `t1-${i}`, level: 'baja', topic: 1 })),
		...Array.from({ length: 3 }, (_, i) => ({ id: `t2-${i}`, level: 'media', topic: 2 })),
		{ id: 't2-alta', level: 'alta', topic: 2 },
		{ id: 't3-0', level: 'baja', topic: 3 },
	];
	const options = { topics: [1, 2], levels: ['baja', 'media'] };

	test('no repite hasta haberlos visto todos, y respeta temas y niveles', () => {
		const seen = new Set();
		let last;
		for (let i = 0; i < 33; i++) {
			const item = drawNext(nextBank, { ...options, seen, last });
			assert.ok(!seen.has(item.id));
			assert.ok(item.topic !== 3 && item.level !== 'alta');
			seen.add(item.id);
			last = item.id;
		}
		assert.equal(seen.size, 33);
	});

	test('al acabarlos vuelve a empezar sin repetir el último ni olvidar los de otros temas', () => {
		for (let run = 0; run < 50; run++) {
			const seen = new Set(['t2-0', 't2-1', 't2-2', 't3-0']);
			const item = drawNext(nextBank, { topics: [2], levels: ['media'], seen, last: 't2-1' });
			assert.ok(['t2-0', 't2-2'].includes(item.id));
			assert.deepEqual([...seen], ['t3-0']);
		}
	});

	test('un tema con muchos ejercicios no sale más que los demás', () => {
		let first = 0;
		for (let run = 0; run < 2000; run++) first += drawNext(nextBank, { ...options, seen: new Set() }).topic === 1 ? 1 : 0;
		assert.ok(first > 850 && first < 1150, `${first} de 2000`);
	});

	test('con un solo ejercicio, lo repite; sin ninguno, no da nada', () => {
		const one = { topics: [3], levels: ['baja'] };
		assert.equal(drawNext(nextBank, { ...one, seen: new Set(['t3-0']), last: 't3-0' }).id, 't3-0');
		assert.equal(drawNext(nextBank, { topics: [3], levels: ['alta'], seen: new Set() }), undefined);
		assert.equal(drawNext(nextBank, { topics: [], levels: ['baja'], seen: new Set() }), undefined);
	});
});
