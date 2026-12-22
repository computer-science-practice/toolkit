import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeObjects, drawObjects, objectsSchema } from '../src/figures/objects.js';

const accounts = {
	pila: [{ metodo: 'main', variables: { a: { ref: 'c1' }, b: { ref: 'c1' }, 'otra|other': null, n: 3 } }],
	objetos: {
		c1: { clase: 'Cuenta|Account', campos: { 'titular|owner': { ref: 's1' }, 'saldo|balance': 150 } },
		c2: { clase: 'Cuenta|Account', campos: { 'titular|owner': null, 'saldo|balance': 0 } },
		s1: { clase: 'String', valor: '"Ana"' },
	},
};

test('el texto cuenta las variables, a qué objeto apunta cada una y los objetos, en cada idioma', () => {
	assert.equal(
		describeObjects(accounts, 'es'),
		'Memoria. main: a = apunta a Cuenta 1; b = apunta a Cuenta 1; otra = null; n = 3. Objetos: Cuenta 1 = {titular: apunta a String, saldo: 150}; Cuenta 2 = {titular: null, saldo: 0}; String = "Ana".',
	);
	assert.match(describeObjects(accounts, 'en'), /^Memory\. main: a = points to Account 1; .* other = null; .* Objects: Account 1 = \{owner: points to String, balance: 150\}/);
});

test('una flecha por cada referencia y ninguna para null', () => {
	const svg = drawObjects(accounts, 'es');
	assert.equal(svg.match(/class="memoria-flecha"/g)?.length, 3);
	assert.match(svg, />null</);
	assert.match(svg, /class="memoria-titulo"[^>]*>Cuenta</);
});

test('un vector enseña sus elementos y un método llamado va debajo de main', () => {
	const data = { pila: [{ metodo: 'main', variables: { v: { ref: 'v1' } } }, { metodo: 'sumar|add', variables: { w: { ref: 'v1' } } }], objetos: { v1: { clase: 'int[]', elementos: [4, 8] } } };
	assert.equal(describeObjects(data, 'en'), 'Memory. main: v = points to int[]. add: w = points to int[]. Objects: int[] = [4, 8].');
});

test('una referencia a un objeto que no existe es un error', () => {
	assert.throws(() => drawObjects({ pila: [{ metodo: 'main', variables: { a: { ref: 'x' } } }] }, 'es'), /"x"/);
});

test('el esquema acepta los tres tipos de objeto y rechaza lo que no existe', () => {
	assert.ok(objectsSchema.safeParse(accounts).success);
	assert.ok(!objectsSchema.safeParse({ pila: [{ metodo: 'main', variables: { a: { apunta: 'c1' } } }] }).success);
	assert.ok(!objectsSchema.safeParse({ pila: [], objetos: { 'c:1': { clase: 'A', valor: '1' } } }).success);
});

test('el dibujo entero, variables incluidas, no pasa del ancho máximo: los objetos bajan de línea', () => {
	const texto = '"xxxxxxxxxx"';
	const data = {
		pila: [{ metodo: 'main', variables: { primera: { ref: 'a' } } }],
		objetos: {
			a: { clase: 'Alfa', campos: { texto, otro: { ref: 'b' } } },
			b: { clase: 'Beta', campos: { texto, otro: { ref: 'c' } } },
			c: { clase: 'Gamma', campos: { texto, otro: null } },
		},
	};
	const width = Number(/viewBox="0 0 ([\d.]+)/.exec(drawObjects(data, 'es'))?.[1]);
	assert.ok(width <= 640, String(width));
});
