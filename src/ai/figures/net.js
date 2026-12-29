// @ts-check
// Redes neuronales: capas de neuronas, conexiones con sus pesos y sesgos.
import { canvas, show, textWidth } from './canvas.js';

const TEXTS = {
	es: { net: 'Red neuronal.', layer: 'Capa', weights: 'Pesos', bias: 'Sesgos', values: 'Valores', to: 'a' },
	en: { net: 'Neural network.', layer: 'Layer', weights: 'Weights', bias: 'Biases', values: 'Values', to: 'to' },
};

/** @param {any} d @param {'es' | 'en'} lang */
export function drawNet(d, lang) {
	const c = canvas(lang);
	const t = TEXTS[lang];
	const [column, row] = [d.separacion ?? 130, d.fila ?? 62];
	const tall = Math.max(...d.capas.map((/** @type {string[]} */ layer) => layer.length));
	const names = d.capas.map((/** @type {string[]} */ layer) => layer.map((name) => c.say(name)));
	const radius = Math.max(18, ...names.flat().map((/** @type {string} */ name) => textWidth(name) / 2 + 6));
	const at = (/** @type {number} */ layer, /** @type {number} */ i) => [layer * (column + 2 * radius - 36), (i + (tall - d.capas[layer].length) / 2) * row];
	const strong = new Set(d.resalta ?? []);
	const has = (/** @type {string} */ key) => {
		const [l, i] = key.split('.').map(Number);
		if (names[l]?.[i] === undefined) throw new Error(`No existe la neurona ${key}.`);
		return [l, i];
	};
	const weights = Object.entries(d.pesos ?? {});
	for (const [key] of weights) {
		const [from, to] = key.split('-');
		const [l] = has(from);
		has(`${l + 1}.${to}`);
	}
	for (let l = 0; l + 1 < names.length; l++)
		names[l].forEach((/** @type {string} */ _, /** @type {number} */ i) =>
			names[l + 1].forEach((/** @type {string} */ __, /** @type {number} */ j) => {
				if (names[l][i] === '…' || names[l + 1][j] === '…') return;
				const [a, b] = [at(l, i), at(l + 1, j)];
				const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
				const [dx, dy] = [radius * Math.cos(angle), radius * Math.sin(angle)];
				const key = `${l}.${i}-${j}`;
				c.line([[a[0] + dx, a[1] + dy], [b[0] - dx, b[1] - dy]], `ia-rama${strong.has(key) ? ' ia-fuerte' : ''}`, { layer: 'under' });
				const weight = d.pesos?.[key];
				// El peso, cerca de la neurona de la que sale: en medio se cruzan las conexiones.
				const k = names[l].length > 1 && names[l + 1].length > 1 ? 0.3 : 0.5;
				if (weight !== undefined) c.label(weight, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, { size: 13, cls: 'ia-peso' });
			}),
		);
	names.forEach((/** @type {string[]} */ layer, /** @type {number} */ l) => {
		layer.forEach((name, i) => {
			const [x, y] = at(l, i);
			const key = `${l}.${i}`;
			if (name !== '…') c.circle(x, y, radius, `fis-forma${strong.has(key) ? ' ia-marcado' : ''}`);
			c.label(name, x, y, { cls: `ia-nombre${strong.has(key) ? ' ia-dentro' : ''}` });
			const bias = d.sesgos?.[key];
			if (bias !== undefined) c.label(bias, x, y - radius - 9, { size: 12, cls: 'ia-sesgo' });
			const value = d.valores?.[key];
			if (value !== undefined) c.label(value, l === 0 ? x - radius - 6 : l === names.length - 1 ? x + radius + 6 : x, l === 0 || l === names.length - 1 ? y : y + radius + 10, { size: 13, cls: 'ia-nota', anchor: l === 0 ? 'end' : l === names.length - 1 ? 'start' : 'middle' });
		});
		if (d.notas?.[l]) c.label(d.notas[l], at(l, 0)[0], (tall - 1) * row + radius + 26, { size: 13, cls: 'fis-nota' });
	});
	const part = (/** @type {string} */ title, /** @type {any} */ items) => items && `${title}: ${Object.entries(items).map(([key, v]) => `${key.includes('-') ? `${names[+key[0]][+key.split('-')[0].split('.')[1]]} ${t.to} ${names[+key[0] + 1][+key.split('-')[1]]}` : names[+key.split('.')[0]][+key.split('.')[1]]} ${show(typeof v === 'string' ? c.say(v) : /** @type {number} */ (v))}`).join('; ')}.`;
	const text = [d.descripcion ? c.say(d.descripcion) : t.net, ...names.map((/** @type {string[]} */ layer, /** @type {number} */ l) => `${t.layer} ${l + 1}${d.notas?.[l] ? ` (${c.say(d.notas[l])})` : ''}: ${layer.join(', ')}.`), part(t.weights, d.pesos), part(t.bias, d.sesgos), part(t.values, d.valores)].filter(Boolean).join(' ');
	return c.svg(text);
}
