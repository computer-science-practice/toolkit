import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { untranslatedKeys, untranslatedPages } from '../src/checks/languages.js';

function repo(files) {
	const dir = mkdtempSync(join(tmpdir(), 'csp-languages-'));
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(join(dir, path, '..'), { recursive: true });
		writeFileSync(join(dir, path), text);
	}
	return dir;
}

test('páginas en un solo idioma', () => {
	const dir = repo({
		'src/content/docs/index.md': '',
		'src/content/docs/temario/tema-1.mdx': '',
		'src/content/docs/temario/tema-2.mdx': '',
		'src/content/docs/en/index.mdx': '',
		'src/content/docs/en/temario/tema-1.mdx': '',
		'src/content/docs/en/recursos.md': '',
	});
	assert.deepEqual(untranslatedPages(dir), [
		{ page: 'temario/tema-2', missing: 'en' },
		{ page: 'recursos', missing: 'es' },
	]);
});

test('claves de traducción en un solo idioma, también anidadas', () => {
	const dir = repo({
		'src/content/i18n/es.json': JSON.stringify({ a: 'A', b: 'B' }),
		'src/content/i18n/en.json': JSON.stringify({ a: 'A' }),
		'src/i18n/es.json': JSON.stringify({ nav: { home: 'Inicio' } }),
		'src/i18n/en.json': JSON.stringify({ nav: { home: 'Home', theme: 'Theme' } }),
	});
	assert.deepEqual(untranslatedKeys(dir), [
		{ file: 'src/content/i18n/en.json', key: 'b', missing: 'en' },
		{ file: 'src/i18n/es.json', key: 'nav.theme', missing: 'es' },
	]);
});

test('los textos de la interfaz de toolkit están en los dos idiomas', () => {
	assert.deepEqual(untranslatedKeys(join(import.meta.dirname, '..')), []);
});
