import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CalculatorError, evaluate, formatFraction, formatNumber, parse, toFraction } from '../src/calculator/engine.js';

/** Resultado escrito como lo enseña la calculadora. */
const show = (text, context) => formatNumber(evaluate(text, context));

const fails = (text, code, context) =>
	assert.throws(
		() => evaluate(text, context),
		(error) => error instanceof CalculatorError && error.code === code,
		`«${text}» debería dar el error ${code}`,
	);

test('operaciones básicas con su prioridad', () => {
	assert.equal(show('2+3*4'), '14');
	assert.equal(show('(2+3)*4'), '20');
	assert.equal(show('10-4-3'), '3');
	assert.equal(show('2^3^2'), '512');
	assert.equal(show('-2^2'), '-4');
	assert.equal(show('(-2)^2'), '4');
	assert.equal(show('2^-1'), '0,5');
	assert.equal(show('8/2/2'), '2');
	assert.equal(show('2*-3'), '-6');
});

test('símbolos equivalentes: ×, ÷, :, −, ·', () => {
	assert.equal(show('6×7'), '42');
	assert.equal(show('2^7 : 2^5'), '4');
	assert.equal(show('9÷3−1'), '2');
	assert.equal(show('2·5'), '10');
});

test('decimales con coma o punto, y notación científica con E', () => {
	assert.equal(show('2,5+0.5'), '3');
	assert.equal(show('0,1+0,2'), '0,3');
	assert.equal(show('3E8'), '300000000');
	assert.equal(show('1,6E-19*2'), '3,2E-19');
	assert.equal(show('2E3+1'), '2001');
});

test('multiplicación implícita', () => {
	assert.equal(show('2π'), formatNumber(2 * Math.PI));
	assert.equal(show('3(1+2)'), '9');
	assert.equal(show('(1+1)(2+2)'), '8');
	assert.equal(show('2sen(30)'), '1');
	assert.equal(show('2pie'), formatNumber(2 * Math.PI * Math.E));
	fails('2 3', 'syntax');
});

test('trigonometría en grados, con valores exactos', () => {
	assert.equal(show('sen(30)'), '0,5');
	assert.equal(show('sin(30)'), '0,5');
	assert.equal(show('cos(60)'), '0,5');
	assert.equal(show('sen(180)'), '0');
	assert.equal(show('cos(90)'), '0');
	assert.equal(show('tg(45)'), '1');
	assert.equal(show('tan(135)'), '-1');
	assert.equal(show('tg(180)'), '0');
	fails('tg(90)', 'math');
	fails('tg(-270)', 'math');
	assert.equal(show('arcsen(0,5)'), '30');
	assert.equal(show('arccos(-1)'), '180');
	assert.equal(show('atan(1)'), '45');
	fails('arcsen(2)', 'math');
});

test('trigonometría en radianes', () => {
	const rad = { angle: 'rad' };
	assert.equal(show('sen(π/6)', rad), '0,5');
	assert.equal(show('sen(π)', rad), '0');
	assert.equal(show('cos(π/2)', rad), '0');
	assert.equal(show('arctg(1)', rad), formatNumber(Math.PI / 4));
	fails('tg(π/2)', 'math', rad);
});

test('hiperbólicas', () => {
	assert.equal(show('senh(0)'), '0');
	assert.equal(show('cosh(0)'), '1');
	assert.equal(show('tanh(0)'), '0');
	assert.equal(show('arcsenh(senh(2))'), '2');
	fails('arccosh(0,5)', 'math');
	fails('arctgh(1)', 'math');
});

test('logaritmos y exponenciales', () => {
	assert.equal(show('ln(e)'), '1');
	assert.equal(show('ln(e^3)'), '3');
	assert.equal(show('log(1000)'), '3');
	assert.equal(show('log(8; 2)'), '3');
	assert.equal(show('log(8, 2)'), '3');
	assert.equal(show('log(81;3)'), '4');
	assert.equal(show('exp(0)'), '1');
	fails('ln(0)', 'math');
	fails('log(-1)', 'math');
	fails('log(5; 1)', 'math');
});

test('raíces', () => {
	assert.equal(show('√16'), '4');
	assert.equal(show('√(9+16)'), '5');
	assert.equal(show('∛-8'), '-2');
	assert.equal(show('raiz(81; 4)'), '3');
	assert.equal(show('raíz(2)^2'), '2');
	assert.equal(show('sqrt(2)'), formatNumber(Math.SQRT2));
	assert.equal(show('raiz(-32; 5)'), '-2');
	assert.equal(show('(-8)^(1/3)'), '-2');
	assert.equal(show('(-8)^(2/3)'), '4');
	fails('√-4', 'math');
	fails('raiz(-16; 4)', 'math');
	fails('(-8)^0,5', 'math');
});

test('potencias de un solo símbolo y la inversa', () => {
	assert.equal(show('3²'), '9');
	assert.equal(show('2³'), '8');
	assert.equal(show('4⁻¹'), '0,25');
	assert.equal(show('-3²'), '-9');
	fails('0⁻¹', 'math');
});

test('factorial, porcentaje, resto y combinatoria', () => {
	assert.equal(show('5!'), '120');
	assert.equal(show('0!'), '1');
	assert.equal(show('3!^2'), '36');
	assert.equal(show('2^3!'), '64');
	assert.equal(show('20%'), '0,2');
	assert.equal(show('200*15%'), '30');
	assert.equal(show('17 mod 5'), '2');
	assert.equal(show('-7 mod 3'), '2');
	assert.equal(show('5 nCr 2'), '10');
	assert.equal(show('5 nPr 2'), '20');
	assert.equal(show('2*5nCr2'), '20');
	assert.equal(show('52 nCr 5'), '2598960');
	fails('2,5!', 'math');
	fails('(-1)!', 'math');
	fails('171!', 'overflow');
	fails('2 nCr 5', 'math');
	fails('5 mod 0', 'math');
});

