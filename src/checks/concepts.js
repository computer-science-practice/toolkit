// @ts-check
// Que cada ficha de concepto se explique en algún apartado del contenido (`<Explica concepto="id">`),
// en los dos idiomas, y que cada `<Explica>` hable de una ficha que existe. Que no se explique dos
// veces ya lo comprueba la compilación (ver ../concepts/explained.js).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { entryLang } from '../concepts/explained.js';
import { CONCEPTS_DIR } from '../concepts/schema.js';

const EXPLAIN = /<Explica\s+concepto=(["'])([^"']+)\1/g;

/** Páginas `.md`/`.mdx` de `src/content/docs`, con su id (`en/temario/tema-1`). */
function pages(/** @type {string} */ docs) {
	/** @type {{ id: string, path: string }[]} */
	const found = [];
	const walk = (/** @type {string} */ folder) => {
		for (const name of readdirSync(folder)) {
			const path = join(folder, name);
			if (statSync(path).isDirectory()) walk(path);
			else if (/\.mdx?$/.test(name)) found.push({ id: relative(docs, path).split(sep).join('/').replace(/\.mdx?$/, ''), path });
		}
	};
	if (existsSync(docs)) walk(docs);
	return found;
}

/**
 * @param {string} root Carpeta del repositorio.
 * @returns {{ concept: string, problem: 'unexplained' | 'unknown', lang: 'es' | 'en', page?: string }[]}
 */
export function conceptProblems(root) {
	const dir = join(root, CONCEPTS_DIR);
	if (!existsSync(dir)) return [];
	const concepts = new Set(readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).map((name) => name.replace(/\.ya?ml$/, '')));
	const explained = { es: new Set(), en: new Set() };
	/** @type {{ concept: string, problem: 'unexplained' | 'unknown', lang: 'es' | 'en', page?: string }[]} */
	const problems = [];
	for (const { id, path } of pages(join(root, 'src/content/docs'))) {
		const lang = entryLang(id);
		for (const [, , concept] of readFileSync(path, 'utf8').matchAll(EXPLAIN)) {
			explained[lang].add(concept);
			if (!concepts.has(concept)) problems.push({ concept, problem: 'unknown', lang, page: id });
		}
	}
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		for (const concept of [...concepts].sort()) {
			if (!explained[lang].has(concept)) problems.push({ concept, problem: 'unexplained', lang });
		}
	}
	return problems;
}
