// @ts-check
// Textos cortos que vienen de datos (YAML) y no pasan por Markdown: enunciados, opciones,
// pistas y explicaciones de los ejercicios. Admiten lo mínimo: `código` (las fórmulas de
// Lógica), fórmulas matemáticas `$…$` (KaTeX), **negrita**, *cursiva*, [[concepto]] y párrafos
// separados por una línea en blanco. La negrita y la cursiva no pueden abarcar una fórmula `$…$`.
// Los enlaces a conceptos llevan los mismos datos de la ventanita que en el contenido.

import { renderMathText } from '../math/index.js';
import { splitConceptLinks } from './markdown.js';

/** @typedef {{ lang: 'es' | 'en'; subject: string; concepts: Map<string, any>; path?: string }} InlineContext */

const ESCAPES = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });

/** @param {string} value */
export const escapeHtml = (value) => value.replace(/[&<>"]/g, (character) => ESCAPES[character]);

/** Negrita y cursiva sobre texto ya escapado. */
const emphasis = (/** @type {string} */ html) =>
	html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');

/**
 * Convierte un texto de una línea en HTML.
 * @param {string} text
 * @param {InlineContext} context
 */
export function renderInline(text, context) {
	return text
		.split(/(`[^`]+`)/)
		.map((part) => {
			if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
				return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
			}
			const pieces = splitConceptLinks(part, context) ?? [{ type: 'text', value: part }];
			return pieces
				.map((piece) => {
					if (piece.type === 'text') return renderMathText(piece.value, { where: context.path, format: emphasis });
					const attributes = Object.entries({ href: piece.url, ...piece.data.hProperties })
						.map(([name, value]) => `${name}="${escapeHtml(String(value))}"`)
						.join(' ');
					return `<a ${attributes}>${escapeHtml(piece.children[0].value)}</a>`;
				})
				.join('');
		})
		.join('');
}

/**
 * Convierte un texto en párrafos HTML (separados por una línea en blanco).
 * @param {string} text
 * @param {InlineContext} context
 */
export function renderParagraphs(text, context) {
	return text
		.trim()
		.split(/\n\s*\n/)
		.map((paragraph) => `<p>${renderInline(paragraph.replace(/\s*\n\s*/g, ' '), context)}</p>`)
		.join('');
}
