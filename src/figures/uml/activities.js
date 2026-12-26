// @ts-check
// Dibuja un diagrama de actividades de UML, o uno de estados (el mismo dibujo con estados y eventos),
// y lo cuenta con palabras (ver `schema.js`). Cada nodo va en su sitio de la cuadrícula,
// `en: [columna, fila]`, y los flujos bajan de una fila a la siguiente. Las líneas buscan su camino
// solas: recta si están en la misma columna; si no, con codos por el hueco entre filas. Las que
// vuelven a una fila de arriba (los bucles) van por el hueco de al lado de las columnas.
import { canvas, MARGIN, wrap } from './canvas.js';
import { escape, pick, textWidth } from './text.js';

const GAP_X = 44;
const GAP_Y = 40;
const CHANNEL = 12;
const LANE_HEAD = 34;

const WORDS = {
	es: { lanes: 'Carriles', start: 'Inicio', end: 'Final', flowEnd: 'Final de flujo', decision: 'Decisión', merge: 'Unión de caminos', fork: 'Bifurcación en paralelo', join: 'Unión en paralelo', goes: 'pasa a', when: 'si', on: 'con', and: 'y' },
	en: { lanes: 'Swimlanes', start: 'Start', end: 'End', flowEnd: 'Flow end', decision: 'Decision', merge: 'Merge', fork: 'Fork', join: 'Join', goes: 'goes to', when: 'if', on: 'on', and: 'and' },
};

