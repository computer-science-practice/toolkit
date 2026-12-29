import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkValue, readValue, sameList } from '../../src/ai/numbers.js';
import { checkCell } from '../../src/digital/table.js';

test('los números, con coma, punto, fracción o tanto por ciento', () => {
	for (const text of ['0,375', '.375', '3/8', '37,5 %', ' 0.375 ']) assert.equal(readValue(text), 0.375, text);
	assert.equal(readValue('−4'), -4);
	for (const text of ['', 'a', '1/0', '1,2,3', '3/']) assert.equal(readValue(text), null, text);
});

test('un entero, exacto; lo demás, con un 1 % de margen, y por qué falla', () => {
	assert.ok(checkValue('12', 12).correct);
	assert.ok(!checkValue('12,1', 12).correct);
	assert.ok(checkValue('0,33', 1 / 3).correct);
	assert.ok(checkValue('1/3', 1 / 3).correct);
	assert.equal(checkValue('0,3', 1 / 3).reason, undefined);
	assert.equal(checkValue('0,32', 1 / 3).reason, 'close');
	assert.equal(checkValue('-0,5', 0.5).reason, 'sign');
	assert.equal(checkValue('83', 0.83).reason, 'percent');
	assert.equal(checkValue('0,17', 0.83).reason, 'complement');
	assert.equal(checkValue('uno', 1).reason, 'format');
});

test('listas en orden y conjuntos', () => {
	for (const text of ['A, C, B', 'a c b', 'ACB', '[A; C; B]', 'A → C → B']) assert.ok(sameList(text, 'A, C, B'), text);
	assert.ok(!sameList('A, B, C', 'A, C, B'));
	assert.ok(sameList('A, B, C', 'A, C, B', false));
	assert.ok(!sameList('A, B', 'A, C, B', false));
	for (const text of ['-', '∅', '{ }', 'vacía', 'empty']) assert.ok(sameList(text, '-'), text);
	assert.ok(!sameList('A', '-'));
	assert.ok(sameList('S1 S2', 'S1, S2'));
});

test('las casillas nuevas de las tablas', () => {
	assert.ok(checkCell('b c', '?B, C', 'lista'));
	assert.ok(!checkCell('c b', '?B, C', 'lista'));
	assert.ok(checkCell('c b', '?B, C', 'conjunto'));
	assert.ok(checkCell('0,667', '?0,6667', 'num'));
	assert.ok(!checkCell('0,6', '?0,6667', 'num'));
	assert.ok(checkCell('9', '?9', 'num'));
	assert.ok(checkCell('∞', '?∞', 'num'));
});
