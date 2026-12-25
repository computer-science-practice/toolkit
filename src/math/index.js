// @ts-check
// Fórmulas matemáticas con KaTeX, en notación LaTeX entre dólares: `$\frac{a}{b}$` dentro del
// texto y `$$ … $$` en un bloque aparte. Un dólar normal se escribe `\$`.
//
// Se convierten en HTML al compilar (con MathML para los lectores de pantalla): el navegador no
// ejecuta nada, solo carga la hoja de estilos de KaTeX (`styles/math.css`). Una fórmula mal
// escrita hace fallar la compilación, con el archivo donde está.
//
// - En el contenido (.md y .mdx), un plugin de Sätteri, el procesador de Markdown de Astro, que
//   se registra con `mathIntegration`, igual que los enlaces a conceptos.
// - En los textos que vienen de datos (fichas de concepto, ejercicios), `renderMathText`.

import katex from 'katex';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ESCAPES = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });

/** @param {string} value */
const escapeHtml = (value) => value.replace(/[&<>"]/g, (character) => ESCAPES[character]);

/**
 * Convierte una fórmula LaTeX en HTML.
 * @param {string} tex
 * @param {{ display?: boolean; where?: string }} [options] `display`: en un bloque aparte;
 *   `where`: dónde está, para el mensaje de error.
 */
export function renderMath(tex, { display = false, where } = {}) {
	try {
		return katex.renderToString(tex, { displayMode: display, throwOnError: true, output: 'htmlAndMathml' });
	} catch (error) {
		const reason = error instanceof Error ? error.message : String(error);
		throw new Error(`Fórmula no válida${where ? ` en ${where}` : ''}: $${tex}$\n${reason}`);
	}
}

/** Código entre acentos graves (sus dólares no son fórmulas: `viajes$barrio`), un dólar escapado (`\$`) o `$…$` sin dólares
 * escapados dentro. */
const INLINE = /`[^`\n]*`|\\\$|\$((?:\\\$|[^$])+?)\$/g;

/**
 * Parte un texto en trozos de texto y fórmulas (`$…$`). `\$` es un dólar normal, y el código entre acentos graves se queda como está.
 * @param {string} text
 * @returns {{ type: 'text' | 'math'; value: string }[]}
 */
export function splitMath(text) {
	/** @type {{ type: 'text' | 'math'; value: string }[]} */
	const pieces = [];
	let buffer = '';
	let last = 0;
	for (const match of text.matchAll(INLINE)) {
		const start = /** @type {number} */ (match.index);
		buffer += text.slice(last, start);
		last = start + match[0].length;
		if (match[1] === undefined) {
			buffer += match[0].replaceAll('\\$', '$');
			continue;
		}
		if (buffer) pieces.push({ type: 'text', value: buffer });
		buffer = '';
		pieces.push({ type: 'math', value: match[1].trim() });
	}
	buffer += text.slice(last);
	if (buffer) pieces.push({ type: 'text', value: buffer });
	return pieces;
}

/**
 * Convierte un texto plano con fórmulas (`$…$`) en HTML: el texto se escapa y cada fórmula pasa
 * por KaTeX. Sin fórmulas, es el mismo texto escapado.
 * @param {string} text
 * @param {{ where?: string; format?: (html: string) => string }} [options] `format`: qué hacer
 *   con cada trozo de texto ya escapado (p. ej. negrita y cursiva).
 */
export function renderMathText(text, { where, format = (html) => html } = {}) {
	return splitMath(text)
		.map((piece) => (piece.type === 'math' ? renderMath(piece.value, { where }) : format(escapeHtml(piece.value))))
		.join('');
}

/**
 * Texto de una fórmula para donde no cabe HTML (descripciones, atributos): quita los dólares.
 * @param {string} text
 */
export function plainMathText(text) {
	return splitMath(text)
		.map((piece) => piece.value)
		.join('');
}

/**
 * Plugin de Sätteri: una fábrica que se llama una vez por documento. En los .mdx, el HTML de
 * KaTeX se entrega como `raw` para que se convierta en JSX; en los .md, como nodo `html`.
 * @param {{ root: string }} options
 */
export function satteriMath({ root }) {
	/** @param {{ fileURL: URL | undefined }} factory */
	return ({ fileURL }) => {
		const path = fileURL ? relative(root, fileURLToPath(fileURL)) : undefined;
		const mdx = Boolean(path?.endsWith('.mdx'));
		/** @param {string} html */
		const node = (html) => (mdx ? { raw: html, mdxExpressions: false } : { type: 'html', value: html });
		return {
			name: 'csp-math',
			/**
			 * @param {any} math
			 * @param {any} ctx
			 */
			inlineMath(math, ctx) {
				ctx.replaceNode(math, node(renderMath(math.value, { where: path })));
			},
			/**
			 * @param {any} math
			 * @param {any} ctx
			 */
			math(math, ctx) {
				ctx.replaceNode(math, node(renderMath(math.value, { display: true, where: path })));
			},
		};
	};
}

/** Integración de Astro que activa las fórmulas en el procesador de Markdown (Sätteri). */
export function mathIntegration() {
	return {
		name: 'csp-math',
		hooks: {
			/** @param {any} options */
			async 'astro:config:setup'({ config, logger }) {
				const { isSatteriProcessor } = await import('@astrojs/markdown-satteri');
				const processor = config.markdown?.processor;
				if (!processor || !isSatteriProcessor(processor)) {
					logger.warn('El procesador de Markdown no es Sätteri: las fórmulas $…$ no se transforman.');
					return;
				}
				processor.options.features = { ...processor.options.features, math: true };
				processor.options.mdastPlugins.push(satteriMath({ root: fileURLToPath(config.root) }));
			},
		},
	};
}
