// @ts-check
// Lo común de las figuras de física: un lienzo que crece hacia los cuatro lados, flechas y textos con subíndices.
import { escape, pick, textWidth } from '../../figures/uml/text.js';

const MARGIN = 10;
export const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10 + 0;

/**
 * Un texto de una figura, con subíndices y superíndices: `R_1`, `V_{AB}`, `10^{-3}`. Una letra suelta (con su subíndice, si lo
 * lleva) va en cursiva, como en las fórmulas.
 * @param {string} text
 */
export function rich(text) {
	const parts = text.split(/(_\{[^}]*\}|_[A-Za-z0-9]|\^\{[^}]*\}|\^[A-Za-z0-9])/);
	let html = '';
	let back = 0;
	const move = (/** @type {number} */ dy) => (dy ? ` dy="${dy}"` : '');
	parts.forEach((part, i) => {
		if (!part) return;
		if (i % 2) {
			const down = part[0] === '_';
			const inner = part.slice(1).replace(/[{}]/g, '');
			const shift = down ? 4 : -6;
			html += `<tspan${move(shift - back)} font-size="72%">${escape(inner.replace('-', '−'))}</tspan>`;
			back = shift;
		} else {
			// En cursiva, cada letra que es una magnitud: sola o delante de su subíndice.
			const pieces = part.split(/((?<![\p{L}\d])[\p{L}](?![\p{L}\d]))/u);
			pieces.forEach((piece, j) => {
				if (!piece) return;
				const italic = j % 2 && !(/\($/.test(pieces[j - 1] ?? '') && /^\)/.test(pieces[j + 1] ?? '')) && !(piece === 'X' && /ray/.test(text)) && (!/[ΩyoaeuYOA°]/.test(piece) || (/^[A-Za-z]$/.test(piece) && (text.length === 1 || /×/.test(text)))) && !/\d\s*$/.test(pieces[j - 1] ?? '');
				if (italic || back) html += `<tspan${move(-back)}${italic ? ' font-style="italic"' : ''}>${escape(piece)}</tspan>`;
				else html += escape(piece);
				back = 0;
			});
		}
	});
	return html;
}

/** Ancho aproximado de un texto con subíndices. */
export const richWidth = (/** @type {string} */ text, size = 14) => textWidth(text.replace(/[_^]\{([^}]*)\}|[_^](.)/g, (_, a, b) => (a ?? b).replace(/./g, 'i') + (a ?? b).slice(0, Math.ceil((a ?? b).length / 2)).replace(/./g, 'i')), { size });

/** El texto para leer en voz alta: sin los signos de los subíndices. */
export const plain = (/** @type {string} */ text) => text.replace(/[_^]\{([^}]*)\}|_(.)/g, (_, a, b) => a ?? b);

