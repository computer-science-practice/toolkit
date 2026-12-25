import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Norma del proyecto: en lo que se publica, comillas y apóstrofos rectos.
for (const path of ['../src/i18n/es.json', '../src/i18n/en.json', '../src/programming/i18n/es.json', '../src/programming/i18n/en.json', '../src/sql/i18n/es.json', '../src/sql/i18n/en.json']) {
	test(`${path}: solo comillas rectas`, () => {
		const texts = JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
		for (const [key, text] of Object.entries(texts)) assert.doesNotMatch(text, /[«»“”‘’]/, key);
	});
}
