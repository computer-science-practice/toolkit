// @ts-check
// Circuitos con puertas y bloques (`tipo: circuito`, ver `schema.js`). Las piezas van en columnas, de izquierda a derecha,
// y los cables se trazan solos: salen de una pieza, bajan o suben por el hueco entre dos columnas y, si tienen que pasar
// varias, buscan un camino libre entre las piezas. Con `funciones`, las puertas y su sitio también se calculan solos.
import { canvas, MARGIN } from '../../figures/uml/canvas.js';
import { escape, pick, textWidth } from '../../figures/uml/text.js';
import { parse } from '../logic.js';

const ROW = 26;
const TRACK = 9;
const GATES = ['and', 'or', 'nand', 'nor', 'xor', 'xnor', 'not', 'buffer'];
const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;

const WORDS = {
	es: { gate: 'Puerta', with: 'con entradas', one: 'con entrada', is: 'es la salida de la puerta', same: 'es', and: ' y ', circuit: 'Circuito con puertas lógicas.' },
	en: { gate: 'Gate', with: 'with inputs', one: 'with input', is: 'is the output of gate', same: 'is', and: ' and ', circuit: 'Circuit with logic gates.' },
};

/** Un pin escrito como texto: `id`, `id:Texto` y, si lleva el nombre de una señal por fuera, `id:Texto=señal`. @param {string} source */
function pin(source) {
	const [, id, text = id, outside = ''] = /** @type {RegExpExecArray} */ (/^([^:=]+)(?::([^=]*))?(?:=(.*))?$/.exec(source));
	return { id, text, outside };
}

/** Un nombre con su número pequeño debajo: q1 → q₁. */
const sub = (/** @type {string} */ name) => {
	const m = /^([a-zA-Z]{1,2})(\d{1,2})(\+?)$/.exec(name);
	return m ? `${escape(m[1])}<tspan dy="4" font-size="70%">${m[2]}</tspan>${m[3] ? `<tspan dy="-9" font-size="80%">+</tspan>` : ''}` : escape(name);
};

/**
 * Medidas de una pieza y sitio de sus pines, con el origen en su centro.
 * @param {string} id @param {any} p @param {(t: string) => string} say
 */
function shape(id, p, say) {
	const type = p.tipo;
	/** @type {{ id: string; x: number; y: number; side: 'l' | 'r' | 't' | 'b'; text?: string; outside?: string; bubble?: boolean }[]} */
	const pins = [];
	if (type === 'entrada' || type === 'salida') {
		const name = say(p.nombre ?? id);
		const w = textWidth(name, { size: 14 }) + 10;
		pins.push(type === 'entrada' ? { id: 'q', x: w / 2, y: 0, side: 'r' } : { id: 'a', x: -w / 2, y: 0, side: 'l' });
		return { w, h: 20, pins, name };
	}
	if (GATES.includes(type)) {
		const n = type === 'not' || type === 'buffer' ? 1 : (p.entradas ?? 2);
		const h = n === 1 ? 26 : Math.max(36, n * 15 + 6);
		const w = n === 1 ? 26 : 42;
		const out = ['nand', 'nor', 'xnor', 'not'].includes(type) ? w / 2 + 7 : w / 2;
		for (let i = 0; i < n; i++) pins.push({ id: String(i + 1), x: -w / 2, y: (i - (n - 1) / 2) * (n === 2 ? 18 : 15), side: 'l', bubble: p.negadas?.includes(i + 1) });
		pins.push({ id: 'q', x: out, y: 0, side: 'r' });
		return { w: out + w / 2, h, pins, name: say(p.nombre ?? ''), left: w / 2 };
	}
	if (type !== 'bloque') throw new Error(`Circuito: tipo de pieza desconocido (${type}).`);
	const [left, right, top, bottom] = ['izquierda', 'derecha', 'arriba', 'abajo'].map((s) => (p[s] ?? []).map(pin));
	const wide = (/** @type {any[]} */ list) => Math.max(0, ...list.map((q) => textWidth(say(q.text), { size: 12 })));
	const name = say(p.nombre ?? '');
	const lines = name.split('\n');
	const nameW = Math.max(0, ...lines.map((/** @type {string} */ l) => textWidth(l, { size: 14, bold: true })));
	const across = Math.max(top.length, bottom.length);
	const w = p.ancho ?? Math.max(p.forma === 'mux' ? 40 : 54, wide(left) + wide(right) + nameW + 26, across * 26 + 10);
	const extra = (bottom.some((/** @type {any} */ q) => q.text) ? 14 : 0) + (top.some((/** @type {any} */ q) => q.text) ? 14 : 0);
	const h = p.alto ?? Math.max(44, Math.max(left.length, right.length) * 22 + 14 + (p.reloj ? 14 : 0), lines.length * 17 + 16 + extra);
	const col = (/** @type {any[]} */ list, /** @type {'l' | 'r'} */ side) =>
		list.forEach((q, i) => pins.push({ ...q, text: say(q.text), x: (side === 'l' ? -w : w) / 2, y: (i - (list.length - 1) / 2) * 22 - (p.reloj && list.length > 1 ? 6 : 0), side }));
	const row = (/** @type {any[]} */ list, /** @type {'t' | 'b'} */ side) =>
		list.forEach((q, i) => {
			const x = (i - (list.length - 1) / 2) * Math.max(26, (w - 16) / Math.max(list.length, 1) > 40 ? 40 : 26);
			// El mux es un trapecio: sus lados de arriba y de abajo están inclinados.
			const slope = p.forma === 'mux' ? ((x + w / 2) / w) * 10 : 0;
			pins.push({ ...q, text: say(q.text), x, y: side === 't' ? -h / 2 + slope : h / 2 - slope, side });
		});
	col(left, 'l');
	col(right, 'r');
	row(top, 't');
	row(bottom, 'b');
	return { w, h, pins, name };
}

