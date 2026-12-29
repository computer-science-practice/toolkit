import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import { checkAnswer, exerciseProblem } from '../src/math/answer.js';
import { previewLatex } from '../src/math/latex.js';

/** Corrige un texto; si no es correcto, dice por qué. */
const check = (exercise, text) => {
	const outcome = checkAnswer(exercise, { text });
	return outcome.reason ?? outcome.form ?? outcome.code ?? outcome.result;
};
const all = (exercise, expected, texts) => {
	for (const text of texts) assert.equal(check(exercise, text), expected, text);
};

test('complejos: se comparan por su valor', () => {
	const exercise = { respuesta: { valor: '3 - 2i' }, complejo: true };
	all(exercise, 'correct', ['3-2i', '-2i + 3', '(1 - 5i)(1 + i) - 3 + 2i', '3 - i2', '3 + 2/i', '3 + 2i^3', '3 - 2 i']);
	all(exercise, 'incorrect', ['3 + 2i', '-3 - 2i', '3 - 2']);
	all({ respuesta: { valor: '-1' }, complejo: true }, 'correct', ['i^2', 'e^(i pi)', 'cos(pi) + i sen(pi)', '1_180°', '1_pi', 'i²']);
	all({ respuesta: { valor: '2' }, complejo: true }, 'correct', ['abs(raiz(3) + i)', 'raiz(4)', 'raiz(8; 3)', '(1+i)(1-i)']);
	assert.equal(check({ respuesta: { valor: '2i' }, complejo: true }, 'raiz(-4)'), 'incorrect', 'una raíz con varios valores no se elige por el alumno');
	assert.equal(check({ respuesta: { valor: '2' } }, '2i'), 'unknown', 'sin complejo, i no es nada');
});

test('complejos: la j de la electricidad es la misma unidad', () => {
	const exercise = { respuesta: { valor: '30 - 40j' }, complejo: true };
	assert.equal(exerciseProblem(exercise), null);
	all(exercise, 'correct', ['30 - 40j', '30-j40', '30 - 40i', '-40j + 30', '10(3 - 4j)', '30 + 40/j']);
	all(exercise, 'incorrect', ['30 + 40j', '-70', '50']);
	assert.equal(check({ respuesta: { valor: '30 - 40j' }, complejo: true, forma: 'binomica' }, '10(3 - 4j)'), 'binomica');
	assert.equal(check({ respuesta: { valor: '2' } }, '2j'), 'unknown', 'sin complejo, j no es nada');
});

test('complejos: forma binómica', () => {
	const exercise = { respuesta: { valor: '1 + raiz(3)i' }, complejo: true, forma: 'binomica' };
	all(exercise, 'correct', ['1 + raiz(3) i', 'raiz(3)i + 1', '1+i raiz(3)', '1 + 1raiz(3)i']);
	all(exercise, 'binomica', ['2_60°', '2(cos(60°) + i sen(60°))', '2e^(i pi/3)', '2 + raiz(3)i - 1', '(2 + 2raiz(3)i)/(2i) * i']);
	const half = { respuesta: { valor: '1/2 - 3i/2' }, complejo: true, forma: 'binomica' };
	all(half, 'correct', ['1/2 - 3/2 i', '(1 - 3i)/2', '0,5 - 1,5i', '1/2 - (3/2)i', '-3i/2 + 1/2']);
	all(half, 'binomica', ['(2 - i)/(1 + i)', '1/2 - i - i/2']);
	all({ respuesta: { valor: '-4' }, complejo: true, forma: 'binomica' }, 'correct', ['-4', '-4 + 0i']);
	all({ respuesta: { valor: '-4' }, complejo: true, forma: 'binomica' }, 'binomica', ['(1+i)^4', '4i^2']);
	all({ respuesta: { valor: '-i' }, complejo: true, forma: 'binomica' }, 'correct', ['-i', '0 - i', '-1i']);
});

test('complejos: forma polar', () => {
	const exercise = { respuesta: { valor: '2_60°' }, complejo: true, forma: 'polar' };
	all(exercise, 'correct', ['2_60°', '2_60º', '2_(60°)', '2_{60°}', '2_pi/3', '2_(pi/3)', '2_-300°', '2_420°', '2e^(i pi/3)', '2e^(pi i/3)', '2e^(i 7pi/3)', '2 exp(i pi/3)', '2(cos(pi/3) + i sen(pi/3))', '2(cos(60°)+isin(60°))', '2(cos(60°)+sen(60°)i)']);
	all(exercise, 'polar', ['1 + raiz(3)i', '1 + i raiz(3)']);
	all(exercise, 'degrees', ['2_60']);
	all(exercise, 'incorrect', ['2_30°', '-2_60°', '4_60°']);
	all(exercise, 'polar', ['-2e^(i 4pi/3)', '2(cos(60°) - i sen(-60°))']);
});

