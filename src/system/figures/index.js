// @ts-check
// Figuras de los sistemas operativos, dibujadas al compilar (ver `schema.js`): el árbol de procesos, los archivos en el disco y
// las esperas entre procesos. Los colores, en `styles/digital.css`.
import { boxEdge, canvas, MARGIN } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

/** @typedef {'es' | 'en'} Lang */
const sayer = (/** @type {Lang} */ lang) => (/** @type {string | undefined} */ t) => (t === undefined ? '' : pick(String(t), lang));
const wide = (/** @type {string} */ t, size = 13) => textWidth(t, { size });
/** @param {number} x @param {number} y @param {number} w @param {number} h @param {string} cls */
const box = (x, y, w, h, cls, r = 0) => `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''}/>`;

/** @param {any} d @param {Lang} lang */
function drawTree(d, lang) {
	const say = sayer(lang);
	const es = lang === 'es';
	const c = canvas();
	const [GAP, STEP] = [18, 76];
	/** @type {string[]} */
	const told = [];
	/** Coloca un proceso y a sus hijos. @param {any} n @param {number} x @param {number} depth @returns {{ cx: number; right: number }} */
	const put = (n, x, depth) => {
		const [name, note] = [say(n.nombre), say(n.nota)];
		const w = Math.max(44, wide(name) + 22, wide(note, 12) + 16);
		const h = note ? 42 : 30;
		const kids = n.hijos ?? [];
		if (kids.length) told.push(`${name}${note ? ` (${note})` : ''} ${es ? 'crea' : 'creates'} ${kids.map((/** @type {any} */ k) => `${say(k.nombre)}${k.nota ? ` (${say(k.nota)})` : ''}`).join(', ')}`);
		// Los hijos de un proceso con un nombre largo se centran debajo de él.
		const span = (/** @type {any} */ m) => {
			const own = Math.max(44, wide(say(m.nombre)) + 22, wide(say(m.nota), 12) + 16);
			const all = (m.hijos ?? []).reduce((/** @type {number} */ s, /** @type {any} */ k) => s + span(k) + GAP, -GAP);
			return Math.max(own, all);
		};
		const total = span(n);
		const y = MARGIN + depth * STEP;
		let at = x + (total - Math.max(0, kids.reduce((/** @type {number} */ s, /** @type {any} */ k) => s + span(k) + GAP, -GAP))) / 2;
		const centers = kids.map((/** @type {any} */ k) => {
			const { cx, right } = put(k, at, depth + 1);
			at = right + GAP;
			return cx;
		});
		const cx = centers.length ? (centers[0] + centers[centers.length - 1]) / 2 : x + total / 2;
		for (const kx of centers) {
			const to = [kx, y + STEP];
			const from = [cx, y + h];
			c.line([from, to]);
			c.arrow(to, [to[0] - from[0], to[1] - from[1]]);
		}
		c.over.push(box(cx - w / 2, y, w, h, `dig-celda dig-tono-${n.tono ?? 0}`, 8));
		c.grow(cx + w / 2, y + h);
		c.label(name, cx, y + 19, 'middle', 'dig-senal', 13);
		if (note) c.label(note, cx, y + 35, 'middle', 'dig-nota', 12);
		return { cx, right: x + total };
	};
	put(d.raiz, MARGIN, 0);
	return c.svg(d.descripcion ? say(d.descripcion) : `${es ? 'Árbol de procesos' : 'Process tree'}. ${told.length ? told.join('. ') : say(d.raiz.nombre)}.`);
}

