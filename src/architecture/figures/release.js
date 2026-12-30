// @ts-check
// Publicar un programa: la línea de publicación (`tipo: linea-publicacion`) y la convivencia de dos versiones (`tipo: versiones`). Ver `schema.js`.
import { canvas, MARGIN, wrap } from '../../figures/uml/canvas.js';
import { pick, textWidth } from '../../figures/uml/text.js';

const WORDS = {
	es: { line: 'Línea de publicación.', states: { bien: 'bien', mal: 'falla', parado: 'no se ejecuta', manual: 'espera a una persona' }, versions: 'Dos versiones mientras se publica.', copies: 'copias', idle: 'sin usuarios', users: 'usuarios', see: 'de los usuarios ven la versión 2', version: 'versión' },
	en: { line: 'Release pipeline.', states: { bien: 'passes', mal: 'fails', parado: 'does not run', manual: 'waits for a person' }, versions: 'Two versions during a release.', copies: 'copies', idle: 'no users', users: 'users', see: 'of users see version 2', version: 'version' },
};
const MARKS = /** @type {Record<string, string>} */ ({ bien: '✓', mal: '✕', manual: '?' });

/** @param {any} d @param {'es' | 'en'} lang */
export function drawPipeline(d, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string} */ text) => pick(text, lang);
	const c = canvas();
	const steps = d.pasos.map((/** @type {any} */ p) => ({ ...p, lines: wrap(say(p.nombre), 84), notes: p.nota ? wrap(say(p.nota), 88, 12) : [] }));
	const perRow = d.porFila ?? Math.min(5, steps.length);
	if (d.tramos && steps.length > perRow) throw new Error('Línea de publicación: los tramos solo caben con una fila.');
	const w = Math.max(74, ...steps.flatMap((/** @type {any} */ s) => [...s.lines.map((/** @type {string} */ l) => textWidth(l) + 18), ...s.notes.map((/** @type {string} */ l) => textWidth(l, { size: 12 }) + 4)]));
	const h = Math.max(...steps.map((/** @type {any} */ s) => s.lines.length)) * 17 + 18;
	const gap = 20;
	const notes = Math.max(...steps.map((/** @type {any} */ s) => s.notes.length)) * 15;
	const top = MARGIN + 10 + (d.tramos ? 34 : 0);
	const place = (/** @type {number} */ i) => ({ x: MARGIN + (i % perRow) * (w + gap), y: top + Math.floor(i / perRow) * (h + notes + 34) });
	steps.forEach((/** @type {any} */ s, /** @type {number} */ i) => {
		const { x, y } = place(i);
		const state = s.estado;
		c.over.push(`<rect class="arq-pieza arq-paso${state ? ` arq-${state}` : ''}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`);
		s.lines.forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, x + w / 2, y + h / 2 + 5 + (k - (s.lines.length - 1) / 2) * 17, 'middle', `arq-nombre${state === 'parado' ? ' arq-apagado' : ''}`, 14));
		s.notes.forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, x + w / 2, y + h + 15 + k * 15, 'middle', 'arq-nota', 12));
		if (MARKS[state]) c.over.push(`<circle class="arq-marca arq-${state}" cx="${x + w - 3}" cy="${y}" r="9"/><text class="arq-marca-texto" x="${x + w - 3}" y="${y + 4.5}" text-anchor="middle">${MARKS[state]}</text>`);
		c.grow(x + w + 6, y + h);
		if (i === 0) return;
		const before = place(i - 1);
		if (before.y === y) c.over.push(`<path class="arq-llamada" d="M${before.x + w} ${y + h / 2}h${gap - 6}"/><path class="arq-punta" d="M${x} ${y + h / 2}l-10 -5v10z"/>`);
		else {
			const lane = y - 14;
			c.over.push(`<path class="arq-llamada" d="M${before.x + w / 2} ${before.y + h + (steps[i - 1].notes.length ? notes + 4 : 0)}V${lane}H${x + w / 2}V${y - 8}"/><path class="arq-punta" d="M${x + w / 2} ${y}l-5 -10h10z"/>`);
		}
	});
	for (const { nombre, desde, hasta } of d.tramos ?? []) {
		const [a, b] = [place(desde).x, place(hasta).x + w];
		const y = MARGIN + 24;
		c.over.push(`<path class="arq-trazo" d="M${a} ${y + 7}V${y}H${b}V${y + 7}"/>`);
		c.label(say(nombre), (a + b) / 2, y - 7, 'middle', 'arq-nota', 12);
	}
	const items = steps.map((/** @type {any} */ s, /** @type {number} */ i) => `${i + 1}, ${s.lines.join(' ')}${s.notes.length ? ` (${s.notes.join(' ')})` : ''}${s.estado ? ` [${/** @type {any} */ (t.states)[s.estado]}]` : ''}`);
	const spans = (d.tramos ?? []).map((/** @type {any} */ s) => `${say(s.nombre)}: ${s.desde + 1}-${s.hasta + 1}.`);
	return c.svg([d.descripcion ? say(d.descripcion) : t.line, `${items.join('; ')}.`, ...spans].join(' '));
}

