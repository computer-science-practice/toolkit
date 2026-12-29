// @ts-check
// Campo (`tipo: campo`, ver `schema.js`): cargas, imanes, cables, espiras y placas, con las líneas de campo calculadas, y las
// fuerzas y distancias que se le pidan. Las coordenadas son las de unos ejes normales: la y crece hacia arriba.
import { board, f1 } from './board.js';

const TAU = 2 * Math.PI;
const rad = (/** @type {number} */ deg) => (deg * Math.PI) / 180;

/** El campo de unas cargas en un punto (sin la constante). @param {{ en: number[]; q: number }[]} charges */
export function fieldAt(charges, /** @type {number} */ x, /** @type {number} */ y) {
	let [ex, ey] = [0, 0];
	for (const { en, q } of charges) {
		const [dx, dy] = [x - en[0], y - en[1]];
		const r3 = Math.hypot(dx, dy) ** 3;
		ex += (q * dx) / r3;
		ey += (q * dy) / r3;
	}
	return [ex, ey];
}

/**
 * Líneas de campo: `n` por unidad de carga, repartidas alrededor. Se siguen desde las cargas del signo que más pesa y, después,
 * desde las otras, en los huecos a los que no ha llegado ninguna.
 * @param {{ en: number[]; q: number }[]} charges @param {number} n @param {number[]} box `[x0, y0, x1, y1]` @param {number} radius
 * @returns {number[][][]} Cada una, en el sentido del campo.
 */
export function fieldLines(charges, n, box, radius) {
	const first = charges.reduce((s, c) => s + c.q, 0) >= 0 ? 1 : -1;
	/** @type {number[][][]} */
	const lines = [];
	/** Con qué ángulo llegan a cada carga. @type {Map<any, number[]>} */
	const arrivals = new Map(charges.map((c) => [c, []]));
	const step = 0.01 * Math.max(box[2] - box[0], box[3] - box[1]);
	for (const sign of [first, -first])
		for (const c of charges.filter((k) => Math.sign(k.q) === sign)) {
			const count = Math.max(2, Math.round(n * Math.abs(c.q)));
			const slot = TAU / count;
			const taken = arrivals.get(c) ?? [];
			for (let i = 0; i < count; i++) {
				const angle = slot * (i + 0.5);
				if (taken.some((a) => Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) < slot * 0.75)) continue;
				lines.push(follow(charges, c, sign, angle, box, radius, step, arrivals));
			}
		}
	return lines;
}

/** Una línea desde una carga, hasta otra o hasta el borde. @param {any[]} charges @param {any} c @param {number} sign @param {number} angle @param {number[]} box @param {number} radius @param {number} step @param {Map<any, number[]>} arrivals */
function follow(charges, c, sign, angle, box, radius, step, arrivals) {
	let [x, y] = [c.en[0] + radius * Math.cos(angle), c.en[1] + radius * Math.sin(angle)];
	const line = [[x, y]];
	const dir = (/** @type {number} */ px, /** @type {number} */ py) => {
		const [ex, ey] = fieldAt(charges, px, py);
		const m = Math.hypot(ex, ey) || 1;
		return [(sign * ex) / m, (sign * ey) / m];
	};
	for (let k = 0; k < 1500; k++) {
		const [ax, ay] = dir(x, y);
		const [bx, by] = dir(x + (ax * step) / 2, y + (ay * step) / 2);
		x += bx * step;
		y += by * step;
		if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) {
			line.push([Math.min(box[2], Math.max(box[0], x)), Math.min(box[3], Math.max(box[1], y))]);
			break;
		}
		line.push([x, y]);
		const end = charges.find((o) => o !== c && Math.sign(o.q) !== sign && Math.hypot(x - o.en[0], y - o.en[1]) < radius);
		if (end) {
			arrivals.get(end)?.push(Math.atan2(y - end.en[1], x - end.en[0]));
			break;
		}
	}
	return sign > 0 ? line : line.reverse();
}

