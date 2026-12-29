// @ts-check
// Cajas y flechas con nombre: redes semánticas, ontologías y redes bayesianas con sus tablas.
import { canvas, f1, show, textWidth } from './canvas.js';

const TEXTS = { es: { net: 'Red de conceptos.', table: 'Tabla' }, en: { net: 'Concept network.', table: 'Table' } };
const ARC = /^\s*([^\s:]+)\s*->\s*([^\s:]+)\s*(?::\s*(.+))?$/;

/** @param {string} arc */
export function readArc(arc) {
	const match = ARC.exec(arc);
	if (!match) throw new Error(`Flecha mal escrita: "${arc}". Se escribe "a -> b: nombre".`);
	return { from: match[1], to: match[2], name: match[3] };
}

/** @param {any} d @param {'es' | 'en'} lang */
export function drawConcepts(d, lang) {
	const c = canvas(lang);
	const t = TEXTS[lang];
	const [column, row] = [d.columna ?? 150, d.fila ?? 92];
	/** @type {Record<string, { x: number; y: number; w: number; h: number; round: boolean; name: string }>} */
	const boxes = {};
	for (const [id, node] of Object.entries(d.nodos)) {
		const { en, nombre, forma } = /** @type {any} */ (node);
		const lines = c.say(nombre).split('\n');
		const round = forma === 'ovalo';
		boxes[id] = { x: en[0] * column, y: en[1] * row, w: Math.max(...lines.map((/** @type {string} */ l) => textWidth(l))) / 2 + (round ? 14 : 10), h: 9 * lines.length + (round ? 9 : 7), round, name: lines.join(' ') };
	}
	// Donde corta el borde de la caja la recta que sale de su centro hacia un punto.
	const border = (/** @type {{ x: number; y: number; w: number; h: number; round: boolean }} */ { x, y, w, h, round }, /** @type {number} */ dx, /** @type {number} */ dy) => {
		const k = round ? 1 / Math.hypot(dx / w, dy / h) : Math.min(w / Math.max(Math.abs(dx), 1e-9), h / Math.max(Math.abs(dy), 1e-9));
		return [x + dx * k, y + dy * k];
	};
	const arcs = (d.arcos ?? []).map(readArc);
	arcs.forEach((/** @type {{ from: string; to: string; name?: string }} */ { from, to, name }, /** @type {number} */ i) => {
		const [a, b] = [boxes[from], boxes[to]];
		if (!a || !b) throw new Error(`La flecha ${from} -> ${to} une algo que no existe.`);
		// Dos flechas entre las mismas cajas se separan.
		const twins = arcs.map((/** @type {any} */ x, /** @type {number} */ j) => ({ ...x, j })).filter((/** @type {any} */ x) => (x.from === from && x.to === to) || (x.from === to && x.to === from));
		const order = (twins.findIndex((/** @type {any} */ x) => x.j === i) - (twins.length - 1) / 2) * 26 * (from < to ? 1 : -1);
		const [dx, dy] = [b.x - a.x, b.y - a.y];
		const length = Math.hypot(dx, dy);
		const [ox, oy] = [(-dy / length) * order, (dx / length) * order];
		const start = border(a, dx + ox, dy + oy);
		const end = border(b, -dx + ox, -dy + oy);
		const middle = [(start[0] + end[0]) / 2 + ox * 0.6, (start[1] + end[1]) / 2 + oy * 0.6];
		const angle = Math.atan2(end[1] - middle[1], end[0] - middle[0]);
		const stop = [end[0] - 7 * Math.cos(angle), end[1] - 7 * Math.sin(angle)];
		if (order) c.path(`M${f1(start[0])} ${f1(start[1])}Q${f1(middle[0])} ${f1(middle[1])} ${f1(stop[0])} ${f1(stop[1])}`, 'ia-rama', [start, middle, stop], 'under');
		else c.line([start, stop], 'ia-rama', { layer: 'under' });
		c.head(end[0], end[1], angle, 'fis-punta fis-gris', 10);
		if (name) c.label(name, middle[0], middle[1], { size: 13, cls: 'ia-peso' });
	});
	for (const [id, node] of Object.entries(d.nodos)) {
		const { x, y, w, h, round } = boxes[id];
		const { nombre, forma, marca } = /** @type {any} */ (node);
		const cls = `fis-forma${marca ? ' ia-marcado' : ''}${forma === 'ejemplar' ? ' ia-ejemplar' : ''}`;
		if (round) {
			c.grow(x - w, y - h);
			c.grow(x + w, y + h);
			c.add(`<ellipse class="${cls}" cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w)}" ry="${f1(h)}"/>`);
		} else c.rect(x - w, y - h, 2 * w, 2 * h, cls, 'main', forma === 'ejemplar' ? 0 : 6);
		const lines = c.say(nombre).split('\n');
		lines.forEach((/** @type {string} */ line, /** @type {number} */ i) => c.label(line, x, y + (i - (lines.length - 1) / 2) * 18, { cls: `ia-nombre${marca ? ' ia-dentro' : ''}` }));
	}
	const tables = (d.tablas ?? []).map((/** @type {any} */ table) => {
		const cells = [...(table.cabecera ? [table.cabecera] : []), ...table.filas].map((/** @type {any[]} */ r) => r.map((v) => (typeof v === 'number' ? show(v) : show(c.say(v)))));
		const widths = cells[0].map((/** @type {string} */ _, /** @type {number} */ j) => Math.max(...cells.map((r) => textWidth(r[j], { size: 13 }))) + 14);
		const total = widths.reduce((/** @type {number} */ a, /** @type {number} */ b) => a + b, 0);
		const left = table.en[0] * column - total / 2;
		const top = table.en[1] * row - (cells.length * 22) / 2;
		if (table.titulo) c.label(table.titulo, table.en[0] * column, top - 11, { size: 13, cls: 'ia-nombre' });
		cells.forEach((r, i) => {
			let x = left;
			r.forEach((/** @type {string} */ value, /** @type {number} */ j) => {
				c.rect(x, top + i * 22, widths[j], 22, table.cabecera && i === 0 ? 'ia-celda ia-cabecera' : 'ia-celda');
				c.label(value, x + widths[j] / 2, top + i * 22 + 11, { size: 13, cls: 'fis-texto' });
				x += widths[j];
			});
		});
		return `${t.table}${table.titulo ? ` ${c.say(table.titulo)}` : ''}: ${cells.map((r) => r.join(', ')).join('; ')}.`;
	});
	const text = [d.descripcion ? c.say(d.descripcion) : t.net, `${Object.values(boxes).map(({ name }) => name).join(', ')}.`, ...arcs.map((/** @type {any} */ { from, to, name }) => `${boxes[from].name} → ${boxes[to].name}${name ? ` (${c.say(name)})` : ''}.`), ...tables].join(' ');
	return c.svg(text);
}
