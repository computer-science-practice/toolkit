// @ts-check
// Textos de una ficha (definición, ejemplo y errores): admiten fórmulas `$…$` y código entre comillas invertidas.
import { plainMathText, renderMathText } from '../math/index.js';

const ESCAPES = /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });

/** En HTML. @param {string} text @param {{ where?: string }} [options] */
export const renderCardText = (text, options) =>
	text
		.split(/`([^`]+)`/)
		.map((part, index) => (index % 2 === 1 ? `<code>${part.replace(/[&<>"]/g, (character) => ESCAPES[character])}</code>` : renderMathText(part, options)))
		.join('');

/** Para donde no cabe HTML: sin dólares ni comillas invertidas. @param {string} text */
export const plainCardText = (text) =>
	text
		.split(/`([^`]+)`/)
		.map((part, index) => (index % 2 === 1 ? part : plainMathText(part)))
		.join('');
