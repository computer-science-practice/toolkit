import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../src/figures/uml/index.js';
import figure from '../src/figures/empresa/figure.js';

const lienzo = {
	tipo: 'lienzo',
	descripcion: 'El lienzo de una aplicación de citas.|The canvas of an appointment app.',
	bloques: {
		propuesta: ['Llena los huecos de la agenda|Fills the empty slots', 'Sin llamar a nadie|Without calling anyone'],
		segmentos: ['Clínicas de 2 a 5 profesionales|Clinics of 2 to 5 professionals'],
		ingresos: ['Suscripción de 40 € al mes|€40 monthly subscription'],
	},
	resaltados: ['propuesta'],
	pregunta: 'canales',
};

const count = (text, pattern) => [...text.matchAll(pattern)].length;

test('el lienzo cabe en la colección de diagramas y necesita descripción', () => {
	assert.ok(diagramSchema.safeParse(lienzo).success);
	assert.ok(diagramSchema.safeParse({ ...lienzo, variante: 'lean', bloques: { problema: ['Huecos vacíos'] }, resaltados: [], pregunta: undefined }).success);
	assert.equal(diagramSchema.safeParse({ ...lienzo, descripcion: undefined }).success, false);
});

test('lienzo: nueve bloques, uno resaltado, la pregunta y las notas en cada idioma', () => {
	const es = drawDiagram(lienzo, 'es');
	const en = drawDiagram(lienzo, 'en');
	assert.equal(count(es.svg, /class="lienzo-bloque/g), 9);
	assert.equal(count(es.svg, /lienzo-resaltado/g), 1);
	assert.match(es.svg, /class="lienzo-pregunta"[^>]*>\?</);
	assert.match(es.svg, />Sin llamar a</);
	assert.match(es.svg, />Socios clave</);
	assert.match(en.svg, />Key partners</);
	assert.match(en.svg, /aria-label="The canvas of an appointment app\."/);
	assert.doesNotMatch(es.svg, /NaN|undefined/);
	assert.ok(es.width <= 620 + 1);
});

test('lienzo: el Lean Canvas cambia cuatro bloques', () => {
	const { svg } = drawDiagram({ tipo: 'lienzo', variante: 'lean', descripcion: 'Lean.', bloques: { ventaja: ['Datos propios'] } }, 'es');
	for (const nombre of ['Problema', 'Solución', 'Métricas clave', 'Ventaja injusta']) assert.match(svg, new RegExp(`>${nombre}<`));
	assert.doesNotMatch(svg, /Socios clave/);
});

test('lienzo: muchas notas hacen crecer las filas, y el ancho se respeta', () => {
	const muchas = Array.from({ length: 8 }, (_, i) => `Nota número ${i + 1} bastante larga`);
	const corto = drawDiagram({ ...lienzo, ancho: 560 }, 'es');
	const largo = drawDiagram({ ...lienzo, ancho: 560, bloques: { socios: muchas } }, 'es');
	assert.ok(largo.height > corto.height);
	assert.ok(corto.width <= 561);
});

test('lienzo: un bloque que no existe detiene la compilación', () => {
	assert.throws(() => drawDiagram({ ...lienzo, bloques: { ventaja: ['x'] } }, 'es'), /el bloque "ventaja" no existe/);
	assert.throws(() => drawDiagram({ ...lienzo, variante: 'lean', resaltados: ['socios'], pregunta: undefined, bloques: {} }, 'es'), /el bloque "socios" no existe en el Lean Canvas/);
});

test('figuras de los ejercicios de empresa: diagramas y gráficas', () => {
	assert.match(figure({ diagrama: lienzo }, { lang: 'es', where: 'prueba' }), /^<div class="figura"[^>]*><svg/);
	assert.match(figure({ grafica: { descripcion: { es: 'Recta.', en: 'Line.' }, x: [0, 2], y: [0, 2], curvas: [{ f: 'x' }] } }, { lang: 'en', where: 'prueba' }), /aria-label="Line\."/);
	assert.throws(() => figure({ diagrama: { ...lienzo, pregunta: 'nada' } }, { lang: 'es', where: 'ejercicio x' }), /ejercicio x: Lienzo/);
});
