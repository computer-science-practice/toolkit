import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawOpen } from '../../src/exercises/draw.js';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';
import { contrast, formatRatio, parseColor } from '../../src/hci/contrast.js';
import { gradeFaults } from '../../src/hci/faults.js';
import { ICONS } from '../../src/hci/figures/icons.js';
import { drawScreen } from '../../src/hci/figures/screen.js';
import { faultsExercise } from '../../src/hci/schema.js';
import { susScore } from '../../src/hci/sus.js';
import en from '../../src/hci/i18n/en.json' with { type: 'json' };
import es from '../../src/hci/i18n/es.json' with { type: 'json' };

const t = (/** @type {string} */ v) => ({ es: v, en: v });

test('contraste: los valores conocidos de la WCAG', () => {
	assert.equal(contrast('#000000', '#ffffff'), 21);
	assert.equal(contrast('#123456', '#123456'), 1);
	assert.ok(contrast('#767676', '#ffffff') >= 4.5 && contrast('#777777', '#ffffff') < 4.5);
	assert.equal(contrast('#1f5fbf', '#fff'), contrast('#fff', '#1f5fbf'));
	assert.equal(formatRatio(contrast('#777777', '#ffffff'), 'es'), '4,4:1');
	assert.equal(formatRatio(4.5, 'en'), '4.5:1');
	assert.equal(parseColor('rojo'), undefined);
	assert.deepEqual(parseColor('#F0a'), [255, 0, 170]);
});

