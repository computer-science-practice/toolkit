// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highlight, highlightLines } from '../../src/programming/language/highlight.js';

const kinds = (/** @type {string} */ source, /** @type {'pseudocode' | 'c'} */ language) =>
	highlight(source, language).filter(({ kind }) => kind !== 'plain').map(({ kind, text }) => `${kind}:${text}`);

test('distingue palabras, tipos, números, textos y comentarios', () => {
	assert.deepEqual(kinds('if n2 ≤ 10 then { if } writeString("end 5"); end if', 'pseudocode'), ['keyword:if', 'number:10', 'keyword:then', 'comment:{ if }', 'string:"end 5"', 'keyword:end', 'keyword:if']);
	assert.deepEqual(kinds('#include <stdio.h>\nint a = 1.5f; // int\n/* a\nb', 'c'), ['directive:#include', 'type:int', 'number:1.5f', 'comment:// int', 'comment:/* a\nb']);
	assert.deepEqual(kinds('tDay = {MONDAY, TUESDAY}', 'pseudocode'), []);
});

test('el texto del programa no se cuela como HTML', () => {
	assert.deepEqual(highlightLines('a < b && "<i>"', 'c'), ['a &lt; b &amp;&amp; <span class="codigo-string">"&lt;i>"</span>']);
});
