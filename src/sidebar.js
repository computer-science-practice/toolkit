// @ts-check
// Menú lateral de las asignaturas. Solo usa Node: se puede probar sin Astro.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * @typedef {object} SubjectPart
 * @property {{ es: string; en: string }} label Nombre del bloque en los dos idiomas.
 * @property {number[]} topics Números de los temas del bloque, en orden.
 */

/**
 * Entradas del menú de una sección. Sin bloques, o si la sección no tiene páginas de tema, se
 * generan solas desde su carpeta; con bloques, la portada de la sección va primero y después un
 * grupo por bloque con los temas que existen. Nada, si la sección aún no tiene ninguna página.
 * @param {string} section
 * @param {SubjectPart[]} parts
 * @param {string} docs Carpeta del contenido en español.
 */
export function sectionItems(section, parts, docs) {
	if (!existsSync(resolve(docs, section))) return [];
	const exists = (/** @type {number} */ n) =>
		['.md', '.mdx'].some((ext) => existsSync(resolve(docs, section, `tema-${n}${ext}`)));
	const groups = parts
		.map((part) => ({
			label: part.label.es,
			translations: { en: part.label.en },
			items: part.topics.filter(exists).map((n) => ({ slug: `${section}/tema-${n}` })),
		}))
		.filter((group) => group.items.length > 0);
	if (groups.length === 0) return [{ autogenerate: { directory: section } }];
	return [{ slug: section }, ...groups];
}

/**
 * Entrada del menú de una sección de una sola página: un enlace con el nombre de la sección, o
 * nada si la asignatura aún no tiene esa página.
 * @param {string} section
 * @param {{ label: string; translations: Record<string, string> }} names
 * @param {string} docs Carpeta del contenido en español.
 */
export function pageItem(section, names, docs) {
	const exists = ['.md', '.mdx', '/index.md', '/index.mdx'].some((ext) => existsSync(resolve(docs, `${section}${ext}`)));
	return exists ? [{ ...names, slug: section }] : [];
}
