import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { samplePages } from '../src/checks/accessibility.js';

test('se revisa el inicio y la primera página de cada sección, en los dos idiomas', () => {
	const dir = mkdtempSync(join(tmpdir(), 'csp-a11y-'));
	for (const page of ['', 'temario/', 'temario/tema-1/', 'temario/tema-10/', 'temario/tema-2/', 'examen-final/', 'en/', 'en/temario/tema-1/', '_astro/x/']) {
		mkdirSync(join(dir, page), { recursive: true });
		writeFileSync(join(dir, page, 'index.html'), '');
	}
	assert.deepEqual(samplePages(dir), ['', 'examen-final/', 'temario/tema-1/', 'en/', 'en/temario/tema-1/']);
});
