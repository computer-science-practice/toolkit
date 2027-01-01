import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { paging, parseAccesses } from '../../src/system/paging.js';
import { average, schedule } from '../../src/system/schedule.js';

// Resueltos con los modelos de `generadores/diseno-sistemas-operativos` (simulador.py). Con CSP_CASES se usa otro archivo, con más casos.
const cases = JSON.parse(readFileSync(process.env.CSP_CASES ?? new URL('./simulator-cases.json', import.meta.url), 'utf8'));

test('reparto del procesador, frente a los modelos', () => {
	for (const { processes, options, rows, cpu } of cases.schedules) {
		const s = schedule(processes, options);
		const about = JSON.stringify({ processes, options });
		assert.deepEqual(s.rows, rows, about);
		assert.equal(s.steps.slice(0, -1).map((x) => (x.switching ? 'c' : (x.running ?? '-'))).join(''), cpu, about);
	}
});

test('reemplazo de páginas, frente a los modelos', () => {
	for (const c of cases.pagings) {
		const p = paging(parseAccesses(c.accesses), c.frames, c.algorithm);
		const about = JSON.stringify(c);
		assert.equal(p.faults, c.faults, about);
		assert.equal(p.steps.map((s) => s.out ?? '-').join(''), c.out, about);
		if (c.inside) assert.deepEqual(p.steps.map((s) => s.frames.map((f) => f.page ?? '-').join('')), c.inside, about);
		if (c.written) assert.equal(p.steps.map((s) => Number(s.written)).join(''), c.written, about);
	}
});

test('lo que pasa en cada momento', () => {
	const two = [{ name: 'A', arrives: 0, bursts: [3] }, { name: 'B', arrives: 1, bursts: [1, 2, 1] }];
	const { steps, times } = schedule(two, { algorithm: 'round', quantum: 2 });
	const kinds = (time) => steps[time].events.map((e) => `${e.type} ${e.name}`);
	assert.deepEqual(kinds(0), ['arrives A', 'enters A']);
	assert.deepEqual(kinds(2), ['expires A', 'enters B']);
	assert.deepEqual(kinds(3), ['blocks B', 'enters A']);
	assert.deepEqual(kinds(4), ['ends A', 'idle ']);
	assert.deepEqual(kinds(5), ['returns B', 'enters B']);
	assert.deepEqual(kinds(6), ['ends B']);
	assert.deepEqual(times.B, { end: 6, turnaround: 5, waiting: 1, response: 1 });
	assert.equal(average(times, 'waiting'), 1);
	assert.throws(() => schedule([{ name: 'A', arrives: 0, bursts: [500] }], { algorithm: 'fcfs' }), RangeError);
});

test('la lista de accesos', () => {
	assert.deepEqual(parseAccesses('1, 2w 10'), [{ page: '1', write: false }, { page: '2', write: true }, { page: '10', write: false }]);
	assert.deepEqual(parseAccesses('12w3').map((a) => a.page + Number(a.write)), ['10', '21', '30']);
	for (const wrong of ['', '1 ? 2', '1-2', 'w w w ñ']) assert.equal(parseAccesses(wrong), null, wrong);
});

test('el motivo de cada cambio', () => {
	const run = (algorithm, refs = '1 2 3 1 4') => paging(parseAccesses(refs), 3, algorithm).steps.at(-1);
	assert.deepEqual([run('fifo').out, run('fifo').detail], ['1', 0]);
	assert.deepEqual([run('lru').out, run('lru').detail], ['2', 1]);
	assert.deepEqual([run('optimal').out, run('optimal').detail], ['1', null]);
	assert.deepEqual([run('clock').out, run('clock').spared.join(''), run('clock').hand], ['1', '123', 1]);
});
