// Dibuja un diagrama de clases de UML a partir de su descripción (ver `schema.js`) y
// cuenta con palabras lo mismo que enseña. Las cajas van en una cuadrícula: `en: [columna, fila]`.
// Sirve para los diagramas de bases de datos (entidades con atributos) y para los de clases y de
// objetos de la orientación a objetos (operaciones, estereotipos, miembros de clase, navegabilidad…).
import { escape, pick, textWidth } from './text.js';

const PAD = 12;
const HEADER = 30;
const LINE = 21;
const GAP_X = 64;
const GAP_Y = 76;
const DIAMOND = 20;
const MARGIN = 10;
const STEREOTYPE = 16;

const WORDS = {
	es: { attributes: 'atributos', noAttributes: 'sin atributos', operations: 'operaciones', noOperations: 'sin operaciones', parameters: 'con parámetro', member: { static: 'de clase', abstract: 'abstracta' }, depends: 'depende de', realized: 'la implementan', towards: 'navegable hacia', abstract: 'abstracta', relates: 'se relaciona con', whole: 'es el todo (composición) de', aggregate: 'agrupa (agregación) a', self: 'se relaciona consigo misma', nary: 'Relación entre', children: 'se divide en', linked: 'guarda los datos de la relación entre', constraint: 'Restricción', between: 'entre', note: 'Nota', and: 'y' },
	en: { attributes: 'attributes', noAttributes: 'no attributes', operations: 'operations', noOperations: 'no operations', parameters: 'with parameter', member: { static: 'static', abstract: 'abstract' }, depends: 'depends on', realized: 'is implemented by', towards: 'navigable towards', abstract: 'abstract', relates: 'is related to', whole: 'is the whole (composition) of', aggregate: 'groups (aggregation)', self: 'is related to itself', nary: 'Relationship between', children: 'is divided into', linked: 'holds the data of the relationship between', constraint: 'Constraint', between: 'between', note: 'Note', and: 'and' },
};

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 * @returns {{ svg: string; text: string; width: number; height: number }}
 */
