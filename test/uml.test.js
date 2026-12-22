import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../src/figures/uml/index.js';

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

// Diagramas de la orientación a objetos.
const shapes = {
	entidades: {
		figura: { nombre: 'Figura|Shape', en: [0, 0], estereotipo: 'interface', operaciones: ['+ area(): double'] },
		circulo: { nombre: 'Circulo|Circle', en: [0, 1], atributos: [{ texto: '- creados: int|- created: int', estatico: true }], operaciones: [{ texto: '+ dibujar()|+ draw()', abstracto: true }] },
		pintor: { nombre: 'Pintor|Painter', en: [1, 1], operaciones: [] },
	},
	relaciones: [{ de: 'pintor', a: 'circulo', tipo: 'dependencia' }],
	jerarquias: [{ general: 'figura', especificas: ['circulo'], realizacion: true }],
};

test('una clase cuenta su estereotipo, sus operaciones y sus miembros de clase y abstractos', () => {
	const { text } = drawDiagram(shapes, 'es');
	assert.match(text, /^Figura \(interface\): sin atributos; operaciones \+ area\(\): double\./);
	assert.match(text, /Circulo: atributos - creados: int \(de clase\); operaciones \+ dibujar\(\) \(abstracta\)\./);
	assert.match(text, /Pintor: sin atributos; sin operaciones\./);
	assert.match(text, /Pintor depende de Circulo\. Figura la implementan Circulo\.$/);
	assert.match(drawDiagram(shapes, 'en').text, /Circle: attributes - created: int \(static\); operations \+ draw\(\) \(abstract\)\./);
});

test('el dibujo marca el estereotipo, los miembros de clase, la dependencia y la realización', () => {
	const { svg } = drawDiagram(shapes, 'es');
	assert.match(svg, /&lt;&lt;interface&gt;&gt;/);
	assert.match(svg, /class="uml-attribute uml-static"[^>]*>- creados: int</);
	assert.match(svg, /class="uml-attribute uml-abstract"[^>]*>\+ dibujar\(\)</);
	assert.equal(svg.match(/stroke-dasharray="6 5"/g)?.length, 4);
});

test('con operaciones, la caja tiene tres partes y es más alta', () => {
	const two = { entidades: { a: { nombre: 'A', en: [0, 0], atributos: ['x'] } } };
	const three = { entidades: { a: { nombre: 'A', en: [0, 0], atributos: ['x'], operaciones: [] } } };
	assert.ok(drawDiagram(three, 'es').height > drawDiagram(two, 'es').height);
});

test('la navegabilidad se dice y se dibuja con punta de flecha', () => {
	const pair = (/** @type {string} */ flecha) => ({ entidades: { a: { nombre: 'A', en: [0, 0] }, b: { nombre: 'B', en: [1, 0] } }, relaciones: [{ de: 'a', a: 'b', m: ['1', '*'], flecha }] });
	assert.match(drawDiagram(pair('a'), 'es').text, /navegable hacia B\.$/);
	assert.match(drawDiagram(pair('ambas'), 'en').text, /navigable towards A and B\.$/);
	const arrows = (/** @type {string} */ f) => drawDiagram(pair(f), 'es').svg.match(/<polyline/g)?.length ?? 0;
	assert.equal(arrows('ambas') - arrows('a'), 1);
});

test('un objeto lleva el nombre subrayado y una clase parametrizada, su parámetro', () => {
	const { svg, text } = drawDiagram({ entidades: { ana: { nombre: 'ana: Persona', en: [0, 0], objeto: true, atributos: ['nombre = "Ana"'] }, lista: { nombre: 'Lista', en: [1, 0], parametros: 'T' } } }, 'es');
	assert.match(svg, /class="uml-name uml-static"[^>]*>ana: Persona</);
	assert.match(svg, /stroke-dasharray="4 3"/);
	assert.match(text, /Lista \(con parámetro T\)/);
});

test('el esquema acepta lo nuevo y rechaza lo que no existe', () => {
	assert.ok(diagramSchema.safeParse(shapes).success);
	assert.ok(!diagramSchema.safeParse({ ...shapes, relaciones: [{ de: 'pintor', a: 'circulo', flecha: 'arriba' }] }).success);
	assert.ok(!diagramSchema.safeParse({ entidades: { a: { nombre: 'A', en: [0, 0], atributos: [{ texto: 'x', final: true }] } } }).success);
});

test('la caja asociativa dice qué guarda, sin nombrar entidad ni clase', () => {
	const cast = {
		entidades: { actor: { nombre: 'Actor', en: [0, 0] }, peli: { nombre: 'Película|Film', en: [2, 0] }, reparto: { nombre: 'Reparto|Casting', en: [1, 1], atributos: ['personaje|character'] } },
		relaciones: [{ de: 'actor', a: 'peli', m: ['*', '*'], asociativa: 'reparto' }],
	};
	assert.match(drawDiagram(cast, 'es').text, /Reparto: guarda los datos de la relación entre Actor y Película\.$/);
	assert.match(drawDiagram(cast, 'en').text, /Casting: holds the data of the relationship between Actor and Film\.$/);
	const nary = {
		entidades: { a: { nombre: 'A', en: [0, 0] }, b: { nombre: 'B', en: [2, 0] }, c: { nombre: 'C', en: [1, 2] }, d: { nombre: 'D', en: [2, 2] } },
		relaciones: [{ entre: [{ entidad: 'a', m: '*' }, { entidad: 'b', m: '*' }, { entidad: 'c', m: '*' }], en: [1, 1], asociativa: 'd' }],
	};
	assert.match(drawDiagram(nary, 'es').text, /D: guarda los datos de la relación entre A, B y C\.$/);
});
