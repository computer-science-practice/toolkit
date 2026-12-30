import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';

const draw = (/** @type {any} */ d, lang = 'es') => drawDiagram(diagramSchema.parse(d), /** @type {'es'} */ (lang));
const map = {
	tipo: 'arquitectura',
	piezas: { web: { tipo: 'pantalla', nombre: 'Web de venta|Sales site', en: [0, 0] }, billetes: { nombre: 'Billetes|Tickets', en: [1, 0], nota: '3 copias|3 copies' }, cola: { tipo: 'cola', nombre: 'Avisos|Notices', en: [2, 0] }, datos: { tipo: 'base', nombre: 'Billetes|Tickets', en: [1, 1], falla: true } },
	areas: [{ nombre: 'Venta|Sales', piezas: ['billetes', 'datos'], tipo: 'proceso' }],
	llamadas: [{ de: 'web', a: 'billetes', texto: 'comprar|buy' }, { de: 'billetes', a: 'cola', tipo: 'mensaje' }, { de: 'billetes', a: 'datos' }],
};

test('mapa de arquitectura: la descripción sale de los datos', () => {
	assert.equal(draw(map).text, 'Mapa de arquitectura. Piezas: Web de venta (aplicación); Billetes (servicio, 3 copias); Avisos (cola de mensajes); Billetes (base de datos, falla). Se despliega junto: Venta [Billetes, Billetes]. Llamadas: Web de venta → Billetes (comprar); Billetes → Billetes. Mensajes: Billetes → Avisos.');
	assert.match(draw(map, 'en').text, /Sales site → Tickets \(buy\)/);
	assert.match(draw(map).svg, /llamada directa.*mensaje/);
	assert.doesNotMatch(draw({ ...map, llamadas: map.llamadas.slice(0, 1) }).svg, /llamada directa/);
});

test('mapa de arquitectura: se para si algo se pisa', () => {
	const row = { a: { nombre: 'A', en: [0, 0] }, b: { nombre: 'B', en: [1, 0] }, c: { nombre: 'C', en: [2, 0] } };
	const calls = [{ de: 'a', a: 'c' }];
	assert.throws(() => draw({ tipo: 'arquitectura', piezas: row, llamadas: calls }), /de "a" a "c" atraviesa "b"/);
	assert.ok(draw({ tipo: 'arquitectura', piezas: row, llamadas: [{ ...calls[0], por: [[1, 1]] }] }).svg);
	// Una línea que pasa por encima de todas las piezas cabe en el dibujo.
	const above = draw({ tipo: 'arquitectura', piezas: row, llamadas: [{ ...calls[0], por: [[0, -1], [2, -1]] }] }).svg;
	for (const point of (above.match(/points="([^"]+)"/)?.[1] ?? '-1,-1').split(' ')) assert.ok(point.split(',').every((v) => Number(v) >= 0));
	assert.throws(() => draw({ tipo: 'arquitectura', piezas: { ...row, d: { nombre: 'D', en: [0.1, 0.1] } } }), /se pisan/);
	assert.throws(() => draw({ tipo: 'arquitectura', piezas: row, areas: [{ nombre: 'X', piezas: ['a', 'c'] }] }), /pisa la pieza "b"/);
	assert.throws(() => draw({ tipo: 'arquitectura', piezas: row, llamadas: [{ de: 'a', a: 'z' }] }), /no existe la pieza "z"/);
});

test('hexágono: puertos, adaptadores y sentido de las flechas', () => {
	const d = { tipo: 'hexagono', centro: 'Venta|Sales', entrada: [{ puerto: 'Comprar|Buy', adaptador: 'REST' }], salida: [{ puerto: 'Guardar|Save', adaptador: 'SQL' }, { puerto: 'Cobrar|Charge', adaptador: 'Pagos|Payments' }] };
	assert.equal(draw(d).text, 'Arquitectura hexagonal. En el centro: Venta. Puertos de entrada: Comprar (adaptador: REST). Puertos de salida: Guardar (adaptador: SQL); Cobrar (adaptador: Pagos). Las flechas dicen quién llama a quién.');
	assert.match(draw({ ...d, flechas: 'dependencias' }, 'en').text, /all of them point to the centre/);
	assert.notEqual(draw(d).svg, draw({ ...d, flechas: 'dependencias' }).svg);
});

test('línea de publicación: estados, tramos y varias filas', () => {
	const pasos = [{ nombre: 'Compilar|Build', estado: 'bien' }, { nombre: 'Pruebas|Tests', estado: 'mal' }, { nombre: 'Publicar|Release', estado: 'parado' }];
	assert.equal(draw({ tipo: 'linea-publicacion', pasos, tramos: [{ nombre: 'IC|CI', desde: 0, hasta: 1 }] }).text, 'Línea de publicación. 1, Compilar [bien]; 2, Pruebas [falla]; 3, Publicar [no se ejecuta]. IC: 1-2.');
	assert.ok(draw({ tipo: 'linea-publicacion', pasos, porFila: 2 }).height > draw({ tipo: 'linea-publicacion', pasos }).height);
	assert.throws(() => draw({ tipo: 'linea-publicacion', pasos, porFila: 2, tramos: [{ nombre: 'IC|CI', desde: 0, hasta: 1 }] }), /una fila/);
});

test('versiones: copias y usuarios de cada momento', () => {
	assert.equal(draw({ tipo: 'versiones', momentos: [{ nombre: 'Prueba|Trial', copias: ['1', '1', '2-'], nuevos: 0 }] }).text, 'Dos versiones mientras se publica. Prueba: v1, v1, v2 (sin usuarios); 0 % de los usuarios ven la versión 2.');
	assert.throws(() => draw({ tipo: 'versiones', momentos: [{ nombre: 'X', copias: ['3'], nuevos: 0 }] }));
});