test('mcd y mcm', () => {
	assert.equal(show('mcd(12; 18)'), '6');
	assert.equal(show('mcm(4; 6; 10)'), '60');
	assert.equal(show('gcd(84; 36)'), '12');
	fails('mcd(12,18)', 'arguments');
	fails('mcd(2,5; 5)', 'math');
});

test('Ans, memoria y constantes', () => {
	assert.equal(show('Ans*2', { ans: 21 }), '42');
	assert.equal(show('ans+1', { ans: 1 }), '2');
	assert.equal(show('M+1', { memory: 4 }), '5');
	assert.equal(show('2M', { memory: 4 }), '8');
	assert.equal(show('pi'), formatNumber(Math.PI));
	assert.equal(show('e'), formatNumber(Math.E));
});

test('los paréntesis abiertos al final se cierran solos', () => {
	assert.equal(show('sen(30'), '0,5');
	assert.equal(show('2*(3+4'), '14');
	assert.equal(show('√(2+2'), '2');
	fails('(2+3))', 'parenthesis');
	fails(')', 'syntax');
});

test('errores de escritura', () => {
	fails('', 'empty');
	fails('   ', 'empty');
	fails('2+', 'syntax');
	fails('*3', 'syntax');
	fails('sen 30', 'syntax');
	fails('sen()', 'syntax');
	fails('foo(2)', 'unknown');
	fails('2 # 3', 'unknown');
	fails('log(1; 2; 3)', 'arguments');
	fails('1/0', 'math');
	fails('0^0', 'math');
	fails('0^-1', 'math');
	fails('10^400', 'overflow');
	fails('(1;2)', 'syntax');
});

test('formato de los resultados', () => {
	assert.equal(formatNumber(1 / 3), '0,3333333333');
	assert.equal(formatNumber(-2.5), '-2,5');
	assert.equal(formatNumber(2.5, { decimal: '.' }), '2.5');
	assert.equal(formatNumber(123456789012), '1,23456789E11');
	assert.equal(formatNumber(0.0000001234), '1,234E-7');
	assert.equal(formatNumber(0.000001), '0,000001');
	assert.equal(formatNumber(9999999999), '9999999999');
	assert.equal(formatNumber(-0), '0');
	assert.equal(formatNumber(1e-20), '1E-20');
});

test('resultado en fracción', () => {
	assert.deepEqual(toFraction(0.75), { numerator: 3, denominator: 4 });
	assert.deepEqual(toFraction(-1 / 3), { numerator: -1, denominator: 3 });
	assert.equal(toFraction(Math.PI), null);
	assert.equal(formatFraction(evaluate('1/2+1/3')), '5/6');
	assert.equal(formatFraction(evaluate('sen(30)')), '1/2');
	assert.equal(formatFraction(evaluate('-0,125')), '-1/8');
	assert.equal(formatFraction(3), null);
	assert.equal(formatFraction(Math.SQRT2), null);
});

test('un resultado escrito se puede volver a calcular', () => {
	for (const value of [1 / 3, 123456789012, 1.234e-7, -2.5, 6.02214076e23]) {
		assert.equal(formatNumber(evaluate(formatNumber(value))), formatNumber(value));
	}
});

test('variables: se leen solo si se piden y se calculan con su valor', () => {
	const at = (text, values, variables = Object.keys(values)) => evaluate(text, { angle: 'rad' }, { variables, values });
	assert.equal(at('2x+1', { x: 3 }), 7);
	assert.equal(at('x^2y', { x: 2, y: 5 }), 20);
	assert.equal(at('xy(x-y)', { x: 3, y: 1 }), 6);
	assert.equal(at('exp(x)', { x: 0 }), 1);
	assert.equal(at('3m+n', { m: 2, n: 1 }), 7, 'una variable gana a la memoria');
	assert.equal(at('sen(x)', { x: Math.PI / 2 }), 1);
	fails('2x', 'unknown');
	assert.throws(() => parse('e+1', { variables: ['e'] }), /no puede ser una variable/);
	assert.throws(() => parse('ln(1)', { variables: ['ln'] }), /no puede ser una variable/);
});

test('sin memoria ni cierre automático de paréntesis', () => {
	const strict = { memory: false, autoClose: false };
	assert.throws(() => parse('ans+1', strict), (error) => error instanceof CalculatorError && error.code === 'unknown');
	assert.throws(() => parse('(2+3', strict), (error) => error instanceof CalculatorError && error.code === 'parenthesis');
	assert.throws(() => parse('raiz(2', strict), (error) => error instanceof CalculatorError && error.code === 'parenthesis');
	assert.equal(evaluate('(2+3', {}), 5, 'la calculadora sí los cierra');
});

test('el árbol guarda cómo se escribió', () => {
	assert.deepEqual(parse('2x', { variables: ['x'] }), {
		type: 'bin',
		op: '*',
		left: { type: 'num', value: 2, text: '2' },
		right: { type: 'var', name: 'x' },
		implicit: true,
	});
	assert.deepEqual(parse('-2^2'), {
		type: 'neg',
		arg: { type: 'bin', op: '^', left: { type: 'num', value: 2, text: '2' }, right: { type: 'num', value: 2, text: '2' } },
	});
	assert.deepEqual(parse('2,50'), { type: 'num', value: 2.5, text: '2,50' });
	assert.deepEqual(parse('√9'), { type: 'root', index: 2, arg: { type: 'num', value: 9, text: '9' } });
});
