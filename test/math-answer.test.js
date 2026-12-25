import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkAnswer, exerciseProblem, read, readSet, sameSet, solutionText, splitList } from '../src/math/answer.js';
import { evaluate } from '../src/calculator/engine.js';
import { matchesForm } from '../src/math/forms.js';

const value = (valor, extra = {}) => ({ respuesta: { valor }, ...extra });
const result = (exercise, text, none = false) => checkAnswer(exercise, { text, none }).result;

test('un valor se corrige por lo que vale, no por cómo se escribe', () => {
	const exercise = value('3/4');
	for (const text of ['3/4', '0,75', '0.75', '6/8', '1 - 1/4', '(9/12)', '3:4']) assert.equal(result(exercise, text), 'correct', text);
	assert.equal(result(exercise, '4/3'), 'incorrect');
	assert.equal(result(value('raiz(2)'), '√2'), 'correct');
	assert.equal(result(value('raiz(2)'), '2^(1/2)'), 'correct');
	assert.equal(result(value('raiz(2)'), '1,41'), 'incorrect', 'un redondeo no vale');
	assert.equal(result(value('pi/2'), 'π/2'), 'correct');
});

test('expresiones con variables: se comparan en muchos puntos', () => {
	const exercise = value('x^2 + 2x + 1', { variables: ['x'] });
	assert.equal(result(exercise, '(x+1)^2'), 'correct');
	assert.equal(result(exercise, '(x+1)(x+1)'), 'correct');
	assert.equal(result(exercise, 'x^2 + 1'), 'incorrect');
	const twoVariables = value('(a+b)^2', { variables: ['a', 'b'] });
	assert.equal(result(twoVariables, 'a^2 + 2ab + b^2'), 'correct');
	assert.equal(result(twoVariables, 'a^2 + b^2'), 'incorrect');
	// Donde la esperada existe, la del alumno también tiene que existir.
	assert.equal(result(value('abs(x)', { variables: ['x'] }), 'raiz(x^2)'), 'correct');
	assert.equal(result(value('x', { variables: ['x'] }), 'raiz(x^2)'), 'incorrect');
	assert.equal(result(value('ln(x)', { variables: ['x'] }), 'ln(x)'), 'correct', 'aunque no exista para x < 0');
	assert.equal(result(value('sen(x)^2 + cos(x)^2', { variables: ['x'] }), '1'), 'correct');
});

test('lo que no se lee da un error, no un fallo', () => {
	assert.deepEqual(checkAnswer(value('1'), { text: '' }), { result: 'error', code: 'empty', detail: undefined, item: undefined });
	assert.equal(checkAnswer(value('1'), { text: '(1+2' }).code, 'parenthesis', 'sin cierre automático');
	assert.equal(checkAnswer(value('1'), { text: 'x+1' }).code, 'unknown', 'x no es variable aquí');
	assert.equal(checkAnswer(value('1'), { text: 'ans' }).code, 'unknown', 'sin memoria');
	assert.equal(result(value('1'), '1/0'), 'incorrect');
});

