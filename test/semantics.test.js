import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { format, parse } from '../src/logic/formula.js';
import {
	atoms,
	classify,
	counterexample,
	difference,
	equivalent,
	evaluate,
	interpretations,
	subformulas,
	truthTable,
} from '../src/logic/semantics.js';

const f = (text) => parse(text);

describe('valor de verdad', () => {
	test('las cinco conectivas', () => {
		const i = { A: true, B: false };
		assert.equal(evaluate(f('¬A'), i), false);
		assert.equal(evaluate(f('A ∧ B'), i), false);
		assert.equal(evaluate(f('A ∨ B'), i), true);
		assert.equal(evaluate(f('A → B'), i), false);
		assert.equal(evaluate(f('B → A'), i), true);
		assert.equal(evaluate(f('A ↔ B'), i), false);
	});

	test('avisa si falta el valor de un átomo', () => {
		assert.throws(() => evaluate(f('A ∧ C'), { A: true }));
	});
});

describe('tablas de verdad', () => {
	test('átomos sin repetir y en orden', () => {
		assert.deepEqual(atoms(f('Q ∧ P1 → P10 ∨ (P2 ∧ Q)')), ['P1', 'P2', 'P10', 'Q']);
	});

	test('2^n filas, de todo cierto a todo falso', () => {
		const rows = [...interpretations(['A', 'B'])];
		assert.deepEqual(rows, [
			{ A: true, B: true },
			{ A: true, B: false },
			{ A: false, B: true },
			{ A: false, B: false },
		]);
		assert.equal([...interpretations(['A', 'B', 'C', 'D'])].length, 16);
	});

	test('columnas de dentro afuera, sin repetir', () => {
		const columns = subformulas(f('¬A ∧ (¬A ∨ B)')).map((c) => format(c));
		assert.deepEqual(columns, ['¬A', '¬A ∨ B', '¬A ∧ (¬A ∨ B)']);
	});

	test('tabla completa', () => {
		const table = truthTable(f('A → B'));
		assert.deepEqual(table.atoms, ['A', 'B']);
		assert.deepEqual(
			table.rows.map((row) => row.value),
			[true, false, true, true],
		);
	});
});

describe('clasificación y equivalencia', () => {
	test('tautología, antinomia y contingente', () => {
		assert.equal(classify(f('A ∨ ¬A')), 'tautologia');
		assert.equal(classify(f('A ∧ ¬A')), 'antinomia');
		assert.equal(classify(f('A → B')), 'contingente');
	});

	test('De Morgan y otras equivalencias', () => {
		assert.ok(equivalent(f('¬(P ∧ Q)'), f('¬P ∨ ¬Q')));
		assert.ok(equivalent(f('A → B'), f('¬A ∨ B')));
		assert.ok(equivalent(f('A → B'), f('¬B → ¬A')));
		assert.ok(!equivalent(f('A → B'), f('B → A')));
	});

	test('la solución de un ejercicio con más o menos paréntesis es la misma', () => {
		assert.ok(equivalent(f('(L → V) → (D ∧ S)'), f('(L → V) → D ∧ S')));
	});

	test('átomos que solo están en una de las fórmulas', () => {
		assert.ok(equivalent(f('A'), f('A ∧ (B ∨ ¬B)')));
		assert.ok(!equivalent(f('A'), f('A ∧ B')));
	});

	test('dice en qué interpretación difieren', () => {
		assert.equal(difference(f('A ∨ B'), f('B ∨ A')), null);
		assert.deepEqual(difference(f('A → B'), f('B → A')), { A: true, B: false });
	});
});

describe('razonamientos', () => {
	test('modus ponens es válido', () => {
		assert.equal(counterexample([f('A → B'), f('A')], f('B')), null);
	});

	test('afirmar el consecuente tiene contraejemplo', () => {
		assert.deepEqual(counterexample([f('A → B'), f('B')], f('A')), { A: false, B: true });
	});

	test('con premisas inconsistentes, todo se sigue', () => {
		assert.equal(counterexample([f('A'), f('¬A')], f('B')), null);
	});
});
