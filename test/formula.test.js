import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { format, FormulaError, parse, sameFormula } from '../src/logic/formula.js';

/** Escribe la fórmula con todos los paréntesis, para comparar lecturas. */
function full(text, convention) {
	const write = (node) => {
		if (node.type === 'atom') return node.name;
		if (node.type === 'not') return `¬${write(node.arg)}`;
		const symbol = { and: '∧', or: '∨', imp: '→', iff: '↔' }[node.type];
		return `(${write(node.left)} ${symbol} ${write(node.right)})`;
	};
	return write(parse(text, convention));
}

function errorCode(text, convention) {
	try {
		parse(text, convention);
	} catch (error) {
		assert.ok(error instanceof FormulaError);
		return error.code;
	}
	assert.fail(`«${text}» debería dar error con el convenio ${convention}`);
}

describe('lectura', () => {
	test('acepta la notación española y el teclado normal', () => {
		assert.equal(full('¬A ∧ B → C ↔ D'), full('~A & B -> C <-> D'));
		assert.equal(full('!p ^ q => r <=> s'), full('¬p ∧ q → r ↔ s'));
		assert.equal(full('P1 | Q2'), '(P1 ∨ Q2)');
	});

	test('la negación es lo que más prioridad tiene', () => {
		assert.equal(full('¬A ∧ B'), '(¬A ∧ B)');
		assert.equal(full('¬(A ∧ B)'), '¬(A ∧ B)');
		assert.equal(full('¬¬A'), '¬¬A');
	});

	test('orden común: (∧, ∨) > → > ↔', () => {
		for (const convention of ['estricto', 'habitual', 'uoc']) {
			assert.equal(full('A ∧ B → C', convention), '((A ∧ B) → C)');
			assert.equal(full('A → B ∨ C', convention), '(A → (B ∨ C))');
			assert.equal(full('A → B ↔ C', convention), '((A → B) ↔ C)');
		}
	});

	test('la misma conectiva encadenada (∧ o ∨) se agrupa por la izquierda', () => {
		for (const convention of ['estricto', 'habitual', 'uoc']) {
			assert.equal(full('A ∧ B ∧ C', convention), '((A ∧ B) ∧ C)');
			assert.equal(full('A ∨ B ∨ C', convention), '((A ∨ B) ∨ C)');
		}
	});
});

describe('convenios', () => {
	test('habitual: ∧ antes que ∨ y → por la derecha', () => {
		assert.equal(full('A ∨ B ∧ C', 'habitual'), '(A ∨ (B ∧ C))');
		assert.equal(full('A ∧ B ∨ C', 'habitual'), '((A ∧ B) ∨ C)');
		assert.equal(full('A → B → C', 'habitual'), '(A → (B → C))');
		assert.equal(errorCode('A ↔ B ↔ C', 'habitual'), 'ambiguous-chain');
	});

	test('UOC: ∧ y ∨ igual de prioritarios y todo de izquierda a derecha', () => {
		assert.equal(full('A ∨ B ∧ C', 'uoc'), '((A ∨ B) ∧ C)');
		assert.equal(full('A ∧ B ∨ C', 'uoc'), '((A ∧ B) ∨ C)');
		assert.equal(full('A → B → C', 'uoc'), '((A → B) → C)');
		// Ejemplo del temario: P → Q → Q → P se lee ((P → Q) → Q) → P.
		assert.equal(full('P → Q → Q → P', 'uoc'), '(((P → Q) → Q) → P)');
	});

	test('estricto: pide paréntesis donde los convenios difieren', () => {
		assert.equal(errorCode('A ∨ B ∧ C', 'estricto'), 'ambiguous-mix');
		assert.equal(errorCode('A ∧ B ∨ C', 'estricto'), 'ambiguous-mix');
		assert.equal(errorCode('A → B → C', 'estricto'), 'ambiguous-chain');
		assert.equal(errorCode('A ↔ B ↔ C', 'estricto'), 'ambiguous-chain');
		assert.equal(full('A ∨ (B ∧ C)', 'estricto'), '(A ∨ (B ∧ C))');
	});

	test('el estricto es el convenio por defecto', () => {
		assert.equal(errorCode('A ∨ B ∧ C'), 'ambiguous-mix');
		assert.equal(errorCode('A ∨ B ∧ C', 'inventado'), 'ambiguous-mix');
	});

	test('lo que acepta el estricto se lee igual en todos los convenios', () => {
		const samples = ['(L → V) → D ∧ S', '¬(A ∨ B) ↔ ¬A ∧ ¬B', 'A ∧ (B ∨ C) → (D → E)'];
		for (const text of samples) {
			const strict = parse(text, 'estricto');
			assert.ok(sameFormula(strict, parse(text, 'habitual')), text);
			assert.ok(sameFormula(strict, parse(text, 'uoc')), text);
		}
	});
});

describe('errores', () => {
	test('cada problema tiene su código y su posición', () => {
		assert.equal(errorCode(''), 'empty');
		assert.equal(errorCode('A ∧'), 'unexpected-end');
		assert.equal(errorCode('(A ∧ B'), 'unclosed-paren');
		assert.equal(errorCode('A ∧ B)'), 'unexpected-token');
		assert.equal(errorCode('A B'), 'unexpected-token');
		assert.equal(errorCode('A + B'), 'invalid-character');

		try {
			parse('A ∧ B ∨ C');
		} catch (error) {
			assert.equal(error.position, 6);
			assert.deepEqual(error.details, { ops: ['and', 'or'] });
		}
	});
});

describe('escritura', () => {
	test('quita los paréntesis que el convenio no necesita', () => {
		const formula = parse('(A ∨ (B ∧ C)) → ((D → E) → F)', 'estricto');
		assert.equal(format(formula, 'habitual'), 'A ∨ B ∧ C → (D → E) → F');
		assert.equal(format(formula, 'uoc'), 'A ∨ (B ∧ C) → (D → E → F)');
		assert.equal(format(formula, 'estricto'), 'A ∨ (B ∧ C) → ((D → E) → F)');
	});

	test('la negación solo lleva paréntesis si niega algo compuesto', () => {
		assert.equal(format(parse('¬(A ∧ B) ∨ ¬¬C')), '¬(A ∧ B) ∨ ¬¬C');
	});

	test('con teclado normal', () => {
		assert.equal(format(parse('¬A ∧ B → C ↔ D'), 'estricto', { ascii: true }), '~A & B -> C <-> D');
	});

	test('escribir y volver a leer da la misma fórmula, en cualquier convenio', () => {
		const samples = [
			'A ∨ (B ∧ C)',
			'(A ∨ B) ∧ C',
			'(A → B) → C',
			'A → (B → C)',
			'¬(A ↔ B) ↔ C',
			'A ∧ (B ∧ C)',
			'(A ∨ B) ∨ (C ∧ ¬D)',
		];
		for (const text of samples) {
			const formula = parse(text, 'estricto');
			for (const convention of ['estricto', 'habitual', 'uoc']) {
				const written = format(formula, convention);
				assert.ok(sameFormula(parse(written, convention), formula), `${text} → ${written} (${convention})`);
			}
		}
	});
});
