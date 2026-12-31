// @ts-check
// Grafo de estados de un circuito secuencial (`tipo: grafo`, ver `schema.js`). En el modelo de Moore, la salida va dentro
// del estado; en el de Mealy, en la flecha, tras una barra. Los estados se colocan en círculo, o donde diga `en`.
import { canvas, MARGIN } from '../../figures/uml/canvas.js';
import { escape, pick, textWidth } from '../../figures/uml/text.js';

const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;

/** @param {any} diagram @param {'es' | 'en'} lang */
export function drawStates(diagram, lang) {
	const say = (/** @type {any} */ t) => (t === undefined ? '' : pick(String(t), lang));
	const c = canvas();
	const ids = Object.keys(diagram.estados);
	const n = ids.length;
	const R = Math.max(26, ...ids.map((id) => Math.max(textWidth(say(id), { size: 14, bold: true }), textWidth(say(diagram.estados[id]?.salida), { size: 13 })) / 2 + 10));
	// Las etiquetas de las flechas necesitan sitio: el círculo crece con ellas.
	const longest = Math.max(20, ...diagram.arcos.map((/** @type {any} */ a) => textWidth(say(a.si), { size: 13 })));
	const radius = n < 2 ? 0 : Math.max((R * 2 + longest + 26) / (2 * Math.sin(Math.PI / Math.max(n, 3))), R + 60);
	/** @type {Map<string, any>} */
	const nodes = new Map();
	ids.forEach((id, i) => {
		const at = diagram.estados[id]?.en;
		const angle = n === 2 ? Math.PI + i * Math.PI : (2 * Math.PI * i) / n - Math.PI / 2 - (n === 4 ? Math.PI / 4 : 0);
		const x = at ? at[0] * (R * 2 + longest + 34) : Math.cos(angle) * radius * (n === 2 ? 0.8 : 1.15);
		const y = at ? at[1] * (R * 2 + 58) : Math.sin(angle) * radius * (n === 2 ? 0 : 0.88);
		nodes.set(id, { name: say(id), x, y, out: say(diagram.estados[id]?.salida) });
	});
	const list = [...nodes.values()];
	const center = { x: list.reduce((s, m) => s + m.x, 0) / n, y: list.reduce((s, m) => s + m.y, 0) / n };

	// Las flechas con el mismo principio y el mismo final se juntan en una, con sus condiciones separadas por comas.
	/** @type {{ s: any; t: any; text: string; width: number }[]} */
	const arcs = [];
	for (const a of diagram.arcos) {
		const [s, t] = [nodes.get(a.de), nodes.get(a.a)];
		if (!s || !t) throw new Error(`Grafo de estados: "${a.de}" o "${a.a}" no existe.`);
		const text = say(a.si) + (a.salida === undefined ? '' : `/${say(a.salida)}`);
		const same = arcs.find((b) => b.s === s && b.t === t);
		if (same) same.text += `, ${text}`;
		else arcs.push({ s, t, text, width: 0 });
	}
	/** @type {{ path: (dx: number, dy: number) => string; label: number[]; text: string; head: number[][]; box: number[] }[]} */
	const drawn = [];
	/** @type {number[][]} */
	const boxes = list.map((m) => [m.x - R, m.y - R, m.x + R, m.y + R]);
	const overlap = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
	const start = diagram.inicial === false ? null : nodes.get(diagram.inicial ?? ids[0]);
	/** @type {number[][]} Puntos de las curvas, para que las etiquetas no caigan encima de otra flecha. */
	const inked = [];
	const curves = arcs.map((a) => {
		const w = textWidth(a.text, { size: 13 }) + 4;
		if (a.s === a.t) {
			// El lazo, hacia fuera del grafo, por donde no haya más flechas ni la de comienzo, que entra por la izquierda.
			const others = arcs.filter((b) => b !== a && (b.s === a.s || b.t === a.s)).map((b) => (b.s === a.s ? b.t : b.s));
			let best = 0;
			let gap = -1;
			for (let k = 0; k < 24; k++) {
				const angle = (k * Math.PI) / 12;
				const away = Math.min(Math.PI, ...others.map((o) => Math.abs(Math.atan2(Math.sin(angle - Math.atan2(o.y - a.s.y, o.x - a.s.x)), Math.cos(angle - Math.atan2(o.y - a.s.y, o.x - a.s.x))))));
				const outward = Math.cos(angle - Math.atan2(a.s.y - center.y, a.s.x - center.x)) * 0.6 + (k % 6 === 0 ? 0.15 : 0) - (a.s === start && Math.cos(angle) < -0.5 ? 2 : 0);
				if (away + outward > gap) [best, gap] = [angle, away + outward];
			}
			const point = (/** @type {number} */ angle, /** @type {number} */ d) => [a.s.x + Math.cos(angle) * d, a.s.y + Math.sin(angle) * d];
			const [p, q, h1, h2] = [point(best - 0.42, R), point(best + 0.42, R), point(best - 0.62, R + 44), point(best + 0.62, R + 44)];
			const tip = point(best, R + 31);
			const at = [tip[0] + Math.cos(best) * (w / 2 + 2), tip[1] + Math.sin(best) * 9 + 4];
			return { a, w, p, q, controls: [h1, h2], spots: [at], at: (/** @type {number} */ t) => cubic(p, h1, h2, q, t) };
		}
		const [dx, dy] = [a.t.x - a.s.x, a.t.y - a.s.y];
		const len = Math.hypot(dx, dy);
		const [nx, ny] = [-dy / len, dx / len];
		const both = arcs.some((b) => b.s === a.t && b.t === a.s);
		// Se curva si hay otra de vuelta o si, recta, pasaría por encima de otro estado.
		const blocked = list.some((m) => m !== a.s && m !== a.t && Math.abs((m.x - a.s.x) * nx + (m.y - a.s.y) * ny) < R + 12 && (m.x - a.s.x) * dx + (m.y - a.s.y) * dy > 0 && (m.x - a.t.x) * dx + (m.y - a.t.y) * dy < 0);
		const bend = blocked ? R + 40 : both ? 24 : 0;
		const control = [a.s.x + dx / 2 + nx * bend * 2, a.s.y + dy / 2 + ny * bend * 2];
		const edge = (/** @type {any} */ m) => {
			const [ex, ey] = [control[0] - m.x, control[1] - m.y];
			const l = Math.hypot(ex, ey);
			return [m.x + (ex / l) * R, m.y + (ey / l) * R];
		};
		const [p, q] = [edge(a.s), edge(a.t)];
		const quad = (/** @type {number} */ t) => [0, 1].map((i) => (1 - t) ** 2 * p[i] + 2 * t * (1 - t) * control[i] + t * t * q[i]);
		const spots = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73].flatMap((t) => {
			const [x, y] = quad(t);
			const [kx, ky] = [Math.abs(nx) * (w / 2 + 3), Math.abs(ny) * 8 + 3];
			const sides = bend ? [1, -1] : [-1, 1];
			return sides.map((s) => [x + s * Math.sign(nx || 1) * (Math.abs(nx) < 0.2 ? 0 : kx), y + s * (Math.abs(ny) < 0.2 ? 0 : Math.sign(ny) * ky) + 4]);
		});
		return { a, w, p, q, controls: [control], spots, at: quad };
	});
	for (const curve of curves) for (let t = 0.05; t < 1; t += 0.05) inked.push(curve.at(t));
	let [minX, minY] = [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1]))];
	if (start) {
		boxes.push([start.x - R - 40, start.y - 8, start.x - R, start.y + 8]);
		minX = Math.min(minX, start.x - R - 40);
	}
	for (const { a, w, p, q, controls, spots } of curves) {
		const box = (/** @type {number[]} */ [x, y]) => [x - w / 2, y - 13, x + w / 2, y + 4];
		const cost = (/** @type {number[]} */ s) => {
			const b = box(s);
			return boxes.reduce((sum, o) => sum + overlap(b, o) * 3, 0) + inked.filter(([x, y]) => x > b[0] - 1 && x < b[2] + 1 && y > b[1] - 1 && y < b[3] + 1).length * 25;
		};
		const label = spots.reduce((best, s) => (cost(s) < cost(best) - 1 ? s : best));
		boxes.push(box(label));
		for (const [x, y] of [box(label), ...controls.map((h) => [(h[0] * 3 + p[0]) / 4, (h[1] * 3 + p[1]) / 4])]) [minX, minY] = [Math.min(minX, x), Math.min(minY, y)];
		drawn.push({ path: (ox, oy) => `M${f1(p[0] + ox)} ${f1(p[1] + oy)}${controls.length === 2 ? 'C' : 'Q'}${[...controls, q].map((h) => `${f1(h[0] + ox)} ${f1(h[1] + oy)}`).join(' ')}`, label, text: a.text, head: [q, [q[0] - /** @type {number[]} */ (controls.at(-1))[0], q[1] - /** @type {number[]} */ (controls.at(-1))[1]]], box: box(label) });
	}
	const [ox, oy] = [MARGIN + 4 - minX, MARGIN + 4 - minY];
	for (const d of drawn) {
		c.over.push(`<path class="dig-flecha" d="${d.path(ox, oy)}"/>`);
		c.arrow([d.head[0][0] + ox, d.head[0][1] + oy], d.head[1]);
	}
	if (start) {
		c.line([[start.x - R - 34 + ox, start.y + oy], [start.x - R + ox, start.y + oy]]);
		c.arrow([start.x - R + ox, start.y + oy], [1, 0]);
	}
	for (const m of list) {
		const [x, y] = [m.x + ox, m.y + oy];
		c.over.push(`<circle class="dig-estado" cx="${f1(x)}" cy="${f1(y)}" r="${f1(R)}"/>`);
		if (m.out) c.over.push(`<path class="dig-rejilla" d="M${f1(x - R)} ${f1(y)}h${f1(2 * R)}"/>`);
		c.over.push(`<text class="uml-name" x="${f1(x)}" y="${f1(m.out ? y - 7 : y + 5)}" text-anchor="middle">${escape(m.name)}</text>`);
		if (m.out) c.label(m.out, x, y + 17, 'middle', 'dig-senal', 13);
		c.grow(x + R, y + R);
	}
	for (const d of drawn) {
		c.label(d.text, d.label[0] + ox, d.label[1] + oy, 'middle', 'dig-senal uml-halo', 13);
		c.grow(d.box[2] + ox, d.box[3] + oy);
	}
	for (const { controls, p } of curves) for (const h of controls) c.grow((h[0] * 3 + p[0]) / 4 + ox, (h[1] * 3 + p[1]) / 4 + oy);

	const es = lang === 'es';
	const told = list.map((m) => {
		const from = arcs.filter((a) => a.s === m).map((a) => `${a.text ? `${es ? 'con' : 'on'} ${a.text} ` : ''}${a.t === m ? (es ? 'se queda' : 'stays') : `${es ? 'va a' : 'goes to'} ${a.t.name}`}`);
		return `${m.name}${m.out ? ` (${es ? 'salida' : 'output'} ${m.out})` : ''}: ${from.join('; ') || (es ? 'sin salidas' : 'no way out')}`;
	});
	return c.svg(diagram.descripcion ? say(diagram.descripcion) : `${es ? 'Grafo de estados.' : 'State graph.'}${start ? ` ${es ? 'Empieza en' : 'It starts at'} ${start.name}.` : ''} ${told.join('. ')}.`);
}

/** @param {number[]} a @param {number[]} b @param {number[]} c @param {number[]} d @param {number} t */
const cubic = (a, b, c, d, t) => [0, 1].map((i) => (1 - t) ** 3 * a[i] + 3 * t * (1 - t) ** 2 * b[i] + 3 * t * t * (1 - t) * c[i] + t ** 3 * d[i]);
