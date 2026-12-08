import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import es from '../src/i18n/es.json' with { type: 'json' };
import { formulaFeedback, insertAt } from '../src/scripts/formula-feedback.js';

describe('respuesta del editor', () => {
	test('si se puede leer, muestra cómo se lee', () => {
		const feedback = formulaFeedback('a & b -> c', 'estricto', es);
		assert.equal(feedback.ok, true);
		assert.equal(feedback.reading, 'a ∧ b → c');
	});

	test('con un convenio que permite omitir paréntesis, muestra la lectura completa', () => {
		assert.equal(formulaFeedback('A ∨ B ∧ C', 'habitual', es).reading, 'A ∨ (B ∧ C)');
		assert.equal(formulaFeedback('A ∨ B ∧ C', 'uoc', es).reading, '(A ∨ B) ∧ C');
		assert.equal(formulaFeedback('A → B → C', 'habitual', es).reading, 'A → (B → C)');
	});

	test('si no, explica el problema con los símbolos de la notación española', () => {
		const feedback = formulaFeedback('A ∧ B | C', 'estricto', es);
		assert.equal(feedback.ok, false);
		assert.match(feedback.message, /∧ y ∨/);
		assert.equal(feedback.position, 6);
		assert.equal(feedback.length, 1);
	});

	test('resalta el símbolo entero aunque tenga varios caracteres', () => {
		const feedback = formulaFeedback('A -> B -> C', 'estricto', es);
		assert.match(feedback.message, /→/);
		assert.equal(feedback.position, 7);
		assert.equal(feedback.length, 2);
	});

	test('todos los errores tienen texto en los dos idiomas', async () => {
		const en = (await import('../src/i18n/en.json', { with: { type: 'json' } })).default;
		const codes = ['empty', 'invalid-character', 'unexpected-token', 'unexpected-end', 'unclosed-paren', 'ambiguous-mix', 'ambiguous-chain'];
		for (const code of codes) {
			assert.ok(es[`csp.formula.error.${code}`], `falta es: ${code}`);
			assert.ok(en[`csp.formula.error.${code}`], `falta en: ${code}`);
		}
	});

	test('texto vacío', () => {
		const feedback = formulaFeedback('   ', 'estricto', es);
		assert.equal(feedback.ok, false);
		assert.equal(feedback.empty, true);
	});
});

describe('botones de símbolos', () => {
	test('insertan en el cursor, con espacios alrededor de las conectivas binarias', () => {
		assert.deepEqual(insertAt('AB', 1, 1, '∧'), { text: 'A ∧ B', cursor: 4 });
		assert.deepEqual(insertAt('', 0, 0, '¬'), { text: '¬', cursor: 1 });
		assert.deepEqual(insertAt('A ', 2, 2, '→'), { text: 'A → ', cursor: 4 });
	});

	test('sustituyen la selección', () => {
		assert.deepEqual(insertAt('A & B', 2, 3, '∧'), { text: 'A ∧ B', cursor: 3 });
	});
});
