// @ts-check
// Mapa de arquitectura (`tipo: arquitectura`, ver `schema.js`): cada pieza con su forma, las áreas alrededor y las llamadas, de borde a
// borde. Si una línea atraviesa una pieza, el dibujo se para: se cambia de sitio o se pasa `por` otro punto.
import { canvas, MARGIN, wrap } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

const NAME = 112; // ancho máximo de una línea del nombre
const PAD = 14; // margen de un área alrededor de sus piezas

const WORDS = {
	es: { map: 'Mapa de arquitectura.', pieces: 'Piezas', areas: 'Áreas', processes: 'Se despliega junto', calls: 'Llamadas', messages: 'Mensajes', call: 'llamada directa', message: 'mensaje', fails: 'falla', lost: 'no llega', types: { servicio: 'servicio', modulo: 'módulo', base: 'base de datos', cola: 'cola de mensajes', puerta: 'puerta de entrada', pantalla: 'aplicación', usuario: 'persona', externo: 'sistema externo' } },
	en: { map: 'Architecture map.', pieces: 'Pieces', areas: 'Areas', processes: 'Deployed together', calls: 'Calls', messages: 'Messages', call: 'direct call', message: 'message', fails: 'fails', lost: 'does not arrive', types: { servicio: 'service', modulo: 'module', base: 'database', cola: 'message queue', puerta: 'gateway', pantalla: 'application', usuario: 'person', externo: 'external system' } },
};

const r = (/** @type {number} */ n) => Math.round(n * 10) / 10;

/** El dibujo de una pieza, con el centro en (x, y). @param {any} p */
function shape({ kind, x, y, w, h, cls }) {
	const [l, t] = [r(x - w / 2), r(y - h / 2)];
	if (kind === 'base') {
		const c = 7;
		return `<path class="${cls}" d="M${l} ${t + c}a${w / 2} ${c} 0 0 1 ${w} 0v${h - 2 * c}a${w / 2} ${c} 0 0 1 ${-w} 0z"/><path class="arq-trazo" d="M${l} ${t + c}a${w / 2} ${c} 0 0 0 ${w} 0"/>`;
	}
	if (kind === 'cola') {
		const c = 8;
		return `<path class="${cls}" d="M${l + c} ${t}h${w - 2 * c}a${c} ${h / 2} 0 0 1 0 ${h}h${-(w - 2 * c)}a${c} ${h / 2} 0 0 1 0 ${-h}z"/><path class="arq-trazo" d="M${l + w - c} ${t}a${c} ${h / 2} 0 0 0 0 ${h}"/>`;
	}
	if (kind === 'puerta') return `<rect class="${cls}" x="${l}" y="${t}" width="${w}" height="${h}"/><path class="arq-barra" d="M${l} ${t}v${h}M${l + w} ${t}v${h}"/>`;
	if (kind === 'pantalla') return `<rect class="${cls}" x="${l}" y="${t}" width="${w}" height="${h}" rx="4"/><path class="arq-trazo" d="M${l} ${t + 9}h${w}"/>`;
	if (kind === 'usuario') return `<circle class="${cls}" cx="${r(x)}" cy="${t + 9}" r="8"/><path class="${cls}" d="M${r(x - 16)} ${t + 36}a16 15 0 0 1 32 0z"/>`;
	return `<rect class="${cls}" x="${l}" y="${t}" width="${w}" height="${h}" rx="${kind === 'modulo' ? 0 : 8}"/>`;
}

/** Si el segmento pq pasa por dentro de la caja. */
function crosses(/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {{ x: number; y: number; w: number; h: number }} */ b) {
	let [from, to] = [0, 1];
	const d = [q[0] - p[0], q[1] - p[1]];
	const box = [[b.x - b.w / 2, b.x + b.w / 2], [b.y - b.h / 2, b.y + b.h / 2]];
	for (const i of [0, 1]) {
		if (Math.abs(d[i]) < 1e-9) {
			if (p[i] <= box[i][0] || p[i] >= box[i][1]) return false;
			continue;
		}
		const ends = box[i].map((v) => (v - p[i]) / d[i]).sort((a, z) => a - z);
		[from, to] = [Math.max(from, ends[0]), Math.min(to, ends[1])];
	}
	return to - from > 1e-6;
}

/** El punto del borde de una caja en la dirección de `toward`, saliendo de `from` (que está dentro). */
function leave(/** @type {any} */ b, /** @type {number[]} */ from, /** @type {number[]} */ toward) {
	const [dx, dy] = [toward[0] - from[0], toward[1] - from[1]];
	const kx = dx > 0 ? (b.x + b.w / 2 - from[0]) / dx : dx < 0 ? (b.x - b.w / 2 - from[0]) / dx : Infinity;
	const ky = dy > 0 ? (b.y + b.h / 2 - from[1]) / dy : dy < 0 ? (b.y - b.h / 2 - from[1]) / dy : Infinity;
	const k = Math.min(kx, ky);
	return [from[0] + dx * k, from[1] + dy * k];
}