/** @param {any} d @param {Lang} lang */
function drawFile(d, lang) {
	const say = sayer(lang);
	const es = lang === 'es';
	const c = canvas();
	const H = 26;
	const inodeName = (/** @type {string} */ n) => `${es ? 'Inodo' : 'Inode'} ${n}`;
	const names = d.carpetas.flatMap((/** @type {any} */ f) => f.entradas.map((/** @type {any} */ e) => say(e[0])));
	const nameW = Math.max(0, ...names.map((/** @type {string} */ n) => wide(n) + 18));
	const numW = Math.max(34, ...d.carpetas.flatMap((/** @type {any} */ f) => f.entradas.map((/** @type {any} */ e) => wide(e[1]) + 16)));
	const heads = Math.max(0, ...d.carpetas.map((/** @type {any} */ f) => wide(say(f.nombre), 14)));
	const left = d.carpetas.length ? Math.max(nameW + numW, heads) : 0;
	const inodeX = MARGIN + (left ? left + 56 : 0);
	const inodeW = Math.max(...d.inodos.map((/** @type {any} */ i) => Math.max(wide(inodeName(i.n), 14) + 20, ...i.datos.map((/** @type {string} */ t) => wide(say(t), 12) + 20))));
	const blockX = inodeX + inodeW + 50;
	/** @type {Record<string, number>} */
	const mid = {};
	let y = MARGIN;
	for (const i of d.inodos) {
		const h = 26 + i.datos.length * 17 + (i.datos.length ? 4 : 0);
		const tall = Math.max(h, i.bloques.length * (H + 4) - 4);
		const top = y + (tall - h) / 2;
		c.over.push(box(inodeX, top, inodeW, h, `dig-celda dig-tono-${i.tono ?? 0}`, 6));
		c.label(inodeName(i.n), inodeX + inodeW / 2, top + 18, 'middle', 'dig-nombre', 14);
		i.datos.forEach((/** @type {string} */ t, /** @type {number} */ k) => c.label(say(t), inodeX + inodeW / 2, top + 37 + k * 17, 'middle', 'dig-nota', 12));
		c.grow(inodeX + inodeW, top + h);
		mid[i.n] = top + h / 2;
		const bw = Math.max(44, ...i.bloques.map((/** @type {string} */ b) => wide(say(b)) + 18));
		const start = y + (tall - (i.bloques.length * (H + 4) - 4)) / 2;
		i.bloques.forEach((/** @type {string} */ b, /** @type {number} */ k) => {
			const by = start + k * (H + 4);
			c.over.push(box(blockX, by, bw, H, `dig-celda dig-tono-${i.tono ?? 0}`));
			c.label(say(b), blockX + bw / 2, by + H / 2 + 5, 'middle', 'dig-senal', 13);
			const [from, to] = [[inodeX + inodeW, mid[i.n]], [blockX, by + H / 2]];
			c.line([from, to]);
			c.arrow(to, [to[0] - from[0], to[1] - from[1]]);
			c.grow(blockX + bw, by + H);
		});
		y += tall + 18;
	}
	const tall = d.carpetas.reduce((/** @type {number} */ s, /** @type {any} */ f) => s + 24 + f.entradas.length * H + 16, -16);
	let fy = MARGIN + Math.max(0, (y - 18 - MARGIN - tall) / 2);
	for (const f of d.carpetas) {
		c.label(say(f.nombre), MARGIN, fy + 14, 'start', 'dig-nombre', 14);
		fy += 24;
		for (const [name, n] of f.entradas) {
			c.over.push(box(MARGIN, fy, nameW, H, 'dig-celda dig-tono-0'), box(MARGIN + nameW, fy, numW, H, 'dig-celda dig-tono-0'));
			c.label(say(name), MARGIN + 8, fy + H / 2 + 5, 'start', 'dig-senal', 13);
			c.label(n, MARGIN + nameW + numW / 2, fy + H / 2 + 5, 'middle', 'dig-senal', 13);
			c.grow(MARGIN + nameW + numW, fy + H);
			if (n in mid) {
				const [from, to] = [[MARGIN + nameW + numW, fy + H / 2], [inodeX, mid[n]]];
				c.line([from, to]);
				c.arrow(to, [to[0] - from[0], to[1] - from[1]]);
			}
			fy += H;
		}
		fy += 16;
	}
	const folders = d.carpetas.map((/** @type {any} */ f) => `${say(f.nombre)}: ${f.entradas.map((/** @type {any} */ e) => `${say(e[0])} → ${es ? 'inodo' : 'inode'} ${e[1]}`).join(', ')}`);
	const inodes = d.inodos.map((/** @type {any} */ i) => `${inodeName(i.n)}${i.datos.length ? ` (${i.datos.map(say).join(', ')})` : ''}${i.bloques.length ? `: ${es ? 'bloques' : 'blocks'} ${i.bloques.map(say).join(', ')}` : ''}`);
	return c.svg(d.descripcion ? say(d.descripcion) : `${[...folders, ...inodes].join('. ')}.`);
}

