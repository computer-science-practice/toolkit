// Ancho aproximado de un texto en la letra de la interfaz. Se calcula al compilar, donde no hay
// navegador que lo mida, así que tira un poco a lo ancho.
const NARROW = /[ijl.,:;|!'()[\]{} ]/;
const WIDE = /[mwMW@—…]/;
const UPPER = /[A-ZÁÉÍÓÚÑ0-9_=<>*+]/;

/** @param {string} text @param {{ size?: number; bold?: boolean }} [options] */
export function textWidth(text, { size = 14, bold = false } = {}) {
	let units = 0;
	for (const char of text) units += NARROW.test(char) ? 0.33 : WIDE.test(char) ? 0.9 : UPPER.test(char) ? 0.65 : 0.55;
	return Math.ceil(units * size * (bold ? 1.07 : 1));
}

/** @param {string} text */
export const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Un texto en los dos idiomas, "español|inglés"; sin barra, vale para los dos. @param {string} text @param {string} lang */
export function pick(text, lang) {
	const [es, en = es] = text.split('|');
	return lang === 'en' ? en : es;
}
