import assert from 'node:assert/strict';
import { test } from 'node:test';
import { highlightJava, javaHtml } from '../../src/programming/language/java.js';

const program = `// Una cuenta
class Cuenta {
    private double saldo = 10.5;
    @Override
    public String toString() { return "Saldo: " + saldo + 'e'; }
}`;

test('las partes juntas dan el programa tal cual', () => {
	assert.equal(highlightJava(program).map((piece) => piece.text).join(''), program);
});

test('cada parte tiene su clase', () => {
	const kinds = Object.fromEntries(highlightJava(program).filter((piece) => piece.kind !== 'plain').map((piece) => [piece.text, piece.kind]));
	assert.equal(kinds['// Una cuenta'], 'comment');
	assert.equal(kinds.class, 'keyword');
	assert.equal(kinds.Cuenta, 'type');
	assert.equal(kinds.double, 'type');
	assert.equal(kinds['10.5'], 'number');
	assert.equal(kinds['@Override'], 'directive');
	assert.equal(kinds['"Saldo: "'], 'string');
	assert.equal(kinds.saldo, undefined);
});

test('el HTML escapa los signos y no corta un comentario de varias líneas', () => {
	const html = javaHtml('/* uno\ndos */ if (a < b) {}');
	assert.match(html, /<span class="codigo-comment">\/\* uno<\/span>\n<span class="codigo-comment">dos \*\/<\/span>/);
	assert.match(html, /a &lt; b/);
});
