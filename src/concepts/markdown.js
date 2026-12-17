// @ts-check
// Enlaces a conceptos con sintaxis de tipo wiki: `[[leyes-de-morgan]]` o
// `[[leyes-de-morgan|De Morgan]]`; de otra asignatura, `[[asignatura/id]]`.
//
// Al compilar, cada enlace se convierte en un enlace a la ficha con los datos de la ventanita
// (nombre, definición y fórmula). Si la ficha no existe, la compilación falla: así no hay
// enlaces rotos. Los conceptos de otra asignatura se enlazan sin ventanita (de momento no se
// comprueban).
//
// Es un plugin de Sätteri, el procesador de Markdown de Astro; se registra con
// `conceptLinksIntegration`, igual que Starlight registra los suyos.

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { conceptHref, parseReference } from './links.js';
import { CONCEPTS_DIR } from './schema.js';
import { renderMathText } from '../math/index.js';
import { renderCardText } from './card-text.js';

const LINK = /\[\[([^[\]|]+?)(?:\|([^[\]]+?))?\]\]/g;
// Un enlace cuyo texto lleva código o una fórmula, `[[puntero|El tipo `int *`]]`, llega partido en varios
// nodos: uno que termina con el principio del enlace, los de dentro y uno que empieza con el final.
const OPENING = /\[\[([^[\]|]+?)\|([^[\]]*)$/;
const CLOSING = /^([^[\]]*)\]\]/;

/**
 * Fichas de la asignatura, leídas del disco (los plugins no tienen acceso a las colecciones).
 * @param {string} root Raíz del proyecto.
 * @returns {Map<string, any>}
 */
export function loadConcepts(root) {
	const dir = join(root, CONCEPTS_DIR);
	/** @type {string[]} */
	let files = [];
	try {
		files = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
	} catch {
		return new Map();
	}
	return new Map(files.map((name) => [name.replace(/\.ya?ml$/, ''), parse(readFileSync(join(dir, name), 'utf8'))]));
}

/**
 * Idioma de un archivo de contenido: los de `docs/en/` son en inglés.
 * @param {string | undefined} path
 * @returns {'es' | 'en'}
 */
export function langOf(path) {
	return path?.includes(`${sep}docs${sep}en${sep}`) ? 'en' : 'es';
}

/**
 * Parte un texto en trozos de texto y enlaces a conceptos (nodos mdast). Devuelve `null` si no
 * hay ningún enlace.
 * @param {string} value
 * @param {{ lang: 'es' | 'en'; subject: string; concepts: Map<string, any>; path?: string }} context
 * @returns {any[] | null}
 */
export function splitConceptLinks(value, context) {
	if (!value.includes('[[')) return null;
	/** @type {any[]} */
	const pieces = [];
	let last = 0;
	for (const match of value.matchAll(LINK)) {
		const [whole, reference, label] = match;
		const start = /** @type {number} */ (match.index);
		if (start > last) pieces.push({ type: 'text', value: value.slice(last, start) });
		pieces.push(conceptLink(reference.trim(), label?.trim(), context));
		last = start + whole.length;
	}
	if (pieces.length === 0) return null;
	if (last < value.length) pieces.push({ type: 'text', value: value.slice(last) });
	return pieces;
}

/**
 * Lo mismo con los hijos de un nodo, si algún enlace ocupa varios. Devuelve `null` si no hay ninguno así.
 * @param {readonly any[]} children
 * @param {{ lang: 'es' | 'en'; subject: string; concepts: Map<string, any>; path?: string }} context
 * @returns {any[] | null}
 */
