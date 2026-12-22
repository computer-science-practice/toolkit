// @ts-check
// Dibuja un diagrama de casos de uso de UML (ver `schema.js`) y cuenta con palabras lo mismo que
// enseña. Los casos van en una cuadrícula dentro del rectángulo del sistema (`en: [columna, fila]`;
// sin `en`, uno debajo de otro) y los actores, fuera: a la izquierda o a la derecha, a la altura de
// los casos con los que se relacionan (o en la `fila` que se diga).
import { boxEdge, canvas, ellipseEdge, MARGIN, wrap } from './canvas.js';
import { pick, textWidth } from './text.js';

const GAP_X = 64;
const GAP_Y = 36;
const PAD = 28;
const TITLE = 40;
const SIDE = 64;
const FIGURE = 62;

const WORDS = {
	es: { system: 'Sistema', actors: 'Actores', cases: 'Casos de uso', takes: 'participa en', include: 'incluye', extend: 'extiende', when: 'si', kind: 'es un tipo de', and: 'y' },
	en: { system: 'System', actors: 'Actors', cases: 'Use cases', takes: 'takes part in', include: 'includes', extend: 'extends', when: 'if', kind: 'is a kind of', and: 'and' },
};

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawUseCases(diagram, lang) {
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const c = canvas();

	// Casos de uso: elipses con el nombre partido en líneas.
	/** @type {Map<string, any>} */
	const cases = new Map();
	Object.entries(diagram.casos).forEach(([id, k], i) => {
		const name = say(k.nombre);
		const lines = wrap(name, 150);
		const text = Math.max(...lines.map((l) => textWidth(l)));
		cases.set(id, { id, kind: 'case', name, lines, rx: Math.round(text * 0.62 + 20), ry: Math.round(lines.length * 9 + 15), at: k.en ?? [0, i] });
	});
	const taken = new Set();
	for (const k of cases.values()) {
		const key = k.at.join(',');
		if (taken.has(key)) throw new Error(`Diagrama de casos de uso: dos casos en el mismo sitio [${key}].`);
		taken.add(key);
	}
	/** @type {Map<string, any>} */
	const actors = new Map();
	for (const [id, a] of Object.entries(diagram.actores ?? {})) {
		const name = say(a.nombre);
		const lines = wrap(name, 110);
		const w = Math.max(40, ...lines.map((l) => textWidth(l)));
		actors.set(id, { id, kind: 'actor', name, lines, w, h: FIGURE + 8 + lines.length * 17, side: a.lado ?? 'izquierda', row: a.fila });
	}
	const node = (/** @type {string} */ id) => {
		const found = cases.get(id) ?? actors.get(id);
		if (!found) throw new Error(`Diagrama de casos de uso: no existe "${id}".`);
		return found;
	};
	const relations = diagram.relaciones ?? [];
	for (const rel of relations) {
		if (rel.actor && (!actors.has(rel.actor) || !cases.has(rel.caso))) throw new Error(`Diagrama de casos de uso: la relación de "${rel.actor}" con "${rel.caso}" no une un actor con un caso.`);
		if (rel.de && (!cases.has(rel.de) || !cases.has(rel.a))) throw new Error(`Diagrama de casos de uso: el ${rel.tipo} de "${rel.de}" a "${rel.a}" no une dos casos.`);
	}

	// La cuadrícula de los casos, dentro del sistema.
	const all = [...cases.values()];
	const columns = [...new Set(all.map((k) => k.at[0]))].sort((a, b) => a - b);
	const rows = [...new Set(all.map((k) => k.at[1]))].sort((a, b) => a - b);
	const colW = columns.map((col) => Math.max(...all.filter((k) => k.at[0] === col).map((k) => k.rx * 2)));
	const rowH = rows.map((row) => Math.max(...all.filter((k) => k.at[1] === row).map((k) => k.ry * 2)));
	const left = [...actors.values()].filter((a) => a.side === 'izquierda');
	const right = [...actors.values()].filter((a) => a.side === 'derecha');
	const leftW = left.length ? Math.max(...left.map((a) => a.w)) : 0;
	const rightW = right.length ? Math.max(...right.map((a) => a.w)) : 0;
	const titleW = diagram.sistema ? textWidth(say(diagram.sistema), { bold: true }) + 2 * PAD : 0;
	let innerW = colW.reduce((s, w) => s + w, 0) + GAP_X * (columns.length - 1);
	const extra = Math.max(0, titleW - innerW - 2 * PAD);
	innerW += extra;
	const sx = MARGIN + leftW + (leftW ? SIDE : 0);
	const top = MARGIN + (diagram.sistema ? TITLE : 12);
	const x0 = columns.map((_, i) => sx + PAD + extra / 2 + colW.slice(0, i).reduce((s, w) => s + w, 0) + GAP_X * i);
	const y0 = rows.map((_, i) => top + rowH.slice(0, i).reduce((s, h) => s + h, 0) + GAP_Y * i);
	for (const k of all) {
		const col = columns.indexOf(k.at[0]);
		const row = rows.indexOf(k.at[1]);
		k.cx = x0[col] + colW[col] / 2;
		k.cy = y0[row] + rowH[row] / 2;
	}
	const box = { x: sx, y: MARGIN, w: innerW + 2 * PAD, h: top - MARGIN + rowH.reduce((s, h) => s + h, 0) + GAP_Y * (rows.length - 1) + PAD };

	// Los actores, a la altura de sus casos y sin pisarse.
	const rowCenter = (/** @type {number} */ row) => {
		const i = rows.indexOf(row);
		if (i < 0) throw new Error(`Diagrama de casos de uso: no hay casos en la fila ${row}.`);
		return y0[i] + rowH[i] / 2;
	};
	for (const [list, cx] of /** @type {[any[], number][]} */ ([[left, MARGIN + leftW / 2], [right, box.x + box.w + SIDE + rightW / 2]])) {
		for (const a of list) {
			const linked = relations.filter((/** @type {any} */ rel) => rel.actor === a.id).map((/** @type {any} */ rel) => cases.get(rel.caso).cy);
			a.want = a.row !== undefined ? rowCenter(a.row) : linked.length ? linked.reduce((/** @type {number} */ s, /** @type {number} */ y) => s + y, 0) / linked.length : box.y + box.h / 2;
			a.cx = cx;
		}
		list.sort((a, b) => a.want - b.want);
		let floor = MARGIN;
		for (const a of list) {
			// `cy` es la altura de los hombros, por donde salen las líneas.
			a.top = Math.max(floor, a.want - 26);
			a.cy = a.top + 26;
			floor = a.top + a.h + 18;
		}
	}

	// El sistema y su nombre.
	if (diagram.sistema) {
		c.over.push(`<rect class="uml-box" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill-opacity="0"/>`);
		c.label(say(diagram.sistema), box.x + box.w / 2, box.y + 26, 'middle', 'uml-name', 14);
	}
	c.grow(box.x + box.w, box.y + box.h);

	// Bordes por donde salen las líneas: la elipse del caso y, del actor, la caja de su dibujo.
	const actorBox = (/** @type {any} */ a) => ({ cx: a.cx, cy: a.top + a.h / 2, w: Math.max(36, a.w), h: a.h });
	const edge = (/** @type {any} */ n, /** @type {number[]} */ toward) => (n.kind === 'case' ? ellipseEdge(n, toward) : boxEdge(actorBox(n), toward));
	const center = (/** @type {any} */ n) => (n.kind === 'case' ? [n.cx, n.cy] : [n.cx, n.top + n.h / 2]);

	for (const rel of relations) {
		if (rel.actor) {
			const a = actors.get(rel.actor);
			const k = cases.get(rel.caso);
			const from = [a.cx + (k.cx > a.cx ? 20 : -20), a.cy];
			c.line([from, ellipseEdge(k, from)]);
			continue;
		}
		const from = cases.get(rel.de);
		const to = cases.get(rel.a);
		const p = ellipseEdge(from, [to.cx, to.cy]);
		const q = ellipseEdge(to, [from.cx, from.cy]);
		c.line([p, q], true);
		c.arrow(q, [q[0] - p[0], q[1] - p[1]]);
		const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
		const flat = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]);
		const lines = [`<<${rel.tipo}>>`, rel.condicion ? `[${say(rel.condicion)}]` : ''].filter(Boolean);
		lines.forEach((text, i) => {
			if (flat) c.label(text, mid[0], mid[1] - 8 - (lines.length - 1 - i) * 15, 'middle');
			else c.label(text, mid[0] + 8, mid[1] + 4 + i * 15 - ((lines.length - 1) * 15) / 2);
		});
	}
	for (const h of diagram.jerarquias ?? []) {
		const parent = node(h.general);
		for (const child of h.especificas.map(node)) {
			const p = edge(child, center(parent));
			const q = edge(parent, center(child));
			c.line([p, q]);
			c.triangle(q, [q[0] - p[0], q[1] - p[1]]);
		}
	}

	for (const k of all) {
		c.over.push(`<ellipse class="uml-head" cx="${k.cx}" cy="${k.cy}" rx="${k.rx}" ry="${k.ry}"/>`);
		k.lines.forEach((/** @type {string} */ l, /** @type {number} */ i) => c.label(l, k.cx, k.cy + 5 + (i - (k.lines.length - 1) / 2) * 18, 'middle', 'uml-attribute', 14));
		c.grow(k.cx + k.rx, k.cy + k.ry);
	}
	for (const a of actors.values()) {
		const { cx, top } = a;
		c.over.push(`<circle class="uml-box" cx="${cx}" cy="${top + 10}" r="10"/>`);
		c.over.push(`<polyline class="uml-line" points="${cx},${top + 20} ${cx},${top + 42}"/>`);
		c.over.push(`<polyline class="uml-line" points="${cx - 16},${top + 27} ${cx + 16},${top + 27}"/>`);
		c.over.push(`<polyline class="uml-line" points="${cx - 13},${top + FIGURE} ${cx},${top + 42} ${cx + 13},${top + FIGURE}"/>`);
		a.lines.forEach((/** @type {string} */ l, /** @type {number} */ i) => c.label(l, cx, top + FIGURE + 20 + i * 17, 'middle', 'uml-attribute', 14));
		c.grow(cx + a.w / 2, top + a.h);
	}

	return c.svg(describe(diagram, lang, cases, actors));
}