/** El dibujo de una puerta. @param {string} type @param {number} cx @param {number} cy @param {number} h @param {number} hw Mitad de su ancho, sin el círculo. */
function gateSvg(type, cx, cy, h, hw) {
	const [x0, x1, y0, y1] = [cx - hw, cx + hw, cy - h / 2, cy + h / 2].map(f1);
	const bubble = ['nand', 'nor', 'xnor', 'not'].includes(type) ? `<circle class="dig-puerta" cx="${f1(cx + hw + 3.5)}" cy="${f1(cy)}" r="3.5"/>` : '';
	if (type === 'not' || type === 'buffer') return `<path class="dig-puerta" d="M${x0} ${y0}L${x1} ${f1(cy)}L${x0} ${y1}Z"/>${bubble}`;
	if (type === 'and' || type === 'nand') {
		const r = Math.min(h / 2, hw * 1.1);
		return `<path class="dig-puerta" d="M${x0} ${y0}H${f1(x1 - r)}A${f1(r)} ${f1(h / 2)} 0 0 1 ${f1(x1 - r)} ${y1}H${x0}Z"/>${bubble}`;
	}
	const back = `M${x0 - 4} ${y0}Q${f1(x0 + 7)} ${f1(cy)} ${x0 - 4} ${y1}`;
	const body = `<path class="dig-puerta" d="${back}Q${f1(cx + hw * 0.35)} ${y1} ${x1} ${f1(cy)}Q${f1(cx + hw * 0.35)} ${y0} ${x0 - 4} ${y0}Z"/>`;
	const second = type === 'xor' || type === 'xnor' ? `<path class="dig-trazo" d="M${x0 - 9} ${y0}Q${f1(x0 + 2)} ${f1(cy)} ${x0 - 9} ${y1}"/>` : '';
	return `${body}${second}${bubble}`;
}

/**
 * Las piezas y los cables de unas funciones: una puerta por operación, sin repetir las iguales.
 * @param {any} diagram @param {'es' | 'en'} lang
 */
