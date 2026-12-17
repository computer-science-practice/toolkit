// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkGaps, checkOutput, checkProgram, fill, gaps, run } from '../../src/programming/exercises/check.js';
import { gapsProblem, outputProblem, solutionProblem } from '../../src/programming/exercises/schema.js';

const c = (/** @type {string} */ body) => `#include <stdio.h>\nint main(void) {\n  ${body}\n  return 0;\n}\n`;
const both = (/** @type {string} */ text) => ({ es: text, en: text });

test('la salida se compara como se ve', () => {
	assert.deepEqual(checkOutput('uno\ndos', 'uno\ndos\n'), { correct: true });
	assert.deepEqual(checkOutput('uno  \r\ndos\n\n', 'uno\ndos'), { correct: true });
	assert.deepEqual(checkOutput('uno dos', 'unodos'), { correct: false, near: true });
	assert.deepEqual(checkOutput('uno\n\ndos', 'uno\ndos'), { correct: false, near: true });
	assert.deepEqual(checkOutput('Uno', 'uno'), { correct: false, near: true });
	assert.deepEqual(checkOutput('uno\ntres', 'uno\ndos'), { correct: false, line: 2 });
	assert.deepEqual(checkOutput('uno', 'uno\ndos'), { correct: false, line: 2 });
	assert.equal(checkOutput('uno', '\nuno').correct, false);
});

test('los huecos se rellenan en orden', () => {
	const source = '____(____);';
	assert.equal(gaps(source), 2);
	assert.equal(fill(source, ['a', '$&']), 'a($&);');
});

test('completar se corrige ejecutando: vale cualquier respuesta con la que salga lo mismo', () => {
	const exercise = { source: c('printf(____);\n  printf("b\\n");'), language: /** @type {const} */ ('c'), solution: ['"a\\n"'], inputs: [''] };
	assert.equal(checkGaps({ ...exercise, answers: ['"a\\n"'] }).correct, true);
	assert.equal(checkGaps({ ...exercise, answers: ['"%c\\n", \'a\''] }).correct, true);
	assert.deepEqual(checkGaps({ ...exercise, answers: ['"a"'] }), { correct: false, output: 'ab\n', input: '' });
	assert.equal(checkGaps({ ...exercise, answers: ['a'] }).error?.line, 3);
	assert.equal(checkGaps({ ...exercise, answers: [''] }).correct, false);
});

test('completar se prueba con todos los casos', () => {
	const exercise = { source: c('int n; scanf("%d", &n); printf("%d\\n", ____);'), language: /** @type {const} */ ('c'), solution: ['n + n'], inputs: ['2', '5'] };
	assert.equal(checkGaps({ ...exercise, answers: ['2 * n'] }).correct, true);
	assert.equal(checkGaps({ ...exercise, answers: ['n * n'] }).input, '5');
});

test('un programa que no termina se corta', () => {
	assert.equal(run(c('while (1) { }'), 'c').error?.code, 'endless');
});

test('un ejercicio mal escrito no se publica', () => {
	const output = (/** @type {string} */ body) => outputProblem({ lenguaje: 'c', programa: both(c(body)), entrada: '' });
	assert.equal(output('printf("a\\n");'), null);
	assert.match(output('printf("a")') ?? '', /no funciona/);
	assert.match(output('// nada') ?? '', /no escribe nada/);
	assert.match(output('printf("a\\tb");') ?? '', /tabuladores/);
	assert.match(output('printf("a \\n");') ?? '', /espacios/);
	const trap = (/** @type {string[]} */ avisos) => outputProblem({ lenguaje: 'c', programa: both(c('if (1 > 2); printf("a\\n");')), entrada: '', avisos });
	assert.match(trap([]) ?? '', /no funciona/);
	assert.equal(trap(['empty-body']), null);
	assert.match(trap(['empty-body', 'missing-braces']) ?? '', /no da el aviso "missing-braces"/);
	const fillIn = (/** @type {string} */ body, /** @type {string[]} */ solution) => gapsProblem({ lenguaje: 'c', programa: both(c(body)), huecos: { es: solution, en: solution }, casos: [''] });
	assert.equal(fillIn('printf("____");', ['a']), null);
	assert.match(fillIn('printf("____");', ['a', 'b']) ?? '', /1 huecos y hay 2/);
	assert.match(fillIn('printf(____);', ['a']) ?? '', /no funciona/);
	assert.match(fillIn('printf("a"); ____', ['// b']) ?? '', /no comprueba nada/);
});

test('un programa se compara con la solución en todos los casos', () => {
	const solution = c('int n; scanf("%d", &n); printf("%d\\n", 2 * n);');
	const exercise = { language: /** @type {const} */ ('c'), solution, inputs: ['2', '5'] };
	assert.deepEqual(checkProgram({ ...exercise, source: c('int n; scanf("%d", &n); printf("%d", n + n);') }), { correct: true });
	assert.deepEqual(checkProgram({ ...exercise, source: c('int n; scanf("%d", &n); printf("%d\\n", n * n);') }), { correct: false, output: '25', expected: '10', input: '5' });
	assert.equal(checkProgram({ ...exercise, source: c('int n') }).error?.line, 3);
	const problem = (/** @type {string} */ source, good = solution) => solutionProblem({ lenguaje: 'c', programa: both(source), solucion: both(good), casos: ['2', '5'] });
	assert.equal(problem(c('')), null);
	assert.match(problem(solution) ?? '', /ya está bien/);
	assert.match(problem(c(''), c('int n')) ?? '', /no funciona/);
});

test('dejar memoria sin liberar es un fallo, si la solución la libera', () => {
	const program = (/** @type {string} */ end) => `#include <stdio.h>\n#include <stdlib.h>\nint main() {\nint *p = malloc(sizeof(int));\n*p = 5;\nprintf("%d", *p);\n${end}return 0;\n}`;
	const right = program('free(p);\n');
	const wrong = checkProgram({ source: program(''), language: 'c', solution: right, inputs: [''] });
	assert.deepEqual([wrong.correct, wrong.error?.code, wrong.error?.line], [false, 'leak', 4]);
	assert.equal(checkProgram({ source: right, language: 'c', solution: right, inputs: [''] }).correct, true);
	assert.equal(checkProgram({ source: program(''), language: 'c', solution: program(''), inputs: [''] }).correct, true);
});
