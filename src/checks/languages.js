// @ts-check
// Que todo esté en los dos idiomas. Si falta una página en inglés, Starlight muestra la española sin
// avisar al compilar; si falta un texto de la interfaz, sale la clave o el texto en español.
// Los textos de fichas y ejercicios ya los comprueban sus esquemas (campos `es` y `en`).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const LOCALES = ['es', 'en'];

/** Archivos de una carpeta (con sus subcarpetas), con la ruta relativa en formato web. */
function files(/** @type {string} */ dir, /** @type {(path: string) => boolean} */ skip = () => false) {
	/** @type {string[]} */
	const found = [];
	const walk = (/** @type {string} */ folder) => {
		for (const name of readdirSync(folder)) {
			const path = join(folder, name);
			const rel = relative(dir, path).split(sep).join('/');
			if (skip(rel)) continue;
			if (statSync(path).isDirectory()) walk(path);
			else found.push(rel);
		}
	};
	if (existsSync(dir)) walk(dir);
	return found.sort();
}

/**
 * Páginas de Starlight que solo están en un idioma. El español es el idioma raíz (`docs/…`) y el
 * inglés va en `docs/en/…`; `.md` y `.mdx` cuentan igual.
 * @param {string} root Carpeta del repositorio.
 * @returns {{ page: string, missing: 'es' | 'en' }[]}
 */
export function untranslatedPages(root) {
	const docs = join(root, 'src/content/docs');
	const page = (/** @type {string} */ path) => path.replace(/\.mdx?$/, '');
	const isPage = (/** @type {string} */ path) => /\.mdx?$/.test(path);
	const es = new Set(files(docs, (path) => path === 'en').filter(isPage).map(page));
	const en = new Set(files(join(docs, 'en')).filter(isPage).map(page));
	return [
		...[...es].filter((path) => !en.has(path)).map((path) => ({ page: path, missing: /** @type {const} */ ('en') })),
		...[...en].filter((path) => !es.has(path)).map((path) => ({ page: path, missing: /** @type {const} */ ('es') })),
	];
}

/** Claves de un objeto JSON, con las anidadas como `a.b.c`. */
function keys(/** @type {unknown} */ value, prefix = '') {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return [prefix];
	return Object.entries(value).flatMap(([key, inner]) => keys(inner, prefix ? `${prefix}.${key}` : key));
}

/**
 * Claves de traducción que solo están en un idioma: en cada carpeta de `src` con `es.json` y
 * `en.json`, las claves que tiene uno y no el otro.
 * @param {string} root Carpeta del repositorio.
 * @returns {{ file: string, key: string, missing: 'es' | 'en' }[]}
 */
export function untranslatedKeys(root) {
	const src = join(root, 'src');
	const folders = new Set(
		files(src, (path) => path.includes('node_modules'))
			.filter((path) => /(^|\/)(es|en)\.json$/.test(path))
			.map((path) => path.replace(/(^|\/)(es|en)\.json$/, '')),
	);
	/** @type {{ file: string, key: string, missing: 'es' | 'en' }[]} */
	const problems = [];
	for (const folder of folders) {
		const [es, en] = LOCALES.map((locale) => {
			const path = join(src, folder, `${locale}.json`);
			return new Set(existsSync(path) ? keys(JSON.parse(readFileSync(path, 'utf8'))) : []);
		});
		const file = (/** @type {string} */ locale) => ['src', folder, `${locale}.json`].filter(Boolean).join('/');
		for (const key of es) if (!en.has(key)) problems.push({ file: file('en'), key, missing: 'en' });
		for (const key of en) if (!es.has(key)) problems.push({ file: file('es'), key, missing: 'es' });
	}
	return problems;
}