/** Los tramos donde una función vale `level`, con cuadrados. @param {(x: number, y: number) => number} f @param {number[]} box */
function contour(f, level, box, cells = 90) {
	const [w, h] = [(box[2] - box[0]) / cells, (box[3] - box[1]) / cells];
	/** @type {number[][][]} */
	const parts = [];
	const values = Array.from({ length: cells + 1 }, (_, i) => Array.from({ length: cells + 1 }, (_, j) => f(box[0] + i * w, box[1] + j * h) - level));
	for (let i = 0; i < cells; i++)
		for (let j = 0; j < cells; j++) {
			const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
			const cut = [];
			for (let k = 0; k < 4; k++) {
				const [p, q] = [corners[k], corners[(k + 1) % 4]];
				const [a, b] = [values[p[0]][p[1]], values[q[0]][q[1]]];
				if (a > 0 === b > 0 || !Number.isFinite(a) || !Number.isFinite(b)) continue;
				const t = a / (a - b);
				cut.push([box[0] + (p[0] + (q[0] - p[0]) * t) * w, box[1] + (p[1] + (q[1] - p[1]) * t) * h]);
			}
			if (cut.length === 2) parts.push(cut);
		}
	return parts;
}

/** @param {any} d @param {'es' | 'en'} lang */
export function drawField(d, lang) {
	const b = board(lang);
	const u = d.escala ?? 40;
	const X = (/** @type {number} */ x) => x * u;
	const Y = (/** @type {number} */ y) => -y * u;
	const P = (/** @type {number[]} */ p) => [X(p[0]), Y(p[1])];
	const box = [d.x[0], d.y[0], d.x[1], d.y[1]];
	const mid = (/** @type {number[]} */ p, /** @type {number[]} */ q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
	const inside = (/** @type {number[]} */ p, slack = 1e-9) => p[0] >= box[0] - slack && p[0] <= box[2] + slack && p[1] >= box[1] - slack && p[1] <= box[3] + slack;
	const check = (/** @type {number[]} */ p, /** @type {string} */ what) => {
		if (!inside(p)) throw new Error(`Campo: ${what} en [${p}] queda fuera del dibujo.`);
	};
	b.grow(X(box[0]), Y(box[1]));
	b.grow(X(box[2]), Y(box[3]));

	/** Una línea de campo, con una flecha hacia la mitad. */
	const fieldLine = (/** @type {number[][]} */ line, cls = 'fis-campo') => {
		if (line.length < 3) return;
		b.line(line.filter((_, i) => i % 2 === 0 || i === line.length - 1).map(P), cls);
		const k = Math.floor(line.length * 0.5);
		const [p, q] = [P(line[Math.max(0, k - 1)]), P(line[k])];
		if (line.length > 14) b.head(q[0], q[1], Math.atan2(q[1] - p[1], q[0] - p[0]), 'fis-punta fis-punta-campo', 8);
	};

	for (const s of d.conductores ?? []) {
		if (s.radio) b.circle(X(s.centro[0]), Y(s.centro[1]), s.radio * u, 'fis-metal', 'under');
		if (s.radio && s.hueco) b.circle(X(s.centro[0]), Y(s.centro[1]), s.hueco * u, 'fis-hueco', 'under');
		if (s.de) b.rect(X(s.de[0]), Y(s.a[1]), (s.a[0] - s.de[0]) * u, (s.a[1] - s.de[1]) * u, s.dielectrico ? 'fis-dielectrico' : 'fis-metal', 'under', s.dielectrico ? 0 : 3);
		if (s.de && s.hueco) b.rect(X(s.de[0] + s.hueco), Y(s.a[1] - s.hueco), (s.a[0] - s.de[0] - 2 * s.hueco) * u, (s.a[1] - s.de[1] - 2 * s.hueco) * u, 'fis-hueco', 'under', 2);
		if (s.nombre) b.text(s.nombre, ...(/** @type {[number, number]} */ (P(s.rotulo ?? s.centro ?? mid(s.de, s.a)))), 'middle', 'fis-nota', 13);
	}

	const field = d.uniforme;
	/** Las aspas o los puntos de un campo perpendicular al papel; al final se quitan los que caen bajo un texto. @type {number[][]} */
	const marks = [];
	if (field) {
		const [x0, y0, x1, y1] = field.region ?? box;
		const gap = field.separacion ?? 1;
		if (field.sentido) {
			for (let x = x0 + gap / 2; x < x1; x += gap)
				for (let y = y0 + gap / 2; y < y1; y += gap) {
					marks.push(P([x, y]));
				}
			if (field.borde) b.rect(X(x0), Y(y1), (x1 - x0) * u, (y1 - y0) * u, 'fis-recuadro', 'under');
		} else {
			const a = rad(field.angulo ?? 0);
			const [dx, dy] = [Math.cos(a), Math.sin(a)];
			// Rectas paralelas al campo, recortadas a la región.
			const c = mid([x0, y0], [x1, y1]);
			const reach = Math.hypot(x1 - x0, y1 - y0);
			for (let k = -Math.ceil(reach / gap); k <= reach / gap; k++) {
				const base = [c[0] - dy * (k + 0.5) * gap, c[1] + dx * (k + 0.5) * gap];
				let [t0, t1] = [-reach, reach];
				for (const [p, v, lo, hi] of [[base[0], dx, x0, x1], [base[1], dy, y0, y1]]) {
					if (Math.abs(v) < 1e-9) {
						if (p < lo - 1e-9 || p > hi + 1e-9) t1 = -Infinity;
						continue;
					}
					const [ta, tb] = [(lo - p) / v, (hi - p) / v];
					t0 = Math.max(t0, Math.min(ta, tb));
					t1 = Math.min(t1, Math.max(ta, tb));
				}
				if (t1 - t0 < gap * 0.6) continue;
				const [from, to] = [P([base[0] + dx * t0, base[1] + dy * t0]), P([base[0] + dx * t1, base[1] + dy * t1])];
				b.line([from, to], 'fis-campo', { layer: 'under' });
				const at = [from[0] + (to[0] - from[0]) * 0.72, from[1] + (to[1] - from[1]) * 0.72];
				b.head(at[0], at[1], -a, 'fis-punta fis-punta-campo', 8);
			}
		}
		if (field.nombre) b.text(field.nombre, ...(/** @type {[number, number]} */ (P(field.rotulo ?? [x1 - 0.3, y1 + 0.2]))), 'middle', 'fis-nombre');
	}

	const charges = d.cargas ?? [];
	const size = (/** @type {any} */ c) => c.radio ?? 0.32;
	if (d.lineas) for (const line of fieldLines(charges, d.lineas, box, 0.3)) fieldLine(line);
	for (const v of d.equipotenciales ?? []) {
		const potential = (/** @type {number} */ x, /** @type {number} */ y) => charges.reduce((/** @type {number} */ s, /** @type {any} */ c) => s + c.q / Math.max(0.05, Math.hypot(x - c.en[0], y - c.en[1])), 0);
		const parts = contour(potential, v, box);
		b.path(parts.map(([p, q]) => `M${P(p).map(f1).join(' ')}L${P(q).map(f1).join(' ')}`).join(''), 'fis-equipotencial');
	}
	for (const m of d.imanes ?? []) {
		const a = rad(m.angulo ?? 0);
		const half = (m.largo ?? 2) / 2;
		const wide = (m.ancho ?? 0.6) / 2;
		const go = (/** @type {number} */ s, /** @type {number} */ t) => P([m.en[0] + Math.cos(a) * s - Math.sin(a) * t, m.en[1] + Math.sin(a) * s + Math.cos(a) * t]);
		// El norte, en el extremo hacia el que apunta el ángulo.
		const poles = [half * 0.85, -half * 0.85].map((s, i) => ({ en: [m.en[0] + Math.cos(a) * s, m.en[1] + Math.sin(a) * s], q: i ? -1 : 1 }));
		if (m.lineas) for (const line of fieldLines(poles, m.lineas, box, 0.12)) fieldLine(line);
		b.line([go(0, -wide), go(half, -wide), go(half, wide), go(0, wide)], 'fis-iman-norte', { layer: 'over', close: true });
		b.line([go(0, -wide), go(-half, -wide), go(-half, wide), go(0, wide)], 'fis-iman-sur', { layer: 'over', close: true });
		for (const [name, s] of /** @type {[string, number][]} */ ([['N', half / 2], ['S', -half / 2]])) {
			const [x, y] = go(s, 0);
			b.text(name, x, y + 5, 'middle', 'fis-nombre');
		}
	}
	for (const s of d.superficies ?? []) {
		if (s.radio) b.circle(X(s.centro[0]), Y(s.centro[1]), s.radio * u, 'fis-superficie');
		else b.rect(X(s.de[0]), Y(s.a[1]), (s.a[0] - s.de[0]) * u, (s.a[1] - s.de[1]) * u, 'fis-superficie');
		if (s.nombre) b.text(s.nombre, ...(/** @type {[number, number]} */ (P(s.rotulo ?? (s.radio ? [s.centro[0] + s.radio * 0.8, s.centro[1] + s.radio * 0.8] : s.a)))), 'start', 'fis-nota', 13);
	}
	for (const p of d.placas ?? []) {
		const [from, to] = [P(p.de), P(p.a)];
		b.line([from, to], 'fis-placa');
		const n = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 26));
		const flat = Math.abs(to[1] - from[1]) < 1;
		const out = (p.fuera ?? 1) * 11;
		if (p.signo) for (let i = 0; i < n; i++) {
			const t = (i + 0.5) / n;
			b.text(p.signo === '+' ? '+' : '−', from[0] + (to[0] - from[0]) * t + (flat ? 0 : out), from[1] + (to[1] - from[1]) * t + (flat ? -out : 0) + 5, 'middle', 'fis-signo');
		}
		if (p.nombre) b.beside(p.nombre, to[0], to[1], p.lado ?? 'n', 10, 'fis-nombre');
	}
	for (const w of d.hilos ?? []) {
		const [x, y] = P(w.en);
		check(w.en, 'un hilo');
		for (const r of w.circulos ?? []) {
			b.circle(x, y, r * u, 'fis-campo');
			// Con la corriente hacia fuera, el campo gira en sentido contrario a las agujas del reloj.
			const out = w.sentido === 'sale';
			for (const a of [0.8, 0.8 + Math.PI]) b.head(x + r * u * Math.cos(a), y + r * u * Math.sin(a), a + (out ? -Math.PI / 2 : Math.PI / 2), 'fis-punta fis-punta-campo', 8);
		}
		b.circle(x, y, 9, 'fis-hilo', 'over');
		if (w.sentido === 'sale') b.circle(x, y, 2.6, 'fis-pieza-llena', 'over');
		else if (w.sentido === 'entra') b.path(`M${f1(x - 5)} ${f1(y - 5)}l10 10m0-10l-10 10`, 'fis-pieza-linea', [], 'over');
		if (w.nombre) b.beside(w.nombre, x, y, w.lado ?? 'n', 14, 'fis-nombre');
	}
	for (const s of d.solenoides ?? []) {
		// Visto de lado: las vueltas de delante, con la corriente hacia arriba o hacia abajo.
		const n = s.vueltas ?? 8;
		const gap = s.largo / n;
		const r = s.radio;
		const lean = gap * 0.35;
		if (s.nucleo) b.rect(X(s.de[0] - gap * 0.6), Y(s.de[1] + r * 0.72), (s.largo + gap * 1.2) * u, r * 1.44 * u, 'fis-metal', 'under', 2);
		for (let i = 0; i < n; i++) {
			const x = s.de[0] + gap * (i + 0.5);
			b.line([P([x - lean, s.de[1] - r]), P([x + lean, s.de[1] + r])], 'fis-vuelta');
			if (i < n - 1) b.line([P([x + lean, s.de[1] + r]), P([x + gap - lean, s.de[1] - r])], 'fis-vuelta-detras', { layer: 'under' });
			if (s.corriente && i % 2 === 0) {
				const up = s.corriente === 'arriba';
				const [hx, hy] = P([x + (up ? 0.25 : -0.25) * lean, s.de[1] + (up ? 0.25 : -0.25) * r]);
				b.head(hx, hy, Math.atan2(up ? -2 * r : 2 * r, up ? 2 * lean : -2 * lean), 'fis-punta fis-b', 9);
			}
		}
	}
	for (const s of d.espiras ?? []) {
		const [x0, y0] = P([s.de[0], s.a[1]]);
		const [w, h] = [(s.a[0] - s.de[0]) * u, (s.a[1] - s.de[1]) * u];
		b.rect(x0, y0, w, h, 'fis-espira', 'main', 3);
		if (s.corriente) {
			const k = s.corriente === 'horario' ? 0 : Math.PI;
			b.head(x0 + w / 2 + (k ? -5 : 5), y0, k, 'fis-punta fis-b', 11);
			b.head(x0 + w / 2 + (k ? 5 : -5), y0 + h, k + Math.PI, 'fis-punta fis-b', 11);
		}
		if (s.nombre) b.text(s.nombre, x0 + w / 2, y0 - 10, 'middle', 'fis-corriente');
	}
	for (const c of d.circulos ?? []) {
		// Una espira circular vista de frente, o una trayectoria; con `desde` y `hasta`, un arco con su flecha.
		const [cx, cy] = P(c.centro);
		const r = c.radio * u;
		const cls = c.clase === 'cable' ? 'fis-espira' : c.clase === 'campo' ? 'fis-campo' : 'fis-trayectoria';
		if (c.desde === undefined) {
			b.circle(cx, cy, r, cls);
			for (const a of c.sentido ? [-Math.PI / 2, Math.PI / 2] : []) b.head(cx + r * Math.cos(a) + (c.sentido === 'horario' ? 5 : -5) * (a < 0 ? 1 : -1), cy + r * Math.sin(a), (a < 0 ? 0 : Math.PI) + (c.sentido === 'horario' ? 0 : Math.PI), 'fis-punta fis-b', 11);
		} else {
			const [a, z] = [rad(c.desde), rad(c.hasta)];
			const points = Array.from({ length: 41 }, (_, i) => a + ((z - a) * i) / 40).map((t) => [cx + r * Math.cos(t), cy - r * Math.sin(t)]);
			b.line(points, cls);
			const [p, q] = [points[38], points[40]];
			b.head(q[0], q[1], Math.atan2(q[1] - p[1], q[0] - p[0]), c.clase === 'cable' ? 'fis-punta fis-b' : 'fis-punta fis-c', 10);
		}
	}
	for (const s of d.segmentos ?? []) {
		const [p, q] = [P(s.de), P(s.a)];
		b.line([p, q], s.clase === 'cable' ? 'fis-espira' : s.clase === 'barra' ? 'fis-barra' : s.clase === 'linea' ? 'fis-linea' : 'fis-guia');
		if (s.nombre) b.beside(s.nombre, ...(/** @type {[number, number]} */ (mid(p, q))), s.lado ?? 'n', s.clase === 'barra' ? 12 : 9, 'fis-texto');
		if (s.corriente) {
			const [x, y] = [p[0] + (q[0] - p[0]) * 0.35, p[1] + (q[1] - p[1]) * 0.35];
			b.head(x, y, Math.atan2(q[1] - p[1], q[0] - p[0]), 'fis-punta fis-b', 11);
			b.beside(s.corriente, x, y, s.lado ?? 'n', 12, 'fis-corriente');
		}
	}
	for (const s of d.cotas ?? []) {
		const [p, q] = [P(s.de), P(s.a)];
		b.arrow(p, q, 'gris', { both: true, size: 7 });
		b.beside(s.nombre, ...(/** @type {[number, number]} */ (mid(p, q))), s.lado ?? 's', 8);
	}
	if (d.ejes) {
		const o = P(d.ejes.en ?? [0, 0]);
		const [ax, ay] = [P([box[2], 0])[0], P([0, box[3]])[1]];
		b.arrow([X(box[0]), o[1]], [ax, o[1]], 'gris', { size: 7 });
		b.arrow([o[0], Y(box[1])], [o[0], ay], 'gris', { size: 7 });
		b.text('x', ax - 3, o[1] + 16);
		b.text('y', o[0] - 11, ay + 8);
	}
	for (const c of charges) {
		check(c.en, 'una carga');
		const [x, y] = P(c.en);
		const r = size(c) * u;
		b.circle(x, y, r, c.sinSigno ? 'fis-forma' : c.q > 0 ? 'fis-positiva' : c.q < 0 ? 'fis-negativa' : 'fis-forma', 'over');
		const k = Math.min(r * 0.5, 6);
		if (c.q && !c.sinSigno) b.path(`M${f1(x - k)} ${f1(y)}h${f1(2 * k)}${c.q > 0 ? `M${f1(x)} ${f1(y - k)}v${f1(2 * k)}` : ''}`, 'fis-signo-carga', [], 'over');
		if (c.nombre) b.beside(c.nombre, x, y, c.lado ?? 'n', r + 6, 'fis-nombre');
	}
	for (const p of d.puntos ?? []) {
		check(p.en, 'un punto');
		b.circle(X(p.en[0]), Y(p.en[1]), 3.2, 'fis-nudo', 'over');
		if (p.nombre) b.beside(p.nombre, X(p.en[0]), Y(p.en[1]), p.lado ?? 'n', 9, 'fis-nombre');
	}
	for (const a of d.angulos ?? []) {
		const [cx, cy] = P(a.centro);
		const r = (a.radio ?? 0.6) * u;
		const points = Array.from({ length: 21 }, (_, i) => rad(a.desde + ((a.hasta - a.desde) * i) / 20)).map((t) => [cx + r * Math.cos(t), cy - r * Math.sin(t)]);
		b.line(points, 'fis-linea');
		const m = rad((a.desde + a.hasta) / 2);
		b.text(a.nombre, cx + (r + 13) * Math.cos(m), cy - (r + 13) * Math.sin(m) + 5);
	}
	for (const v of d.vectores ?? []) {
		const end = [v.en[0] + v.v[0], v.en[1] + v.v[1]];
		b.arrow(P(v.en), P(end), v.color ?? 'a', { dashed: v.discontinuo });
		if (v.nombre) b.beside(v.nombre, ...(/** @type {[number, number]} */ (P(end))), v.lado ?? (Math.abs(v.v[0]) >= Math.abs(v.v[1]) ? (v.v[0] > 0 ? 'e' : 'o') : v.v[1] > 0 ? 'n' : 's'), 8, 'fis-nombre');
	}
	for (const t of d.textos ?? []) b.beside(t.texto, ...(/** @type {[number, number]} */ (P(t.en))), t.lado ?? '', 0, 'fis-nota', 13);
	for (const [px, py] of marks) {
		if (b.boxes.some(([x0, y0, x1, y1]) => px > x0 - 6 && px < x1 + 6 && py > y0 - 6 && py < y1 + 6)) continue;
		if (field.sentido === 'entra') b.path(`M${f1(px - 4)} ${f1(py - 4)}l8 8m0-8l-8 8`, 'fis-campo', [], 'under');
		else b.circle(px, py, 2.4, 'fis-campo-punto', 'under');
	}
	return b.svg(b.say(d.descripcion));
}