function fromFunctions(diagram, lang) {
	const variables = diagram.variables;
	/** @type {Record<string, any>} */
	const pieces = {};
	/** @type {any[]} */
	const wires = [];
	/** @type {Map<string, string>} Expresión → pieza que la calcula. */
	const known = new Map();
	/** @type {Record<string, number>} */
	const level = {};
	/** @type {Record<string, string[]>} */
	const inputs = {};
	/** @type {Record<string, string>} */
	const named = {};
	for (const v of variables) {
		pieces[v] = { tipo: 'entrada' };
		level[v] = 0;
	}
	const NEGATED = { and: 'nand', or: 'nor', xor: 'xnor' };
	let count = 0;
	/** @param {string} type @param {string[]} from */
	const gate = (type, from) => {
		const key = `${type}(${type === 'not' ? from : [...from].sort()})`;
		const found = known.get(key);
		if (found) return found;
		const id = `#${++count}`;
		known.set(key, id);
		pieces[id] = { tipo: type, entradas: from.length };
		inputs[id] = from;
		level[id] = Math.max(...from.map((f) => level[f])) + 1;
		return id;
	};
	/** @param {any} node @returns {string} */
	const build = (node) => {
		if (node.op === 'var') return named[node.name] ?? node.name;
		if (node.op === 'const') {
			const id = `=${node.value}`;
			pieces[id] = { tipo: 'entrada', nombre: String(node.value) };
			level[id] = 0;
			return id;
		}
		if (node.op === 'not') {
			// Con `nand: true`, una puerta seguida de una negación se dibuja como NAND, NOR o XNOR.
			if (diagram.negadas && node.of.op in NEGATED) return gate(NEGATED[/** @type {'and'} */ (node.of.op)], node.of.of.map(build));
			return gate('not', [build(node.of)]);
		}
		return gate(node.op, node.of.map(build));
	};
	const defined = Object.keys(diagram.funciones);
	/** @type {Record<string, string>} */
	const roots = {};
	for (const [name, source] of Object.entries(diagram.funciones)) {
		const id = build(parse(/** @type {string} */ (source), [...variables, ...defined.filter((d) => d in named)]));
		named[name] = id;
		roots[name] = id;
	}
	const outputs = diagram.salidas ?? defined;
	const last = Math.max(...Object.values(level)) + 1;
	for (const name of outputs) {
		pieces[`>${name}`] = { tipo: 'salida', nombre: name };
		inputs[`>${name}`] = [roots[name]];
		level[`>${name}`] = last;
	}
	for (const name of defined) if (!outputs.includes(name)) pieces[roots[name]].etiqueta = name;
	// Las variables que nadie usa no se dibujan.
	const used = new Set(Object.values(inputs).flat());
	for (const id of Object.keys(pieces)) if (pieces[id].tipo === 'entrada' && !used.has(id) && !diagram.todas) delete pieces[id];

	// Alturas: cada columna, centrada en lo que le entra, sin que se pisen.
	/** @type {Record<string, number>} */
	const y = {};
	const height = (/** @type {string} */ id) => shape(id, pieces[id], (t) => t).h;
	const columns = Array.from({ length: last + 1 }, (_, l) => Object.keys(pieces).filter((id) => level[id] === l));
	columns[0].forEach((id, i) => (y[id] = i * 40));
	for (let l = 1; l <= last; l++) {
		const want = (/** @type {string} */ id) => inputs[id].reduce((s, f) => s + y[f], 0) / inputs[id].length;
		const list = columns[l].map((id) => ({ id, at: want(id) })).sort((a, b) => a.at - b.at);
		let floor = -Infinity;
		for (const item of list) {
			const h = height(item.id);
			item.at = Math.max(item.at, floor + h / 2 + 14);
			floor = item.at + h / 2;
		}
		const shift = list.length ? (list.reduce((s, i) => s + want(i.id), 0) - list.reduce((s, i) => s + i.at, 0)) / list.length : 0;
		for (const item of list) y[item.id] = item.at + shift;
		// Un pequeño ajuste para que alguna entrada llegue recta, si no se acerca demasiado a las de al lado.
		list.forEach((item, i) => {
			const pins = shape(item.id, pieces[item.id], (t) => t).pins.filter((q) => q.side === 'l');
			const from = [...inputs[item.id]].sort((a, b) => y[a] - y[b]);
			const moves = from.map((f, k) => y[f] - pins[k].y - y[item.id]).filter((d) => Math.abs(d) < 12).sort((a, b) => Math.abs(a) - Math.abs(b));
			const room = (/** @type {{ id: string } | undefined} */ other) => (other ? Math.abs(y[other.id] - y[item.id]) - (height(other.id) + height(item.id)) / 2 - 8 : Infinity);
			const move = moves.find((d) => Math.abs(d) <= room(list[i + Math.sign(d)]));
			if (move) y[item.id] += move;
		});
	}
	for (const id of Object.keys(pieces)) pieces[id].en = [level[id], y[id] / ROW];
	// Las entradas de cada puerta, en el orden en que llegan, para que los cables se crucen menos. El de las NOT da igual.
	for (const [id, from] of Object.entries(inputs)) {
		const order = from.map((f, i) => ({ f, i })).sort((a, b) => y[a.f] - y[b.f] || a.i - b.i);
		order.forEach(({ f }, i) => wires.push({ de: f, a: from.length > 1 || pieces[id].tipo !== 'salida' ? `${id}.${i + 1}` : id }));
	}
	const w = WORDS[lang];
	const number = (/** @type {string} */ id) => (id[0] === '#' ? `${w.gate.toLowerCase()} ${id.slice(1)}` : id.replace('=', ''));
	const join = (/** @type {string[]} */ l) => l.join(', ').replace(/, ([^,]*)$/, `${w.and}$1`);
	const text = [w.circuit, ...Object.keys(pieces).filter((id) => id[0] === '#').map((id) => `${w.gate} ${id.slice(1)}: ${pieces[id].tipo.toUpperCase()} ${inputs[id].length > 1 ? w.with : w.one} ${join(inputs[id].map(number))}.`), ...outputs.map((/** @type {string} */ n) => `${n} ${roots[n][0] === '#' ? `${w.is} ${roots[n].slice(1)}` : `${w.same} ${roots[n]}`}.`)].join(' ');
	return { pieces, wires, text };
}

