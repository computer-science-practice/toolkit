import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comoRespuesta, corregir, dibujo, problema } from '../src/builder/builder.js';
import { colocar, drawDiagram } from '../src/figures/uml/index.js';

const club = {
	palabras: { socio: 'socio|member', numero: 'número|number', nombre: 'nombre|name', pista: 'pista|court', letra: 'letra|letter', club: 'club' },
	solucion: { entidades: { socio: ['numero*', 'nombre'], pista: ['letra*'] }, relaciones: ['socio 1 - 0..* pista'] },
};
const con = (cambia, base = club) => {
	const r = comoRespuesta(base);
	cambia(r);
	return corregir(base, r);
};

test('acepta la solución, también con la relación del revés', () => {
	assert.equal(problema(club), null);
	assert.equal(con(() => {}).correcta, true);
	assert.equal(con((r) => (r.relaciones = [{ de: 'pista', a: 'socio', m: ['0..*', '1'] }])).correcta, true);
});

test('dice qué falla', () => {
	const motivo = (f) => con(f).motivo;
	assert.equal(motivo((r) => (r.palabras.club = { es: 'entidad' })), 'no-es-entidad');
	assert.equal(motivo((r) => (r.palabras.pista = { es: 'nada' })), 'es-entidad');
	assert.equal(motivo((r) => (r.palabras.nombre = { es: 'nada' })), 'falta');
	assert.equal(motivo((r) => (r.palabras.nombre = { es: 'pista' })), 'dueno');
	assert.equal(motivo((r) => (r.palabras.club = { es: 'socio' })), 'sobra');
	assert.equal(motivo((r) => (r.palabras.numero.clave = false)), 'clave');
	assert.equal(motivo((r) => (r.palabras.nombre = { es: '' })), 'sin-decidir');
	assert.equal(motivo((r) => (r.relaciones = [])), 'falta-relacion');
	assert.equal(motivo((r) => r.relaciones.push(r.relaciones[0])), 'sobra-relacion');
	assert.equal(motivo((r) => r.relaciones[0].m.reverse()), 'multiplicidad');
	assert.equal(motivo((r) => (r.relaciones[0].m = ['1', ''])), 'a-medias');
});

test('sin respuesta no se corrige, y las palabras bien valen la mitad', () => {
	assert.equal(corregir(club, { palabras: {}, relaciones: [{ de: '', a: '', m: ['', ''] }] }), null);
	assert.equal(con((r) => (r.relaciones = [])).nota, 0.5);
	assert.equal(con((r) => (r.palabras.numero.clave = false)).nota, 0);
});

test('acepta las alternativas previstas', () => {
	const otra = { ...club, alternativas: [{ entidades: { socio: ['numero*', 'nombre'], pista: ['letra*'], club: [] }, relaciones: ['club 1 <>- 1..* pista'] }] };
	assert.match(String(problema(otra)), /composición/);
	const bien = { ...club, alternativas: [{ ...club.solucion, relaciones: ['socio 0..1 - 0..* pista'] }] };
	assert.equal(con((r) => (r.relaciones[0].m = ['0..1', '0..*']), bien).correcta, true);
});

test('con las entidades dadas solo cuentan las relaciones', () => {
	const dado = { ...club, dado: true };
	assert.equal(corregir(dado, { palabras: {}, relaciones: [] }), null);
	assert.equal(corregir(dado, { palabras: {}, relaciones: comoRespuesta(club).relaciones }).correcta, true);
});

test('en una composición importa cuál es el todo', () => {
	const hotel = { palabras: { hotel: 'hotel', nombre: 'nombre', planta: 'planta', numero: 'número' }, composicion: true, solucion: { entidades: { hotel: ['nombre*'], planta: ['numero*'] }, relaciones: ['hotel 1 <>- 1..* planta'] } };
	assert.equal(problema(hotel), null);
	assert.equal(con((r) => (r.relaciones = [{ de: 'planta', a: 'hotel', m: ['1..*', '1'], composicion: true }]), hotel).motivo, 'composicion');
	assert.equal(con((r) => (r.relaciones[0].composicion = false), hotel).motivo, 'composicion');
	assert.match(drawDiagram(dibujo(hotel, comoRespuesta(hotel)), 'es').text, /número \{parcial\}/);
});

test('dibuja también una respuesta a medias', () => {
	assert.equal(dibujo(club, { palabras: {}, relaciones: [] }), null);
	const d = dibujo(club, { palabras: { socio: { es: 'entidad' } }, relaciones: [{ de: 'socio', a: '', m: ['1', ''] }] });
	assert.match(drawDiagram(d, 'en').text, /^Member: no attributes/);
});