/** @param {any} d @param {'es' | 'en'} lang */
export function drawMap(d, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const fail = (/** @type {string} */ why) => {
		throw new Error(`Mapa de arquitectura: ${why}.`);
	};
	const c = canvas();
	const pieces = Object.entries(d.piezas).map(([id, p]) => {
		const kind = p.tipo ?? 'servicio';
		const lines = wrap(say(p.nombre), NAME);
		const note = p.nota ? wrap(say(p.nota), NAME, 12) : [];
		const text = lines.length * 17 + note.length * 15;
		const wide = Math.max(...lines.map((l) => textWidth(l, { bold: true })), ...note.map((l) => textWidth(l, { size: 12 })));
		const w = kind === 'usuario' ? Math.max(40, wide) : Math.max(84, wide + (kind === 'cola' ? 34 : 22));
		const h = kind === 'usuario' ? 40 + text : text + (kind === 'base' ? 28 : kind === 'pantalla' ? 25 : 17);
		return { id, kind, lines, note, w, h, col: p.en[0], row: p.en[1], x: 0, y: 0, strong: Boolean(p.resalta), broken: Boolean(p.falla), name: lines.join(' '), said: say(p.nota) };
	});
	const byId = new Map(pieces.map((p) => [p.id, p]));
	const piece = (/** @type {string} */ id) => byId.get(id) ?? fail(`no existe la pieza "${id}"`);
	const calls = (d.llamadas ?? []).map((/** @type {any} */ m) => ({ ...m, from: piece(m.de), to: piece(m.a), lines: m.texto ? say(m.texto).split('\n') : [] }));
	const labelWidth = (/** @type {string[]} */ lines) => Math.max(0, ...lines.map((l) => textWidth(l, { size: 13 })));

	// La cuadrícula: tan junta como dejen las piezas y los textos de las llamadas de una misma fila.
	let col = d.columna ?? 128;
	let row = d.fila ?? 84;
	for (const a of pieces) for (const b of pieces) {
		if (b.col - a.col >= 0.5 && Math.abs(a.row - b.row) < 0.6) col = Math.max(col, ((a.w + b.w) / 2 + 26) / (b.col - a.col));
		if (b.row - a.row >= 0.5 && Math.abs(a.col - b.col) < 0.6) row = Math.max(row, ((a.h + b.h) / 2 + 34) / (b.row - a.row));
	}
	for (const m of calls) if (m.from.row === m.to.row && !m.por && m.lines.length) col = Math.max(col, ((m.from.w + m.to.w) / 2 + labelWidth(m.lines) + 18) / Math.abs(m.from.col - m.to.col));
	const areas = d.areas ?? [];
	const minCol = Math.min(...pieces.map((p) => p.col));
	const minRow = Math.min(...pieces.map((p) => p.row));
	// Sitio a la izquierda y arriba para la pieza más ancha, para las áreas que la rodean y para las líneas que pasan por fuera.
	const inside = (/** @type {any} */ p) => areas.filter((/** @type {any} */ a) => a.piezas.includes(p.id)).length;
	const passing = calls.flatMap((/** @type {any} */ m) => m.por ?? []);
	const left = MARGIN + Math.max(...passing.map((/** @type {number[]} */ q) => (minCol - q[0]) * col), ...pieces.map((p) => p.w / 2 + PAD * inside(p) - (p.col - minCol) * col));
	const top = MARGIN + Math.max(...passing.map((/** @type {number[]} */ q) => (minRow - q[1]) * row), ...pieces.map((p) => p.h / 2 + (PAD + 20) * inside(p) - (p.row - minRow) * row));
	const at = (/** @type {number[]} */ [x, y]) => [left + (x - minCol) * col, top + (y - minRow) * row];
	for (const p of pieces) [p.x, p.y] = at([p.col, p.row]);
	for (const a of pieces) for (const b of pieces) if (a.id < b.id && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 4) fail(`se pisan "${a.id}" y "${b.id}"`);

	// Áreas: de fuera adentro, para que la de dentro quede encima.
	const boxes = areas.map((/** @type {any} */ a) => {
		const members = a.piezas.map(piece);
		const depth = Math.max(0, ...areas.filter((/** @type {any} */ o) => o !== a && o.piezas.length < a.piezas.length && o.piezas.every((/** @type {string} */ id) => a.piezas.includes(id))).map(() => 1));
		const name = say(a.nombre);
		const [x0, y0] = [Math.min(...members.map((/** @type {any} */ p) => p.x - p.w / 2)) - PAD * (1 + depth), Math.min(...members.map((/** @type {any} */ p) => p.y - p.h / 2)) - (PAD + 14) * (1 + depth)];
		const x1 = Math.max(x0 + textWidth(name, { size: 13 }) + 20, Math.max(...members.map((/** @type {any} */ p) => p.x + p.w / 2)) + PAD * (1 + depth));
		const y1 = Math.max(...members.map((/** @type {any} */ p) => p.y + p.h / 2)) + PAD * (1 + depth);
		for (const p of pieces) if (!a.piezas.includes(p.id) && p.x + p.w / 2 > x0 && p.x - p.w / 2 < x1 && p.y + p.h / 2 > y0 && p.y - p.h / 2 < y1) fail(`el área "${name}" pisa la pieza "${p.id}"`);
		return { x0, y0, x1, y1, name, process: a.tipo === 'proceso', size: members.length };
	});
	for (const b of [...boxes].sort((p, q) => p.size - q.size)) {
		c.back(`<rect class="${b.process ? 'arq-proceso' : 'arq-area'}" x="${r(b.x0)}" y="${r(b.y0)}" width="${r(b.x1 - b.x0)}" height="${r(b.y1 - b.y0)}" rx="10"/>`);
		c.label(b.name, b.x0 + 10, b.y0 + 17, 'start', 'arq-area-nombre');
		c.grow(b.x1, b.y1);
	}

	// Lo que se sale por la izquierda: el texto de una llamada junto a la primera columna.
	let minX = 0;
	// Llamadas, de borde a borde. Dos entre las mismas piezas van separadas.
	for (const m of calls) {
		if (m.from === m.to) fail(`la llamada de "${m.de}" a sí misma no se dibuja`);
		const twins = calls.filter((/** @type {any} */ o) => !o.por && !m.por && ((o.from === m.from && o.to === m.to) || (o.from === m.to && o.to === m.from)));
		const middle = (m.por ?? []).map(at);
		const [a, b] = [[m.from.x, m.from.y], [m.to.x, m.to.y]];
		if (twins.length > 1) {
			const [p, q] = m.from.id < m.to.id ? [a, b] : [b, a];
			const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
			const shift = (twins.indexOf(m) - (twins.length - 1) / 2) * 22;
			const move = [(-(q[1] - p[1]) / len) * shift, ((q[0] - p[0]) / len) * shift];
			for (const v of [a, b]) for (const i of [0, 1]) v[i] += move[i];
		}
		const start = leave(m.from, a, middle[0] ?? b);
		const last = middle.at(-1) ?? a;
		const end = leave(m.to, b, last);
		const points = [start, ...middle, end];
		for (const p of pieces) {
			if (p === m.from || p === m.to) continue;
			if (points.slice(1).some((/** @type {number[]} */ q, /** @type {number} */ i) => crosses(points[i], q, p))) fail(`la llamada de "${m.de}" a "${m.a}" atraviesa "${p.id}"`);
		}
		const cls = `arq-llamada${m.tipo === 'mensaje' ? ' arq-mensaje' : ''}`;
		c.over.push(`<polyline class="${cls}" points="${points.map((/** @type {number[]} */ p) => `${r(p[0])},${r(p[1])}`).join(' ')}"/>`);
		for (const p of points) c.grow(p[0], p[1]);
		const head = (/** @type {number[]} */ to, /** @type {number[]} */ from) => {
			const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
			const [ux, uy] = [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
			const [bx, by] = [to[0] - ux * 10, to[1] - uy * 10];
			c.over.push(`<path class="arq-punta" d="M${r(to[0])} ${r(to[1])}L${r(bx - uy * 5)} ${r(by + ux * 5)}L${r(bx + uy * 5)} ${r(by - ux * 5)}z"/>`);
		};
		head(end, points.at(-2));
		if (m.ambas) head(start, points[1]);
		// El texto, en el tramo más largo: encima si es horizontal, al lado si no.
		const longest = points.slice(1).map((/** @type {number[]} */ q, /** @type {number} */ i) => ({ p: points[i], q, len: Math.hypot(q[0] - points[i][0], q[1] - points[i][1]) })).sort((/** @type {any} */ x, /** @type {any} */ y) => y.len - x.len)[0];
		const mid = [(longest.p[0] + longest.q[0]) / 2, (longest.p[1] + longest.q[1]) / 2];
		const flat = Math.abs(longest.q[1] - longest.p[1]) < 4;
		const below = flat && twins.length > 1 && twins.indexOf(m) > 0;
		m.lines.forEach((/** @type {string} */ line, /** @type {number} */ i) => {
			if (flat) c.label(line, mid[0], below ? mid[1] + 17 + i * 15 : mid[1] - 7 - (m.lines.length - 1 - i) * 15, 'middle', 'arq-texto uml-halo');
			else {
				const vertical = Math.abs(longest.q[0] - longest.p[0]) < 4;
				const side = vertical && twins.length > 1 && twins.some((/** @type {any} */ o) => o !== m) && mid[0] < (m.from.x + m.to.x) / 2 ? -1 : 1;
				if (vertical && side < 0) minX = Math.min(minX, mid[0] - 8 - textWidth(line, { size: 13 }) - MARGIN);
				else if (!vertical) minX = Math.min(minX, mid[0] - textWidth(line, { size: 13 }) / 2 - MARGIN);
				if (vertical) c.label(line, mid[0] + 8 * side, mid[1] + 4 + (i - (m.lines.length - 1) / 2) * 15, side > 0 ? 'start' : 'end', 'arq-texto uml-halo');
				else c.label(line, mid[0], mid[1] + 4 + (i - (m.lines.length - 1) / 2) * 15, 'middle', 'arq-texto uml-halo');
			}
		});
		if (m.falla) c.over.push(`<path class="arq-fallo" d="M${r(mid[0] - 7)} ${r(mid[1] - 7)}l14 14m0 -14l-14 14"/>`);
	}

	for (const p of pieces) {
		c.over.push(shape({ ...p, cls: `arq-pieza arq-${p.kind}${p.strong ? ' arq-fuerte' : ''}${p.broken ? ' arq-rota' : ''}` }));
		c.grow(p.x + p.w / 2, p.y + p.h / 2);
		const height = p.lines.length * 17 + p.note.length * 15;
		let y = p.kind === 'usuario' ? p.y - p.h / 2 + 52 : p.y - height / 2 + 13 + (p.kind === 'base' ? 5 : p.kind === 'pantalla' ? 4 : 0);
		const x = p.kind === 'cola' ? p.x - 4 : p.x;
		for (const line of p.lines) {
			c.label(line, x, y, 'middle', 'arq-nombre', 14);
			y += 17;
		}
		for (const line of p.note) {
			c.label(line, x, y - 1, 'middle', 'arq-nota', 12);
			y += 15;
		}
		if (p.broken) c.over.push(`<path class="arq-fallo" d="M${r(p.x + p.w / 2 - 7)} ${r(p.y - p.h / 2 - 7)}l14 14m0 -14l-14 14"/>`), c.grow(p.x + p.w / 2 + 9, p.y);
	}

	// La leyenda, solo si hay de los dos tipos de línea que distinguir.
	if (d.leyenda !== false && calls.some((/** @type {any} */ m) => m.tipo === 'mensaje')) {
		const y = c.size().maxY + 24;
		let x = MARGIN;
		for (const [kind, name] of [...(calls.some((/** @type {any} */ m) => m.tipo !== 'mensaje') ? [['', t.call]] : []), [' arq-mensaje', t.message]]) {
			c.over.push(`<path class="arq-llamada${kind}" d="M${x} ${y - 4}h26"/><path class="arq-punta" d="M${x + 34} ${y - 4}l-10 -5v10z"/>`);
			c.label(name, x + 42, y, 'start', 'arq-nota', 12);
			x += 42 + textWidth(name, { size: 12 }) + 24;
		}
	}

	const list = (/** @type {string} */ title, /** @type {string[]} */ items) => (items.length ? `${title}: ${items.join('; ')}.` : '');
	const arrow = (/** @type {any} */ m) => `${m.from.name} ${m.ambas ? '↔' : '→'} ${m.to.name}${m.lines.length ? ` (${m.lines.join(' ')})` : ''}${m.falla ? ` [${t.lost}]` : ''}`;
	const text = [
		d.descripcion ? say(d.descripcion) : t.map,
		list(t.pieces, pieces.map((p) => `${p.name} (${/** @type {any} */ (t.types)[p.kind]}${p.said ? `, ${p.said.replace(/\n/g, ' ')}` : ''}${p.broken ? `, ${t.fails}` : ''})`)),
		...['area', 'proceso'].map((kind) => list(kind === 'area' ? t.areas : t.processes, areas.filter((/** @type {any} */ a) => (a.tipo ?? 'area') === kind).map((/** @type {any} */ a) => `${say(a.nombre)} [${a.piezas.map((/** @type {string} */ id) => piece(id).name).join(', ')}]`))),
		list(t.calls, calls.filter((/** @type {any} */ m) => m.tipo !== 'mensaje').map(arrow)),
		list(t.messages, calls.filter((/** @type {any} */ m) => m.tipo === 'mensaje').map(arrow)),
	].filter(Boolean).join(' ');
	const drawing = c.svg(text);
	const width = Math.ceil(drawing.width - minX);
	const size = (/** @type {number} */ x, /** @type {number} */ w) => `width="${w}" height="${drawing.height}" viewBox="${x} 0 ${w} ${drawing.height}"`;
	return { ...drawing, svg: drawing.svg.replace(size(0, drawing.width), size(Math.floor(minX), width)), width };
}
