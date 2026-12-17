import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainCardText, renderCardText } from '../src/concepts/card-text.js';
import { conceptSchema } from '../src/concepts/schema.js';

test('el código de una ficha se marca y se escapa', () => {
	assert.equal(renderCardText('Con `a < b && *p` y "x"'), 'Con <code>a &lt; b &amp;&amp; *p</code> y &quot;x&quot;');
	assert.equal(renderCardText('`$x`'), '<code>$x</code>');
	assert.match(renderCardText('`n` y $n^2$'), /^<code>n<\/code> y <span class="katex">/);
});

test('sin HTML, quita las comillas invertidas y los dólares', () => {
	assert.equal(plainCardText('`int n` y $n^2$'), 'int n y n^2');
});

test('un concepto relacionado de otra asignatura puede llevar su nombre', () => {
	const ficha = { nombre: { es: 'A', en: 'A' }, tipo: 'regla', definicion: { es: 'A', en: 'A' } };
	const nombre = { es: 'Puntero', en: 'Pointer' };
	assert.ok(conceptSchema.safeParse({ ...ficha, relacionados: ['b', { id: 'otra/puntero', nombre }] }).success);
	assert.ok(!conceptSchema.safeParse({ ...ficha, relacionados: [{ id: 'b', nombre }] }).success);
});
