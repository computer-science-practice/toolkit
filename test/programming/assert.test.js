// @ts-check
// `assert`: se para donde el compilador, y el mensaje dice la condición y lo que valen sus variables.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { analyze, execute } from '../../src/programming/language/index.js';
import { compiler } from '../../src/programming/testing.js';

const c = (/** @type {string} */ body, before = '') => `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#include <assert.h>
#define MAX 10
typedef struct { int size; int items[4]; } tList;
typedef enum { RED, GREEN } tColour;
${before}
int main() {
${body}
return 0;
}
`;
const p = (/** @type {string} */ body) => `type
tList = record size: integer; next: pointer to integer; end record
end type
algorithm test
var
n: integer; x: real; ok: boolean; k: char; s: string; v: vector [3] of integer; a: tList; q: pointer to tList;
end var
n := -2; x := 1.5; ok := false; k := 'a'; s := "hi"; v[1] := 7; a.size := 0; q := null;
${body}
end algorithm
`;

/** @param {string} source @param {'c' | 'pseudocode'} language */
function stopped(source, language) {
	const { program, errors } = analyze(source, language);
	assert.deepEqual(errors, []);
	const { error } = execute(/** @type {NonNullable<typeof program>} */ (program));
	return error && [error.details.condition, error.details.values ?? ''];
}

/** Programa, condición y valores. @type {[string, string, string][]} */
const C_CASES = [
	['int n = -2;\nassert(n >= 0);', 'n >= 0', 'n = -2'],
	['int n = 12;\nassert((n + 1) * 2 < MAX);', '(n + 1) * 2 < MAX', 'n = 12'],
	['int n = 5, v[3] = { 1, 2, 3 };\nassert(n > 0 &&\n  n   <= 3);', 'n > 0 && n <= 3', 'n = 5'],
	['int i = 1, v[3] = { 1, 9, 3 };\nassert(v[i] <= v[i + 1]);', 'v[i] <= v[i + 1]', 'i = 1, v[i] = 9, v[i + 1] = 3'],
	['tList l = { 0 };\nassert(l.size > 0);', 'l.size > 0', 'l.size = 0'],
	['tList l = { 0 }, *p = &l;\nassert(p != NULL && p->size > 0);', 'p != NULL && p->size > 0', 'p->size = 0'],
	['tList *p = NULL;\nassert(p != NULL && p->size > 0);', 'p != NULL && p->size > 0', 'p = NULL'],
	['int n = 3, *p = &n;\nassert(*p == 4);', '*p == 4', '*p = 3'],
	["char k = 'b';\nassert(k == 'a');", "k == 'a'", "k = 'b'"],
	['bool ok = false;\nassert(ok);', 'ok', 'ok = false'],
	['double x = 2.5;\nassert((int) x == 3);', '(int) x == 3', 'x = 2.5'],
	['tColour k = RED;\nassert(k == GREEN);', 'k == GREEN', 'k = RED'],
	['char s[5] = "hola";\nassert(strlen(s) == 3);', 'strlen(s) == 3', ''],
	['int n = 3;\nassert(even(n));', 'even(n)', 'n = 3'],
	['int n = 0;\nassert(n++ > 0);', 'n++ > 0', ''],
	['assert(false);', 'false', ''],
];

test('en C: la condición y los valores', () => {
	for (const [body, ...expected] of C_CASES) assert.deepEqual(stopped(c(body, 'int even(int n) { return n % 2 == 0; }'), 'c'), expected, body);
});

test('en C: el compilador se para en los mismos casos', { skip: compiler ? false : 'no hay compilador de C' }, () => {
	const folder = mkdtempSync(join(tmpdir(), 'assert-'));
	C_CASES.forEach(([body], index) => {
		const path = join(folder, `${index}.c`);
		writeFileSync(path, c(body, 'int even(int n) { return n % 2 == 0; }'));
		execFileSync(/** @type {string} */ (compiler), ['-std=c11', '-w', '-o', `${path}.out`, path]);
		const { signal, stderr } = spawnSync(`${path}.out`, { encoding: 'utf8' });
		assert.equal(signal, 'SIGABRT', body);
		assert.match(stderr, /assert/i);
	});
});

test('en pseudocódigo: la condición y los valores', () => {
	for (const [body, ...expected] of [
		['assert(n >= 0);', 'n >= 0', 'n = -2'],
		['assert(not (n < 0 or ok));', 'not (n < 0 or ok)', 'n = -2, ok = false'],
		['assert(x > 2.0 and n = 1);', 'x > 2.0 and n = 1', 'x = 1.5, n = -2'],
		['assert(ok);', 'ok', 'ok = false'],
		["assert(k = 'b' or s = \"no\");", "k = 'b' or s = \"no\"", "k = 'a', s = \"hi\""],
		['assert(v[1] < a.size);', 'v[1] < a.size', 'v[1] = 7, a.size = 0'],
		['assert(q <> null and q^.size > 0);', 'q <> null and q^.size > 0', 'q = null'],
	]) assert.deepEqual(stopped(p(body), 'pseudocode'), expected, body);
});

test('si se cumple, el programa sigue', () => {
	assert.equal(stopped(c('int n = 2;\nassert(n > 0);\nassert(n);'), 'c'), null);
	assert.equal(stopped(p('assert(n < 0);'), 'pseudocode'), null);
});

test('una asignación en la condición da un aviso, y solo uno', () => {
	const { warnings } = analyze(c('int n = 2;\nassert(n = 3);'), 'c');
	assert.deepEqual(warnings.map(({ code }) => code), ['assign-in-condition']);
});

test('no se propone `assert` por otra palabra corta', () => {
	assert.deepEqual(analyze(c('insert(2);'), 'c').errors.map(({ code }) => code), ['unknown-function']);
	assert.deepEqual(analyze(c('asert(2 > 1);'), 'c').errors.map(({ code, details }) => [code, details.guess]), [['unknown-function-guess', 'assert']]);
});