test('formas', () => {
	const fraction = value('3/4', { forma: 'fraccion' });
	assert.equal(result(fraction, '3/4'), 'correct');
	assert.equal(result(fraction, '6/8'), 'form');
	assert.equal(result(fraction, '0,75'), 'form');
	assert.equal(result(value('-3/4', { forma: 'fraccion' }), '-3/4'), 'correct');
	assert.equal(result(value('-3/4', { forma: 'fraccion' }), '3/-4'), 'correct');
	assert.equal(result(value('5', { forma: 'fraccion' }), '10/2'), 'form');

	const radical = value('6raiz(2)', { forma: 'radical' });
	assert.equal(result(radical, '6√2'), 'correct');
	assert.equal(result(radical, '6raiz(2)'), 'correct');
	assert.equal(result(radical, 'raiz(72)'), 'form');
	assert.equal(result(radical, '2·3√2'), 'form');
	assert.equal(result(radical, '√2·√36'), 'form');
	const rationalized = value('raiz(2)/2', { forma: 'radical' });
	assert.equal(result(rationalized, '√2/2'), 'correct');
	assert.equal(result(rationalized, '1/√2'), 'form');
	assert.equal(result(rationalized, '2√2/4'), 'form');
	assert.equal(result(value('(1+raiz(3))/2', { forma: 'radical' }), '(1+√3)/2'), 'correct');
	assert.equal(result(value('4raiz(2)', { forma: 'radical' }), '√2+3√2'), 'form');
	assert.equal(result(value('∛2', { forma: 'radical' }), 'raiz(2;3)'), 'correct');
	assert.equal(result(value('2∛2', { forma: 'radical' }), '∛16'), 'form');

	const scientific = value('3,2·10^5', { forma: 'cientifica' });
	assert.equal(result(scientific, '3,2·10^5'), 'correct');
	assert.equal(result(scientific, '3.2*10^5'), 'correct');
	assert.equal(result(scientific, '3,2E5'), 'correct');
	assert.equal(result(scientific, '32·10^4'), 'form');
	assert.equal(result(scientific, '320000'), 'form');
	assert.equal(result(value('10^-3', { forma: 'cientifica' }), '10^-3'), 'correct');

	const power = value('2^7', { forma: 'potencia' });
	assert.equal(result(power, '2^7'), 'correct');
	assert.equal(result(power, '128'), 'form');
	assert.equal(result(power, '2^3·2^4'), 'form');
	assert.equal(result(value('(3/4)^-2', { forma: 'potencia' }), '(4/3)^2'), 'correct');

	const expanded = value('(x+y)^2', { variables: ['x', 'y'], forma: 'expandida' });
	assert.equal(result(expanded, 'x^2 + 2xy + y^2'), 'correct');
	assert.equal(result(expanded, 'x² + 2yx + y²'), 'correct');
	assert.equal(result(expanded, 'x^2 + xy + xy + y^2'), 'form');
	assert.equal(result(expanded, '(x+y)^2'), 'form');
	assert.equal(result(expanded, 'x^2 - 2xy + y^2'), 'incorrect', 'primero el valor');

	const negative = value('-2(x^3 - 3)', { variables: ['x'], forma: 'expandida' });
	assert.equal(result(negative, '-2x^3 + 6'), 'correct', 'el signo del primer coeficiente');
	assert.equal(result(negative, '-x^3 - x^3 + 6'), 'form');
});

test('varias soluciones: en cualquier orden y con "No tiene solución"', () => {
	const exercise = { respuesta: { soluciones: ['2', '-3'] } };
	for (const text of ['2; -3', '-3; 2', '2, -3', '-3 ; 2 ; 2']) assert.equal(result(exercise, text), 'correct', text);
	assert.deepEqual(checkAnswer(exercise, { text: '2' }), { result: 'incorrect', reason: 'missing' });
	assert.deepEqual(checkAnswer(exercise, { text: '2; 3' }), { result: 'incorrect', reason: 'extra' });
	assert.deepEqual(checkAnswer(exercise, { text: '', none: true }), { result: 'incorrect', reason: 'some' });
	const none = { respuesta: { soluciones: [] } };
	assert.equal(result(none, '', true), 'correct');
	assert.deepEqual(checkAnswer(none, { text: '1' }), { result: 'incorrect', reason: 'none' });
	assert.equal(checkAnswer(exercise, { text: '2; (3' }).item, 2, 'dice en qué solución está el error');
	assert.equal(result({ respuesta: { soluciones: ['2,5'] } }, '2,5'), 'correct', 'una coma entre cifras es decimal');
	assert.equal(result({ respuesta: { soluciones: ['raiz(2)', '-raiz(2)'] } }, '±√2'.replace('±', '') + '; -√2'), 'correct');
});