test('SUS: extremos, el punto medio y respuestas incompletas', () => {
	assert.equal(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
	assert.equal(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
	assert.equal(susScore(Array(10).fill(3)), 50);
	assert.equal(susScore([4, 2, 4, 1, 5, 2, 4, 2, 3, 2]), 77.5);
	assert.equal(susScore([5, 1, 5]), undefined);
	assert.equal(susScore([6, 1, 5, 1, 5, 1, 5, 1, 5, 1]), undefined);
});

test('encontrar los fallos: aciertos, motivo equivocado, lo que estaba bien y lo que falta', () => {
	const expected = ['a', '', 'b', ''];
	assert.deepEqual(gradeFaults(expected, ['a', undefined, 'b', undefined]), { results: ['right', '', 'right', ''], found: 2, total: 2, extra: 0, correct: true, score: 1 });
	assert.deepEqual(gradeFaults(expected, ['b', undefined, undefined, undefined]).results, ['reason', '', 'missing', '']);
	assert.equal(gradeFaults(expected, ['b', undefined, 'b', undefined]).score, 0.75);
	assert.equal(gradeFaults(expected, ['a', 'a', 'b', undefined]).correct, false);
	assert.equal(gradeFaults(expected, ['a', 'a', 'b', 'b']).score, 0);
});

test('las de escribir del examen: de temas distintos mientras se pueda y solo de los elegidos', () => {
	const bank = [1, 1, 1, 2, 3].map((topic, i) => ({ id: i, topic }));
	for (let i = 0; i < 50; i++) {
		assert.equal(new Set(drawOpen(bank, 2).map((x) => x.topic)).size, 2);
		assert.deepEqual(drawOpen(bank, 2, [1]).map((x) => x.topic), [1, 1]);
	}
	assert.equal(drawOpen(bank, 2, [2]).length, 1);
	assert.equal(drawOpen(bank, 0).length, 0);
});

const screen = {
	tipo: 'pantalla', nombre: 'Citas|Appointments', atras: true, contraste: true, medidas: true,
	partes: [
		{ tipo: 'pasos', items: ['Día|Day', 'Hora|Time', 'Fin|End'], activa: 1 },
		{ tipo: 'titulo', texto: 'Elige la hora|Choose the time' },
		{ tipo: 'texto', id: 'gris', texto: 'Solo mañanas|Mornings only', color: '#aaaaaa' },
		{ tipo: 'campo', id: 'nombre', etiqueta: 'Nombre|Name', valor: 'Ana', error: 'Falta el apellido|Surname missing' },
		{ tipo: 'tarjeta', partes: [{ tipo: 'casilla', id: 'aviso', texto: 'Avisarme|Remind me', marcada: true }, { tipo: 'interruptor', texto: 'Voz|Voice' }] },
		{ tipo: 'fila', partes: [{ tipo: 'boton', texto: 'Atrás|Back', estilo: 'secundario' }, { tipo: 'boton', id: 'ok', texto: 'Seguir|Go on', alto: 20 }] },
		{ tipo: 'tabla', cabeceras: ['Hora|Time', 'Libre|Free'], filas: [['9:00', 'Sí|Yes']] },
		{ tipo: 'lista', items: ['Lunes|Monday', 'Martes|Tuesday'], activa: 0 },
		{ tipo: 'menu', items: ['Citas|Visits', 'Yo|Me'], activa: 0 },
	],
};

test('pantalla: las cajas están dentro y en orden, y la descripción dice el contraste y el tamaño', () => {
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		const d = drawScreen(diagramSchema.parse(screen), lang);
		assert.deepEqual(d.boxes.map((b) => b.id), ['gris', 'nombre', 'aviso', 'ok']);
		for (const b of d.boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= d.width && b.y + b.h <= d.height, b.id);
		for (const [i, b] of d.boxes.entries()) if (i) assert.ok(b.y > d.boxes[i - 1].y);
		assert.match(d.text, lang === 'es' ? /contraste 2,3:1/ : /contrast 2\.3:1/);
		assert.match(d.boxes[3].name, / × 20 px/);
		assert.doesNotMatch(d.svg, /NaN|undefined/);
	}
	assert.throws(() => drawScreen({ tipo: 'pantalla', partes: [{ tipo: 'fila', partes: Array(6).fill({ tipo: 'boton', texto: 'Un botón largo' }) }] }, 'es'), /no caben en la fila/);
});

test('todos los iconos tienen nombre y trazo', () => {
	for (const [name, icon] of Object.entries(ICONS)) assert.ok(icon.es && icon.en && /^M[\d.\s,a-zA-Z-]+$/.test(icon.d), name);
});

test('pantallas juntas y recorrido de una persona', () => {
	const both = drawDiagram(diagramSchema.parse({ tipo: 'pantallas', pantallas: [{ rotulo: 'Antes|Before', partes: screen.partes }, { rotulo: 'Después|After', partes: screen.partes }] }), 'en');
	assert.equal(both.width, 628);
	assert.match(both.text, /^Before\. .*After\. /);
	const journey = drawDiagram(diagramSchema.parse({ tipo: 'recorrido-persona', persona: 'Amparo', objetivo: 'Pedir cita|Booking', fases: [{ nombre: 'Buscar|Search', hace: 'Abre la web|Opens the site', siente: -2 }, { nombre: 'Elegir|Choose', hace: 'Elige el martes|Chooses Tuesday', piensa: '¿Y ahora?|Now what?', siente: 1, mejora: 'Resumen|Summary' }] }), 'es');
	assert.match(journey.text, /Siente: muy mal\./);
	assert.match(journey.text, /Mejora: Resumen\./);
	assert.doesNotMatch(journey.svg, /NaN|undefined/);
});

test('esquema de encontrar los fallos', () => {
	const e = {
		tipo: 'encontrar-fallos', dificultad: 'media', conceptos: ['contraste'], enunciado: t('x'), explicacion: t('x'), pantalla: screen,
		problemas: [{ id: 'contraste', texto: t('Poco contraste') }, { id: 'tamano', texto: t('Muy pequeño') }],
		elementos: [{ id: 'gris', problema: 'contraste', porque: t('x') }, { id: 'nombre', porque: t('x') }, { id: 'aviso', porque: t('x') }, { id: 'ok', problema: 'tamano', porque: t('x') }],
	};
	assert.ok(faultsExercise.safeParse(e).success);
	const change = (/** @type {any} */ f) => faultsExercise.safeParse({ ...e, elementos: f(structuredClone(e.elementos)) }).success;
	assert.ok(!change((/** @type {any[]} */ l) => l.slice(1)), 'falta uno');
	assert.ok(!change((/** @type {any[]} */ l) => l.map((x) => ({ ...x, problema: undefined }))), 'sin fallos');
	assert.ok(!change((/** @type {any[]} */ l) => l.map((x) => ({ ...x, problema: 'otro' }))), 'problema que no existe');
});

test('los mismos textos en los dos idiomas', () => {
	assert.deepEqual(Object.keys(es), Object.keys(en));
	for (const key of Object.keys(es)) assert.deepEqual((/** @type {any} */ (es)[key].match(/\{\w+\}/g) ?? []).sort(), (/** @type {any} */ (en)[key].match(/\{\w+\}/g) ?? []).sort(), key);
});