/** El diagrama contado con palabras. @param {any} diagram @param {'es' | 'en'} lang @param {Map<string, any>} cases @param {Map<string, any>} actors */
function describe(diagram, lang, cases, actors) {
	const t = WORDS[lang];
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const name = (/** @type {string} */ id) => (cases.get(id) ?? actors.get(id)).name;
	const list = (/** @type {string[]} */ items) => items.join(', ').replace(/, ([^,]*)$/, ` ${t.and} $1`);
	const parts = [];
	if (diagram.sistema) parts.push(`${t.system} ${say(diagram.sistema)}`);
	if (actors.size) parts.push(`${t.actors}: ${list([...actors.values()].map((a) => a.name))}`);
	parts.push(`${t.cases}: ${list([...cases.values()].map((k) => k.name))}`);
	for (const rel of diagram.relaciones ?? []) {
		if (rel.actor) parts.push(`${name(rel.actor)} ${t.takes} ${name(rel.caso)}`);
		else parts.push(`${name(rel.de)} ${t[/** @type {'include' | 'extend'} */ (rel.tipo)]} ${name(rel.a)}${rel.condicion ? `, ${t.when} ${say(rel.condicion)}` : ''}`);
	}
	for (const h of diagram.jerarquias ?? []) for (const s of h.especificas) parts.push(`${name(s)} ${t.kind} ${name(h.general)}`);
	return `${parts.join('. ')}.`;
}
