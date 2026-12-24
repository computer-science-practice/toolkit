// @ts-check
// Embudo (`tipo: embudo`, ver `schema.js`): una barra centrada por etapa, con el nombre a la izquierda,
// la cifra dentro (o al lado, si no cabe) y, entre una barra y la siguiente, el porcentaje que pasa. Con
// `variante: mercado`, tres círculos, uno dentro de otro y apoyados abajo, con el mercado total, el
// alcanzable y el objetivo. Entre etapas suele haber saltos de 10 o 100 veces, y a escala lineal las
// últimas no se verían: el tamaño sigue el orden de magnitud (escala logarítmica), y lo exacto son las
// cifras escritas. La etapa de la `pregunta` lleva "?" en lugar de su cifra, y `porcentajes: false` quita
// los porcentajes, para preguntar por ellos.
import { canvas, MARGIN } from '../uml/canvas.js';
import { pick, textWidth } from '../uml/text.js';

const BAR = 30;
const GAP = 24;
const SIZE = 13;

/** De 0 a 1 según el orden de magnitud de `v` entre `min` y `max`; con todos iguales, 1. */
const escala = (/** @type {number} */ v, /** @type {number} */ min, /** @type {number} */ max) => (max === min ? 1 : Math.log(v / min) / Math.log(max / min));

/** Un número como en el resto de la web: coma decimal en los dos idiomas y espacio de miles desde 10 000. */
export function cifra(/** @type {number} */ n) {
	const [ent, dec] = String(Math.round(Math.abs(n) * 10) / 10).split('.');
	const miles = ent.length > 4 ? ent.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') : ent;
	return (n < 0 ? '−' : '') + miles + (dec ? `,${dec}` : '');
}

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawFunnel(diagram, lang) {
	const say = (/** @type {string} */ text) => pick(text, lang);
	const stages = diagram.etapas;
	if (stages.length < 2) throw new Error('Embudo: hacen falta al menos dos etapas.');
	const shown = stages.map((/** @type {any} */ s, /** @type {number} */ i) => (i === diagram.pregunta ? '?' : s.cifra ? say(s.cifra) : cifra(s.valor)));
	return diagram.variante === 'mercado' ? drawMarket(diagram, stages, shown, say) : drawBars(diagram, stages, shown, say, lang);
}

function drawBars(/** @type {any} */ diagram, /** @type {any[]} */ stages, /** @type {string[]} */ shown, /** @type {(t: string) => string} */ say, /** @type {'es' | 'en'} */ lang) {
	const width = diagram.ancho ?? 560;
	const names = stages.map((/** @type {any} */ s) => say(s.texto));
	const left = MARGIN + Math.max(...names.map((t) => textWidth(t, { size: SIZE }))) + 14;
	const area = width - left - MARGIN;
	const values = stages.map((s) => s.valor);
	const [min, max] = [Math.min(...values), Math.max(...values)];
	const c = canvas();
	let y = MARGIN;
	for (const [i, stage] of stages.entries()) {
		const w = area * (0.2 + 0.8 * escala(stage.valor, min, max));
		const x = left + (area - w) / 2;
		c.over.push(`<rect class="embudo-barra${i === stages.length - 1 ? ' embudo-ultima' : ''}" x="${r(x)}" y="${y}" width="${r(w)}" height="${BAR}" rx="3"/>`);
		c.grow(x + w, y + BAR);
		c.label(names[i], left - 14, y + BAR / 2 + 5, 'end', 'embudo-nombre', SIZE);
		const fits = textWidth(shown[i], { size: SIZE, bold: true }) + 12 < w;
		if (fits) c.label(shown[i], x + w / 2, y + BAR / 2 + 5, 'middle', i === stages.length - 1 ? 'embudo-cifra embudo-sobre' : 'embudo-cifra', SIZE);
		else c.label(shown[i], x + w + 8, y + BAR / 2 + 5, 'start', 'embudo-cifra embudo-fuera', SIZE);
		y += BAR;
		if (i < stages.length - 1) {
			if (diagram.porcentajes !== false) {
				const p = cifra((stages[i + 1].valor / stage.valor) * 100);
				c.label(`↓ ${lang === 'en' ? `${p}%` : `${p}\u00a0%`}`, left + area / 2, y + GAP / 2 + 5, 'middle', 'embudo-paso', 12);
			}
			y += GAP;
		}
	}
	c.grow(width - MARGIN, y);
	return c.svg(say(diagram.descripcion));
}

function drawMarket(/** @type {any} */ diagram, /** @type {any[]} */ stages, /** @type {string[]} */ shown, /** @type {(t: string) => string} */ say) {
	if (stages.length !== 3) throw new Error('Embudo de mercado: lleva tres etapas, el mercado total, el alcanzable y el objetivo.');
	const width = diagram.ancho ?? 560;
	const big = Math.min(150, (width - 2 * MARGIN) / 2);
	const names = stages.map((s) => say(s.texto));
	const values = stages.map((s) => s.valor);
	const [min, max] = [Math.min(...values), Math.max(...values)];
	// El pequeño, que lleve su nombre dentro; cada uno, al menos 25 más que el siguiente, para que quepa
	// el nombre en la franja que queda arriba.
	const smallest = Math.max(textWidth(names[2], { size: SIZE }) / 2 + 12, 0.3 * big);
	const radii = values.map((v) => smallest + (big - smallest) * escala(v, min, max));
	for (let i = 1; i >= 0; i--) radii[i] = Math.max(radii[i], radii[i + 1] + 25);
	const cx = width / 2;
	const bottom = MARGIN + 2 * big;
	const c = canvas();
	for (const [i, stage] of stages.entries()) {
		const rad = radii[i];
		c.over.push(`<circle class="embudo-circulo embudo-tono-${i}" cx="${r(cx)}" cy="${r(bottom - rad)}" r="${r(rad)}"/>`);
		// El nombre y la cifra, en la franja de arriba entre este círculo y el siguiente; en el pequeño, en el centro.
		const top = i === 2 ? bottom - rad - 4 : bottom - 2 * rad + (radii[i] - radii[i + 1]) - 4;
		c.label(names[i], cx, top, 'middle', 'embudo-nombre', SIZE);
		c.label(shown[i], cx, top + 17, 'middle', 'embudo-cifra', SIZE);
	}
	c.grow(width - MARGIN, bottom);
	return c.svg(say(diagram.descripcion));
}

const r = (/** @type {number} */ n) => Math.round(n * 10) / 10;