/** Mejor orden de los cables en un hueco: que no se pisen y que se crucen lo menos posible. @param {{ left: number[]; right: number[] }[]} nets */
function bestOrder(nets) {
	const n = nets.length;
	const span = nets.map((t) => [Math.min(...t.left, ...t.right), Math.max(...t.left, ...t.right)]);
	/** Coste de que `a` esté a la izquierda de `b`. */
	const cost = nets.map((a, i) =>
		nets.map((b, j) => {
			if (i === j) return 0;
			let total = 0;
			// `b`, más a la derecha: su tramo de la izquierda cruza el cable vertical de `a`, y el de la derecha de `a`, el de `b`.
			for (const y of b.left) if (y > span[i][0] - 5 && y < span[i][1] + 5) total += [...a.left, ...a.right].some((z) => Math.abs(z - y) < 5) ? 50 : 1;
			for (const y of a.right) if (y > span[j][0] - 5 && y < span[j][1] + 5) total += [...b.left, ...b.right].some((z) => Math.abs(z - y) < 5) ? 50 : 1;
			for (const y of b.left) for (const z of a.right) if (Math.abs(y - z) < 5) total += 1000;
			return total;
		}),
	);
	const value = (/** @type {number[]} */ order) => order.reduce((s, a, i) => s + order.slice(i + 1).reduce((t, b) => t + cost[a][b], 0), 0);
	let order = [...Array(n).keys()].sort((a, b) => span[a][0] - span[b][0]);
	let best = value(order);
	for (let round = 0, better = true; better && round < 50; round++) {
		better = false;
		for (let i = 0; i < n; i++)
			for (let j = 0; j < n; j++) {
				if (i === j) continue;
				const next = [...order];
				next.splice(j, 0, ...next.splice(i, 1));
				const v = value(next);
				if (v < best) [order, best, better] = [next, v, true];
			}
	}
	return order;
}

/** La punta de una flecha en `to`, que viene de `from`. @param {any} to @param {any} from */
function arrow([x, y], [fx, fy]) {
	const [dx, dy] = [Math.sign(x - fx), Math.sign(y - fy)];
	return `<path class="dig-union" d="M${f1(x)} ${f1(y)}L${f1(x - dx * 8 - dy * 4)} ${f1(y - dy * 8 - dx * 4)}L${f1(x - dx * 8 + dy * 4)} ${f1(y - dy * 8 + dx * 4)}Z"/>`;
}

