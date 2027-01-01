// @ts-check
// El recorrido de una persona (`tipo: recorrido-persona`): una columna por fase con lo que hace, lo que piensa, cómo se siente y qué se puede mejorar.
import { canvas, MARGIN, wrap } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

const WORDS = {
	es: { journey: 'Recorrido de', goal: 'Objetivo', rows: { hace: 'Hace', piensa: 'Piensa', siente: 'Siente', mejora: 'Mejora' }, moods: ['muy mal', 'mal', 'regular', 'bien', 'muy bien'] },
	en: { journey: 'Journey of', goal: 'Goal', rows: { hace: 'Does', piensa: 'Thinks', siente: 'Feels', mejora: 'Improve' }, moods: ['very bad', 'bad', 'so-so', 'good', 'very good'] },
};

/** @param {any} d @param {'es' | 'en'} lang */
export function drawJourney(d, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string} */ v) => pick(v, lang);
	const c = canvas();
	const side = 64;
	const w = d.fases.length > 4 ? 112 : 128;
	const gap = 8;
	const at = (/** @type {number} */ i) => MARGIN + side + i * (w + gap);
	const right = at(d.fases.length - 1) + w;
	let y = MARGIN + 15;
	for (const [k, line] of [`${say(d.persona)}`, `${t.goal}: ${say(d.objetivo)}`].entries()) {
		for (const part of wrap(line, right - MARGIN, k ? 13 : 15)) {
			c.label(part, MARGIN, y, 'start', k ? 'hci-nota' : 'hci-nombre', k ? 13 : 15);
			y += 19;
		}
	}
	y += 2;
	const names = d.fases.map((/** @type {any} */ f) => wrap(say(f.nombre), w - 12));
	const head = Math.max(...names.map((/** @type {string[]} */ n) => n.length)) * 17 + 14;
	d.fases.forEach((/** @type {any} */ _, /** @type {number} */ i) => {
		c.over.push(`<path class="hci-fase" d="M${at(i)} ${y}h${w - 6}l8 ${head / 2}l-8 ${head / 2}h${-(w - 6)}l6 ${-head / 2}z"/>`);
		names[i].forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, at(i) + w / 2, y + head / 2 + 5 + (k - (names[i].length - 1) / 2) * 17, 'middle', 'hci-nombre', 14));
	});
	y += head + 10;
	for (const key of /** @type {const} */ (['hace', 'piensa', 'siente', 'mejora'])) {
		if (key !== 'siente' && !d.fases.some((/** @type {any} */ f) => f[key])) continue;
		const cells = key === 'siente' ? [] : d.fases.map((/** @type {any} */ f) => (f[key] ? wrap(key === 'piensa' ? `"${say(f[key])}"` : say(f[key]), w - 10, 12.5) : []));
		const h = key === 'siente' ? 116 : Math.max(...cells.map((/** @type {string[]} */ l) => l.length)) * 16 + 12;
		c.back(`<rect class="hci-banda${key === 'siente' ? ' hci-animo' : ''}" x="${MARGIN}" y="${y}" width="${right - MARGIN + 2}" height="${h}" rx="5"/>`);
		c.label(t.rows[key], MARGIN + 8, y + (key === 'siente' ? h / 2 + 5 : 20), 'start', 'hci-nombre', 13);
		if (key === 'siente') {
			const points = d.fases.map((/** @type {any} */ f, /** @type {number} */ i) => [at(i) + w / 2, y + 48 - f.siente * 15]);
			c.over.push(`<path class="hci-cero" d="M${MARGIN + side} ${y + 48}H${right}"/>`, `<polyline class="hci-curva" points="${points.map((/** @type {number[]} */ p) => p.join(',')).join(' ')}"/>`);
			points.forEach((/** @type {number[]} */ [px, py], /** @type {number} */ i) => {
				const mood = d.fases[i].siente;
				c.over.push(`<circle class="hci-cara" cx="${px}" cy="${py}" r="11"/><path class="hci-gesto" d="M${px - 4} ${py - 3.5}h.01M${px + 4} ${py - 3.5}h.01M${px - 5} ${py + 4 - mood * 0.8}Q${px} ${py + 4 + mood * 2.6} ${px + 5} ${py + 4 - mood * 0.8}"/>`);
				c.label(t.moods[mood + 2], px, y + 107, 'middle', 'hci-nota', 12);
			});
		} else cells.forEach((/** @type {string[]} */ lines, /** @type {number} */ i) => lines.forEach((line, k) => c.label(line, at(i) + 5, y + 20 + k * 16, 'start', 'hci-texto', 12.5)));
		y += h + 6;
		c.grow(right + 2, y);
	}
	const text = d.fases.map((/** @type {any} */ f, /** @type {number} */ i) => `${i + 1}. ${say(f.nombre)}. ${['hace', 'piensa'].filter((k) => f[k]).map((k) => `${t.rows[/** @type {'hace'} */ (k)]}: ${say(f[k])}.`).join(' ')} ${t.rows.siente}: ${t.moods[f.siente + 2]}.${f.mejora ? ` ${t.rows.mejora}: ${say(f.mejora)}.` : ''}`);
	if (textWidth(t.rows.mejora, { size: 13 }) > side) throw new Error('Recorrido: los rótulos no caben.');
	return c.svg(`${t.journey} ${say(d.persona)}. ${t.goal}: ${say(d.objetivo)}. ${text.join(' ')}`.replace(/([.?!])\./g, '$1'));
}
