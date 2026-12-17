// @ts-check
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { output } from '../../src/programming/testing.js';

test('aggregates.pseudo: lo que escribe', () => {
	const program = readFileSync(new URL('./programs/aggregates.pseudo', import.meta.url), 'utf8');
	assert.equal(output(program, 'pseudocode'), 'Teide 30\nPeide 14\n241\nyzx\n321123\nhola!5');
});
