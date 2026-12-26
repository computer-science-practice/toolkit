// @ts-check
// Textos de ejemplo (un correo, un acta, un párrafo): se ven en un recuadro, con sus saltos de línea. Admiten
// **negrita** y *cursiva*. Los usan `Texto.astro`, las figuras de los ejercicios y el ejercicio de escribir. También se carga
// en el navegador: no puede importar nada que solo sirva al compilar.

const ESCAPES = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });
const escapeHtml = (/** @type {string} */ value) => value.replace(/[&<>"]/g, (character) => ESCAPES[character]);

/** Palabras de un texto: lo que hay entre espacios, si lleva alguna letra o cifra. @param {string} value */
export const countWords = (value) => value.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** Quita las marcas de negrita, cursiva, código y enlaces a conceptos. @param {string} value */
export const plain = (value) =>
	value
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
		.replace(/\*\*(.+?)\*\*/g, '$1')
		.replace(/(^|[^*])\*([^*\s][^*\n]*?)\*/g, '$1$2')
		.replace(/`([^`]+)`/g, '$1');

/**
 * El recuadro con un texto.
 * @param {string} value
 * @param {{ title?: string; lang?: string }} [options] `lang`, el idioma del texto, que puede no ser el de la página.
 */
export function textHtml(value, { title, lang = 'es' } = {}) {
	const paragraphs = escapeHtml(value.trim())
		.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
		.replace(/(^|[^*])\*([^*\s][^*\n]*?)\*/g, '$1<em>$2</em>')
		.split(/\n[ \t]*\n/)
		.map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
		.join('');
	return `<figure class="csp-text not-content">${title ? `<figcaption>${escapeHtml(title)}</figcaption>` : ''}<blockquote lang="${lang}">${paragraphs}</blockquote></figure>`;
}