test('complejos: raíces de una ecuación y matrices', () => {
	const roots = { respuesta: { soluciones: ['2_60°', '-2', '2_300°'] }, complejo: true };
	all(roots, 'correct', ['2_60°; 2_180°; 2_300°', '1 + raiz(3)i; 1 - raiz(3)i; -2', '-2, 2_-60°, 2_60°']);
	assert.equal(check(roots, '-2'), 'missing');
	assert.equal(check(roots, '2; -2'), 'extra');
	all({ respuesta: { matriz: [['1', 'i'], ['-i', '0']] }, complejo: true }, 'correct', ['1, i; 1/i, 0']);
});

test('ángulos: en radianes o en grados, salvo vueltas enteras', () => {
	const exercise = { respuesta: { valor: '-pi/4' }, angulo: true };
	all(exercise, 'correct', ['-pi/4', '7pi/4', '315°', '-45º', '675°']);
	all(exercise, 'degrees', ['-45', '315']);
	all(exercise, 'incorrect', ['pi/4', '3pi/4']);
	assert.equal(check({ respuesta: { valor: 'pi/3' } }, '60°'), 'unknown', 'solo si el ejercicio lo dice');
});

test('base de un subespacio: vale cualquiera', () => {
	// El plano x + y - z = 0.
	const exercise = { respuesta: { base: [['1', '0', '1'], ['0', '1', '1']] } };
	all(exercise, 'correct', ['(1; 0; 1), (0; 1; 1)', '(1,0,1), (0,1,1)', '(1;0;1);(1;-1;0)', '(1/3; 1/3; 2/3) (2; 0; 2)', '(1;0;1) y (0;1;1)', '(raiz(2); 0; raiz(2)), (1; -1; 0)']);
	assert.equal(check(exercise, '(1; 0; 1), (0; 1; 0)'), 'outside');
	assert.equal(check(exercise, '(1; 0; 1), (2; 0; 2)'), 'dependent');
	assert.equal(check(exercise, '(1; 0; 1), (0; 1; 1), (1; 1; 2)'), 'dependent');
	assert.equal(check(exercise, '(1; 0; 1)'), 'fewVectors');
	assert.equal(check(exercise, '(1; 0; 1), (0; 0; 0)'), 'zero');
	assert.equal(check(exercise, '(1; 0), (0; 1)'), 'size');
	assert.equal(check(exercise, '(1; 0; 1), (0; 1; q)'), 'unknown');
});

test('un vector: vale cualquier múltiplo', () => {
	const exercise = { respuesta: { base: [['1', '-2']] } };
	all(exercise, 'correct', ['(1; -2)', '1; -2', '(-1, 2)', '(1,-2)', '(1/2; -1)', '(-3; 6)']);
	assert.equal(check(exercise, '(0; 0)'), 'zero');
	assert.equal(check(exercise, '(1; 2)'), 'incorrect');
});

test('base ortogonal y ortonormal', () => {
	const solution = { base: [['1/raiz(2)', '1/raiz(2)'], ['1/raiz(2)', '-1/raiz(2)']] };
	const unit = { respuesta: solution, condicion: 'ortonormal' };
	all(unit, 'correct', ['(1; 0), (0; -1)', '(raiz(2)/2; raiz(2)/2), (-raiz(2)/2; raiz(2)/2)']);
	assert.equal(check(unit, '(1; 1), (1; -1)'), 'unit');
	assert.equal(check(unit, '(1; 1), (1; 0)'), 'orthogonal');
	assert.equal(check({ respuesta: solution, condicion: 'ortogonal' }, '(1; 1), (1; -1)'), 'correct');
});

test('ecuaciones: las mismas soluciones', () => {
	const plane = { respuesta: { ecuaciones: ['x + 2y - z = 3'] }, variables: ['x', 'y', 'z'] };
	all(plane, 'correct', ['x + 2y - z = 3', '2x + 4y = 2z + 6', 'z = x + 2y - 3', 'x + 2y - z - 3 = 0', '(x + 2y - z)/3 = 1']);
	all(plane, 'incorrect', ['x + 2y - z = 0', 'x = 3', 'x + 2y - z = 3; x = 0']);
	assert.equal(check(plane, 'x + 2y - z'), 'equation');
	assert.equal(check(plane, 'x*y = 3'), 'linear');
	const line = { respuesta: { ecuaciones: ['x - y = 1', 'z = 2'] }, variables: ['x', 'y', 'z'] };
	all(line, 'correct', ['z = 2; x = y + 1', 'x - y + z = 3; 2z = 4', 'x - 1 = y = y + z - 2']);
	assert.equal(check(line, 'z = 2'), 'fewEquations');
	assert.equal(check({ respuesta: { ecuaciones: ['(x - 1)/2 = y = (z + 1)/3'] }, variables: ['x', 'y', 'z'] }, 'x - 2y = 1; 3y - z = 1'), 'correct');
});

