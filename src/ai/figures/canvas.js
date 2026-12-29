// @ts-check
// El lienzo de las figuras de IA: el de las de física, sin poner en cursiva los nombres de los nodos.
import { escape, textWidth } from '../../figures/uml/text.js';
import { board, f1 } from '../../physics/figures/board.js';

export { f1, textWidth };

/** Un número o un texto, con el signo menos de verdad y coma decimal si es un número. @param {string | number} value */
export const show = (value) => (typeof value === 'number' ? String(value).replace('.', ',') : value).replace(/(^|[\s(=;])-(?=[\d∞])/g, '$1−');

/** @param {'es' | 'en'} lang */
export function canvas(lang) {
	const b = board(lang);
	return {
		...b,
		/** Un texto a secas, centrado en vertical sobre `y`. @param {string | number} value */
		label(value, /** @type {number} */ x, /** @type {number} */ y, { anchor = 'middle', cls = 'fis-texto', size = 14, bold = false } = {}) {
			const text = show(typeof value === 'number' ? value : b.say(value));
			if (!text) return;
			const w = textWidth(text, { size, bold });
			const left = anchor === 'start' ? x : anchor === 'middle' ? x - w / 2 : x - w;
			b.grow(left, y - size * 0.6);
			b.grow(left + w, y + size * 0.6);
			b.add(`<text class="${cls} fis-halo" x="${f1(x)}" y="${f1(y + size * 0.35)}" text-anchor="${anchor}"${size === 14 ? '' : ` font-size="${size}"`}>${escape(text)}</text>`, 'over');
		},
	};
}
/** @typedef {ReturnType<typeof canvas>} Canvas */
