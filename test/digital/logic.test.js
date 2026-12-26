import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkFunction, html, minimalSums, parse, sumText, truth } from '../../src/digital/logic.js';

const V = ['a', 'b', 'c'];
const col = (/** @type {string} */ s, v = V) => truth(parse(s, v), v).join('');

test('las formas de escribir una expresión dan lo mismo', () => {
	const wanted = col("a'b + c");
	for (const s of ['!a b + c', '~a·b+c', '¬a∧b∨c', 'NOT a AND b OR c', 'A’B + C', 'a\u0305b+c', "(a')*b | c", "((a + b')' + c)", '!a&&b||c']) assert.equal(col(s), wanted, s);
	assert.equal(col('a⊕b'), col("ab' + a'b"));
	assert.equal(col('a xor b + c'), col('(a^b)+c'));
	assert.equal(col("a''"), col('a'));
	assert.equal(col("(ab)'"), col("a'+b'"));
	assert.equal(col('!ab'), col("a'b"));
	assert.equal(col("(a+b)(a+c)'1"), col("(a+b)·(a+c)'"));
});

test('variables con número y con más de una letra', () => {
	const v = ['q1', 'q0', 'x'];
	assert.equal(col("q1q0'x", v), '00000100');
	assert.equal(col("q1 q0' + x", v), col("x + q1·q0'", v));
	assert.equal(col('riego·ok', ['riego', 'ok']), '0001');
	assert.equal(col("aA'", ['a', 'A']), '0010');
});

test('lo que no se entiende', () => {
	for (const [s, code] of [['', 'empty'], ['a+z', 'unknown'], ['(a+b', 'parenthesis'], ['a+b)', 'parenthesis'], ['a+', 'operand'], ['+a', 'operand'], ['a = b', 'symbol'], ['()', 'parenthesis']]) {
		assert.throws(() => parse(s, V), (e) => e.code === code, s);
	}
});

test('corregir: equivalente, suma de productos, canónica y mínima', () => {
	const ex = { variables: V, solution: "a'b + c" };
	assert.deepEqual(checkFunction("(a'+c)(b+c)", ex), { correct: true });
	assert.deepEqual(checkFunction("a'b", ex), { correct: false, reason: 'different', row: 1, got: 0 });
	assert.equal(checkFunction("(a'+c)(b+c)", { ...ex, form: 'suma' }).reason, 'sum');
	assert.equal(checkFunction("a'b + a'c + c", { ...ex, form: 'suma' }).correct, true);
	assert.equal(checkFunction("a'b + a'c + c", { ...ex, form: 'minima' }).reason, 'minimal');
	assert.equal(checkFunction("c + ba'", { ...ex, form: 'minima' }).correct, true);
	assert.equal(checkFunction('ab', { variables: ['a', 'b'], solution: 'ab', form: 'canonica' }).correct, true);
	assert.equal(checkFunction('a', { variables: ['a', 'b'], solution: 'a', form: 'canonica' }).reason, 'canonical');
	assert.equal(checkFunction("ab+ab'", { variables: ['a', 'b'], solution: 'a', form: 'canonica' }).correct, true);
	assert.equal(checkFunction('1', { variables: ['a', 'b'], solution: "a+a'", form: 'minima' }).correct, true);
	assert.equal(checkFunction('0', { variables: ['a', 'b'], solution: "aa'", form: 'minima' }).correct, true);
});

test('con filas indiferentes valen varias funciones', () => {
	const ex = { variables: ['a', 'b'], solution: 'ab', free: [2], form: 'minima' };
	assert.equal(checkFunction('a', ex).correct, true);
	assert.equal(checkFunction('ab', ex).reason, 'minimal');
	assert.equal(checkFunction('b', ex).reason, 'different');
});

test('todas las sumas mínimas', () => {
	// El caso cíclico de tres variables: dos soluciones de tres productos.
	const sums = minimalSums([1, 2, 3, 4, 5, 6], [], 3);
	assert.equal(sums.length, 2);
	assert.deepEqual(minimalSums([0, 2, 5, 7], [], 3).map((s) => sumText(s, V).split(' + ').sort().join(' + ')), ["a'c' + ac"]);
	// Comparado con la fuerza bruta en todas las funciones de tres variables: ninguna suma más corta vale.
	const terms = [];
	for (let mask = 0; mask < 8; mask++) for (let value = 0; value < 8; value++) if ((value & mask) === value) terms.push({ mask, value });
	const rows = terms.map((t) => [0, 1, 2, 3, 4, 5, 6, 7].reduce((s, v) => s | (((v & t.mask) === t.value ? 1 : 0) << v), 0));
	const size = terms.map((t) => t.mask.toString(2).replaceAll('0', '').length);
	const best = Array(256).fill(null);
	const add = (f, cost) => { if (!best[f] || cost[0] < best[f][0] || (cost[0] === best[f][0] && cost[1] < best[f][1])) best[f] = cost; };
	add(0, [0, 0]);
	const pick = (from, f, cost) => { for (let i = from; i < rows.length; i++) { const g = f | rows[i]; if (g === f) continue; const c = [cost[0] + 1, cost[1] + size[i]]; add(g, c); if (c[0] < 4) pick(i + 1, g, c); } };
	pick(0, 0, [0, 0]);
	for (let f = 0; f < 256; f++) {
		const [s] = minimalSums([0, 1, 2, 3, 4, 5, 6, 7].filter((v) => (f >> v) & 1), [], 3);
		assert.deepEqual([s.length, s.reduce((n, t) => n + t.mask.toString(2).replaceAll('0', '').length, 0)], best[f], String(f));
	}
});

test('cómo se ha entendido', () => {
	assert.equal(html(parse("a'b + q1", ['a', 'b', 'q1'])), '<span class="logic-not"><i>a</i></span>·<i>b</i> + <i>q<sub>1</sub></i>');
	assert.match(html(parse('a⊕b + c', V)), /^\(<i>a<\/i> ⊕ <i>b<\/i>\) \+ /);
});