test('punto: coordenadas en orden', () => {
	const exercise = { respuesta: { punto: ['1', '-2'] } };
	assert.equal(result(exercise, '(1; -2)'), 'correct');
	assert.equal(result(exercise, '1, -2'), 'correct');
	assert.equal(result(exercise, '(-2; 1)'), 'incorrect');
	assert.equal(checkAnswer(exercise, { text: '(1; -2; 3)' }).code, 'size');
});

test('matriz: por filas, elemento a elemento', () => {
	const exercise = { respuesta: { matriz: [['1', '-2'], ['1/2', '0']] } };
	for (const text of ['1, -2; 1/2, 0', '(1, -2; 0,5, 0)', '[1, -2; 2/4, 0]', '1 , -2 ;0.5 , 0']) assert.equal(result(exercise, text), 'correct', text);
	assert.equal(result(exercise, '1, -2; 0, 1/2'), 'incorrect');
	assert.equal(checkAnswer(exercise, { text: '1, -2, 1/2, 0' }).code, 'dimension');
	assert.equal(checkAnswer(exercise, { text: '1, -2; 1/2' }).code, 'rows');
	assert.deepEqual(checkAnswer(exercise, { text: '1, -2; 1/, 0' }), { result: 'error', code: 'syntax', detail: undefined, item: '(2, 1)' });
	assert.equal(checkAnswer(exercise, { cells: [['1', '-2'], ['0,5', '0']] }).result, 'correct', 'casillas');
	assert.equal(checkAnswer(exercise, { cells: [['1', '-2'], ['1', '0']] }).result, 'incorrect');
	assert.equal(checkAnswer(exercise, { cells: [['1', '-2'], ['', '0']] }).item, '(2, 1)', 'casilla vacía');
	assert.equal(exerciseProblem({ respuesta: { matriz: [['1', '2'], ['3']] } }) !== null, true, 'filas desiguales');
	assert.equal(exerciseProblem({ respuesta: { matriz: [['1', '2'], ['3', '4']] } }), null);
});

test('intervalos y uniones', () => {
	assert.deepEqual(splitList('1,5; 3'), ['1,5', '3']);
	assert.deepEqual(splitList('1, 5'), ['1', '5']);
	assert.deepEqual(splitList('raiz(2; 3), 4'), ['raiz(2; 3)', '4']);
	const exercise = { respuesta: { intervalo: '(-inf; 2] U (3; +inf)' } };
	for (const text of ['(-∞, 2] ∪ (3, ∞)', '(3; inf) U (-inf; 2]', '(-inf; 1) U [1; 2] u (3; +∞)']) {
		assert.equal(result(exercise, text), 'correct', text);
	}
	assert.equal(result(exercise, '(-inf; 2) U (3; +inf)'), 'incorrect');
	assert.equal(result({ respuesta: { intervalo: 'R' } }, '(-inf; 0] U (0; inf)'), 'correct');
	assert.equal(result({ respuesta: { intervalo: '∅' } }, '∅'), 'correct');
	assert.equal(result({ respuesta: { intervalo: '[1,5; 3)' } }, '[3/2; 3)'), 'correct');
	assert.equal(checkAnswer(exercise, { text: '[-inf; 2]' }).code, 'infinity');
	assert.equal(checkAnswer(exercise, { text: '(5; 2)' }).code, 'order');
	assert.equal(checkAnswer(exercise, { text: '1; 2' }).code, 'bracket');
	assert.equal(checkAnswer(exercise, { text: '(1,5)' }).code, 'separator');
	assert.ok(sameSet(readSet('[1; 2] U [2; 3]'), readSet('[1; 3]')));
	assert.ok(!sameSet(readSet('[1; 2) U (2; 3]'), readSet('[1; 3]')));
});

test('la respuesta de cada ejercicio se comprueba al compilar', () => {
	assert.equal(exerciseProblem(value('3/4', { forma: 'fraccion' })), null);
	assert.match(exerciseProblem(value('6/8', { forma: 'fraccion' })), /forma/);
	assert.match(exerciseProblem(value('1/0')), /no se puede calcular/);
	assert.match(exerciseProblem(value('(1')), /no se lee/);
	assert.match(exerciseProblem({ respuesta: { valor: '1', soluciones: ['1'] } }), /una sola variante/);
	assert.match(exerciseProblem({ respuesta: { intervalo: '[5; 2]' } }), /no se lee/);
	assert.equal(exerciseProblem({ respuesta: { soluciones: [] } }), null);
});

