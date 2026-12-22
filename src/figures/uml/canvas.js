// @ts-check
// Lo común de los diagramas de casos de uso, de actividades y de estados: líneas, puntas de flecha,
// textos y el SVG final, que crece hasta donde llega lo dibujado. Los de clases (`classes.js`) van aparte.
import { escape, textWidth } from './text.js';

export const MARGIN = 10;

/** Parte un texto en líneas de como mucho `max` píxeles, y también donde haya un salto de línea. */
export function wrap(/** @type {string} */ text, /** @type {number} */ max, size = 14) {
	/** @type {string[]} */
	const lines = [];
	for (const paragraph of text.split('\n')) {
		let current = '';
		for (const word of paragraph.split(' ')) {
			const next = current ? `${current} ${word}` : word;
			if (current && textWidth(next, { size }) > max) {
				lines.push(current);
				current = word;
			} else current = next;
		}
		lines.push(current);
	}
	return lines;
}

const r = (/** @type {number} */ n) => Math.round(n * 10) / 10;
const pt = (/** @type {number[]} */ p) => `${r(p[0])},${r(p[1])}`;

export function canvas() {
	/** @type {string[]} */
	const under = [];
	/** @type {string[]} */
	const over = [];
	let maxX = 0;
	let maxY = 0;
	const grow = (/** @type {number} */ x, /** @type {number} */ y) => {
		maxX = Math.max(maxX, x);
		maxY = Math.max(maxY, y);
	};
	return {
		over,
		grow,
		/** Lo que va debajo de todo (los carriles, por ejemplo). */
		back(/** @type {string} */ element) {
			under.unshift(element);
		},
		/** Hasta dónde llega lo dibujado. */
		size() {
			return { maxX, maxY };
		},
		/** Una línea de varios tramos; `dashed`, discontinua. */
		line(/** @type {number[][]} */ points, dashed = false) {
			under.push(`<polyline class="uml-line" points="${points.map(pt).join(' ')}"${dashed ? ' stroke-dasharray="6 5"' : ''}/>`);
			for (const [x, y] of points) grow(x, y);
		},
		/** Un texto pequeño (o con `cls`, otro estilo) que hace crecer el dibujo si se sale. */
		label(/** @type {string} */ text, /** @type {number} */ x, /** @type {number} */ y, anchor = 'start', cls = 'uml-label', size = 13) {
			if (!text) return;
			over.push(`<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}">${escape(text)}</text>`);
			const w = textWidth(text, { size });
			const left = anchor === 'start' ? x : anchor === 'middle' ? x - w / 2 : x - w;
			grow(left + w, y + 4);
		},
		/** Punta de flecha abierta en `to`, para una línea que llega en la dirección `[dx, dy]`. */
		arrow(/** @type {number[]} */ to, /** @type {number[]} */ [dx, dy]) {
			const len = Math.hypot(dx, dy) || 1;
			const [ux, uy] = [dx / len, dy / len];
			const [l, w] = [12, 6];
			const base = [to[0] - ux * l, to[1] - uy * l];
			over.push(`<polyline class="uml-line" points="${pt([base[0] - uy * w, base[1] + ux * w])} ${pt(to)} ${pt([base[0] + uy * w, base[1] - ux * w])}"/>`);
		},
		/** Triángulo hueco de una generalización, con la punta en `to`. */
		triangle(/** @type {number[]} */ to, /** @type {number[]} */ [dx, dy]) {
			const len = Math.hypot(dx, dy) || 1;
			const [ux, uy] = [dx / len, dy / len];
			const [l, w] = [15, 9];
			const base = [to[0] - ux * l, to[1] - uy * l];
			over.push(`<polygon class="uml-agregacion" points="${pt([base[0] - uy * w, base[1] + ux * w])} ${pt(to)} ${pt([base[0] + uy * w, base[1] - ux * w])}"/>`);
		},
		/** El SVG entero, con la descripción en texto para quien no lo ve. */
		svg(/** @type {string} */ text) {
			const width = Math.ceil(maxX + MARGIN);
			const height = Math.ceil(maxY + MARGIN);
			const svg = `<svg class="uml" role="img" aria-label="${escape(text)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${under.join('')}${over.join('')}</svg>`;
			return { svg, text, width, height };
		},
	};
}

/** Punto del borde de una elipse de centro `[cx, cy]` y semiejes `rx`, `ry`, en la dirección de `toward`. */
export function ellipseEdge(/** @type {{ cx: number; cy: number; rx: number; ry: number }} */ e, /** @type {number[]} */ toward) {
	const dx = toward[0] - e.cx;
	const dy = toward[1] - e.cy;
	const k = 1 / Math.sqrt((dx / e.rx) ** 2 + (dy / e.ry) ** 2 || 1);
	return [e.cx + dx * k, e.cy + dy * k];
}

/** Punto del borde de un rectángulo (centro y tamaño) en la dirección de `toward`. */
export function boxEdge(/** @type {{ cx: number; cy: number; w: number; h: number }} */ b, /** @type {number[]} */ toward) {
	const dx = toward[0] - b.cx;
	const dy = toward[1] - b.cy;
	const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
	return Number.isFinite(k) ? [b.cx + dx * k, b.cy + dy * k] : [b.cx, b.cy];
}
