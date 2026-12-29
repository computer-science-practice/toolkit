import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagramSchema, drawDiagram } from '../../src/figures/uml/index.js';
import figure from '../../src/physics/figures/figure.js';
import { rich } from '../../src/physics/figures/board.js';
import { fieldAt, fieldLines } from '../../src/physics/figures/field.js';
import { intensity, refract } from '../../src/physics/figures/light.js';

const draw = (/** @type {any} */ d, lang = 'es') => drawDiagram(diagramSchema.parse(d), /** @type {'es'} */ (lang));

test('circuito: los puntos unidos por cables son el mismo nudo, y la descripción sale sola', () => {
	const d = {
		tipo: 'electrico',
		piezas: [
			{ tipo: 'bateria', de: [0, 2], a: [0, 0], nombre: 'V', valor: '9 V' },
			{ tipo: 'resistencia', de: [0, 0], a: [2, 0], nombre: 'R_1', valor: '100 Ω', corriente: 'I_1', tension: 'V_1' },
			{ tipo: 'resistencia', de: [2, 0], a: [2, 2], nombre: 'R_2' },
			{ tipo: 'bombilla', de: [4, 0], a: [4, 2] },
		],
		cables: [[[0, 2], [4, 2]], [[2, 0], [4, 0]]],
		nudos: [{ en: [2, 0], nombre: 'A' }, { en: [2, 2], nombre: 'B', lado: 's' }],
	};
	assert.equal(draw(d).text, 'Circuito eléctrico: batería V de 9 V entre B y 1, con el positivo en 1; resistencia R1 de 100 Ω entre 1 y A, con la corriente I1 de 1 a A, con la tensión V1 (el más en 1); resistencia R2 entre A y B; bombilla entre A y B.');
	assert.match(draw(d, 'en').text, /resistor R1 \(100 Ω\) between 1 and A/);
	assert.throws(() => draw({ tipo: 'electrico', piezas: [{ tipo: 'resistencia', de: [0, 0], a: [1, 1] }] }), /no va derecha/);
	assert.throws(() => draw({ tipo: 'electrico', escala: 40, piezas: [{ tipo: 'resistencia', de: [0, 0], a: [1, 0] }] }), /no cabe/);
});

test('transistores: dónde está cada pata', () => {
	const { text } = draw({ tipo: 'electrico', piezas: [{ tipo: 'pmos', en: [1, 1], nombre: 'M_2' }, { tipo: 'nmos', en: [1, 3], nombre: 'M_1' }], cables: [[[0, 1], [0, 3]]], nudos: [{ en: [1, 0], nombre: 'V' }, { en: [0, 1], nombre: 'A' }, { en: [1, 2], nombre: 'Y' }, { en: [1, 4], nombre: 'T' }] });
	assert.match(text, /pMOS M2, con la puerta en A, el drenador en Y y la fuente en V/);
	assert.match(text, /nMOS M1, con la puerta en A, el drenador en Y y la fuente en T/);
});

test('subíndices, cursivas y signos', () => {
	assert.equal(rich('R_1 = 5 V'), '<tspan font-style="italic">R</tspan><tspan dy="4" font-size="72%">1</tspan><tspan dy="-4"> = 5 </tspan>V');
	assert.equal(rich('canal'), 'canal');
	assert.doesNotMatch(rich('longitud (m)'), /italic/);
});

test('campo: las líneas van de lo positivo a lo negativo', () => {
	const charges = [{ en: [-1, 0], q: 1 }, { en: [1, 0], q: -1 }];
	const [ex, ey] = fieldAt(charges, 0, 0);
	assert.ok(ex > 0 && Math.abs(ey) < 1e-12);
	const lines = fieldLines(charges, 8, [-3, -3, 3, 3], 0.2);
	assert.ok(lines.length >= 8);
	for (const line of lines) {
		const [[x0], [x1]] = [line[0], line.at(-1) ?? [0]];
		assert.ok(Math.hypot(x0 + 1, line[0][1]) < 0.25 || Math.abs(Math.hypot(x1 - 1, line.at(-1)?.[1] ?? 0)) < 0.25);
	}
	assert.throws(() => draw({ tipo: 'campo', descripcion: 'x', x: [0, 1], y: [0, 1], cargas: [{ en: [5, 5], q: 1 }] }), /fuera del dibujo/);
});