export function drawDiagram(diagram, lang) {
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	/** @type {Map<string, any>} */
	const nodes = new Map();

	// Un atributo o una operación: un texto, o `{ texto, estatico, abstracto }`.
	const member = (/** @type {any} */ m) => (typeof m === 'string' ? { text: say(m) } : { text: say(m.texto), static: m.estatico, abstract: m.abstracto });
	const block = (/** @type {any[]} */ list) => (list.length ? list.length * LINE + 10 : 14);
	for (const [id, entity] of Object.entries(diagram.entidades)) {
		const name = say(entity.nombre);
		const attributes = (entity.atributos ?? []).map(member);
		const operations = entity.operaciones?.map(member);
		const stereotype = entity.estereotipo ? `<<${say(entity.estereotipo)}>>` : '';
		const head = HEADER + (stereotype ? STEREOTYPE : 0);
		const texts = [...attributes, ...(operations ?? [])].map((m) => textWidth(m.text) + 2 * PAD);
		const w = Math.max(80, textWidth(name, { bold: true }) + 2 * PAD, textWidth(stereotype, { size: 13 }) + 2 * PAD, ...texts);
		const h = head + block(attributes) + (operations ? block(operations) : 0);
		nodes.set(id, { id, kind: 'entity', name, stereotype, head, attributes, operations, abstract: entity.abstracta, object: entity.objeto, parameters: entity.parametros ? say(entity.parametros) : '', at: entity.en, w, h });
	}
	const relations = (diagram.relaciones ?? []).map((/** @type {any} */ r, /** @type {number} */ i) => ({ ...r, i, name: say(r.nombre) }));
	for (const r of relations) {
		if (r.entre) nodes.set(`#${r.i}`, { id: `#${r.i}`, kind: 'diamond', name: r.name, at: r.en, w: DIAMOND * 2, h: DIAMOND * 2 });
	}
	(diagram.notas ?? []).forEach((/** @type {any} */ note, /** @type {number} */ i) => {
		const lines = say(note.texto).split('\n');
		nodes.set(`@${i}`, { id: `@${i}`, kind: 'note', lines, to: note.a, at: note.en, w: Math.max(...lines.map((l) => textWidth(l, { size: 13 }))) + 2 * PAD + 8, h: lines.length * 19 + 16 });
	});
	const node = (/** @type {string} */ id) => {
		const found = nodes.get(id);
		if (!found) throw new Error(`Diagrama: no existe la entidad "${id}".`);
		return found;
	};

	// Líneas de dos extremos: las binarias y cada brazo de una relación de tres o más.
	/** @type {any[]} */
	const edges = [];
	for (const r of relations) {
		if (r.entre) {
			r.entre.forEach((/** @type {any} */ end) => edges.push({ r, a: node(`#${r.i}`), b: node(end.entidad), mb: end.m, rb: say(end.rol), name: '', elbow: end.codo }));
		} else {
			const diamond = r.tipo === 'composicion' || r.tipo === 'agregacion' ? r.tipo : undefined;
			const dependency = r.tipo === 'dependencia';
			// Puntas de flecha: la navegabilidad (`flecha`) y, en una dependencia, la de `a`.
			const arrows = { a: dependency || r.flecha === 'a' || r.flecha === 'ambas', de: r.flecha === 'de' || r.flecha === 'ambas' };
			edges.push({ r, a: node(r.de), b: node(r.a), ma: r.m?.[0], mb: r.m?.[1], ra: say(r.roles?.[0]), rb: say(r.roles?.[1]), name: r.name, type: diamond, dashed: dependency, arrows, elbow: r.codo });
		}
	}
	// Una restricción entre dos relaciones paralelas necesita sitio entre ellas.
	const links = diagram.vinculos ?? [];
	const linkText = (/** @type {any} */ e) => Math.max(0, ...links.filter((/** @type {any} */ v) => v.entre.includes(e.r.i)).map((/** @type {any} */ v) => textWidth(say(v.texto), { size: 13 })));
	// Dos relaciones entre las mismas entidades van en paralelo.
	const pairs = new Map();
	for (const edge of edges) {
		if (edge.a === edge.b) continue;
		const key = [edge.a.id, edge.b.id].sort().join('|');
		pairs.set(key, [...(pairs.get(key) ?? []), edge]);
	}
	for (const list of pairs.values()) {
		list.forEach((/** @type {any} */ edge, /** @type {number} */ i) => {
			edge.offset = i - (list.length - 1) / 2;
			edge.spread = linkText(edge) && list.length > 1 ? 72 : 46;
		});
		if (list.length > 1) {
			for (const side of [list[0].a, list[0].b]) {
				if (list[0].a.at[1] === list[0].b.at[1]) side.h = Math.max(side.h, list.length * (list[0].spread + 6));
				else side.w = Math.max(side.w, list.length * 100);
			}
		}
	}

	// Cuadrícula: cada columna, tan ancha como su caja más ancha, y huecos donde quepan los textos.
	const all = [...nodes.values()];
	const columns = [...new Set(all.map((n) => n.at[0]))].sort((a, b) => a - b);
	const rows = [...new Set(all.map((n) => n.at[1]))].sort((a, b) => a - b);
	const colW = columns.map((c) => Math.max(...all.filter((n) => n.at[0] === c).map((n) => n.w)));
	const rowH = rows.map((r) => Math.max(...all.filter((n) => n.at[1] === r).map((n) => n.h)));
	const gapX = columns.map(() => GAP_X);
	const gapY = rows.map(() => GAP_Y);
	const hasLoop = (/** @type {any} */ n) => edges.find((e) => e.a === n && e.b === n);
	for (const n of all) {
		const loop = hasLoop(n);
		if (!loop) continue;
		const c = columns.indexOf(n.at[0]);
		gapX[c] = Math.max(gapX[c], 60 + textWidth(loop.name, { size: 13 }) + 16);
	}
	for (const e of edges) {
		if (e.a === e.b || e.a.at[1] !== e.b.at[1]) continue;
		const [left, right] = e.a.at[0] < e.b.at[0] ? [e.a, e.b] : [e.b, e.a];
		const i = columns.indexOf(left.at[0]);
		const j = columns.indexOf(right.at[0]);
		const ends = Math.max(textWidth(e.ma ?? '', { size: 13 }) + textWidth(e.mb ?? '', { size: 13 }) + textWidth(e.name, { size: 13 }), textWidth(e.ra ?? '', { size: 13 }) + textWidth(e.rb ?? '', { size: 13 }));
		const need = ends + 44 + (e.type ? 20 : 0) + (e.arrows?.a ? 12 : 0) + (e.arrows?.de ? 12 : 0) + (e.spread === 72 ? linkText(e) * 2 : 0);
		let room = (colW[i] - left.w) / 2 + (colW[j] - right.w) / 2;
		for (let k = i; k < j; k++) room += gapX[k] + (k > i ? colW[k] : 0);
		if (need > room) gapX[i] += need - room;
	}
	const x0 = columns.map((_, i) => MARGIN + colW.slice(0, i).reduce((s, w) => s + w, 0) + gapX.slice(0, i).reduce((s, g) => s + g, 0));
	const first = all.filter((n) => n.at[1] === rows[0]);
	const top = first.some(hasLoop) ? 34 : first.some((n) => n.parameters) ? 12 : 0;
	const y0 = rows.map((_, i) => MARGIN + top + rowH.slice(0, i).reduce((s, h) => s + h, 0) + gapY.slice(0, i).reduce((s, g) => s + g, 0));
	for (const n of all) {
		const c = columns.indexOf(n.at[0]);
		const r = rows.indexOf(n.at[1]);
		n.cx = Math.round(x0[c] + colW[c] / 2);
		n.cy = Math.round(y0[r] + rowH[r] / 2);
		n.x = n.cx - n.w / 2;
		n.y = n.cy - n.h / 2;
	}

	/** @type {string[]} */
	const under = [];
	/** @type {string[]} */
	const over = [];
	let maxX = Math.max(...all.map((n) => n.x + n.w));
	let maxY = Math.max(...all.map((n) => n.y + n.h));
	const label = (/** @type {string | undefined} */ text, /** @type {number} */ x, /** @type {number} */ y, anchor = 'start') => {
		if (!text) return;
		over.push(`<text class="uml-label" x="${x}" y="${y}" text-anchor="${anchor}">${escape(text)}</text>`);
		maxX = Math.max(maxX, x + textWidth(text, { size: 13 }) * { start: 1, middle: 0.5, end: 0 }[/** @type {'start'} */ (anchor)]);
	};
	const line = (/** @type {number[][]} */ points, extra = '') => under.push(`<polyline class="uml-line" points="${points.map((p) => p.join(',')).join(' ')}" ${extra}/>`);

	/** Textos de un extremo: la multiplicidad a un lado de la línea y el papel al otro. */
	const end = (/** @type {number[]} */ [x, y], /** @type {number[]} */ [dx, dy], /** @type {string} */ m, /** @type {string} */ role, skip = 0) => {
		if (dx) {
			const anchor = dx > 0 ? 'start' : 'end';
			label(m, x + dx * (7 + skip), y - 7, anchor);
			label(role, x + dx * (7 + skip), y + 17, anchor);
		} else {
			const at = dy > 0 ? y + 16 + skip : y - 8 - skip;
			label(m, x + 7, at);
			label(role, x - 7, at, 'end');
		}
	};
	const rhombus = (/** @type {number[]} */ [x, y], /** @type {number[]} */ [dx, dy], /** @type {string} */ kind) => {
		const [l, w] = [18, 6];
		const p = [[x, y], [x + (dx * l) / 2 + dy * w, y + (dy * l) / 2 + dx * w], [x + dx * l, y + dy * l], [x + (dx * l) / 2 - dy * w, y + (dy * l) / 2 - dx * w]];
		over.push(`<polygon class="uml-${kind}" points="${p.map((q) => q.join(',')).join(' ')}"/>`);
	};

	/** Punta de flecha abierta en `[x, y]`, el extremo de una línea que sale de la caja hacia `[dx, dy]`. */
	const arrow = (/** @type {number[]} */ [x, y], /** @type {number[]} */ [dx, dy]) => {
		const [l, w] = [12, 6];
		over.push(`<polyline class="uml-line" points="${x + dx * l + dy * w},${y + dy * l + dx * w} ${x},${y} ${x + dx * l - dy * w},${y + dy * l - dx * w}"/>`);
	};
	const dash = (/** @type {any} */ e) => (e.dashed ? 'stroke-dasharray="6 5"' : '');

	for (const e of edges) {
		const { a, b } = e;
		const skip = e.type ? 18 : e.arrows?.de ? 12 : 0;
		const skipB = e.arrows?.a ? 12 : 0;
		if (a === b) {
			// Relación de una entidad consigo misma: un lazo en la esquina de arriba a la derecha.
			const right = a.x + a.w;
			const out = right + 46;
			const up = a.y - 26;
			const side = a.y + Math.min(40, a.h - 12);
			line([[right - 34, a.y], [right - 34, up], [out, up], [out, side], [right, side]]);
			maxX = Math.max(maxX, out);
			label(e.ma, right - 40, a.y - 8, 'end');
			label(e.mb, right + 7, side + 17);
			label(e.ra, right - 26, up + 16);
			label(e.rb, right + 7, side - 6);
			label(e.name, out + 8, (up + side) / 2 + 4);
			e.mid = [out, (up + side) / 2];
			e.segment = [[right - 34, up], [out, up]];
			continue;
		}
		if (e.elbow === 'derecha') {
			// Rodea por la derecha las cajas que haya entre las dos (el todo de un objeto compuesto con su clase general).
			const [lo, hi] = [Math.min(a.at[1], b.at[1]), Math.max(a.at[1], b.at[1])];
			const near = Math.max(...all.filter((n) => n.at[1] >= lo && n.at[1] <= hi).map((n) => n.x + n.w));
			const out = near + 24 + skip + textWidth(e.ma ?? '', { size: 13 });
			const p = [a.x + a.w, a.cy];
			const q = [b.x + b.w, b.cy];
			line([p, [out, p[1]], [out, q[1]], q], dash(e));
			end(p, [1, 0], e.ma, e.ra, skip);
			end(q, [1, 0], e.mb, e.rb, skipB);
			if (e.type) rhombus(p, [1, 0], e.type);
			if (e.arrows?.de) arrow(p, [1, 0]);
			if (e.arrows?.a) arrow(q, [1, 0]);
			label(e.name, out + 8, (p[1] + q[1]) / 2 + 4);
			maxX = Math.max(maxX, out);
			e.mid = [out, (p[1] + q[1]) / 2];
			e.segment = [[out, p[1]], [out, q[1]]];
			continue;
		}
		const shift = (e.offset ?? 0) * (e.spread ?? 46);
		if (a.at[1] === b.at[1]) {
			const d = a.cx < b.cx ? 1 : -1;
			const y = a.cy + shift;
			const p = [a.cx + (d * a.w) / 2, y];
			const q = [b.cx - (d * b.w) / 2, y];
			line([p, q], dash(e));
			end(p, [d, 0], e.ma, e.ra, skip);
			end(q, [-d, 0], e.mb, e.rb, skipB);
			if (e.type) rhombus(p, [d, 0], e.type);
			if (e.arrows?.de) arrow(p, [d, 0]);
			if (e.arrows?.a) arrow(q, [-d, 0]);
			const lo = textWidth(e.ma ?? '', { size: 13 }) + skip;
			const hi = textWidth(e.mb ?? '', { size: 13 }) + skipB;
			label(e.name, (p[0] + q[0]) / 2 + (d * (lo - hi)) / 2, y - 7, 'middle');
			e.mid = [(p[0] + q[0]) / 2, y];
			e.segment = [p, q];
		} else if (a.at[0] === b.at[0]) {
			const d = a.cy < b.cy ? 1 : -1;
			const x = a.cx + shift * 2;
			const p = [x, a.cy + (d * a.h) / 2];
			const q = [x, b.cy - (d * b.h) / 2];
			line([p, q], dash(e));
			end(p, [0, d], e.ma, e.ra, skip);
			end(q, [0, -d], e.mb, e.rb, skipB);
			if (e.type) rhombus(p, [0, d], e.type);
			if (e.arrows?.de) arrow(p, [0, d]);
			if (e.arrows?.a) arrow(q, [0, -d]);
			label(e.name, x + 8, (p[1] + q[1]) / 2 + 4);
			e.mid = [x, (p[1] + q[1]) / 2];
			e.segment = [p, q];
		} else {
			const dx = a.cx < b.cx ? 1 : -1;
			const dy = a.cy < b.cy ? 1 : -1;
			const vertical = e.elbow === 'v';
			const p = vertical ? [a.cx, a.cy + (dy * a.h) / 2] : [a.cx + (dx * a.w) / 2, a.cy];
			const q = vertical ? [b.cx - (dx * b.w) / 2, b.cy] : [b.cx, b.cy - (dy * b.h) / 2];
			const corner = vertical ? [a.cx, b.cy] : [b.cx, a.cy];
			line([p, corner, q], dash(e));
			const da = vertical ? [0, dy] : [dx, 0];
			const db = vertical ? [-dx, 0] : [0, -dy];
			end(p, da, e.ma, e.ra, skip);
			end(q, db, e.mb, e.rb, skipB);
			if (e.type) rhombus(p, da, e.type);
			if (e.arrows?.de) arrow(p, da);
			if (e.arrows?.a) arrow(q, db);
			const flat = vertical ? [corner, q] : [p, corner];
			label(e.name, (flat[0][0] + flat[1][0]) / 2 + (dx * textWidth((vertical ? e.mb : e.ma) ?? '', { size: 13 }) * (vertical ? -1 : 1)) / 2, flat[0][1] - 7, 'middle');
			e.mid = [(flat[0][0] + flat[1][0]) / 2, flat[0][1]];
			e.segment = flat;
		}
	}

	// Entidad asociativa o clase asociativa: línea discontinua hasta su relación.
	for (const r of relations) {
		if (!r.asociativa) continue;
		const box = node(r.asociativa);
		const target = r.entre ? null : edges.find((e) => e.r === r);
		let from;
		let to;
		if (target) {
			const [p, q] = target.segment;
			if (p[1] === q[1]) {
				const x = Math.min(Math.max(box.cx, Math.min(p[0], q[0]) + 12), Math.max(p[0], q[0]) - 12);
				to = [x, p[1]];
				from = [x, box.cy > p[1] ? box.y : box.y + box.h];
			} else {
				const y = Math.min(Math.max(box.cy, Math.min(p[1], q[1]) + 12), Math.max(p[1], q[1]) - 12);
				to = [p[0], y];
				from = [box.cx > p[0] ? box.x : box.x + box.w, y];
			}
		} else {
			const d = node(`#${r.i}`);
			to = box.cx === d.cx ? [d.cx, d.cy + (box.cy > d.cy ? DIAMOND : -DIAMOND)] : [d.cx + (box.cx > d.cx ? DIAMOND : -DIAMOND), d.cy];
			from = box.cx === d.cx ? [d.cx, box.cy > d.cy ? box.y : box.y + box.h] : [box.cx > d.cx ? box.x : box.x + box.w, d.cy];
		}
		line([from, to], 'stroke-dasharray="6 5"');
	}

	// Jerarquías: un triángulo hueco en la general y un peine hasta las específicas.
	for (const h of diagram.jerarquias ?? []) {
		const parent = node(h.general);
		const children = h.especificas.map(node);
		const px = parent.cx + (h.desvio ?? 0);
		const y = parent.y + parent.h;
		const bus = Math.round(y + (Math.min(...children.map((/** @type {any} */ c) => c.y)) - y) * 0.62);
		// Una realización (una interfaz y las clases que la implementan), con líneas discontinuas.
		const kind = h.realizacion ? 'stroke-dasharray="6 5"' : '';
		line([[px, y + 14], [px, bus]], kind);
		const xs = [px, ...children.map((/** @type {any} */ c) => c.cx)];
		line([[Math.min(...xs), bus], [Math.max(...xs), bus]], kind);
		for (const c of children) line([[c.cx, bus], [c.cx, c.y]], kind);
		over.push(`<polygon class="uml-agregacion" points="${px},${y} ${px - 9},${y + 15} ${px + 9},${y + 15}"/>`);
		label(say(h.restriccion), px + 15, y + 18);
	}

	// Restricciones entre dos relaciones.
	for (const v of diagram.vinculos ?? []) {
		const [p, q] = v.entre.map((/** @type {number} */ i) => {
			const found = edges.find((e) => e.r.i === i);
			if (!found) throw new Error(`Diagrama: no existe la relación ${i}.`);
			return found;
		}).map((/** @type {any} */ e, /** @type {number} */ i, /** @type {any[]} */ both) => {
			// Entre dos líneas horizontales, a la derecha de los nombres.
			const flat = (/** @type {any} */ o) => o.segment[0][1] === o.segment[1][1];
			const beside = flat(e) && flat(both[1 - i]) && e.mid[1] !== both[1 - i].mid[1];
			return beside ? [e.mid[0] + Math.max(...both.map((o) => textWidth(o.name, { size: 13 }))) / 2 + 12, e.mid[1]] : e.mid;
		});
		line([p, q], `stroke-dasharray="6 5"${v.flecha ? ' marker-end="url(#uml-flecha)"' : ''}`);
		const flat = Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]);
		label(say(v.texto), (p[0] + q[0]) / 2 + (flat ? 0 : 8), (p[1] + q[1]) / 2 + (flat ? 18 : 4), flat ? 'middle' : 'start');
	}

	for (const n of all) {
		if (n.kind === 'entity') {
			const head = n.head;
			over.push(`<rect class="uml-box" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="4"/>`);
			over.push(`<path class="uml-head" d="M${n.x} ${n.y + head}V${n.y + 4}a4 4 0 0 1 4 -4H${n.x + n.w - 4}a4 4 0 0 1 4 4V${n.y + head}Z"/>`);
			if (n.stereotype) over.push(`<text class="uml-label" x="${n.cx}" y="${n.y + 18}" text-anchor="middle">${escape(n.stereotype)}</text>`);
			over.push(`<text class="uml-name${n.abstract ? ' uml-abstract' : ''}${n.object ? ' uml-static' : ''}" x="${n.cx}" y="${n.y + head - 10}" text-anchor="middle">${escape(n.name)}</text>`);
			const members = (/** @type {any[]} */ list, /** @type {number} */ y) =>
				list.forEach((m, i) => over.push(`<text class="uml-attribute${m.static ? ' uml-static' : ''}${m.abstract ? ' uml-abstract' : ''}" x="${n.x + PAD}" y="${y + 20 + i * LINE}">${escape(m.text)}</text>`));
			members(n.attributes, n.y + head);
			if (n.operations) {
				const y = n.y + head + block(n.attributes);
				over.push(`<path class="uml-line" d="M${n.x} ${y}H${n.x + n.w}"/>`);
				members(n.operations, y);
			}
			if (n.parameters) {
				// Clase parametrizada: el parámetro, en un recuadro discontinuo sobre la esquina.
				const pw = textWidth(n.parameters, { size: 13 }) + 14;
				const px = n.x + n.w - pw + 10;
				over.push(`<rect class="uml-box" x="${px}" y="${n.y - 12}" width="${pw}" height="22" stroke-dasharray="4 3"/>`);
				over.push(`<text class="uml-label" x="${px + 7}" y="${n.y + 4}">${escape(n.parameters)}</text>`);
				maxX = Math.max(maxX, px + pw);
			}
		} else if (n.kind === 'diamond') {
			over.push(`<polygon class="uml-box" points="${n.cx - DIAMOND},${n.cy} ${n.cx},${n.cy - DIAMOND} ${n.cx + DIAMOND},${n.cy} ${n.cx},${n.cy + DIAMOND}"/>`);
			label(n.name, n.cx + 14, n.cy - 16);
		} else {
			const f = 10;
			over.push(`<path class="uml-note" d="M${n.x} ${n.y}H${n.x + n.w - f}l${f} ${f}V${n.y + n.h}H${n.x}ZM${n.x + n.w - f} ${n.y}v${f}h${f}"/>`);
			n.lines.forEach((/** @type {string} */ l, /** @type {number} */ i) => over.push(`<text class="uml-label" x="${n.x + PAD}" y="${n.y + 21 + i * 19}">${escape(l)}</text>`));
			if (n.to) {
				const t = node(n.to);
				const flat = n.at[1] === t.at[1];
				line(flat ? [[n.cx + (t.cx > n.cx ? n.w : -n.w) / 2, n.cy], [t.cx + (t.cx > n.cx ? -t.w : t.w) / 2, n.cy]] : [[t.cx, n.cy + (t.cy > n.cy ? n.h : -n.h) / 2], [t.cx, t.cy + (t.cy > n.cy ? -t.h : t.h) / 2]], 'stroke-dasharray="3 4"');
			}
		}
	}

	const width = Math.ceil(maxX + MARGIN);
	const height = Math.ceil(maxY + MARGIN);
	const text = describe(diagram, lang, nodes, relations);
	const svg = `<svg class="uml" role="img" aria-label="${escape(text)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"><defs><marker id="uml-flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path class="uml-line" d="M1 1L9 5L1 9"/></marker></defs>${under.join('')}${over.join('')}</svg>`;
	return { svg, text, width, height };
}

