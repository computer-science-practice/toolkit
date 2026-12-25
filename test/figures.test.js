import assert from 'node:assert/strict';
import { test } from 'node:test';
import figura from '../src/figures/index.js';

const draw = (spec, lang = 'es') => figura(spec, { lang, where: 'prueba' });
const count = (html, pattern) => [...html.matchAll(pattern)].length;

test('gráfica: vectores, ángulos y polígonos', () => {
	const html = draw({
		grafica: {
			descripcion: { es: 'Un complejo y su argumento.', en: 'A complex number and its argument.' },
			x: [-1, 4], y: [-1, 4], igual: true, ejes: ['Re', 'Im'],
			vectores: [{ hasta: [2, 3], etiqueta: 'z' }],
			angulos: [{ desde: 0, hasta: 56.31, etiqueta: 'θ' }],
			poligonos: [{ vertices: [[0, 0], [2, 0], [2, 3]], color: 1 }],
		},
	}, 'en');
	assert.match(html, /aria-label="A complex number and its argument\."/);
	assert.match(html, />Re<.*>Im</s);
	assert.equal(count(html, /class="vector /g), 1);
	assert.equal(count(html, /class="angulo /g), 1);
	assert.equal(count(html, /<polygon /g), 1);
	assert.doesNotMatch(html, /NaN|undefined/);
});

test('gráfica con `igual`: la misma unidad en los dos ejes, aunque sea muy alta', () => {
	const html = draw({ grafica: { descripcion: 'Alta.', x: [0, 2], y: [0, 12], igual: true, puntos: [{ x: 0, y: 0 }, { x: 1, y: 1 }] } });
	const [a, b] = [...html.matchAll(/cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
	assert.ok(Math.abs(b[0] - a[0] - (a[1] - b[1])) < 0.05);
});

test('gráfica: una etiqueta con un lado que no existe detiene la compilación', () => {
	assert.throws(() => draw({ grafica: { descripcion: 'D.', x: [0, 2], y: [0, 2], vectores: [{ hasta: [1, 1], etiqueta: 'v', lado: 'arriba' }] } }), /el lado "arriba" no existe/);
});

test('gráfica con `numeros: false`: los ejes llevan nombre pero ningún número', () => {
	const html = draw({ grafica: { descripcion: 'Mapa.', x: [0, 10], y: [0, 10], numeros: false, ejes: ['precio', 'servicio'], puntos: [{ x: 3, y: 7, etiqueta: 'A' }] } });
	assert.match(html, /<g class="numeros"><\/g>/);
	assert.match(html, />precio<.*>servicio</s);
	assert.match(html, />A</);
});

test('escena: dos planos que se cortan se parten por su recta común', () => {
	const planes = [{ ecuacion: [0, 0, 1, 0] }, { ecuacion: [1, 0, -1, 0] }];
	const html = draw({ escena: { descripcion: 'Dos planos.', planos: planes, puntos: [{ en: [0, 0, 0], etiqueta: 'P' }] } });
	assert.equal(count(html, /class="cara /g), 3, 'el segundo plano, en dos trozos');
	assert.ok(count(html, /class="corte /g) >= 1);
	assert.doesNotMatch(html, /NaN|undefined/);
});

test('escena: planos paralelos no tienen recta común; uno fuera del cubo se avisa', () => {
	const html = draw({ escena: { descripcion: 'Paralelos.', planos: [{ ecuacion: [1, 1, 1, -2] }, { ecuacion: [2, 2, 2, 4] }] } });
	assert.equal(count(html, /class="corte /g), 0);
	assert.equal(count(html, /class="cara /g), 2);
	assert.throws(() => draw({ escena: { descripcion: 'Lejos.', planos: [{ ecuacion: [0, 0, 1, 9] }] } }), /no pasa por el cubo/);
});

test('escena: un plano tapa lo que tiene detrás', () => {
	// Se mira desde arriba: el punto de debajo del plano z = 0 se pinta antes que el plano.
	const html = draw({ escena: { descripcion: 'Delante y detrás.', planos: [{ ecuacion: [0, 0, 1, 0] }], puntos: [{ en: [0, 0, 2], color: 1 }, { en: [0, 0, -2], color: 2 }] } });
	const [below, plane, above] = [/class="punto c2"/, /class="cara/, /class="punto c1"/].map((pattern) => html.search(pattern));
	assert.ok(below < plane && plane < above);
});

test('pseudocódigo: en cada idioma, con sus signos', () => {
	const spec = { codigo: { es: 'mientras i < n\n    i ← i + 1', en: 'while i < n\n    i ← i + 1' } };
	assert.match(draw(spec), /<code>mientras i &lt; n\n {4}i ← i \+ 1<\/code>/);
	assert.match(draw(spec, 'en'), /<code>while/);
	assert.throws(() => draw({ codigo: { es: 'x' } }, 'en'), /falta el pseudocódigo/);
});

test('una figura sin descripción o de un tipo desconocido detiene la compilación', () => {
	assert.throws(() => draw({ escena: { planos: [] } }), /descripción/);
	assert.throws(() => draw({ dibujo: {} }), /prueba/);
});

test('gráfica: espacio de miles desde 10 000 y margen para los números largos del eje Y', () => {
	const g = (y1) => draw({ grafica: { descripcion: 'Costes', x: [0, 100], y: [0, y1], paso: [20, y1 / 4], ejes: ['clínicas', '€ al mes'] } });
	const grande = g(20000);
	assert.match(grande, />20\u00a0000</);
	assert.match(grande, />5000</);
	assert.match(grande, />€ al mes</);
	// El eje Y empieza más a la derecha que con números cortos.
	const ejeY = (html) => Number(html.match(/<g class="ejes"><line[^>]*\/><line [^>]*x1="([\d.]+)"/)[1]);
	assert.ok(ejeY(grande) > ejeY(g(8)));
	assert.equal(ejeY(g(8)), 28);
});

test('gráfica: rectángulos de una suma de Riemann', () => {
	const suma = (punto, n = 4) => draw({ grafica: { descripcion: { es: 'Suma', en: 'Sum' }, x: [0, 4], y: [0, 16], curvas: [{ f: 'x^2' }], sumas: [{ f: 'x^2', desde: 0, hasta: 4, n, punto }] } });
	const alturas = (html) => [...html.matchAll(/<polygon points="([^"]+)"/g)].map((m) => m[1].split(' ').map((p) => Number(p.split(',')[1])));
	assert.equal(count(suma(), /<polygon/g), 4);
	// Creciente: por la izquierda es la inferior y por la derecha la superior.
	assert.deepEqual(alturas(suma('izquierda')), alturas(suma('inferior')));
	assert.deepEqual(alturas(suma('derecha')), alturas(suma('superior')));
	assert.notDeepEqual(alturas(suma('medio')), alturas(suma('izquierda')));
	const [primero] = alturas(suma('trapecio'));
	assert.ok(primero[1] > primero[2]);
	assert.throws(() => suma('fuera'), /no existe/);
	assert.throws(() => suma('medio', 0), /número de trozos/);
	assert.throws(() => draw({ grafica: { descripcion: { es: 'Suma', en: 'Sum' }, x: [0, 1], y: [0, 9], sumas: [{ f: '1/x', desde: 0, hasta: 1, n: 2 }] } }), /no existe/);
});

test('datos: barras, con una serie o agrupadas', () => {
	const una = draw({ datos: { tipo: 'barras', descripcion: { es: 'Viajes', en: 'Trips' }, categorias: [{ es: 'Centro', en: 'Centre' }, 'Puerto'], series: [{ valores: [12, 7.5] }] } });
	assert.equal(count(una, /<rect/g), 2);
	assert.match(una, />Centro</);
	assert.match(una, />7,5</);
	assert.doesNotMatch(una, /leyenda/);
	const dos = draw({ datos: { tipo: 'barras', descripcion: { es: 'Viajes', en: 'Trips' }, categorias: ['a', 'b'], series: [{ nombre: 'x', valores: [1, 2] }, { nombre: 'y', valores: [3, 4] }] } });
	assert.equal(count(dos, /<rect/g), 4);
	assert.match(dos, /leyenda/);
	assert.throws(() => draw({ datos: { tipo: 'barras', descripcion: { es: 'V', en: 'V' }, categorias: ['a'], series: [{ valores: [1, 2] }] } }), /un valor por categoría/);
});

test('datos: el histograma respeta la anchura de cada intervalo', () => {
	const html = draw({ datos: { tipo: 'histograma', descripcion: { es: 'H', en: 'H' }, limites: [0, 10, 30], alturas: [4, 2] } });
	const [a, b] = [...html.matchAll(/<rect [^>]*width="([\d.]+)" height="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
	assert.ok(Math.abs(b[0] / a[0] - 2) < 0.01);
	assert.ok(Math.abs(a[1] / b[1] - 2) < 0.01);
	assert.throws(() => draw({ datos: { tipo: 'histograma', descripcion: { es: 'H', en: 'H' }, limites: [0, 10], alturas: [4, 2] } }), /un límite más/);
	assert.throws(() => draw({ datos: { tipo: 'histograma', descripcion: { es: 'H', en: 'H' }, limites: [0, 10, 5], alturas: [4, 2] } }), /de menor a mayor/);
});

test('datos: caja con atípicos', () => {
	const caja = (extra) => draw({ datos: { tipo: 'caja', descripcion: { es: 'C', en: 'C' }, cajas: [{ nombre: 'A', min: 1, q1: 3, mediana: 4, q3: 7, max: 9, atipicos: [20], ...extra }] } });
	assert.equal(count(caja(), /atipico/g), 1);
	assert.throws(() => caja({ q1: 5 }), /mediana/);
});

test('datos: árbol y Venn', () => {
	const arbol = draw({ datos: { tipo: 'arbol', descripcion: { es: 'T', en: 'T' }, ramas: [{ nombre: 'A', p: '0,3', ramas: [{ nombre: 'B', p: '?', final: '0,06' }, { nombre: 'no B', p: '0,8' }] }, { nombre: 'no A', p: '0,7' }] } });
	assert.equal(count(arbol, /class="segmento/g), 4);
	assert.match(arbol, />\?</);
	const venn = draw({ datos: { tipo: 'venn', descripcion: { es: 'V', en: 'V' }, valores: { a: 0.2, ab: 0.1 }, sombra: ['a', 'fuera'] } });
	assert.equal(count(venn, /class="region/g), 2);
	assert.match(venn, />0,2</);
	assert.throws(() => draw({ datos: { tipo: 'venn', descripcion: { es: 'V', en: 'V' }, sombra: ['c'] } }), /no existe/);
	assert.throws(() => draw({ datos: { tipo: 'tarta', descripcion: { es: 'V', en: 'V' } } }), /no existe/);
});
