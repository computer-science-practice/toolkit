import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../src/figures/uml/index.js';
import figure from '../src/figures/redes/figure.js';

const casa = {
	tipo: 'red',
	descripcion: 'El portátil va por Wi-Fi al router, y el router a Internet.|The laptop goes over Wi-Fi to the router, and the router to the Internet.',
	equipos: {
		portatil: { tipo: 'portatil', nombre: 'Portátil|Laptop', en: [0, 0], nota: '192.168.1.20' },
		router: { tipo: 'router', nombre: 'Router', en: [1, 0] },
		internet: { tipo: 'nube', nombre: 'Internet', en: [2, 0] },
	},
	enlaces: [
		{ de: 'portatil', a: 'router', texto: 'Wi-Fi', inalambrico: true },
		{ de: 'router', a: 'internet', texto: '600 Mbit/s', extremos: ['203.0.113.5', ''] },
	],
	zonas: [{ nombre: 'Red de casa|Home network', equipos: ['portatil', 'router'] }],
};

const saludo = {
	tipo: 'mensajes',
	descripcion: 'El cliente envía SYN y el servidor contesta.|The client sends SYN and the server answers.',
	equipos: { c: 'Cliente|Client', s: 'Servidor|Server' },
	mensajes: [
		{ de: 'c', a: 's', sale: 0, llega: 1, texto: 'SYN' },
		{ de: 's', a: 'c', sale: 1, llega: 2, texto: 'SYN-ACK', perdido: true },
	],
	intervalos: [{ equipo: 'c', desde: 0, hasta: 2, texto: 'RTT' }],
};

const trama = {
	tipo: 'campos',
	descripcion: 'Una trama con sus cabeceras.|A frame with its headers.',
	escala: 5,
	filas: [{ titulo: 'Trama|Frame', campos: [{ texto: 'Ethernet', ancho: 14 }, { texto: 'IP', ancho: 20, tono: 2 }] }],
};

test('las tres figuras caben en la colección de diagramas', () => {
	for (const d of [casa, saludo, trama]) assert.ok(diagramSchema.safeParse(d).success, d.tipo);
	assert.equal(diagramSchema.safeParse({ ...casa, descripcion: undefined }).success, false);
});

test('el texto para quien no ve el dibujo es la descripción, en cada idioma', () => {
	assert.equal(drawDiagram(casa, 'es').text, 'El portátil va por Wi-Fi al router, y el router a Internet.');
	assert.equal(drawDiagram(saludo, 'en').text, 'The client sends SYN and the server answers.');
	assert.match(drawDiagram(trama, 'es').svg, /aria-label="Una trama con sus cabeceras\."/);
});

test('el esquema de red dibuja los nombres, las notas y los enlaces inalámbricos discontinuos', () => {
	const { svg } = drawDiagram(casa, 'en');
	assert.match(svg, />Laptop</);
	assert.match(svg, />192\.168\.1\.20</);
	assert.match(svg, />203\.0\.113\.5</);
	assert.match(svg, />Home network</);
	assert.match(svg, /stroke-dasharray/);
});

test('un equipo que no existe, o de un tipo que no existe, es un error', () => {
	assert.throws(() => drawDiagram({ ...casa, enlaces: [{ de: 'portatil', a: 'nas' }] }, 'es'), /nas/);
	assert.throws(() => drawDiagram({ ...casa, equipos: { ...casa.equipos, nas: { tipo: 'disco', nombre: 'NAS', en: [0, 1] } } }, 'es'), /disco/);
});

test('un mensaje que llega antes de salir es un error; uno perdido acaba en una cruz', () => {
	assert.throws(() => drawDiagram({ ...saludo, mensajes: [{ de: 'c', a: 's', sale: 2, llega: 1, texto: 'SYN' }] }, 'es'), /SYN/);
	assert.match(drawDiagram(saludo, 'es').svg, /<path class="red-mensaje" d="M/);
});

test('los campos tienen ancho proporcional, y un nombre que no cabe es un error', () => {
	const { svg } = drawDiagram(trama, 'es');
	assert.match(svg, /width="70" height="34"/);
	assert.match(svg, /width="100" height="34"/);
	assert.throws(() => drawDiagram({ ...trama, escala: 2 }, 'es'), /no cabe/);
});

test('en los ejercicios, la figura es un diagrama, un bloque de texto o un programa', () => {
	assert.match(figure({ diagrama: casa }, { lang: 'es', where: 'x' }), /^<div class="figura"/);
	assert.match(figure({ codigo: { es: 'GET / HTTP/1.1', en: 'GET / HTTP/1.1' } }, { lang: 'en', where: 'x' }), /<pre class="pseudocodigo/);
	assert.match(figure({ java: { es: 'int a = 1;', en: 'int a = 1;' } }, { lang: 'es', where: 'x' }), /<pre class="codigo codigo-suelto[^]*codigo-type">int</);
	assert.throws(() => figure({ java: { es: 'int a;' } }, { lang: 'en', where: 'x' }), /idioma/);
	assert.throws(() => figure({ grafica: {} }, { lang: 'es', where: 'tema-4/x' }), /tema-4\/x/);
});