/** El diagrama contado con palabras. @param {any} diagram @param {'es' | 'en'} lang @param {Map<string, any>} nodes @param {any[]} relations */
function describe(diagram, lang, nodes, relations) {
	const t = WORDS[lang];
	const say = (/** @type {string | undefined} */ text) => (text ? pick(text, lang) : '');
	const name = (/** @type {string} */ id) => nodes.get(id)?.name ?? id;
	const m = (/** @type {string | undefined} */ value) => (value ? ` (${value})` : '');
	const clean = (/** @type {string} */ text) => text.replace(/\s*[▸◂▴▾]\s*/g, ' ').trim();
	const members = (/** @type {any[]} */ list) => list.map((m) => `${m.text}${m.static ? ` (${t.member.static})` : ''}${m.abstract ? ` (${t.member.abstract})` : ''}`).join(', ');
	const parts = Object.keys(diagram.entidades).map((id) => {
		const n = nodes.get(id);
		const kind = [n.stereotype ? say(diagram.entidades[id].estereotipo) : '', n.abstract ? t.abstract : '', n.parameters ? `${t.parameters} ${n.parameters}` : ''].filter(Boolean).join(', ');
		const attributes = n.attributes.length ? `${t.attributes} ${members(n.attributes)}` : t.noAttributes;
		const operations = n.operations ? `; ${n.operations.length ? `${t.operations} ${members(n.operations)}` : t.noOperations}` : '';
		return `${n.name}${kind ? ` (${kind})` : ''}: ${attributes}${operations}`;
	});
	for (const r of relations) {
		const label = r.name ? `, ${clean(r.name)}` : '';
		if (r.entre) parts.push(`${t.nary} ${r.entre.map((/** @type {any} */ e) => `${name(e.entidad)}${m(e.m)}${e.rol ? ` ${say(e.rol)}` : ''}`).join(', ')}${label}`);
		else if (r.de === r.a) parts.push(`${name(r.de)} ${t.self}${label}: ${[0, 1].map((i) => `${say(r.roles?.[i])}${m(r.m?.[i])}`.trim()).join(` ${t.and} `)}`);
		else {
			const verb = r.tipo === 'composicion' ? t.whole : r.tipo === 'agregacion' ? t.aggregate : r.tipo === 'dependencia' ? t.depends : t.relates;
			const role = (/** @type {number} */ i) => (r.roles?.[i] ? ` ${say(r.roles[i])}` : '');
			const towards = r.flecha ? `, ${t.towards} ${(r.flecha === 'ambas' ? [r.de, r.a] : [r[r.flecha]]).map(name).join(` ${t.and} `)}` : '';
			parts.push(`${name(r.de)}${m(r.m?.[0])}${role(0)} ${verb} ${name(r.a)}${m(r.m?.[1])}${role(1)}${label}${towards}`);
		}
		if (r.asociativa) parts.push(`${name(r.asociativa)}: ${t.linked} ${(r.entre ? r.entre.map((/** @type {any} */ e) => name(e.entidad)) : [name(r.de), name(r.a)]).join(', ').replace(/, ([^,]*)$/, ` ${t.and} $1`)}`);
	}
	for (const h of diagram.jerarquias ?? []) parts.push(`${name(h.general)} ${h.realizacion ? t.realized : t.children} ${h.especificas.map(name).join(', ')} ${say(h.restriccion)}`.trim());
	for (const v of diagram.vinculos ?? []) {
		parts.push(`${t.constraint} ${say(v.texto)} ${t.between} ${v.entre.map((/** @type {number} */ i) => clean(relations[i].name) || `${name(relations[i].de)} - ${name(relations[i].a)}`).join(` ${t.and} `)}`);
	}
	for (const n of diagram.notas ?? []) parts.push(`${t.note}${n.a ? ` (${name(n.a)})` : ''}: ${say(n.texto).replaceAll('\n', ' ')}`);
	return `${parts.join('. ')}.`;
}
