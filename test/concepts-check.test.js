import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { conceptProblems } from '../src/checks/concepts.js';

function repo(files) {
	const dir = mkdtempSync(join(tmpdir(), 'csp-concepts-'));
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(join(dir, path, '..'), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
}

test('conceptos sin explicar y explicaciones sin ficha', () => {
	const dir = repo({
		'src/content/conceptos/atomo.yaml': '',
		'src/content/conceptos/conectiva.yml': '',
		'src/content/docs/temario/tema-1.mdx': '<Explica concepto="atomo">x</Explica> <Explica concepto=\'formula\'>y</Explica>',
		'src/content/docs/en/temario/tema-1.mdx': '<Explica concepto="atomo">x</Explica><Explica concepto="conectiva">z</Explica>',
	});
	assert.deepEqual(conceptProblems(dir), [
		{ concept: 'formula', problem: 'unknown', lang: 'es', page: 'temario/tema-1' },
		{ concept: 'conectiva', problem: 'unexplained', lang: 'es' },
	]);
});

test('un repositorio sin fichas no tiene nada que comprobar', () => {
	assert.deepEqual(conceptProblems(repo({ 'src/content/docs/index.md': '' })), []);
});
