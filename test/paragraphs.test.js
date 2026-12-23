import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderParagraphs } from '../src/concepts/inline.js';

const context = { lang: 'es', subject: 'prueba', concepts: new Map() };

test('dos párrafos separados por una línea en blanco', () => {
	assert.equal(renderParagraphs('Uno\ncon dos líneas.\n\nDos.', context), '<p>Uno con dos líneas.</p><p>Dos.</p>');
});

test('un bloque de filas con la segunda de guiones es una tabla, con cabecera', () => {
	const html = renderParagraphs('Con esta tabla:\n\n| Prefijo | Enlace |\n|---|---|\n| `10.0.0.0/8` | 1 |\n| `10.20.0.0/16` | 2 |', context);
	assert.equal(
		html,
		'<p>Con esta tabla:</p><table><thead><tr><th scope="col">Prefijo</th><th scope="col">Enlace</th></tr></thead>' +
			'<tbody><tr><td><code>10.0.0.0/8</code></td><td>1</td></tr><tr><td><code>10.20.0.0/16</code></td><td>2</td></tr></tbody></table>'
	);
});

test('filas sin la de guiones siguen siendo un párrafo', () => {
	assert.equal(renderParagraphs('| a | b |\n| c | d |', context), '<p>| a | b | | c | d |</p>');
});