/** Un lienzo. Las capas se pintan en orden: `under`, `main`, `over`. @param {'es' | 'en'} lang */
export function board(lang) {
	/** @type {Record<string, string[]>} */
	const layers = { under: [], main: [], over: [] };
	let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
	const grow = (/** @type {number} */ x, /** @type {number} */ y) => {
		x0 = Math.min(x0, x);
		x1 = Math.max(x1, x);
		y0 = Math.min(y0, y);
		y1 = Math.max(y1, y);
	};
	const say = (/** @type {string | number} */ text) => pick(String(text), lang).replace(/(^|[\s(=])-(?=[\p{L}\d])/gu, '$1−');
	/** Lo que ocupa cada texto: `[x0, y0, x1, y1]`. @type {number[][]} */
	const boxes = [];
	const self = {
		grow,
		say,
		lang,
		boxes,
		add(/** @type {string} */ element, layer = 'main') {
			layers[layer].push(element);
		},
		/** Una línea de varios tramos. */
		line(/** @type {number[][]} */ points, cls = 'fis-linea', { layer = 'main', close = false } = {}) {
			for (const [x, y] of points) grow(x, y);
			self.add(`<path class="${cls}" d="M${points.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L')}${close ? 'Z' : ''}"/>`, layer);
		},
		/** Una curva SVG cualquiera; hay que decir hasta dónde llega. */
		path(/** @type {string} */ d, cls = 'fis-linea', /** @type {number[][]} */ reach = [], layer = 'main') {
			for (const [x, y] of reach) grow(x, y);
			self.add(`<path class="${cls}" d="${d}"/>`, layer);
		},
		circle(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, cls = 'fis-forma', layer = 'main') {
			grow(x - r, y - r);
			grow(x + r, y + r);
			self.add(`<circle class="${cls}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/>`, layer);
		},
		rect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, cls = 'fis-forma', layer = 'main', rx = 0) {
			grow(x, y);
			grow(x + w, y + h);
			self.add(`<rect class="${cls}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"${rx ? ` rx="${rx}"` : ''}/>`, layer);
		},
		/** Una punta de flecha llena, con el pico en `[x, y]` y mirando hacia `angle` (radianes, con la y hacia abajo). */
		head(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ angle, cls = 'fis-punta', size = 10) {
			const wing = (/** @type {number} */ turn) => `${f1(x - size * Math.cos(angle + turn))} ${f1(y - size * Math.sin(angle + turn))}`;
			grow(x, y);
			self.add(`<path class="${cls}" d="M${f1(x)} ${f1(y)}L${wing(0.42)}L${wing(-0.42)}Z"/>`, 'over');
		},
		/** Una flecha recta. `color`: `a` (por defecto), `b`, `c` o `d`. */
		arrow(/** @type {number[]} */ from, /** @type {number[]} */ to, color = 'a', { dashed = false, both = false, size = 10 } = {}) {
			const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
			const cut = size * 0.8;
			const end = [to[0] - cut * Math.cos(angle), to[1] - cut * Math.sin(angle)];
			const start = both ? [from[0] + cut * Math.cos(angle), from[1] + cut * Math.sin(angle)] : from;
			self.line([start, end], `fis-flecha fis-${color}${dashed ? ' fis-discontinua' : ''}`, { layer: 'over' });
			self.head(to[0], to[1], angle, `fis-punta fis-${color}`, size);
			if (both) self.head(from[0], from[1], angle + Math.PI, `fis-punta fis-${color}`, size);
		},
		/** Un texto. `anchor`: start, middle o end. */
		text(/** @type {string | number} */ text, /** @type {number} */ x, /** @type {number} */ y, anchor = 'middle', cls = 'fis-texto', size = 14) {
			const t = say(text);
			if (!t) return;
			const w = richWidth(t, size);
			const left = anchor === 'start' ? x : anchor === 'middle' ? x - w / 2 : x - w;
			grow(left, y - size * 0.85);
			grow(left + w, y + size * 0.35);
			boxes.push([left, y - size * 0.8, left + w, y + size * 0.3]);
			self.add(`<text class="${cls} fis-halo" x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}"${size === 14 ? '' : ` font-size="${size}"`}>${rich(t)}</text>`, 'over');
		},
		/** Un texto al lado de un punto: `n`, `ne`, `e`, `se`, `s`, `so`, `o` o `no`. */
		beside(/** @type {string | number} */ text, /** @type {number} */ x, /** @type {number} */ y, side = 'n', gap = 10, cls = 'fis-texto', size = 14) {
			const dx = /e$/.test(side) ? 1 : /o$/.test(side) ? -1 : 0;
			const dy = /^n/.test(side) ? -1 : /^s/.test(side) ? 1 : 0;
			const k = dx && dy ? 0.75 : 1;
			self.text(text, x + dx * gap * k, y + dy * gap * k + (dy < 0 ? 0 : dy > 0 ? size * 0.75 : size * 0.35), dx > 0 ? 'start' : dx < 0 ? 'end' : 'middle', cls, size);
		},
		/** El SVG, con su descripción. */
		svg(/** @type {string} */ text) {
			const [left, top] = [Math.floor(x0 - MARGIN), Math.floor(y0 - MARGIN)];
			const width = Math.ceil(x1 + MARGIN) - left;
			const height = Math.ceil(y1 + MARGIN) - top;
			const svg = `<svg class="fis" role="img" aria-label="${escape(text)}" width="${width}" height="${height}" style="--ancho:${width}px" viewBox="${left} ${top} ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${layers.under.join('')}${layers.main.join('')}${layers.over.join('')}</svg>`;
			return { svg, text, width, height };
		},
	};
	return self;
}
/** @typedef {ReturnType<typeof board>} Board */
