import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conceptPath, normalize, prepare, search, stem } from '../src/concepts/search.js';

const ficha = (id, es, en = es, alias) => ({ id, nombre: { es, en }, ...(alias && { alias }) });
const algebra = {
	slug: 'algebra',
	name: { es: 'Álgebra', en: 'Algebra' },
	concepts: [
		ficha('multiplicacion-de-matrices', 'Multiplicación de matrices', 'Matrix multiplication'),
		ficha('matriz', 'Matriz', 'Matrix'),
		ficha('adjunto', 'Adjunto', 'Cofactor', { es: ['cofactor', 'menor complementario'], en: ['minor'] }),
		ficha('producto-escalar', 'Producto escalar', 'Dot product'),
		ficha('submatriz', 'Submatriz', 'Submatrix'),
	],
};
const matematicas = {
	slug: 'matematicas',
	name: { es: 'Matemáticas para la Ingeniería', en: 'Mathematics for Engineering' },
	concepts: [ficha('multiplicar', 'Multiplicar fracciones', 'Multiplying fractions'), ficha('funcion', 'Función', 'Function')],
};

const find = (query, lang = 'es', indexes = [algebra, matematicas]) => search(prepare(indexes, lang), query, lang);
const names = (query, lang) => find(query, lang).map(({ name }) => name);

test('sin tildes, mayúsculas ni signos', () => {
	assert.equal(normalize('  Multiplicación  de MATRICES! '), 'multiplicacion de matrices');
	assert.equal(normalize('Año, pingüino'), 'año pinguino');
	assert.deepEqual(names('FUNCION'), ['Función']);
});

test('por trozos de palabra', () => {
	assert.deepEqual(names('multip'), ['Multiplicación de matrices', 'Multiplicar fracciones']);
	assert.deepEqual(names('matri'), ['Matriz', 'Multiplicación de matrices', 'Submatriz']);
});

test('la raíz junta las formas de una palabra', () => {
	assert.equal(stem('multiplicar', 'es'), stem('multiplicacion', 'es'));
	assert.equal(stem('multiplica', 'es'), stem('multiplicacion', 'es'));
	assert.equal(stem('matrices', 'es'), stem('matriz', 'es'));
	assert.equal(stem('funciones', 'es'), stem('funcion', 'es'));
	assert.equal(stem('multiplication', 'en'), 'multiplic');
});

test('primero lo que coincide tal cual y después lo que coincide por la raíz', () => {
	assert.deepEqual(names('multiplicar'), ['Multiplicar fracciones', 'Multiplicación de matrices']);
	assert.deepEqual(names('multiplicación'), ['Multiplicación de matrices', 'Multiplicar fracciones']);
	assert.deepEqual(names('matrices'), ['Multiplicación de matrices', 'Matriz']);
});

test('al principio antes que en medio, y el nombre antes que un alias', () => {
	assert.deepEqual(names('matriz'), ['Matriz', 'Submatriz', 'Multiplicación de matrices']);
	assert.deepEqual(names('escalar'), ['Producto escalar']);
});

test('por un alias, dice cuál', () => {
	assert.deepEqual(find('menor'), [{ subject: 'algebra', id: 'adjunto', name: 'Adjunto', alias: 'menor complementario' }]);
	assert.deepEqual(find('cofactor'), [{ subject: 'algebra', id: 'adjunto', name: 'Adjunto', alias: 'cofactor' }]);
	assert.deepEqual(find('adjunto')[0], { subject: 'algebra', id: 'adjunto', name: 'Adjunto' });
});

test('varias palabras: todas tienen que coincidir, sin contar las vacías', () => {
	assert.deepEqual(names('matrices multiplicar'), ['Multiplicación de matrices']);
	assert.deepEqual(names('producto de escalares'), ['Producto escalar']);
	assert.deepEqual(names('producto matriz'), []);
});

test('en inglés busca en los nombres y alias en inglés', () => {
	assert.deepEqual(names('matrix', 'en'), ['Matrix', 'Matrix multiplication', 'Submatrix']);
	assert.deepEqual(names('multiply', 'en'), ['Multiplying fractions', 'Matrix multiplication']);
	assert.deepEqual(names('menor', 'en'), []);
	assert.equal(find('minor', 'en')[0].alias, 'minor');
});

test('solo en las asignaturas del índice', () => {
	assert.deepEqual(
		find('multip', 'es', [algebra]).map(({ subject }) => subject),
		['algebra'],
	);
	assert.deepEqual(names('nada parecido'), []);
	assert.deepEqual(names('   '), []);
});

test('dirección de la ficha en cada idioma', () => {
	assert.equal(conceptPath('algebra', 'matriz', 'es'), '/algebra/conceptos/matriz/');
	assert.equal(conceptPath('algebra', 'matriz', 'en'), '/algebra/en/conceptos/matriz/');
});