test('solución con parámetros: cualquier punto y cualquier dirección', () => {
	const line = { respuesta: { parametrica: ['1 + 2t', '-t', 't'] }, variables: ['t'] };
	all(line, 'correct', ['(1 + 2t; -t; t)', '(1+2t, -t, t)', '(1 - 2t; t; -t)', '(3 + 4t; -1 - 2t; 1 + 2t)', '1+2t; -t; t', '(1 + t; -t/2; t/2)']);
	all(line, 'incorrect', ['(2t; -t; t)', '(1 + 2t; t; t)']);
	assert.equal(check(line, '(3; -1; 1)'), 'fewParameters');
	assert.equal(check(line, '(1 + 2t^2; -t^2; t^2)'), 'parameter');
	const plane = { respuesta: { parametrica: ['2 - s - t', 's', 't'] }, variables: ['s', 't'] };
	all(plane, 'correct', ['(2 - s - t; s; t)', '(s; 2 - s - t; t)', '(s + t; 2 - 2s - t; s)']);
	assert.equal(check(plane, '(2 - t; 0; t)'), 'fewParameters');
	// Con decimales y raíces, el redondeo no cuenta como una dirección más.
	assert.equal(check({ respuesta: { parametrica: ['raiz(2)raiz(2) + t', '3t'] }, variables: ['t'] }, '(2 + 0,1t; 0,3t)'), 'correct');
});

test('diagonalizar: vale cualquier matriz de vectores propios', () => {
	const exercise = { respuesta: { matriz: [['1', '1'], ['1', '-1']] }, diagonaliza: [['2', '1'], ['1', '2']] };
	all(exercise, 'correct', ['1, 1; 1, -1', '1, 1; -1, 1', '2, 3; -2, 3']);
	assert.equal(check(exercise, '1, 2; 1, 2'), 'singular');
	assert.equal(check(exercise, '1, 0; 0, 1'), 'incorrect');
	// Con un valor propio 0.
	assert.equal(check({ respuesta: { matriz: [['1', '1'], ['-1', '1']] }, diagonaliza: [['1', '1'], ['1', '1']] }, '3, 1; -3, 1'), 'correct');
});

test('un ejercicio mal escrito se detecta al compilar', () => {
	assert.equal(exerciseProblem({ respuesta: { base: [['1', '0', '1'], ['0', '1', '1']] } }), null);
	assert.equal(exerciseProblem({ respuesta: { valor: '2_60°' }, complejo: true, forma: 'polar' }), null);
	for (const wrong of [
		{ respuesta: { base: [['1', '0'], ['2', '0']] } },
		{ respuesta: { base: [['1', '0'], ['1', '1']] }, condicion: 'ortogonal' },
		{ respuesta: { ecuaciones: ['x = 1', 'x = 2'] }, variables: ['x', 'y'] },
		{ respuesta: { ecuaciones: ['x = 1'] } },
		{ respuesta: { parametrica: ['1', 't'] }, variables: ['t', 's'] },
		{ respuesta: { matriz: [['1', '0'], ['0', '1']] }, diagonaliza: [['2', '1'], ['1', '2']] },
		{ respuesta: { valor: '2_60°' }, complejo: true, forma: 'binomica' },
		{ respuesta: { punto: ['1', '2'] }, angulo: true },
		{ respuesta: { valor: 'raiz(-4)' }, complejo: true },
	]) {
		assert.equal(typeof exerciseProblem(wrong), 'string', JSON.stringify(wrong));
	}
});

test('vista previa de las respuestas nuevas', () => {
	const preview = (...args) => {
		const tex = previewLatex(...args);
		katex.renderToString(tex, { throwOnError: true });
		return tex;
	};
	assert.equal(preview('2_60°', 'valor', [], { complex: true }), '{2}_{60^{\\circ}}');
	assert.equal(preview('(1,0,1), (0,1,1)', 'base', [], { size: 3 }), '\\left(1;\\ 0;\\ 1\\right),\\ \\left(0;\\ 1;\\ 1\\right)');
	assert.equal(preview('x = 2y; z = 1', 'ecuaciones', ['x', 'y', 'z']), 'x = 2\\,y;\\quad z = 1');
	assert.equal(preview('(1+2t, t)', 'parametrica', ['t'], { size: 2 }), '\\left(1 + 2\\,t;\\ t\\right)');
	preview('3 - 2i', 'valor', [], { complex: true });
	preview('-pi/4', 'valor', [], { degrees: true });
});