test('forma factorizada: producto de factores irreducibles', () => {
	const f = (text) => matchesForm(read(text, ['x']), 'factorizada');
	assert.equal(f('(x+1)(x-2)(x+3)'), true);
	assert.equal(f('2(x-1)^2(x+3)'), true);
	assert.equal(f('x(x^2+1)'), true);
	assert.equal(f('-2(x-1)(x+3)'), true);
	assert.equal(f('x^3+2x^2-5x-6'), false);
	assert.equal(f('(x^2-1)(x+2)'), false);
	assert.equal(f('x^2-9'), false);
});

test('forma simplificada: sin factores comunes arriba y abajo', () => {
	const f = (text) => matchesForm(read(text, ['x']), 'simplificada');
	assert.equal(f('(x-2)/x'), true);
	assert.equal(f('(3x-1)/(x^2-1)'), true);
	assert.equal(f('x(x-1)'), true);
	assert.equal(f('(x^2-4)/(x^2+2x)'), false);
	assert.equal(f('(2x-4)/(x-2)'), false);
});

test('primitivas: vale cualquiera que se diferencie en una constante, con C o sin ella', () => {
	const exercise = value('x^3 - 2x^2 + C', { variables: ['x'], constante: true });
	for (const text of ['x^3 - 2x^2 + C', 'x^3 - 2x^2', 'x^3 - 2x^2 + 7', 'x^2(x - 2) + c', 'x^3 - 2x^2 + 5 + C']) assert.equal(result(exercise, text), 'correct', text);
	assert.equal(result(exercise, 'x^3 - 2x + C'), 'incorrect');
	assert.equal(result(exercise, '3x^2 - 4x'), 'incorrect', 'la derivada no es la primitiva');
	assert.equal(result(value('ln(x) + C', { variables: ['x'], constante: true }), 'ln(abs(x)) + C'), 'correct', 'donde las dos existen');
	assert.equal(exerciseProblem({ respuesta: { valor: 'x^2 + C' }, variables: ['x'], constante: true }), null);
	assert.notEqual(exerciseProblem({ respuesta: { valor: 'x^2 + C' }, variables: ['x'] }), null, 'sin constante, la C no se lee');
});

test('el valor absoluto, también con barras', () => {
	const same = (expected, text, extra = {}) => result(value(expected, { variables: ['x'], ...extra }), text);
	assert.equal(same('abs(x)', '|x|'), 'correct');
	assert.equal(same('abs(x)', 'x'), 'incorrect');
	assert.equal(same('2abs(x-1)', '2|x - 1|'), 'correct');
	assert.equal(same('abs(x)*abs(x+1)', '|x||x+1|'), 'correct', 'dos seguidos');
	assert.equal(same('abs(x)*abs(x+1)', '|x|·|x+1|'), 'correct');
	assert.equal(same('abs(abs(x)-2)', '||x|-2|'), 'correct', 'uno dentro de otro');
	assert.equal(same('abs(3-abs(x))', '|3-|x||'), 'correct');
	assert.equal(same('abs(2*abs(x)-3)', '|2(|x|)-3|'), 'correct', 'entre paréntesis');
	assert.equal(same('abs(x)^2 + 1', '|x|^2 + 1'), 'correct');
	assert.equal(same('-abs(x)/2', '-|x|/2'), 'correct');
	assert.equal(same('raiz(abs(x))', 'raiz|x|'), 'correct');
	assert.equal(same('ln(abs(x))', 'ln|x| + C', { constante: true }), 'correct');
	assert.equal(same('ln(abs(x-1)) - ln(abs(x+2))', 'ln(|x-1|/|x+2|) + C', { constante: true }), 'correct');
	for (const text of ['|x', '2|x', 'ln|x', 'x|', '||x|', '|(x|)', '||']) {
		assert.equal(same('x', text), 'error', text);
	}
	assert.equal(checkAnswer(value('x', { variables: ['x'] }), { text: '|x' }).code, 'bars');
	assert.throws(() => evaluate('|2|'), /unknown/, 'la calculadora no las lee');
});