test('rayos: ley de Snell y reflexión total', () => {
	assert.ok(Math.abs((refract(1, 1.5, 30) ?? 0) - 19.471) < 0.001);
	assert.equal(refract(1.5, 1, 45), null);
	assert.match(draw({ tipo: 'rayos', medios: [{ n: 1 }, { n: 1.33 }], angulo: 50 }).text, /35,2°/);
	assert.match(draw({ tipo: 'rayos', medios: [{ n: 1.33 }, { n: 1 }], angulo: 60 }).text, /reflexión total/);
	assert.match(draw({ tipo: 'fibra', nucleo: 1.48, revestimiento: 1.46, angulo: 12 }).text, /rebotando/);
	assert.match(draw({ tipo: 'fibra', nucleo: 1.48, revestimiento: 1.46, angulo: 40 }).text, /se escapa/);
});

test('rendijas: máximos y mínimos', () => {
	assert.ok(intensity(40, { slits: 2, fringe: 40 }) > 0.999);
	assert.ok(intensity(20, { slits: 2, fringe: 40 }) < 1e-9);
	assert.ok(intensity(30, { slits: 1, envelope: 30 }) < 1e-9);
});

test('las demás figuras se dibujan en los dos idiomas', () => {
	const all = [
		{ tipo: 'rendijas', interfranja: 40, punto: 40, ordenes: [0, 1] },
		{ tipo: 'espectro', marcas: [{ onda: 0.125, nombre: 'wifi' }] },
		{ tipo: 'niveles', niveles: [{ energia: 0, nombre: 'E_1' }, { energia: 2, nombre: 'E_2' }], transiciones: [{ de: 'E_2', a: 'E_1' }] },
		{ tipo: 'bandas', columnas: [{ nombre: 'metal' }, { nombre: 'silicio|silicon', gap: 1.12 }] },
		{ tipo: 'cristal', dopante: 'P', electron: true },
		{ tipo: 'union', polarizacion: 'inversa' },
		{ tipo: 'mosfet', formado: true, flotante: true },
	];
	for (const d of all) for (const lang of ['es', 'en']) assert.match(draw(d, lang).svg, /^<svg class="fis"[^>]*aria-label="[^"]{20,}"/, `${d.tipo} ${lang}`);
	assert.match(figure({ grafica: { descripcion: 'x', x: [0, 1], y: [0, 1] } }, { lang: 'es', where: 'x' }), /class="grafica/);
	assert.match(figure({ diagrama: all[5] }, { lang: 'es', where: 'x' }), /class="figura"/);
});

test('una carga sin signo tampoco lo dice con el color', () => {
	const { svg } = draw({ tipo: 'campo', descripcion: 'd', x: [-1, 1], y: [-1, 1], cargas: [{ en: [0, 0], q: 1, sinSigno: true }] });
	assert.doesNotMatch(svg, /fis-positiva|fis-signo-carga/);
});

test('una caja metálica puede estar hueca', () => {
	const { svg } = draw({ tipo: 'campo', descripcion: 'd', x: [-3, 3], y: [-2, 2], conductores: [{ de: [-2, -1], a: [2, 1], hueco: 0.4 }] });
	assert.match(svg, /<rect[^>]*fis-hueco/);
});

test('el nombre de una transición no pisa un nivel intermedio', () => {
	const niveles = [{ id: 'a', energia: 0 }, { id: 'b', energia: 1 }, { id: 'c', energia: 2 }];
	const { svg } = draw({ tipo: 'niveles', niveles, transiciones: [{ de: 'a', a: 'c', nombre: 'bombeo|pump' }] }, 'es');
	const y = Number(svg.match(/<text[^>]* y="([\d.]+)"[^>]*>bombeo/)?.[1]);
	const lines = [...svg.matchAll(/class="fis-nivel"[^>]*d="M[\d.-]+[ ,]([\d.-]+)|d="M[\d.-]+[ ,]([\d.-]+)[^"]*"[^>]*class="fis-nivel"/g)].map((m) => Number(m[1] ?? m[2]));
	assert.equal(lines.length, 3, svg);
	for (const l of lines) assert.ok(Math.abs(y - 5 - l) > 20, `${y} ${lines}`);
});