/** @param {any} d @param {Lang} lang */
function drawWaits(d, lang) {
	const say = sayer(lang);
	const es = lang === 'es';
	const c = canvas();
	const names = [...Object.keys(d.procesos), ...Object.keys(d.recursos)];
	const size = Math.max(46, ...names.map((n) => wide(say(n), 14) + 20));
	const [W, H] = [size + 58, 88];
	/** @type {Record<string, { cx: number; cy: number; w: number; h: number; round: boolean }>} */
	const at = {};
	for (const [n, [x, y]] of Object.entries(d.procesos)) at[n] = { cx: MARGIN + size / 2 + x * W, cy: MARGIN + 23 + y * H, w: size, h: 46, round: true };
	for (const [n, r] of Object.entries(d.recursos)) at[n] = { cx: MARGIN + size / 2 + r.en[0] * W, cy: MARGIN + 23 + r.en[1] * H, w: size, h: r.copias > 1 ? 46 : 36, round: false };
	for (const [n, p] of Object.entries(at)) {
		c.over.push(p.round ? `<ellipse class="dig-celda dig-tono-1" cx="${p.cx}" cy="${p.cy}" rx="${p.w / 2}" ry="${p.h / 2}"/>` : box(p.cx - p.w / 2, p.cy - p.h / 2, p.w, p.h, 'dig-celda dig-tono-0'));
		const copies = d.recursos[n]?.copias ?? 1;
		c.label(say(n), p.cx, p.cy + (copies > 1 ? -1 : 5), 'middle', 'dig-nombre', 14);
		if (copies > 1) for (let k = 0; k < copies; k++) c.over.push(`<circle class="dig-union" cx="${p.cx + (k - (copies - 1) / 2) * 11}" cy="${p.cy + 12}" r="3.2"/>`);
		c.grow(p.cx + p.w / 2, p.cy + p.h / 2);
	}
	const edge = (/** @type {any} */ p, /** @type {number[]} */ to) => {
		if (!p.round) return boxEdge(p, to);
		const [dx, dy] = [to[0] - p.cx, to[1] - p.cy];
		const k = 1 / Math.hypot(dx / (p.w / 2), dy / (p.h / 2));
		return [p.cx + dx * k, p.cy + dy * k];
	};
	const both = (/** @type {string} */ a, /** @type {string} */ b) => d.arcos.some((/** @type {any} */ [x, y]) => x === b && y === a);
	for (const [a, b] of d.arcos) {
		const [p, q] = [at[a], at[b]];
		// Dos flechas entre los mismos, una para cada lado, van separadas.
		const len = Math.hypot(q.cx - p.cx, q.cy - p.cy) || 1;
		const off = both(a, b) ? 8 : 0;
		const move = [(-(q.cy - p.cy) / len) * off, ((q.cx - p.cx) / len) * off];
		const [from, to] = [edge(p, [q.cx, q.cy]), edge(q, [p.cx, p.cy])].map(([x, y]) => [x + move[0], y + move[1]]);
		c.line([from, to]);
		c.arrow(to, [to[0] - from[0], to[1] - from[1]]);
	}
	const told = d.arcos.map((/** @type {any} */ [a, b]) => (a in d.procesos ? (b in d.procesos ? `${say(a)} ${es ? 'espera a' : 'waits for'} ${say(b)}` : `${say(a)} ${es ? 'pide' : 'asks for'} ${say(b)}`) : `${say(b)} ${es ? 'tiene' : 'holds'} ${say(a)}`));
	const copies = Object.entries(d.recursos).filter(([, r]) => r.copias > 1).map(([n, r]) => (es ? `De ${say(n)} hay ${r.copias}` : `There are ${r.copias} of ${say(n)}`));
	return c.svg(d.descripcion ? say(d.descripcion) : `${[...copies, ...told].join('. ')}.`);
}

const DRAW = /** @type {Record<string, (diagram: any, lang: Lang) => { svg: string; text: string; width: number; height: number }>} */ ({ procesos: drawTree, archivo: drawFile, esperas: drawWaits });

export const SYSTEM_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {Lang} lang */
export const drawSystemFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