const SIZE = { inicio: 20, fin: 26, 'fin-flujo': 22, decision: 34 };

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 */
export function drawActivities(diagram, lang) {
	const states = diagram.tipo === 'estados';
	const asm = diagram.tipo === 'asm';
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const c = canvas();

	/** @type {Map<string, any>} */
	const nodes = new Map();
	const taken = new Set();
	for (const [id, n] of Object.entries(diagram.nodos)) {
		const kind = n.tipo ?? (states ? 'estado' : asm ? 'operacion' : 'accion');
		const text = say(n.texto);
		let lines = /** @type {string[]} */ ([]);
		let w;
		let h;
		if (kind === 'accion' || kind === 'estado' || kind === 'operacion' || kind === 'pregunta') {
			if (!text) throw new Error(`Diagrama de ${diagram.tipo}: "${id}" no tiene texto.`);
			lines = wrap(text, 150);
			w = Math.max(64, ...lines.map((l) => textWidth(l) + 28));
			h = lines.length * 18 + 20;
			if (kind === 'pregunta') w += 24;
		} else if (kind === 'paralelo') [w, h] = [60, 6];
		else w = h = SIZE[/** @type {'inicio'} */ (kind)];
		const key = n.en.join(',');
		if (taken.has(key)) throw new Error(`Diagrama de ${diagram.tipo}: dos nodos en el mismo sitio [${key}].`);
		taken.add(key);
		nodes.set(id, { id, kind, text, lines, w, h, at: n.en });
	}
	const node = (/** @type {string} */ id) => {
		const found = nodes.get(id);
		if (!found) throw new Error(`Diagrama de ${diagram.tipo}: no existe el nodo "${id}".`);
		return found;
	};
	const flows = diagram.flujos.map((/** @type {any} */ f, /** @type {number} */ i) => {
		const [de, a] = Array.isArray(f) ? f : [f.de, f.a];
		return { i, s: node(de), t: node(a), guard: say(f.guarda), event: say(f.evento), side: f.por === 'izquierda' ? -1 : 1 };
	});

	// Columnas: las de los carriles, si los hay.
	const lanes = (diagram.carriles ?? []).map((/** @type {any} */ l) => (typeof l === 'string' ? { name: say(l), cols: 1 } : { name: say(l.nombre), cols: l.columnas ?? 1 }));
	const all = [...nodes.values()];
	const ncols = lanes.length ? lanes.reduce((/** @type {number} */ s, /** @type {any} */ l) => s + l.cols, 0) : Math.max(...all.map((n) => n.at[0])) + 1;
	const nrows = Math.max(...all.map((n) => n.at[1])) + 1;
	for (const n of all) {
		if (n.at[0] < 0 || n.at[0] >= ncols || n.at[1] < 0) throw new Error(`Diagrama de ${diagram.tipo}: "${n.id}" está fuera de la cuadrícula ([${n.at.join(', ')}]).`);
	}
	const colW = Array.from({ length: ncols }, (_, i) => Math.max(70, ...all.filter((n) => n.at[0] === i).map((n) => n.w)));
	const rowH = Array.from({ length: nrows }, (_, i) => Math.max(20, ...all.filter((n) => n.at[1] === i).map((n) => n.h)));
	let first = 0;
	for (const lane of lanes) {
		lane.from = first;
		lane.to = first + lane.cols - 1;
		first += lane.cols;
		const room = colW.slice(lane.from, lane.to + 1).reduce((s, w) => s + w, 0) + GAP_X * lane.cols;
		const need = textWidth(lane.name, { bold: true }) + 24;
		if (need > room) colW[lane.to] += need - room;
	}

	// Los bucles: cada uno, por su propio carril de paso junto a una columna.
	const gapAfter = Array.from({ length: ncols }, () => GAP_X);
	let leftPad = 0;
	const channels = new Map();
	for (const f of flows) {
		if (f.t.at[1] >= f.s.at[1]) continue;
		const col = f.side > 0 ? Math.max(f.s.at[0], f.t.at[0]) : Math.min(f.s.at[0], f.t.at[0]);
		const key = `${col}${f.side}`;
		const used = channels.get(key) ?? [];
		const [lo, hi] = [f.t.at[1], f.s.at[1]];
		f.channel = 0;
		while (used.some((/** @type {number[]} */ u) => u[0] === f.channel && u[1] <= hi && lo <= u[2])) f.channel++;
		used.push([f.channel, lo, hi]);
		channels.set(key, used);
		f.col = col;
		const need = 18 + (f.channel + 1) * CHANNEL;
		if (f.side > 0) gapAfter[col] = Math.max(gapAfter[col], need + 14);
		else if (col > 0) gapAfter[col - 1] = Math.max(gapAfter[col - 1], need + 14);
		else leftPad = Math.max(leftPad, need);
	}
	for (const f of flows) {
		if (f.t.at[1] !== f.s.at[1] || f.t.at[0] === f.s.at[0]) continue;
		const text = Math.max(...flows.filter((/** @type {any} */ g) => (g.s === f.s && g.t === f.t) || (g.s === f.t && g.t === f.s)).map((/** @type {any} */ g) => textWidth(g.event || (g.guard ? `[${g.guard}]` : ''), { size: 13 })));
		const [a, b] = [f.s, f.t].sort((m, n) => m.at[0] - n.at[0]);
		let room = (colW[a.at[0]] - a.w) / 2 + (colW[b.at[0]] - b.w) / 2;
		for (let k = a.at[0]; k < b.at[0]; k++) room += gapAfter[k] + (k > a.at[0] ? colW[k] : 0);
		if (text + 40 > room) gapAfter[a.at[0]] += text + 40 - room;
	}
	if (lanes.length) leftPad = Math.max(leftPad, 16);
	const x0 = colW.map((_, i) => MARGIN + leftPad + colW.slice(0, i).reduce((s, w) => s + w, 0) + gapAfter.slice(0, i).reduce((s, g) => s + g, 0));
	const top = MARGIN + (lanes.length ? LANE_HEAD + 14 : 0);
	const y0 = rowH.map((_, i) => top + rowH.slice(0, i).reduce((s, h) => s + h, 0) + GAP_Y * i);
	for (const n of all) {
		n.cx = x0[n.at[0]] + colW[n.at[0]] / 2;
		n.cy = y0[n.at[1]] + rowH[n.at[1]] / 2;
		n.x = n.cx - n.w / 2;
		n.y = n.cy - n.h / 2;
	}
	// Una barra de paralelo llega de lado a lado de lo que une.
	for (const n of all) {
		if (n.kind !== 'paralelo') continue;
		const xs = flows.filter((/** @type {any} */ f) => f.s === n || f.t === n).map((/** @type {any} */ f) => (f.s === n ? f.t : f.s).cx);
		n.x = Math.min(n.cx - 30, ...xs) - 16;
		n.w = Math.max(n.cx + 30, ...xs) + 16 - n.x;
	}

	const clamp = (/** @type {number} */ x, /** @type {any} */ bar) => Math.min(Math.max(x, bar.x + 8), bar.x + bar.w - 8);
	const side = (/** @type {any} */ n, /** @type {number} */ d, y = n.cy) => [d > 0 ? n.x + n.w : n.x, y];
	for (const f of flows) {
		const { s, t } = f;
		const sb = s.y + s.h;
		/** @type {number[][]} */
		let points;
		if (t.at[1] > s.at[1]) {
			const ymid = y0[t.at[1]] - GAP_Y / 2;
			const sx = s.kind === 'paralelo' ? clamp(t.cx, s) : s.cx;
			const tx = t.kind === 'paralelo' ? clamp(sx, t) : t.cx;
			if (sx === tx) points = [[sx, sb], [tx, t.y]];
			else if (s.kind === 'decision' || s.kind === 'pregunta') points = [side(s, Math.sign(tx - sx)), [tx, s.cy], [tx, t.y]];
			else if (t.kind === 'decision' || t.kind === 'pregunta') points = [[sx, sb], [sx, t.cy], side(t, Math.sign(sx - tx))];
			else points = [[sx, sb], [sx, ymid], [tx, ymid], [tx, t.y]];
		} else if (t.at[1] === s.at[1]) {
			const d = Math.sign(t.cx - s.cx);
			const back = flows.some((/** @type {any} */ g) => g.s === t && g.t === s);
			const y = s.cy + (back ? d * 9 : 0);
			points = [side(s, d, y), side(t, -d, y)];
			f.below = back && d > 0;
		} else {
			const d = f.side;
			const edge = d > 0 ? x0[f.col] + colW[f.col] : x0[f.col];
			const x = edge + d * (18 + f.channel * CHANNEL);
			points = [side(s, d), [x, s.cy], [x, t.cy], side(t, d)];
		}
		c.line(points);
		const [p, q] = points.slice(-2);
		c.arrow(q, [q[0] - p[0], q[1] - p[1]]);
		f.points = points;
		// La guarda, junto a la salida; el evento, en el tramo más largo.
		if (f.guard) {
			const [a, b] = points;
			// En un diagrama ASM, lo que sale de una pregunta lleva su respuesta (0 o 1), sin corchetes.
			if (asm) {
				if (a[0] === b[0]) c.label(f.guard, a[0] + 6, a[1] + 15);
				else c.label(f.guard, a[0] + Math.sign(b[0] - a[0]) * 8, a[1] - 6, b[0] > a[0] ? 'start' : 'end');
				continue;
			}
			if (a[0] === b[0]) c.label(`[${f.guard}]`, a[0] + 6, a[1] + 16);
			else c.label(`[${f.guard}]`, a[0] + Math.sign(b[0] - a[0]) * 6, f.below ? a[1] + 17 : a[1] - 7, b[0] > a[0] ? 'start' : 'end');
		}
		if (f.event) {
			const segments = points.slice(1).map((b, i) => [points[i], b]);
			const [a, b] = segments.reduce((best, seg) => (Math.hypot(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) ? seg : best));
			if (a[0] === b[0]) c.label(f.event, a[0] + 6, (a[1] + b[1]) / 2 + 4);
			else c.label(f.event, (a[0] + b[0]) / 2, f.below ? a[1] + 17 : a[1] - 7, 'middle');
		}
	}

	for (const n of all) {
		if (n.kind === 'pregunta') {
			const [l, r, t, b] = [n.x, n.x + n.w, n.y, n.y + n.h];
			c.over.push(`<polygon class="uml-box" points="${l},${n.cy} ${l + 12},${t} ${r - 12},${t} ${r},${n.cy} ${r - 12},${b} ${l + 12},${b}"/>`);
			n.lines.forEach((/** @type {string} */ line, /** @type {number} */ i) => c.label(line, n.cx, n.cy + 5 + (i - (n.lines.length - 1) / 2) * 18, 'middle', 'uml-attribute', 14));
		} else if (n.kind === 'accion' || n.kind === 'estado' || n.kind === 'operacion') {
			c.over.push(`<rect class="uml-head" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${n.kind === 'accion' ? 14 : n.kind === 'operacion' ? 0 : 8}"/>`);
			n.lines.forEach((/** @type {string} */ l, /** @type {number} */ i) => c.label(l, n.cx, n.cy + 5 + (i - (n.lines.length - 1) / 2) * 18, 'middle', 'uml-attribute', 14));
		} else if (n.kind === 'inicio') c.over.push(`<circle class="uml-composicion" cx="${n.cx}" cy="${n.cy}" r="10"/>`);
		else if (n.kind === 'fin') c.over.push(`<circle class="uml-box" cx="${n.cx}" cy="${n.cy}" r="13"/><circle class="uml-composicion" cx="${n.cx}" cy="${n.cy}" r="8"/>`);
		else if (n.kind === 'fin-flujo') {
			const k = 7.8;
			c.over.push(`<circle class="uml-box" cx="${n.cx}" cy="${n.cy}" r="11"/><path class="uml-line" d="M${n.cx - k} ${n.cy - k}L${n.cx + k} ${n.cy + k}M${n.cx + k} ${n.cy - k}L${n.cx - k} ${n.cy + k}"/>`);
		} else if (n.kind === 'decision') {
			c.over.push(`<polygon class="uml-box" points="${n.cx - 17},${n.cy} ${n.cx},${n.cy - 17} ${n.cx + 17},${n.cy} ${n.cx},${n.cy + 17}"/>`);
			if (n.text) c.label(n.text, n.cx + 14, n.cy - 18);
		} else c.over.push(`<rect class="uml-composicion" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}"/>`);
		c.grow(n.x + n.w, n.y + n.h);
	}

	// Los carriles, debajo de todo: una columna con su nombre arriba por cada uno.
	if (lanes.length) {
		const { maxY } = c.size();
		const bottom = maxY + 16;
		const last = ncols - 1;
		const right = x0[last] + colW[last] + Math.max(16, gapAfter[last] / 2);
		const edges = lanes.map((/** @type {any} */ l) => (l.from === 0 ? MARGIN : x0[l.from] - GAP_X / 2));
		const parts = [`<rect class="uml-box" x="${MARGIN}" y="${MARGIN}" width="${right - MARGIN}" height="${bottom - MARGIN}" fill-opacity="0"/>`, `<path class="uml-line" d="M${MARGIN} ${MARGIN + LANE_HEAD}H${right}"/>`];
		lanes.forEach((/** @type {any} */ l, /** @type {number} */ i) => {
			const end = i + 1 < lanes.length ? edges[i + 1] : right;
			if (i > 0) parts.push(`<path class="uml-line" d="M${edges[i]} ${MARGIN}V${bottom}"/>`);
			parts.push(`<text class="uml-name" x="${(edges[i] + end) / 2}" y="${MARGIN + 22}" text-anchor="middle">${escape(l.name)}</text>`);
		});
		c.back(parts.join(''));
		c.grow(right, bottom);
	}

	return c.svg(describe(diagram, lang, nodes, flows, lanes));
}

