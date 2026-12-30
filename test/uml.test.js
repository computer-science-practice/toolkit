import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../src/figures/uml/index.js';
import figure, { drawDiagramFigure } from '../src/figures/uml/figure.js';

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

test('una relación con codo a la derecha rodea las cajas', () => {
	const lote = {
		entidades: { producto: { nombre: 'Producto', en: [0, 0] }, suelto: { nombre: 'Suelto', en: [0, 1] }, lote: { nombre: 'Lote', en: [1, 1] } },
		relaciones: [{ de: 'lote', a: 'producto', tipo: 'agregacion', codo: 'derecha', m: ['1', '*'], nombre: 'contiene' }],
		jerarquias: [{ general: 'producto', especificas: ['suelto', 'lote'] }],
	};
	assert.ok(diagramSchema.safeParse(lote).success);
	const { svg, width } = drawDiagram(lote, 'es');
	const boxes = [...svg.matchAll(/<rect[^>]* x="([\d.]+)"[^>]* width="([\d.]+)"/g)].map((m) => Number(m[1]) + Number(m[2]));
	const line = [...svg.matchAll(/<polyline class="uml-line" points="([^"]+)"/g)].map((m) => m[1].split(' ').map((p) => p.split(',').map(Number))).find((p) => p.length === 4 && p[1][0] === p[2][0]);
	assert.ok(line && line[1][0] > Math.max(...boxes) && line[1][0] < width);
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

// Diagramas de casos de uso.
const library = {
	tipo: 'casos-de-uso',
	sistema: 'Biblioteca|Library',
	actores: { socio: { nombre: 'Socio|Member' }, usuario: { nombre: 'Usuario|User', lado: 'derecha' }, banco: { nombre: 'Banco|Bank', lado: 'derecha' } },
	casos: { pedir: { nombre: 'Pedir un libro|Borrow a book' }, entrar: { nombre: 'Identificarse|Log in', en: [1, 0] }, multa: { nombre: 'Pagar una multa|Pay a fine' } },
	relaciones: [{ actor: 'socio', caso: 'pedir' }, { actor: 'banco', caso: 'multa' }, { de: 'pedir', a: 'entrar', tipo: 'include' }, { de: 'multa', a: 'pedir', tipo: 'extend', condicion: 'hay retraso|it is late' }],
	jerarquias: [{ general: 'usuario', especificas: ['socio'] }],
};

test('un diagrama de casos de uso cuenta el sistema, los actores, los casos y sus relaciones', () => {
	assert.equal(drawDiagram(library, 'es').text, 'Sistema Biblioteca. Actores: Socio, Usuario y Banco. Casos de uso: Pedir un libro, Identificarse y Pagar una multa. Socio participa en Pedir un libro. Banco participa en Pagar una multa. Pedir un libro incluye Identificarse. Pagar una multa extiende Pedir un libro, si hay retraso. Socio es un tipo de Usuario.');
	assert.match(drawDiagram(library, 'en').text, /Pay a fine extends Borrow a book, if it is late\. Member is a kind of User\.$/);
});

test('el dibujo de casos de uso lleva elipses, monigotes, include y extend sin comillas angulares', () => {
	const { svg } = drawDiagram(library, 'es');
	assert.equal(svg.match(/<ellipse/g)?.length, 3);
	assert.equal(svg.match(/<circle/g)?.length, 3);
	assert.match(svg, /&lt;&lt;include&gt;&gt;/);
	assert.match(svg, /\[hay retraso\]/);
	assert.ok(!/[«»]/.test(svg));
	assert.equal(svg.match(/stroke-dasharray="6 5"/g)?.length, 2);
	assert.equal(svg.match(/<polygon class="uml-agregacion"/g)?.length, 1);
});

test('los actores van a su lado del sistema', () => {
	const { svg } = drawDiagram(library, 'es');
	const box = Number(svg.match(/<rect class="uml-box" x="([\d.]+)"/)?.[1]);
	const heads = [...svg.matchAll(/<circle class="uml-box" cx="([\d.]+)"/g)].map((m) => Number(m[1]));
	assert.ok(heads[0] < box && heads[1] > box && heads[2] > box);
});

test('un caso de uso que no existe, o dos en el mismo sitio, es un error', () => {
	assert.throws(() => drawDiagram({ ...library, relaciones: [{ actor: 'socio', caso: 'devolver' }] }, 'es'), /devolver/);
	assert.throws(() => drawDiagram({ ...library, casos: { a: { nombre: 'A', en: [0, 0] }, b: { nombre: 'B', en: [0, 0] } }, relaciones: [] }, 'es'), /mismo sitio/);
});

// Diagramas de actividades y de estados.
const booking = {
	tipo: 'actividades',
	carriles: ['Huésped|Guest', 'Sistema|System'],
	nodos: {
		inicio: { tipo: 'inicio', en: [0, 0] },
		fechas: { texto: 'Elegir fechas|Choose dates', en: [0, 1] },
		hay: { tipo: 'decision', en: [1, 2] },
		partir: { tipo: 'paralelo', en: [1, 3] },
		bloquear: { texto: 'Bloquear habitación|Block room', en: [1, 4] },
		pagar: { texto: 'Pagar|Pay', en: [0, 4] },
		fin: { tipo: 'fin', en: [1, 5] },
	},
	flujos: [['inicio', 'fechas'], ['fechas', 'hay'], { de: 'hay', a: 'fechas', guarda: 'no hay sitio|not available' }, { de: 'hay', a: 'partir', guarda: 'hay sitio|available' }, ['partir', 'bloquear'], ['partir', 'pagar'], ['bloquear', 'fin']],
};

test('un diagrama de actividades cuenta los carriles y adónde lleva cada nodo', () => {
	assert.equal(
		drawDiagram(booking, 'es').text,
		'Carriles: Huésped y Sistema. Inicio (Huésped): pasa a Elegir fechas. Elegir fechas (Huésped): pasa a decisión. Decisión (Sistema): si [no hay sitio], pasa a Elegir fechas; si [hay sitio], pasa a bifurcación en paralelo. Bifurcación en paralelo (Sistema): pasa a Bloquear habitación; pasa a Pagar. Bloquear habitación (Sistema): pasa a final.',
	);
	assert.match(drawDiagram(booking, 'en').text, /^Swimlanes: Guest and System\. Start \(Guest\): goes to Choose dates\./);
});

test('el dibujo de actividades lleva las guardas, la barra y el bucle por un lado', () => {
	const { svg } = drawDiagram(booking, 'es');
	assert.match(svg, /\[no hay sitio\]/);
	assert.match(svg, /<rect class="uml-composicion"/);
	assert.match(svg, /<polygon class="uml-box"/);
	assert.equal(svg.match(/<text class="uml-name"/g)?.length, 2);
	// El bucle sube por un lado: cuatro puntos, del rombo a la acción.
	assert.ok([...svg.matchAll(/<polyline class="uml-line" points="([^"]+)"\/>/g)].some((m) => m[1].split(' ').length === 4));
});

test('un diagrama de estados nombra los eventos y separa la ida y la vuelta', () => {
	const screens = {
		tipo: 'estados',
		nodos: { inicio: { tipo: 'inicio', en: [0, 0] }, portada: { texto: 'Portada|Home', en: [0, 1] }, lista: { texto: 'Resultados|Results', en: [1, 1] } },
		flujos: [['inicio', 'portada'], { de: 'portada', a: 'lista', evento: 'Buscar|Search' }, { de: 'lista', a: 'portada', evento: 'Volver|Back' }],
	};
	assert.equal(drawDiagram(screens, 'es').text, 'Inicio: pasa a Portada. Portada: con Buscar, pasa a Resultados. Resultados: con Volver, pasa a Portada.');
	const ys = [...drawDiagram(screens, 'es').svg.matchAll(/<text class="uml-label" x="[\d.]+" y="([\d.]+)"/g)].map((m) => Number(m[1]));
	assert.ok(Math.abs(ys[0] - ys[1]) > 20);
});

test('un nodo fuera de los carriles o sin texto es un error', () => {
	assert.throws(() => drawDiagram({ ...booking, nodos: { ...booking.nodos, fuera: { texto: 'X', en: [2, 0] } } }, 'es'), /fuera de la cuadrícula/);
	assert.throws(() => drawDiagram({ tipo: 'actividades', nodos: { a: { en: [0, 0] } }, flujos: [] }, 'es'), /no tiene texto/);
	assert.throws(() => drawDiagram({ ...booking, flujos: [['inicio', 'nada']] }, 'es'), /nada/);
});

const sale = {
	tipo: 'secuencia',
	participantes: { ana: { nombre: 'Ana', actor: true }, taquilla: ':Taquilla|:BoxOffice', sala: ':Sala|:Room', entrada: ':Entrada|:Ticket' },
	mensajes: [
		{ de: 'ana', a: 'taquilla', texto: 'comprar(2)|buy(2)' },
		{ de: 'taquilla', a: 'sala', texto: 'hay(2)|has(2)' },
		{ de: 'sala', a: 'sala', texto: 'contar()|count()' },
		{ de: 'sala', a: 'taquilla', texto: 'libre|free', tipo: 'respuesta' },
		{
			marco: 'alt',
			partes: [
				{ guarda: 'libre|free', mensajes: [{ marco: 'loop', partes: [{ guarda: '2 veces|2 times', mensajes: [{ de: 'taquilla', a: 'entrada', texto: 'precio|price', tipo: 'crear' }] }] }, { de: 'taquilla', a: 'ana', texto: 'entradas|tickets', tipo: 'respuesta' }] },
				{ guarda: 'si no|else', mensajes: [{ de: 'taquilla', a: 'ana', texto: 'aviso|warning', tipo: 'respuesta' }] },
			],
		},
	],
};

test('un diagrama de secuencia cuenta los mensajes en orden y los marcos', () => {
	assert.equal(
		drawDiagram(sale, 'es').text,
		'Participantes: Ana, :Taquilla, :Sala y :Entrada. Ana llama a :Taquilla: comprar(2). :Taquilla llama a :Sala: hay(2). :Sala se llama a sí mismo: contar(). :Sala responde a :Taquilla: libre. Si [libre]. Se repite [2 veces]. :Taquilla crea :Entrada con precio. Fin del marco. :Taquilla responde a Ana: entradas. Si no. :Taquilla responde a Ana: aviso. Fin del marco.',
	);
	assert.match(drawDiagram(sale, 'en').text, /Otherwise\. :BoxOffice answers Ana: warning/);
});

test('el dibujo de secuencia pone una barra por activación, los marcos y las respuestas discontinuas', () => {
	const { svg } = drawDiagram(sale, 'es');
	// Una cabecera por objeto y una barra por activación: Ana, la taquilla, la sala y la sala otra vez.
	assert.equal(svg.match(/<rect class="uml-head"/g)?.length, 3 + 4);
	assert.equal(svg.match(/<rect class="uml-line"/g)?.length, 2);
	// Cuatro líneas de vida, tres respuestas, una creación y la separación de las dos partes.
	assert.equal(svg.match(/stroke-dasharray/g)?.length, 4 + 3 + 1 + 1);
});

test('la barra de quien llama acaba después que la del llamado, aunque no haya respuesta', () => {
	const cadena = { tipo: 'secuencia', participantes: { a: { nombre: ':A' }, b: { nombre: ':B' }, c: { nombre: ':C' } }, mensajes: [{ de: 'a', a: 'b', texto: 'uno()' }, { de: 'b', a: 'c', texto: 'dos()' }] };
	const { svg } = drawDiagram(cadena, 'es');
	const ends = [...svg.matchAll(/<rect class="uml-head" x="([\d.]+)" y="([\d.]+)" width="10" height="([\d.]+)"/g)].map((m) => Number(m[2]) + Number(m[3]));
	assert.equal(ends.length, 3);
	assert.ok(ends[0] > ends[1] && ends[1] > ends[2]);
});

test('quien recibe un mensaje sin espera puede seguir después de quien lo envía', () => {
	const participantes = { a: 'A', b: 'B', c: 'C' };
	const mensajes = [{ de: 'a', a: 'b', texto: 'uno', tipo: 'asincrono' }, { de: 'a', a: 'c', texto: 'dos', tipo: 'asincrono' }, { de: 'b', a: 'a', texto: 'tres', tipo: 'asincrono' }];
	const { svg, text } = drawDiagram(diagramSchema.parse({ tipo: 'secuencia', participantes, mensajes }), 'es');
	assert.equal(text, 'Participantes: A, B y C. A envía a B un mensaje: uno. A envía a C un mensaje: dos. B envía a A un mensaje: tres.');
	// Solo las líneas de vida son discontinuas.
	assert.equal(svg.match(/stroke-dasharray/g)?.length, 3);
});

test('un mensaje que se pierde no activa a quien no lo recibe', () => {
	const participantes = { a: 'A', b: 'B' };
	const mensajes = [{ de: 'a', a: 'b', texto: 'uno', pierde: true }, { de: 'a', a: 'b', texto: 'dos' }, { de: 'b', a: 'a', texto: 'tres', tipo: 'respuesta', pierde: true }];
	const { svg, text } = drawDiagram(diagramSchema.parse({ tipo: 'secuencia', participantes, mensajes }), 'es');
	assert.equal(text, 'Participantes: A y B. A llama a B: uno (no llega). A llama a B: dos. B responde a A: tres (no llega).');
	assert.equal(svg.match(/width="10"/g)?.length, 2);
	assert.throws(() => drawDiagram({ tipo: 'secuencia', participantes, mensajes: [{ de: 'a', a: 'a', texto: 'x', pierde: true }] }, 'es'), /no se puede perder/);
});

test('una secuencia incoherente es un error', () => {
	const con = (/** @type {any[]} */ mensajes) => () => drawDiagram({ ...sale, mensajes }, 'es');
	const first = sale.mensajes[0];
	assert.throws(con([{ de: 'ana', a: 'nadie', texto: 'x' }]), /nadie/);
	assert.throws(con([first, { de: 'sala', a: 'taquilla', texto: 'hola' }]), /sin que nadie le haya llamado/);
	assert.throws(con([first, { de: 'taquilla', a: 'sala', tipo: 'respuesta' }]), /no le había llamado/);
	assert.throws(con([first, { de: 'taquilla', a: 'entrada', tipo: 'destruir' }, { de: 'taquilla', a: 'entrada', texto: 'x' }]), /ya se ha destruido/);
	assert.throws(con([first, { marco: 'alt', partes: [{ mensajes: [first] }] }]), /al menos dos partes/);
});

test('el esquema acepta los tres tipos nuevos y rechaza lo que no existe', () => {
	assert.ok(diagramSchema.safeParse(library).success);
	assert.ok(diagramSchema.safeParse(booking).success);
	assert.ok(!diagramSchema.safeParse({ ...library, relaciones: [{ de: 'pedir', a: 'entrar', tipo: 'usa' }] }).success);
	assert.ok(!diagramSchema.safeParse({ ...booking, nodos: { a: { tipo: 'nota', en: [0, 0] } } }).success);
	assert.ok(!diagramSchema.safeParse({ ...booking, tipo: 'secuencia' }).success);
	assert.ok(diagramSchema.safeParse(sale).success);
});

test('la figura de un ejercicio envuelve el diagrama y avisa si no es un diagrama', () => {
	const html = figure({ diagrama: library }, { lang: 'en', where: 'tema-1/x' });
	assert.match(html, /^<div class="figura" tabindex="0" role="group" aria-label="Diagram"><svg/);
	assert.equal(drawDiagramFigure(library, 'es'), figure({ diagrama: library }, { lang: 'es', where: '' }));
	assert.throws(() => figure({ java: {} }, { lang: 'es', where: 'tema-1/x' }), /tema-1\/x: la figura no es un diagrama/);
});