/** @param {any} diagram @param {'es' | 'en'} lang */
export function drawCircuit(diagram, lang) {
	const say = (/** @type {string | undefined} */ t) => (t ? pick(String(t), lang) : '');
	const auto = diagram.funciones ? fromFunctions(diagram, lang) : null;
	const c = canvas();

	/** @type {Map<string, any>} */
	const pieces = new Map();
	for (const [id, p] of Object.entries(auto?.pieces ?? diagram.piezas)) pieces.set(id, { id, ...p, ...shape(id, p, say) });
	const all = [...pieces.values()];
	const ncols = Math.max(...all.map((p) => p.en[0])) + 1;
	const top = Math.min(...all.map((p) => p.en[1] * ROW - p.h / 2 - (p.pins.some((/** @type {any} */ q) => q.side === 't') ? 26 : 0)));
	for (const p of all) p.cy = p.en[1] * ROW - top + MARGIN + 8;
	const colW = Array.from({ length: ncols }, (_, i) => Math.max(20, ...all.filter((p) => p.en[0] === i).map((p) => p.w)));

	const find = (/** @type {string} */ ref, /** @type {boolean} */ source) => {
		const dot = ref.lastIndexOf('.');
		const id = pieces.has(ref) ? ref : ref.slice(0, dot);
		const p = pieces.get(id);
		if (!p) throw new Error(`Circuito: no existe la pieza "${ref}".`);
		const name = pieces.has(ref) ? '' : ref.slice(dot + 1);
		const side = p.pins.filter((/** @type {any} */ q) => (source ? q.side === 'r' : q.side !== 'r'));
		const found = name ? p.pins.find((/** @type {any} */ q) => q.id === name) : side.length === 1 ? side[0] : null;
		if (!found) throw new Error(`Circuito: "${ref}" no dice bien el pin (tiene ${p.pins.map((/** @type {any} */ q) => q.id).join(', ')}).`);
		return { p, pin: found, col: p.en[0] };
	};

	// Una red por cada salida: todos los cables que salen de ella llevan la misma señal.
	/** @type {Map<string, any>} */
	const nets = new Map();
	const taken = new Set();
	/** Cables que van derechos de una pieza a otra de su misma columna. @type {any[]} */
	const straight = [];
	for (const raw of auto?.wires ?? diagram.cables ?? []) {
		const w = typeof raw === 'string' ? { de: raw.split('>')[0].trim(), a: raw.split('>')[1].trim() } : raw;
		const from = find(w.de, true);
		const to = find(w.a, false);
		const key = `${from.p.id}.${from.pin.id}`;
		const goal = `${to.p.id}.${to.pin.id}`;
		if (taken.has(goal)) throw new Error(`Circuito: a "${goal}" llegan dos cables.`);
		taken.add(goal);
		if (from.col === to.col && 'bt'.includes(from.pin.side) && 'bt'.includes(to.pin.side)) {
			straight.push({ ...w, from, to });
			continue;
		}
		to.arrow = w.flecha;
		const net = nets.get(key) ?? { from, targets: [], bits: 1, text: say(from.p.etiqueta), sy: from.p.cy + from.pin.y, passages: [] };
		net.targets.push(to);
		if (w.bits) net.bits = w.bits;
		if (w.texto) net.text = say(w.texto);
		nets.set(key, net);
	}

	// Por qué altura pasa cada cable que tiene que cruzar columnas.
	/** @type {{ y: number; from: number; to: number; net: any }[]} */
	const passages = [];
	const clear = (/** @type {number} */ y, /** @type {number} */ from, /** @type {number} */ to, /** @type {any} */ net) =>
		y >= MARGIN &&
		all.every((p) => p.en[0] < from || p.en[0] > to || y < p.cy - p.h / 2 - 7 - (p.pins.some((/** @type {any} */ q) => q.side === 't') ? 22 : 0) || y > p.cy + p.h / 2 + 7 + (p.pins.some((/** @type {any} */ q) => q.side === 'b') ? 22 : 0)) &&
		passages.every((q) => q.net === net || q.to < from - 1 || q.from > to + 1 || Math.abs(q.y - y) >= 8);
	const offsets = new Map();
	for (const net of nets.values()) {
		net.targets.sort((/** @type {any} */ a, /** @type {any} */ b) => a.col - b.col);
		for (const t of net.targets) {
			// Un pin de abajo o de arriba: el cable llega en horizontal por fuera y entra en vertical.
			const vertical = t.pin.side === 'b' || t.pin.side === 't';
			if (vertical) {
				const k = offsets.get(`${t.p.id}${t.pin.side}`) ?? 0;
				offsets.set(`${t.p.id}${t.pin.side}`, k + 1);
				t.enter = t.pin.side === 'b' ? t.p.cy + t.p.h / 2 + 12 + k * 8 : t.p.cy - t.p.h / 2 - 12 - k * 8;
			} else t.enter = t.p.cy + t.pin.y;
			const [from, to] = t.col > net.from.col ? [net.from.col + 1, t.col - 1] : [t.col, net.from.col];
			if (from > to) continue;
			const near = [...net.passages.filter((/** @type {any} */ q) => q.from <= from && q.to >= to).map((/** @type {any} */ q) => q.y), ...net.passages.map((/** @type {any} */ q) => q.y), t.enter, net.sy];
			let y = near.find((v) => clear(v, from, to, net));
			for (let d = 4; y === undefined && d < 900; d += 4) y = [t.enter + d, t.enter - d].find((v) => clear(v, from, to, net));
			if (y === undefined) throw new Error('Circuito: no hay sitio para un cable.');
			t.pass = y;
			const q = { y, from, to, net };
			passages.push(q);
			net.passages.push(q);
		}
	}

	// En cada hueco, qué cables suben o bajan y en qué orden. El hueco g está entre las columnas g y g + 1.
	/** @type {Map<number, Map<any, { left: Set<number>; right: Set<number> }>>} */
	const gaps = new Map();
	const add = (/** @type {number} */ g, /** @type {any} */ net, /** @type {'left' | 'right'} */ side, /** @type {number} */ y) => {
		if (!gaps.has(g)) gaps.set(g, new Map());
		const gap = /** @type {Map<any, any>} */ (gaps.get(g));
		if (!gap.has(net)) gap.set(net, { left: new Set(), right: new Set() });
		gap.get(net)[side].add(y);
	};
	for (const net of nets.values()) {
		for (const t of net.targets) {
			const [s, e] = [net.from.col, t.col - 1];
			add(s, net, 'left', net.sy);
			if (t.pass === undefined) add(s, net, 'right', t.enter);
			else if (e >= s) {
				add(s, net, 'right', t.pass);
				add(e, net, 'left', t.pass);
				add(e, net, 'right', t.enter);
			} else {
				add(s, net, 'left', t.pass);
				add(e, net, 'right', t.pass);
				add(e, net, 'right', t.enter);
			}
		}
	}
	/** @type {Map<string, number>} */
	const tracks = new Map();
	const gapW = Array.from({ length: ncols + 1 }, () => 24);
	for (const [g, gap] of gaps) {
		const list = [...gap].filter(([, y]) => new Set([...y.left, ...y.right]).size > 1);
		const order = bestOrder(list.map(([, y]) => ({ left: [...y.left], right: [...y.right] })));
		order.forEach((i, k) => tracks.set(`${g}:${list[i][0].from.p.id}.${list[i][0].from.pin.id}`, k));
		const texts = [...gap].filter(([n]) => n.from.col === g).map(([n]) => (n.text ? textWidth(n.text, { size: 12 }) + 8 : 0) + (n.bits > 1 ? 20 : 0));
		const lead = Math.max(0, ...texts);
		gapW[g + 1] = 26 + (list.length - 1) * TRACK + (lead ? lead - 4 : 0);
		gap.lead = lead ? lead - 4 : 0;
	}
	if (!gaps.has(-1)) gapW[0] = 0;
	const outside = (/** @type {number} */ col, /** @type {string} */ side) => Math.max(0, ...all.filter((p) => p.en[0] === col).flatMap((p) => p.pins.filter((/** @type {any} */ q) => q.side === side && q.outside).map((/** @type {any} */ q) => textWidth(say(q.outside), { size: 13 }) + 24)));
	const x0 = [];
	for (let i = 0, x = MARGIN; i < ncols; i++) {
		x += Math.max(gapW[i], outside(i, 'l') + (i ? outside(i - 1, 'r') : 0));
		x0.push(x);
		x += colW[i];
	}
	for (const p of all) p.cx = x0[p.en[0]] + (p.tipo === 'entrada' ? colW[p.en[0]] - p.w / 2 : p.tipo === 'salida' ? p.w / 2 : colW[p.en[0]] / 2 - (p.left ? (p.w - 2 * p.left) / 2 : 0));
	const trackX = (/** @type {number} */ g, /** @type {any} */ net) => {
		const k = tracks.get(`${g}:${net.from.p.id}.${net.from.pin.id}`) ?? 0;
		const start = g < 0 ? MARGIN : x0[g] + colW[g];
		return start + 13 + (/** @type {any} */ (gaps.get(g))?.lead ?? 0) + k * TRACK;
	};

	for (const net of nets.values()) {
		const start = [net.from.p.cx + net.from.pin.x, net.sy];
		const cls = net.bits > 1 ? 'dig-bus' : 'dig-cable';
		/** @type {number[][][]} */
		const segments = [];
		for (const t of net.targets) {
			const end = [t.p.cx + t.pin.x, t.p.cy + t.pin.y];
			/** @type {number[][]} */
			let points = [start, [trackX(net.from.col, net), net.sy]];
			if (t.pass !== undefined) {
				points.push([trackX(net.from.col, net), t.pass]);
				if (t.col - 1 !== net.from.col) points.push([trackX(t.col - 1, net), t.pass]);
			}
			points.push([trackX(t.col - 1, net), t.enter]);
			if (t.enter !== end[1] || t.pin.side === 't' || t.pin.side === 'b') points.push([end[0], t.enter]);
			points.push(end);
			points = points.filter((q, i) => i === 0 || Math.hypot(q[0] - points[i - 1][0], q[1] - points[i - 1][1]) > 0.1);
			points = points.filter((q, i) => i === 0 || i === points.length - 1 || !((points[i - 1][0] === q[0] && points[i + 1][0] === q[0]) || (points[i - 1][1] === q[1] && points[i + 1][1] === q[1])));
			for (let i = 1; i < points.length; i++) segments.push([points[i - 1], points[i]]);
			c.over.push(`<polyline class="${cls}" points="${points.map((q) => q.map(f1).join(',')).join(' ')}"/>`);
			for (const [x, y] of points) c.grow(x, y);
			if (t.arrow) c.over.push(arrow(points.at(-1), points.at(-2)));
		}
		// Un punto donde el cable se reparte: donde se juntan tres o más tramos.
		const seen = new Set();
		for (const [x, y] of segments.flat()) {
			const key = `${f1(x)},${f1(y)}`;
			if (seen.has(key)) continue;
			seen.add(key);
			const ways = new Set();
			for (const [a, b] of segments) {
				const inside = Math.abs(a[0] - b[0]) < 0.1 ? Math.abs(a[0] - x) < 0.1 && y >= Math.min(a[1], b[1]) - 0.1 && y <= Math.max(a[1], b[1]) + 0.1 : Math.abs(a[1] - y) < 0.1 && x >= Math.min(a[0], b[0]) - 0.1 && x <= Math.max(a[0], b[0]) + 0.1;
				if (!inside) continue;
				for (const q of [a, b]) if (Math.hypot(q[0] - x, q[1] - y) > 0.1) ways.add(`${Math.sign(Math.round(q[0] - x))},${Math.sign(Math.round(q[1] - y))}`);
			}
			if (ways.size > 2) c.over.push(`<circle class="dig-union" cx="${f1(x)}" cy="${f1(y)}" r="${net.bits > 1 ? 4 : 3}"/>`);
		}
		let at = start[0] + 4;
		if (net.bits > 1) {
			c.over.push(`<path class="dig-trazo" d="M${f1(at + 2)} ${f1(net.sy + 5)}l6 -10"/>`);
			c.label(String(net.bits), at + 9, net.sy - 5, 'start', 'dig-nota', 11);
			at += 14 + textWidth(String(net.bits), { size: 11 });
		}
		if (net.text) c.label(net.text, at, net.sy - 5, 'start', 'dig-senal', 12);
	}

	for (const w of straight) {
		const [a, b] = [w.from, w.to].map(({ p, pin }) => [p.cx + pin.x, p.cy + pin.y]);
		const middle = (a[1] + b[1]) / 2;
		const points = Math.abs(a[0] - b[0]) < 0.5 ? [a, b] : [a, [a[0], middle], [b[0], middle], b];
		c.over.push(`<polyline class="${w.bits > 1 ? 'dig-bus' : 'dig-cable'}" points="${points.map((q) => q.map(f1).join(',')).join(' ')}"/>`);
		if (w.flecha) c.over.push(arrow(b, points.at(-2)));
		if (w.bits > 1) {
			c.over.push(`<path class="dig-trazo" d="M${f1(a[0] - 5)} ${f1(middle + 3)}l10 -6"/>`);
			c.label(String(w.bits), a[0] - 8, middle + 4, 'end', 'dig-nota', 11);
		}
		if (w.texto) c.label(say(w.texto), a[0] + 7, middle + 4, 'start', 'dig-senal', 12);
	}

	for (const p of all) {
		const [x, y] = [p.cx, p.cy];
		if (p.tipo === 'entrada' || p.tipo === 'salida') {
			c.over.push(`<text class="dig-nombre" x="${f1(p.tipo === 'entrada' ? x + p.w / 2 - 5 : x - p.w / 2 + 5)}" y="${f1(y + 5)}" text-anchor="${p.tipo === 'entrada' ? 'end' : 'start'}">${sub(p.name)}</text>`);
		} else if (GATES.includes(p.tipo)) {
			c.over.push(gateSvg(p.tipo, x, y, p.h, p.left));
			for (const q of p.pins) if (q.bubble) c.over.push(`<circle class="dig-puerta" cx="${f1(x + q.x - 3.5)}" cy="${f1(y + q.y)}" r="3.5"/>`);
			if (p.name) c.label(p.name, x, y - p.h / 2 - 4, 'middle', 'dig-nota', 12);
		} else {
			const [l, r, t, b] = [x - p.w / 2, x + p.w / 2, y - p.h / 2, y + p.h / 2].map(f1);
			if (p.forma === 'mux') c.over.push(`<path class="dig-bloque" d="M${l} ${t}L${r} ${t + 10}V${b - 10}L${l} ${b}Z"/>`);
			else if (p.forma === 'alu') c.over.push(`<path class="dig-bloque" d="M${l} ${t}L${r} ${t + 12}V${b - 12}L${l} ${b}V${f1(y + 8)}L${l + 9} ${f1(y)}L${l} ${f1(y - 8)}Z"/>`);
			else c.over.push(`<rect class="dig-bloque" x="${l}" y="${t}" width="${f1(p.w)}" height="${f1(p.h)}" rx="2"/>`);
			if (p.reloj) c.over.push(`<path class="dig-trazo" d="M${l} ${b - 17}l9 5.5l-9 5.5"/>`);
			const w = { l: 0, r: 0 };
			for (const q of p.pins) {
				if (q.text && (q.side === 'l' || q.side === 'r')) w[/** @type {'l'} */ (q.side)] = Math.max(w[/** @type {'l'} */ (q.side)], textWidth(q.text, { size: 12 }) + 6);
				const px = x + q.x;
				const py = y + q.y;
				if (q.text) {
					const [tx, ty, anchor] = q.side === 'l' ? [px + 5, py + 4, 'start'] : q.side === 'r' ? [px - 5, py + 4, 'end'] : q.side === 't' ? [px, py + 13, 'middle'] : [px, py - 5, 'middle'];
					c.over.push(`<text class="dig-pin" x="${f1(+tx)}" y="${f1(+ty)}" text-anchor="${anchor}">${sub(q.text)}</text>`);
				}
				if (q.outside) {
					const text = say(q.outside);
					if (q.side === 'l' || q.side === 'r') {
						const d = q.side === 'l' ? -1 : 1;
						c.over.push(`<path class="dig-cable" d="M${f1(px)} ${f1(py)}h${d * 14}"/>`);
						c.label(text, px + d * 18, py + 4, d < 0 ? 'end' : 'start', 'dig-senal', 13);
					} else {
						const d = q.side === 't' ? -1 : 1;
						c.over.push(`<path class="dig-cable" d="M${f1(px)} ${f1(py)}v${d * 12}"/>`);
						c.label(text, px, py + (d > 0 ? 25 : -16), 'middle', 'dig-senal', 13);
					}
				}
			}
			if (p.name) {
				const lines = p.name.split('\n');
				const up = p.pins.some((/** @type {any} */ q) => q.side === 't' && q.text) ? 7 : 0;
				const down = p.pins.some((/** @type {any} */ q) => q.side === 'b' && q.text) ? 7 : 0;
				lines.forEach((/** @type {string} */ line, /** @type {number} */ i) => c.over.push(`<text class="uml-name" x="${f1(x + (w.l - w.r) / 2)}" y="${f1(y + 5 + up - down + (i - (lines.length - 1) / 2) * 17)}" text-anchor="middle">${escape(line)}</text>`));
			}
		}
		c.grow(x + p.w / 2, y + p.h / 2);
	}
	return c.svg(diagram.descripcion ? say(diagram.descripcion) : (auto?.text ?? ''));
}
