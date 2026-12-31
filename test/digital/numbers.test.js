import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkNumber } from '../../src/digital/numbers.js';
import { checkCell } from '../../src/digital/table.js';

const ok = (/** @type {string} */ s, base, solution, digits) => checkNumber(s, { base, solution, digits });

test('números en binario, con espacios y con las cifras justas', () => {
	assert.equal(ok('0101 1100', 2, '01011100', 8).correct, true);
	assert.deepEqual(ok('101 1100', 2, '01011100', 8), { correct: false, reason: 'digits', count: 7 });
	assert.equal(ok('1011100', 2, '01011100').correct, true);
	assert.equal(ok('0102', 2, '0101').reason, 'format');
	assert.equal(ok('101(2', 2, '101').correct, true);
	assert.equal(ok('0b101', 2, '101').correct, true);
	assert.equal(ok('101,1', 2, '101.10').correct, true);
	assert.equal(ok('0110', 2, '0101', 4).reason, 'value');
});

test('decimales y hexadecimales', () => {
	assert.equal(ok('−3,50', 10, '-3.5').correct, true);
	assert.equal(ok('3.5', 10, '-3.5').correct, false);
	assert.equal(ok('0,1', 10, '0.1').correct, true);
	assert.equal(ok('+7', 10, '7').correct, true);
	assert.equal(ok('a7h', 16, 'A7', 2).correct, true);
	assert.equal(ok('0x0A7', 16, 'A7').correct, true);
	assert.equal(ok('G', 16, 'A').reason, 'format');
	assert.equal(ok('1 200', 10, '1200').correct, true);
});

test('casillas de una tabla', () => {
	assert.equal(checkCell('1', '?1'), true);
	assert.equal(checkCell('', '?1'), false);
	assert.equal(checkCell('-', '?X'), true);
	assert.equal(checkCell('0', '?X'), false);
	assert.equal(checkCell('0', '?0|1'), true);
	assert.equal(checkCell('algo', '?*'), true);
	assert.equal(checkCell('0Ah', '?0A', 'hex'), true);
	assert.equal(checkCell('A', '?0A', 'hex'), false);
	assert.equal(checkCell('010', '?10', 'dec'), true);
	assert.equal(checkCell(' e 1 ', '?E1', 'texto'), true);
	assert.equal(checkCell('1.01', '?1,01', 'texto'), true);
	assert.equal(checkCell('1,01', '?1.01', 'texto'), true);
	assert.equal(checkCell('10,1', '?1,01', 'texto'), false);
});
