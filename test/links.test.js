import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brokenLinks } from '../src/checks/links.js';

/** Web compilada de prueba: `{ ruta: html }`. */
function site(files) {
	const dir = mkdtempSync(join(tmpdir(), 'csp-links-'));
	for (const [path, html] of Object.entries(files)) {
		mkdirSync(join(dir, path, '..'), { recursive: true });
		writeFileSync(join(dir, path), html);
	}
	return dir;
}

test('enlaces internos correctos: páginas, anclas, relativos y externos', () => {
	const dir = site({
		'index.html': '<a href="/logica/temario/">t</a><a href="#arriba">a</a><h1 id="arriba"></h1>',
		'temario/index.html': '<a href="../">i</a><a href="tema-1/#reglas">r</a><a href="https://example.org/x">e</a><a href="/matematicas/">m</a>',
		'temario/tema-1/index.html': '<h2 id="reglas"></h2><a href="/logica/favicon.svg">f</a>',
		'favicon.svg': '<svg/>',
	});
	assert.deepEqual(brokenLinks(dir, '/logica/'), []);
});

test('enlaces rotos: página que no existe y ancla que no existe', () => {
	const dir = site({
		'index.html': '<a href="/logica/temario/">t</a><a href="/logica/temario/#nada">a</a><a href="#tampoco">b</a>',
		'temario/index.html': '<h1 id="algo"></h1>',
	});
	assert.deepEqual(brokenLinks(dir, '/logica/'), [
		{ page: 'index.html', href: '/logica/temario/#nada', problem: 'anchor' },
		{ page: 'index.html', href: '#tampoco', problem: 'anchor' },
	]);
	const dir2 = site({ 'index.html': '<a href="/logica/conceptoz/">c</a>' });
	assert.deepEqual(brokenLinks(dir2, '/logica/'), [{ page: 'index.html', href: '/logica/conceptoz/', problem: 'page' }]);
});

test('las anclas y rutas con tildes se comparan sin codificar', () => {
	const dir = site({
		'index.html': '<a href="#las-reglas-b%C3%A1sicas">r</a><h2 id="las-reglas-básicas"></h2><a href="a&amp;b/">x</a>',
		'a&b/index.html': '',
	});
	assert.deepEqual(brokenLinks(dir, '/'), []);
});

test('enlaces a conceptos sin convertir: solo los que se ven, no los del código', () => {
	const dir = site({ 'index.html': '<p>[[puntero|El tipo <code>int *</code>]]</p><pre>[[puntero|x]]</pre><p>m[[1, 2]]</p>' });
	assert.deepEqual(brokenLinks(dir, '/logica/'), [{ page: 'index.html', href: '[[puntero|', problem: 'raw' }]);
});
