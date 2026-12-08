import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { sectionItems } from '../src/sidebar.js';

const docs = mkdtempSync(join(tmpdir(), 'csp-docs-'));
mkdirSync(join(docs, 'temario'));
for (const n of [1, 2, 3]) writeFileSync(join(docs, 'temario', `tema-${n}.mdx`), '');
mkdirSync(join(docs, 'recursos'));

const parts = [
	{ label: { es: 'Primera parte', en: 'First part' }, topics: [1, 2] },
	{ label: { es: 'Segunda parte', en: 'Second part' }, topics: [3, 4] },
	{ label: { es: 'Tercera parte', en: 'Third part' }, topics: [5] },
];

test('sin bloques, la sección se genera sola', () => {
	assert.deepEqual(sectionItems('temario', [], docs), [{ autogenerate: { directory: 'temario' } }]);
});

test('con bloques, portada y un grupo por bloque con los temas que existen', () => {
	assert.deepEqual(sectionItems('temario', parts, docs), [
		{ slug: 'temario' },
		{ label: 'Primera parte', translations: { en: 'First part' }, items: [{ slug: 'temario/tema-1' }, { slug: 'temario/tema-2' }] },
		{ label: 'Segunda parte', translations: { en: 'Second part' }, items: [{ slug: 'temario/tema-3' }] },
	]);
});

test('una sección sin temas no cambia', () => {
	assert.deepEqual(sectionItems('recursos', parts, docs), [{ autogenerate: { directory: 'recursos' } }]);
});
