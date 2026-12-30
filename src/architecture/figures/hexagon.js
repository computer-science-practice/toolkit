// @ts-check
// Arquitectura hexagonal (`tipo: hexagono`, ver `schema.js`): los puertos, dentro del borde; los adaptadores, fuera.
import { canvas, MARGIN, wrap } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

const WORDS = {
	es: { title: 'Arquitectura hexagonal.', core: 'En el centro', in: 'Puertos de entrada', out: 'Puertos de salida', by: 'adaptador', calls: 'Las flechas dicen quién llama a quién.', knows: 'Las flechas dicen quién conoce a quién: todas van hacia el centro.' },
	en: { title: 'Hexagonal architecture.', core: 'In the centre', in: 'Inbound ports', out: 'Outbound ports', by: 'adapter', calls: 'The arrows show who calls whom.', knows: 'The arrows show who knows whom: all of them point to the centre.' },
};

/** @param {any} d @param {'es' | 'en'} lang */
export function drawHexagon(d, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string} */ text) => pick(text, lang);
	const c = canvas();
	const side = (/** @type {any[]} */ list) => list.map((p) => ({ port: wrap(say(p.puerto), 92, 13), adapter: wrap(say(p.adaptador), 104, 13), strong: Boolean(p.resalta) }));
	const [left, right] = [side(d.entrada), side(d.salida)];
	const width = (/** @type {string[]} */ lines, size = 13) => Math.max(...lines.map((l) => textWidth(l, { size })));
	const boxWidth = (/** @type {any[]} */ list) => Math.max(76, ...list.map((p) => width(p.adapter) + 18));
	const portWidth = (/** @type {any[]} */ list) => Math.max(...list.map((p) => width(p.port)));
	const core = wrap(say(d.centro), 92);
	const coreWidth = width(core, 15);
	const rows = Math.max(left.length, right.length);
	const step = Math.max(58, ...[...left, ...right].map((p) => Math.max(p.port.length, p.adapter.length) * 16 + 28));
	const height = Math.max(150, rows * step + 40);
	const [wl, wr, pl, pr] = [boxWidth(left), boxWidth(right), portWidth(left), portWidth(right)];
	const gap = 34;
	const x0 = MARGIN + wl + gap; // el vértice izquierdo del hexágono queda más adentro que los puertos
	const x1 = x0 + pl + coreWidth + pr + 66;
	const [top, bottom] = [MARGIN, MARGIN + height];
	const cut = 26;
	const middle = (top + bottom) / 2;
	c.back(`<path class="arq-hexagono" d="M${x0 + cut} ${top}H${x1 - cut}L${x1} ${middle}L${x1 - cut} ${bottom}H${x0 + cut}L${x0} ${middle}z"/>`);
	c.grow(x1, bottom);
	/** El borde del hexágono a una altura. */
	const edge = (/** @type {number} */ y) => (cut * Math.abs(y - middle)) / (height / 2);
	const coreX = x0 + pl + 33 + coreWidth / 2;
	core.forEach((line, i) => c.label(line, coreX, middle + 5 + (i - (core.length - 1) / 2) * 19, 'middle', 'arq-centro', 15));
	const arrow = (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ y) => {
		const s = Math.sign(to - from);
		c.over.push(`<path class="arq-llamada" d="M${from} ${y}H${to - 8 * s}"/><path class="arq-punta" d="M${to} ${y}l${-10 * s} -5v10z"/>`);
	};
	/** @param {any[]} list @param {boolean} inbound */
	const place = (list, inbound) => list.forEach((p, i) => {
		const y = Math.round(middle + (i - (list.length - 1) / 2) * step);
		const border = Math.round(inbound ? x0 + edge(y) : x1 - edge(y));
		const s = inbound ? 1 : -1;
		const w = inbound ? wl : wr;
		const near = inbound ? MARGIN + wl : x1 + gap; // el lado del adaptador que mira al hexágono
		const h = p.adapter.length * 16 + 14;
		c.over.push(`<rect class="arq-pieza arq-adaptador${p.strong ? ' arq-fuerte' : ''}" x="${inbound ? MARGIN : near}" y="${y - h / 2}" width="${w}" height="${h}" rx="6"/>`);
		p.adapter.forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, near - (s * w) / 2, y + 5 + (k - (p.adapter.length - 1) / 2) * 16, 'middle', 'arq-texto'));
		c.over.push(`<circle class="arq-puerto" cx="${border}" cy="${y}" r="6"/>`);
		p.port.forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, border + 12 * s, y + 5 + (k - (p.port.length - 1) / 2) * 16, inbound ? 'start' : 'end', 'arq-texto'));
		if (inbound || d.flechas === 'dependencias') arrow(near, border - 6 * s, y);
		else arrow(border + 6, near, y);
		c.grow(inbound ? border : near + w, y + h / 2);
	});
	place(left, true);
	place(right, false);
	const list = (/** @type {string} */ title, /** @type {any[]} */ ports) => `${title}: ${ports.map((p) => `${p.port.join(' ')} (${t.by}: ${p.adapter.join(' ')})`).join('; ')}.`;
	return c.svg([d.descripcion ? say(d.descripcion) : t.title, `${t.core}: ${core.join(' ')}.`, list(t.in, left), list(t.out, right), d.flechas === 'dependencias' ? t.knows : t.calls].join(' '));
}
