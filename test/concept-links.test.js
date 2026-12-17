import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinConceptLinks } from '../src/concepts/markdown.js';

const ficha = (name) => ({ nombre: { es: name, en: name }, definicion: { es: 'Definición.', en: 'Definition.' } });
const context = { lang: 'es', subject: 'prueba', concepts: new Map([['a', ficha('A')], ['b', ficha('B')]]) };
const text = (value) => ({ type: 'text', value });
const code = (value) => ({ type: 'inlineCode', value });
/** Los nodos en una línea: `x`, `<código>` y `(enlace: hijos)`. */
const show = (nodes) => nodes.map((node) => (node.type === 'link' ? `(${node.url}: ${show(node.children)})` : node.type === 'inlineCode' ? `<${node.value}>` : node.value)).join('');
const join = (...children) => {
	const result = joinConceptLinks(children, context);
	return result && show(result);
};

test('un enlace con código dentro se junta', () => {
	assert.equal(join(text('[[a|'), code('x'), text(']]')), '(/prueba/conceptos/a/: <x>)');
	assert.equal(join(text('Ver [[a|el tipo '), code('x'), text(' y '), code('y'), text(' más]], fin')), 'Ver (/prueba/conceptos/a/: el tipo <x> y <y> más), fin');
});

test('con más enlaces delante, detrás y dentro del mismo párrafo', () => {
	assert.equal(join(text('[[b]] y [[a|'), code('x'), text(']] y [[b|'), code('y'), text(']] y [[a]].')), '(/prueba/conceptos/b/: B) y (/prueba/conceptos/a/: <x>) y (/prueba/conceptos/b/: <y>) y (/prueba/conceptos/a/: A).');
});

test('sin ninguno repartido, no toca nada', () => {
	assert.equal(join(text('[[a]] y '), code('x')), null);
	assert.equal(join(text('[[a|'), code('x'), text(' sin cerrar')), null);
});