test('fórmulas de sucesiones: solo en los naturales', () => {
	const sequence = (expected, extra = {}) => value(expected, { variables: ['n'], naturales: ['n'], ...extra });
	assert.equal(result(sequence('(-1)^n/n'), '(-1)^n/n'), 'correct');
	assert.equal(result(sequence('(-1)^n/n'), '(-1)^(n+2)·1/n'), 'correct');
	assert.equal(result(sequence('(-1)^n/n'), '(-1)^(n+1)/n'), 'incorrect');
	assert.equal(result(sequence('(-1)^n'), 'cos(n pi)'), 'correct');
	assert.equal(result(sequence('1/n!'), '1/n!'), 'correct');
	assert.equal(result(sequence('n!'), 'n·(n-1)!'), 'correct');
	assert.equal(result(sequence('n!'), 'n^2'), 'incorrect');
	assert.equal(result(sequence('2·3^n - (-2)^n'), '6·3^(n-1) + 2(-2)^(n-1)'), 'correct');
	assert.equal(result(sequence('n(n+1)/2'), '(n^2+n)/2'), 'correct');
	assert.equal(result(sequence('n(n+1)/2'), 'n^2/2'), 'incorrect');
	assert.equal(result(sequence('1/((n-3)(n-5))'), '1/(n^2-8n+15)'), 'correct', 'aunque falte en algún natural');
	// La razón, un número cualquiera; el índice, natural.
	const geometric = value('a·r^(n-1)', { variables: ['a', 'r', 'n'], naturales: ['n'] });
	assert.equal(result(geometric, 'a·r^n/r'), 'correct');
	assert.equal(result(geometric, 'a·r^n'), 'incorrect');
	// Dos índices: no se prueban siempre con el mismo valor.
	const two = value('n!/k!', { variables: ['n', 'k'], naturales: ['n', 'k'] });
	assert.equal(result(two, 'n!/k!'), 'correct');
	assert.equal(result(two, '1'), 'incorrect');
	assert.equal(result(two, '(n/k)^2'), 'incorrect');
	assert.equal(exerciseProblem(sequence('(-1)^n/n!')), null);
	assert.match(exerciseProblem(value('n', { variables: ['n'], naturales: ['k'] })), /variables/);
	assert.match(exerciseProblem(sequence('ln(-n)')), /naturales/);
	assert.match(exerciseProblem(sequence('n', { constante: true })), /naturales/);
});