export function joinConceptLinks(children, context) {
	/** @type {any[]} */
	const result = [];
	const queue = [...children];
	let found = false;
	const text = (/** @type {string} */ value) => (value === '' ? [] : [{ type: 'text', value }]);
	while (queue.length > 0) {
		const node = queue.shift();
		const opening = node.type === 'text' ? node.value.match(OPENING) : null;
		const end = opening ? queue.findIndex((next) => next.type === 'text' && /[[\]]/.test(next.value)) : -1;
		const closing = end >= 0 ? queue[end].value.match(CLOSING) : null;
		if (!opening || !closing) {
			result.push(...((node.type === 'text' && splitConceptLinks(node.value, context)) || [node]));
			continue;
		}
		found = true;
		const before = node.value.slice(0, opening.index);
		result.push(...(splitConceptLinks(before, context) ?? text(before)));
		const inside = queue.splice(0, end + 1).slice(0, -1);
		result.push(conceptLink(opening[1].trim(), [...text(opening[2].trimStart()), ...inside, ...text(closing[1].trimEnd())], context));
		// Lo que va detrás puede abrir otro enlace.
		queue.unshift(...text(closing.input.slice(closing[0].length)));
	}
	return found ? result : null;
}

/**
 * @param {string} reference
 * @param {string | any[] | undefined} label Texto del enlace, o sus nodos.
 * @param {{ lang: 'es' | 'en'; subject: string; concepts: Map<string, any>; path?: string }} context
 */
function conceptLink(reference, label, { lang, subject, concepts, path }) {
	const { subject: other, id } = parseReference(reference);
	const url = conceptHref(reference, lang, subject);
	const children = (/** @type {string} */ name) => (Array.isArray(label) ? label : [{ type: 'text', value: label ?? name }]);

	if (other && other !== subject) {
		return {
			type: 'link',
			url,
			children: children(id),
			data: { hProperties: { class: 'csp-concept' } },
		};
	}

	const concept = concepts.get(id);
	if (!concept) {
		throw new Error(`[[${reference}]]${path ? ` en ${path}` : ''}: no existe la ficha ${CONCEPTS_DIR}/${id}.yaml`);
	}
	// La definición y la fórmula van ya en HTML (con sus fórmulas $…$ pasadas por KaTeX).
	const where = `${CONCEPTS_DIR}/${id}.yaml`;
	return {
		type: 'link',
		url,
		children: children(concept.nombre[lang]),
		data: {
			hProperties: {
				class: 'csp-concept',
				'data-concept-name': concept.nombre[lang],
				'data-concept-definition': renderCardText(concept.definicion[lang], { where }),
				...(concept.formula ? { 'data-concept-formula': renderMathText(concept.formula, { where }) } : {}),
			},
		},
	};
}

/**
 * Plugin de Sätteri: una fábrica que se llama una vez por documento.
 * @param {{ subject: string; root: string }} options
 */
export function satteriConceptLinks({ subject, root }) {
	/** @param {{ fileURL: URL | undefined }} factory */
	return ({ fileURL }) => {
		const path = fileURL ? relative(root, fileURLToPath(fileURL)) : undefined;
		const context = { lang: langOf(path), subject, concepts: loadConcepts(root), path };
		// Nodos ya resueltos enteros, porque tenían un enlace repartido entre varios hijos.
		const done = new WeakSet();
		return {
			name: 'csp-concept-links',
			/**
			 * @param {any} node
			 * @param {any} ctx
			 */
			text(node, ctx) {
				const parent = ctx.parent(node);
				if (parent?.type === 'link' || done.has(parent)) return;
				const children = parent.children.length > 1 ? joinConceptLinks(parent.children, context) : null;
				if (children) {
					done.add(parent);
					ctx.setProperty(parent, 'children', children);
					return;
				}
				const pieces = splitConceptLinks(node.value, context);
				if (pieces) ctx.replaceNode(node, pieces);
			},
		};
	};
}

/**
 * Integración de Astro que añade el plugin al procesador de Markdown (Sätteri).
 * @param {string} subject Slug de la asignatura.
 */
export function conceptLinksIntegration(subject) {
	return {
		name: 'csp-concept-links',
		hooks: {
			/** @param {any} options */
			async 'astro:config:setup'({ config, logger }) {
				const { isSatteriProcessor } = await import('@astrojs/markdown-satteri');
				const processor = config.markdown?.processor;
				if (!processor || !isSatteriProcessor(processor)) {
					logger.warn('El procesador de Markdown no es Sätteri: los enlaces [[concepto]] no se transforman.');
					return;
				}
				processor.options.mdastPlugins.push(satteriConceptLinks({ subject, root: fileURLToPath(config.root) }));
			},
		},
	};
}
