// @ts-check
// Los pasos que se guardan al ejecutar: de ahí salen la tabla de seguimiento y el paso a paso.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, execute } from '../../src/programming/language/index.js';

/** @param {string} source @param {import('../../src/programming/language/ast.js').Language} language @param {number} [record] */
function steps(source, language, record = 100) {
	const { program, errors } = analyze(source, language);
	assert.deepEqual(errors, []);
	assert.ok(program);
	const result = execute(program, { record });
	return { ...result, short: result.steps.map(({ line, kind, result: test, variables }) => [line, kind === 'test' ? test : kind, variables.map(({ name, value }) => `${name}=${value}`).join(' ')]) };
}

test('pseudocódigo: cada línea, cada condición y el final, con las variables de ese momento', () => {
	const { short, output } = steps('algorithm a\nvar\ni, n: integer;\nend var\nn := 0;\nfor i := 1 to 2 do\nn := n + i;\nend for\nwriteInteger(n);\nend algorithm', 'pseudocode');
	assert.equal(output, '3');
	assert.deepEqual(short, [
		[5, 'statement', 'i=null n=null'],
		[6, 'statement', 'i=null n=0'],
		[6, true, 'i=1 n=0'],
		[7, 'statement', 'i=1 n=0'],
		[6, true, 'i=2 n=1'],
		[7, 'statement', 'i=2 n=1'],
		[6, false, 'i=3 n=3'],
		[9, 'statement', 'i=3 n=3'],
		[9, 'end', 'i=3 n=3'],
	]);
});

test('C: una variable existe desde que se declara hasta que se cierra su bloque', () => {
	const { short } = steps('int main() {\nint a = 1;\nif (a == 1) {\nint b = a + 1;\na = b;\n}\nreturn 0;\n}', 'c');
	assert.deepEqual(short, [
		[2, 'statement', ''],
		[3, true, 'a=1'],
		[4, 'statement', 'a=1'],
		[5, 'statement', 'a=1 b=2'],
		[7, 'statement', 'a=2'],
		[7, 'end', 'a=2'],
	]);
});

test('una variable con el nombre de otra de fuera la tapa solo dentro de su bloque', () => {
	const { short } = steps('int main() {\nint a = 1;\n{ int a = 2;\na = 3; }\na = a + 1;\nreturn 0;\n}', 'c');
	assert.deepEqual(short.map((step) => step[2]), ['', 'a=1', 'a=2', 'a=1', 'a=2', 'a=2']);
});

test('se guardan como mucho los pasos que se piden, y el programa sigue hasta el final', () => {
	const result = steps('#include <stdio.h>\nint main() {\nint i;\nfor (i = 0; i < 100; i++) { }\nprintf("%d", i);\nreturn 0;\n}', 'c', 10);
	assert.equal(result.steps.length, 10);
	assert.equal(result.cut, true);
	assert.equal(result.output, '100');
});

test('los valores se ven como se escriben', () => {
	const { steps: all } = steps('typedef enum { LOW, HIGH } tLevel;\nint main() {\nfloat f = 0.1f; double d = 1e-7; char c = \'\\n\'; tLevel level = HIGH;\nreturn 0;\n}', 'c');
	assert.deepEqual(all.at(-1)?.variables, [
		{ name: 'f', type: 'float', value: '0.1' },
		{ name: 'd', type: 'double', value: '0.0000001' },
		{ name: 'c', type: 'char', value: "'\\n'" },
		{ name: 'level', type: 'tLevel', value: 'HIGH' },
	]);
});

test('and y or no miran el segundo lado si no hace falta', () => {
	const { output } = steps('algorithm a\nvar\nn: integer;\nend var\nn := 0;\nif n ≠ 0 and 10 div n > 1 then\nwriteString("no");\nelse\nif n = 0 or 10 div n > 1 then\nwriteString("yes");\nend if\nend if\nend algorithm', 'pseudocode');
	assert.equal(output, 'yes');
});
