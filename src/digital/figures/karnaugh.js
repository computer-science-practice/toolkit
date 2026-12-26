// @ts-check
// Mapa de Karnaugh de 2 a 4 variables (`tipo: karnaugh`, ver `schema.js`), con sus grupos. Las filas y las columnas van en
// el orden 00, 01, 11, 10, para que dos casillas vecinas se diferencien en una sola variable.
import { canvas, MARGIN } from '../../figures/uml/canvas.js';
import { pick } from '../../figures/uml/text.js';
import { parse, sumOfProducts } from '../logic.js';

const CELL = 42;
const GRAY = { 1: ['0', '1'], 2: ['00', '01', '11', '10'] };

/** Las variables de las filas y de las columnas. @param {string[]} v */
export const sides = (v) => ({ rows: v.slice(0, Math.floor(v.length / 2)), cols: v.slice(Math.floor(v.length / 2)) });

/** @param {any} diagram @param {'es' | 'en'} lang */
export function drawKarnaugh(diagram, lang) {
	const v = diagram.variables;
	if (v.length < 2 || v.length > 4) throw new Error('Mapa de Karnaugh: de 2 a 4 variables.');
	const { rows, cols } = sides(v);
	const [gr, gc] = [GRAY[/** @type {1} */ (rows.length)], GRAY[/** @type {1} */ (cols.length)]];
	const c = canvas();
	const [x0, y0] = [MARGIN + 50, MARGIN + 50];
	const [W, H] = [gc.length * CELL, gr.length * CELL];
	const value = (/** @type {number} */ r, /** @type {number} */ k) => parseInt(gr[r] + gc[k], 2);
	const mark = (/** @type {number} */ n) => (diagram.unos.includes(n) ? '1' : diagram.indiferentes?.includes(n) ? 'X' : diagram.vacio ? '' : '0');

	c.over.push(`<path class="dig-trazo" d="M${x0} ${y0}l-40 -40"/>`);
	c.label(rows.join(''), x0 - 34, y0 - 8, 'middle', 'dig-variable', 13);
	c.label(cols.join(''), x0 - 6, y0 - 32, 'middle', 'dig-variable', 13);
	gc.forEach((/** @type {string} */ g, /** @type {number} */ k) => c.label(g, x0 + (k + 0.5) * CELL, y0 - 13, 'middle', 'dig-nota', 13));
	gr.forEach((/** @type {string} */ g, /** @type {number} */ r) => c.label(g, x0 - 14, y0 + (r + 0.5) * CELL + 4, 'end', 'dig-nota', 13));

	(diagram.grupos ?? []).forEach((/** @type {string} */ source, /** @type {number} */ i) => {
		const terms = sumOfProducts(parse(source, v), v);
		if (terms?.length !== 1) throw new Error(`Mapa de Karnaugh: "${source}" no es un producto.`);
		const [{ mask, value: wanted }] = terms;
		const inside = (/** @type {number} */ r, /** @type {number} */ k) => (value(r, k) & mask) === wanted;
		const R = gr.map((/** @type {string} */ _, /** @type {number} */ r) => gc.some((/** @type {string} */ __, /** @type {number} */ k) => inside(r, k)));
		const K = gc.map((/** @type {string} */ _, /** @type {number} */ k) => gr.some((/** @type {string} */ __, /** @type {number} */ r) => inside(r, k)));
		// Tramos seguidos de filas y de columnas; los que dan la vuelta al mapa se abren por el borde.
		/** @param {boolean[]} list @returns {{ from: number; to: number; openStart: boolean; openEnd: boolean }[]} */
		const runs = (list) => {
			const n = list.length;
			const out = [];
			for (let a = 0; a < n; a++) {
				if (!list[a] || list[a - 1]) continue;
				let b = a;
				while (list[b + 1]) b++;
				out.push({ from: a, to: b, openStart: false, openEnd: false });
			}
			if (out.length === 2) {
				out[0].openStart = true;
				out[1].openEnd = true;
			}
			return out;
		};
		const inset = 4 + (i % 4) * 3;
		for (const r of runs(R))
			for (const k of runs(K)) {
				const [l, t, right, b] = [x0 + k.from * CELL + (k.openStart ? -9 : inset), y0 + r.from * CELL + (r.openStart ? -9 : inset), x0 + (k.to + 1) * CELL + (k.openEnd ? 9 : -inset), y0 + (r.to + 1) * CELL + (r.openEnd ? 9 : -inset)];
				const q = 9;
				const cls = `dig-grupo dig-grupo-${(i % 4) + 1}`;
				c.over.push(`<rect class="${cls} dig-relleno" x="${l}" y="${t}" width="${right - l}" height="${b - t}" rx="${q}"/>`);
				// El borde, sin el lado por el que sigue el grupo.
				const d = [];
				if (!r.openStart) d.push(`M${k.openStart ? l : l + q} ${t}H${k.openEnd ? right : right - q}`);
				if (!k.openEnd) d.push(`${r.openStart ? `M${right} ${t}` : `M${right - (k.openEnd ? 0 : q)} ${t}Q${right} ${t} ${right} ${t + q}`}V${r.openEnd ? b : b - q}`);
				if (!r.openEnd) d.push(`${k.openEnd ? `M${right} ${b}` : `M${right} ${b - q}Q${right} ${b} ${right - q} ${b}`}H${k.openStart ? l : l + q}`);
				if (!k.openStart) d.push(`${r.openEnd ? `M${l} ${b}` : `M${l + q} ${b}Q${l} ${b} ${l} ${b - q}`}V${r.openStart ? t : t + q}${r.openStart ? '' : `Q${l} ${t} ${l + q} ${t}`}`);
				c.over.push(`<path class="${cls}" d="${d.join('')}"/>`);
			}
	});
	for (let r = 0; r <= gr.length; r++) c.back(`<path class="dig-rejilla" d="M${x0} ${y0 + r * CELL}h${W}"/>`);
	for (let k = 0; k <= gc.length; k++) c.back(`<path class="dig-rejilla" d="M${x0 + k * CELL} ${y0}v${H}"/>`);
	gr.forEach((/** @type {string} */ _, /** @type {number} */ r) => gc.forEach((/** @type {string} */ __, /** @type {number} */ k) => c.label(mark(value(r, k)), x0 + (k + 0.5) * CELL, y0 + (r + 0.5) * CELL + 5, 'middle', 'dig-valor', 15)));
	c.grow(x0 + W + 10, y0 + H + 10);

	const es = lang === 'es';
	const list = (/** @type {number[]} */ l) => l.map((n) => n.toString(2).padStart(v.length, '0')).join(', ');
	const parts = [`${es ? 'Mapa de Karnaugh de' : 'Karnaugh map of'} ${v.join(', ')}. ${diagram.unos.length ? `${es ? 'Unos en' : 'Ones at'} ${list(diagram.unos)}.` : es ? 'Sin unos.' : 'No ones.'}`];
	if (diagram.indiferentes?.length) parts.push(`${es ? 'Indiferentes en' : 'Don\'t cares at'} ${list(diagram.indiferentes)}.`);
	if (diagram.grupos?.length) parts.push(`${es ? 'Grupos' : 'Groups'}: ${diagram.grupos.join('; ')}.`);
	return c.svg(diagram.descripcion ? pick(diagram.descripcion, lang) : parts.join(' '));
}