test('resultados aproximados: los decimales que se piden, bien redondeados', () => {
	const check = (exercise, text) => checkAnswer(exercise, { text });
	const root = value('raiz(2)', { decimales: 3 });
	for (const text of ['1,414', '1.414', '1,4142', '1,41421356', 'raiz(2)', '√2']) assert.equal(result(root, text), 'correct', text);
	for (const text of ['1,41', '1,415', '1,413', '1,4']) assert.equal(result(root, text), 'incorrect', text);
	assert.equal(check(root, '1,41').reason, 'decimals');
	assert.equal(check(root, '1,415').reason, 'decimals');
	assert.equal(check(root, '1,5').reason, undefined);
	assert.equal(check(root, '-1,414').reason, undefined);
	// Truncar no es redondear: raíz de 3 = 1,73205…
	const truncated = value('raiz(3)', { decimales: 4 });
	assert.equal(result(truncated, '1,7321'), 'correct');
	assert.equal(check(truncated, '1,7320').reason, 'decimals');
	assert.equal(result(value('1/8', { decimales: 2 }), '0,13'), 'correct', 'justo en medio');
	assert.equal(result(value('-2/3', { decimales: 2 }), '-0,67'), 'correct');
	assert.equal(result(value('12345,678', { decimales: 2 }), '12345,68'), 'correct');
	assert.equal(result(root, '1/0'), 'incorrect');

	const solutions = { respuesta: { soluciones: ['raiz(2)', '-raiz(2)'] }, decimales: 2 };
	assert.equal(result(solutions, '1,41; -1,41'), 'correct');
	assert.equal(check(solutions, '1,42; -1,41').reason, 'decimals');
	assert.equal(check(solutions, '1,41').reason, 'missing');
	assert.equal(check(solutions, '1,41; 3').reason, 'extra');
	const point = { respuesta: { punto: ['raiz(2)', 'pi'] }, decimales: 2 };
	assert.equal(result(point, '(1,41; 3,14)'), 'correct');
	assert.equal(check(point, '(1,41; 3,15)').reason, 'decimals');
	assert.equal(check(point, '(1,41; 7)').reason, undefined);

	assert.equal(exerciseProblem(root), null);
	assert.match(exerciseProblem(value('x', { variables: ['x'], decimales: 2 })), /decimales/);
	assert.match(exerciseProblem({ respuesta: { intervalo: '[1; 2]' }, decimales: 2 }), /decimales/);
	assert.match(exerciseProblem({ respuesta: { soluciones: ['1,001', '1,002'] }, decimales: 2 }), /confunden/);
});

test('límites: un número, más o menos infinito o que no existe', () => {
	const limit = (limite, extra = {}) => ({ respuesta: { limite }, ...extra });
	const check = (exercise, text, none = false) => checkAnswer(exercise, { text, none });
	for (const text of ['+inf', 'inf', '∞', '+∞', 'infinito', '+ inf']) assert.equal(result(limit('+inf'), text), 'correct', text);
	for (const text of ['-inf', '1000', 'no existe']) assert.equal(result(limit('+inf'), text), 'incorrect', text);
	assert.equal(result(limit('-inf'), '−∞'), 'correct');
	assert.equal(result(limit('-inf'), 'inf'), 'incorrect');
	assert.equal(check(limit('-inf'), '', true).reason, 'infinite', 'infinito no es lo mismo que no existir');

	assert.equal(result(limit('no existe'), '', true), 'correct');
	assert.equal(result(limit('no existe'), 'No existe'), 'correct');
	assert.equal(result(limit('no existe'), 'does not exist'), 'correct');
	assert.equal(result(limit('no existe'), 'inf'), 'incorrect');
	assert.equal(result(limit('no existe'), '0'), 'incorrect');

	assert.equal(result(limit('e^2'), 'e²'), 'correct');
	assert.equal(result(limit('1/2'), '0,5'), 'correct');
	assert.equal(result(limit('1/2'), 'inf'), 'incorrect');
	assert.deepEqual(check(limit('1/2'), '', true), { result: 'incorrect' }, 'sin decir que es un número');
	assert.equal(result(limit('1/2', { forma: 'fraccion' }), '2/4'), 'form');
	assert.equal(result(limit('a/2', { variables: ['a'] }), '0,5a'), 'correct');
	assert.equal(result(limit('e', { decimales: 2 }), '2,72'), 'correct');
	for (const solution of ['+inf', 'no existe', '3']) {
		assert.equal(check(limit(solution), '').code, 'empty');
		assert.equal(check(limit(solution), '2+').code, 'syntax', solution);
		assert.equal(exerciseProblem(limit(solution)), null);
		assert.equal(result(limit(solution), solutionText(limit(solution))), 'correct');
	}
	assert.match(exerciseProblem(limit('1/0')), /calcular/);
	assert.match(exerciseProblem(limit('infi')), /no se lee/);
	assert.equal(exerciseProblem(limit('+inf', { decimales: 2 })), null);
	// En un valor normal, el infinito sigue sin leerse.
	assert.equal(result(value('3'), 'inf'), 'error');
});