test('ninguna línea pasa por encima de una caja, con cualquier diagrama de hasta cuatro entidades', () => {
	const ids = ['a', 'b', 'c', 'd'];
	const pares = ids.flatMap((x, i) => ids.slice(i + 1).map((y) => ({ de: x, a: y })));
	for (let caso = 0; caso < 64; caso++) {
		const lineas = pares.filter((_, i) => caso & (1 << i));
		if (lineas.length > 5) continue;
		const { en, codos } = colocar(ids, lineas);
		const cajas = new Set(Object.values(en).map(String));
		assert.equal(cajas.size, 4);
		lineas.forEach((l, i) => {
			const [p, q] = [en[l.de], en[l.a]];
			if (p[0] !== q[0] && p[1] !== q[1]) assert.ok(!cajas.has(String(codos[i] ? [p[0], q[1]] : [q[0], p[1]])), `${caso}`);
			else if (Math.abs(p[0] - q[0]) === 2) assert.ok(!cajas.has(String([1, p[1]])), `${caso}`);
		});
	}
});

// Modelo del dominio: clases sin claves, con el tipo y la multiplicidad de cada atributo.
const tienda = {
	modelo: 'clases',
	palabras: { cliente: 'cliente|customer', dni: 'dni|idCard', correo: 'correo|email', telefono: 'telefono|phone', pedido: 'pedido|order', fecha: 'fecha|date', tienda: 'tienda|shop' },
	tipos: { Dni: 'Dni|IdCard', String: 'String', Correo: 'Correo|Email', Telefono: 'Telefono|Phone', Fecha: 'Fecha|Date', Nat: 'Nat' },
	multiplicidadAtributos: true,
	solucion: { entidades: { cliente: ['dni:Dni', 'correo:Correo [0..1]', 'telefono:Telefono [1..*]'], pedido: ['fecha:Fecha'] }, relaciones: ['cliente 1 - 0..* pedido'] },
};

test('con tipos y multiplicidades, dice qué falla de cada atributo', () => {
	assert.equal(problema(tienda), null);
	assert.equal(con(() => {}, tienda).correcta, true);
	const motivo = (f) => con(f, tienda).motivo;
	assert.equal(motivo((r) => (r.palabras.dni.tipo = 'String')), 'tipo');
	assert.equal(motivo((r) => (r.palabras.dni.tipo = '')), 'sin-tipo');
	assert.equal(motivo((r) => (r.palabras.correo.m = '')), 'multiplicidad-atributo');
	assert.equal(motivo((r) => (r.palabras.telefono.m = '*')), 'multiplicidad-atributo');
	// Un atributo en otra clase se dice antes que su tipo.
	assert.equal(motivo((r) => (r.palabras.fecha = { es: 'cliente', tipo: 'Nat', m: '' })), 'dueno');
	// Bien las clases y los atributos, mal la asociación: la mitad.
	assert.equal(con((r) => (r.relaciones = []), tienda).nota, 0.5);
	assert.equal(con((r) => (r.palabras.dni.tipo = 'String'), tienda).nota, 0);
});

test('el dibujo lleva el tipo y la multiplicidad, en cada idioma', () => {
	const texto = drawDiagram(dibujo(tienda, comoRespuesta(tienda)), 'en').text;
	assert.match(texto, /idCard: IdCard/);
	assert.match(texto, /phone: Phone \[1\.\.\*\]/);
	assert.match(drawDiagram(dibujo(tienda, comoRespuesta(tienda)), 'es').text, /correo: Correo \[0\.\.1\]/);

	// En el modelo de clases, "0..*" se dibuja "*"; en el de entidades, no.
	assert.deepEqual(dibujo(tienda, comoRespuesta(tienda)).relaciones[0].m, ['1', '*']);
	assert.deepEqual(dibujo({ ...tienda, modelo: 'entidades' }, comoRespuesta(tienda)).relaciones[0].m, ['1', '0..*']);
});

test('un ejercicio de clases no marca claves, y los tipos tienen que ser de los que se ofrecen', () => {
	const sin = (cambia) => problema({ ...tienda, solucion: cambia(structuredClone(tienda.solucion)) });
	assert.match(String(sin((d) => ((d.entidades.cliente[0] = 'dni*:Dni'), d))), /claves/);
	assert.match(String(sin((d) => ((d.entidades.pedido[0] = 'fecha:Momento'), d))), /tipos/);
	assert.match(String(sin((d) => ((d.entidades.pedido[0] = 'fecha'), d))), /tipos/);
	assert.match(String(problema({ ...tienda, multiplicidadAtributos: false })), /multiplicidad/);
	assert.match(String(problema({ ...club, solucion: { entidades: { socio: ['numero*:Nat'] } } })), /tipo/);
});
