import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawDiagram } from '../src/figures/uml/index.js';

const shop = {
	entidades: {
		cliente: { nombre: 'Cliente|Customer', en: [0, 0], atributos: ['id {id}', 'nombre|name'] },
		bici: { nombre: 'Bici|Bike', en: [1, 0], atributos: ['id {id}'] },
	},
	relaciones: [{ de: 'cliente', a: 'bici', m: ['1', '0..*'], nombre: 'tiene ▸|owns ▸' }],
};

test('el texto cuenta las entidades y las relaciones, en cada idioma', () => {
	assert.equal(drawDiagram(shop, 'es').text, 'Cliente: atributos id {id}, nombre. Bici: atributos id {id}. Cliente (1) se relaciona con Bici (0..*), tiene.');
	assert.equal(drawDiagram(shop, 'en').text, 'Customer: attributes id {id}, name. Bike: attributes id {id}. Customer (1) is related to Bike (0..*), owns.');
});

test('una relación con una entidad que no existe es un error', () => {
	assert.throws(() => drawDiagram({ ...shop, relaciones: [{ de: 'cliente', a: 'moto', m: ['1', '1'] }] }, 'es'), /moto/);
});

test('entre dos cajas de la misma fila cabe el nombre de la relación', () => {
	const long = { ...shop, relaciones: [{ ...shop.relaciones[0], nombre: 'ha comprado alguna vez en la tienda' }] };
	assert.ok(drawDiagram(long, 'es').width > drawDiagram(shop, 'es').width + 100);
});

test('el lazo de una relación de una entidad consigo misma no se corta', () => {
	const solo = { entidades: { empleado: { nombre: 'Empleado', en: [0, 0] } } };
	const jefe = { ...solo, relaciones: [{ de: 'empleado', a: 'empleado', m: ['0..1', '0..*'] }] };
	assert.ok(drawDiagram(jefe, 'es').width >= drawDiagram(solo, 'es').width + 46);
});
