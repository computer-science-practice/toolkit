import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gradeOrder, shuffled } from '../../src/architecture/order.js';
import { classifyExercise, orderExercise } from '../../src/architecture/schema.js';
import { correctionPrompt } from '../../src/writing/prompt.js';
import { writingExercise } from '../../src/writing/schema.js';

const t = (/** @type {string} */ v) => ({ es: v, en: v });
const common = { dificultad: 'baja', conceptos: ['modulo'], enunciado: t('x'), explicacion: t('x') };

test('barajar: siempre igual, con todos y casi ninguno en su sitio', () => {
	for (let n = 3; n <= 8; n++) for (let i = 0; i < 200; i++) {
		const order = shuffled(n, `tema-${i}/x`);
		assert.deepEqual(order, shuffled(n, `tema-${i}/x`));
		assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: n }, (_, k) => k));
		assert.ok(order.filter((v, k) => v === k).length <= 1);
	}
});

test('nota de ordenar', () => {
	assert.deepEqual(gradeOrder([0, 1, 2]), { right: [true, true, true], correct: true, score: 1 });
	assert.equal(gradeOrder([1, 0, 2, 3]).score, 0.67);
	assert.equal(gradeOrder([3, 2, 1, 0]).score, 0);
	assert.ok(gradeOrder([1, 0, 2, 3]).score > gradeOrder([1, 0, 3, 2]).score);
});

test('clasificar: grupos que existen y más de uno en uso', () => {
	const e = { tipo: 'clasificar', ...common, grupos: [{ id: 'a', nombre: t('A') }, { id: 'b', nombre: t('B') }], elementos: ['a', 'b', 'a'].map((grupo, i) => ({ texto: t(`e${i}`), grupo, porque: t('x') })) };
	assert.ok(classifyExercise.safeParse(e).success);
	const change = (/** @type {string[]} */ groups) => ({ ...e, elementos: e.elementos.map((item, i) => ({ ...item, grupo: groups[i] })) });
	assert.ok(!classifyExercise.safeParse(change(['a', 'b', 'c'])).success);
	assert.ok(!classifyExercise.safeParse(change(['a', 'a', 'a'])).success);
	assert.ok(!orderExercise.safeParse({ tipo: 'ordenar', ...common, pasos: [t('a'), t('b'), t('a')] }).success);
});

test('justificar: el idioma de la página y las razones, no la redacción', () => {
	const e = { tipo: 'redactar', ...common, idioma: 'web', corrige: 'razonamiento', extension: { min: 80, max: 150 }, criterios: [t('uno'), t('dos'), t('tres')], partida: { es: 'Datos', en: 'Facts' }, ejemplo: { es: 'Ejemplo', en: 'Example' } };
	assert.ok(writingExercise.safeParse(e).success);
	assert.ok(!writingExercise.safeParse({ ...e, ejemplo: 'Ejemplo' }).success);
	assert.ok(!writingExercise.safeParse({ ...e, idioma: 'es' }).success);
	const prompt = correctionPrompt(e, 'en');
	assert.match(prompt, /open case/);
	assert.match(prompt, /Facts/);
	assert.doesNotMatch(prompt, /spelling/);
});