/** El diagrama contado con palabras. @param {any} diagram @param {'es' | 'en'} lang @param {Map<string, any>} nodes @param {any[]} flows @param {any[]} lanes */
function describe(diagram, lang, nodes, flows, lanes) {
	const t = WORDS[lang];
	const out = (/** @type {any} */ n) => flows.filter((f) => f.s === n);
	// Los nodos sin texto se nombran por lo que hacen; si hay varios iguales, con un número.
	const base = (/** @type {any} */ n) => {
		if (n.text && n.kind !== 'paralelo') return n.text;
		if (n.kind === 'inicio') return t.start;
		if (n.kind === 'fin') return t.end;
		if (n.kind === 'fin-flujo') return t.flowEnd;
		if (n.kind === 'decision') return out(n).length > 1 ? t.decision : t.merge;
		return out(n).length > 1 ? t.fork : t.join;
	};
	const counts = new Map();
	for (const n of nodes.values()) counts.set(base(n), (counts.get(base(n)) ?? 0) + 1);
	const seen = new Map();
	const names = new Map();
	for (const n of nodes.values()) {
		const b = base(n);
		seen.set(b, (seen.get(b) ?? 0) + 1);
		names.set(n, counts.get(b) > 1 && !n.text ? `${b} ${seen.get(b)}` : b);
	}
	const lower = (/** @type {any} */ n) => (n.text && n.kind !== 'paralelo' ? names.get(n) : names.get(n).charAt(0).toLowerCase() + names.get(n).slice(1));
	const lane = (/** @type {any} */ n) => lanes.find((l) => n.at[0] >= l.from && n.at[0] <= l.to)?.name;
	const parts = [];
	if (lanes.length) parts.push(`${t.lanes}: ${lanes.map((l) => l.name).join(', ').replace(/, ([^,]*)$/, ` ${t.and} $1`)}`);
	for (const n of nodes.values()) {
		const list = out(n);
		if (!list.length) continue;
		const where = lane(n) ? ` (${lane(n)})` : '';
		const targets = list.map((f) => `${f.guard ? (diagram.tipo === 'asm' ? `${t.when} ${f.guard}, ` : `${t.when} [${f.guard}], `) : ''}${f.event ? `${t.on} ${f.event}, ` : ''}${t.goes} ${lower(f.t)}`);
		parts.push(`${names.get(n)}${where}: ${targets.join('; ')}`);
	}
	return `${parts.join('. ')}.`;
}