/** @param {any} d @param {'es' | 'en'} lang */
export function drawVersions(d, lang) {
	const t = WORDS[lang];
	const say = (/** @type {string} */ text) => pick(text, lang);
	const c = canvas();
	const names = d.momentos.map((/** @type {any} */ m) => wrap(say(m.nombre), 104));
	const w = 104;
	const gap = 20;
	const side = Math.max(textWidth(t.copies, { size: 12 }), textWidth(t.users, { size: 12 })) + 12;
	const top = MARGIN + Math.max(...names.map((/** @type {string[]} */ n) => n.length)) * 17 + 10;
	const deep = Math.ceil(Math.max(...d.momentos.map((/** @type {any} */ m) => m.copias.length)) / 2);
	const bar = top + deep * 32 + 10;
	c.label(t.copies, MARGIN, top + 17, 'start', 'arq-nota', 12);
	c.label(t.users, MARGIN, bar + 15, 'start', 'arq-nota', 12);
	d.momentos.forEach((/** @type {any} */ m, /** @type {number} */ i) => {
		const x = MARGIN + side + i * (w + gap);
		names[i].forEach((/** @type {string} */ line, /** @type {number} */ k) => c.label(line, x + w / 2, MARGIN + 13 + k * 17, 'middle', 'arq-nombre', 14));
		m.copias.forEach((/** @type {string} */ copy, /** @type {number} */ k) => {
			const [cx, cy] = [x + (k % 2) * 54, top + Math.floor(k / 2) * 32];
			c.over.push(`<rect class="arq-version-${copy[0]}${copy.endsWith('-') ? ' arq-parado' : ''}" x="${cx}" y="${cy}" width="50" height="26" rx="5"/>`);
			c.label(`v${copy[0]}`, cx + 25, cy + 18, 'middle', `arq-v${copy[0]}`, 13);
		});
		const share = (w * m.nuevos) / 100;
		if (m.nuevos < 100) c.over.push(`<rect class="arq-version-1" x="${x}" y="${bar}" width="${w - share}" height="22"/>`);
		if (m.nuevos > 0) c.over.push(`<rect class="arq-version-2" x="${x + w - share}" y="${bar}" width="${share}" height="22"/>`);
		c.label(m.nuevos === 0 ? 'v1: 100 %' : m.nuevos === 100 ? 'v2: 100 %' : `v1: ${100 - m.nuevos} % · v2: ${m.nuevos} %`, x + w / 2, bar + 38, 'middle', 'arq-nota', 12);
		c.grow(x + w, bar + 42);
	});
	const text = d.momentos.map((/** @type {any} */ m, /** @type {number} */ i) => `${names[i].join(' ')}: ${m.copias.map((/** @type {string} */ v) => `v${v[0]}${v.endsWith('-') ? ` (${t.idle})` : ''}`).join(', ')}; ${m.nuevos} % ${t.see}.`);
	return c.svg([d.descripcion ? say(d.descripcion) : t.versions, ...text].join(' '));
}
