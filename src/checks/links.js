// @ts-check
// Enlaces rotos en la web compilada (`dist`). Se comprueba el HTML final, no el Markdown: así
// entran también los enlaces que ponen los componentes y los `[[concepto]]`, sea cual sea el
// procesador de Markdown.
//
// Solo se comprueban los enlaces internos (los que empiezan por la base de la web, o relativos):
// que la página exista y, si llevan `#ancla`, que la página tenga un elemento con ese `id`.
// También que no quede ningún `[[concepto|texto]]` sin convertir a la vista.
// Los enlaces externos y los de otras webs del proyecto (otra asignatura, la portada) se saltan.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

const ENTITIES = /** @type {Record<string, string>} */ ({ '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' });
const decode = (/** @type {string} */ text) => text.replace(/&(amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity]);

/** Páginas HTML de una carpeta, con su ruta relativa en formato web (`ejercicios/tema-1/index.html`). */
function htmlFiles(/** @type {string} */ dir) {
	/** @type {string[]} */
	const files = [];
	const walk = (/** @type {string} */ folder) => {
		for (const name of readdirSync(folder)) {
			const path = join(folder, name);
			if (statSync(path).isDirectory()) walk(path);
			else if (name.endsWith('.html')) files.push(relative(dir, path).split(sep).join('/'));
		}
	};
	walk(dir);
	return files.sort();
}

/** Enlaces (`<a href>`) e identificadores (`id`) de una página. */
export function linksAndIds(/** @type {string} */ html) {
	const links = [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((match) => decode(match[1]));
	const ids = new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((match) => decode(match[1])));
	return { links, ids };
}

/** Enlaces a conceptos que se han quedado sin convertir, fuera del código. */
export function rawConceptLinks(/** @type {string} */ html) {
	const visible = html.replace(/<(script|style|pre)\b.*?<\/\1>/gs, '').replace(/<[^>]*>/g, '');
	return [...new Set([...visible.matchAll(/\[\[[a-z0-9-]+(?:\/[a-z0-9-]+)?\|/g)].map((match) => match[0]))];
}

/**
 * Archivo de `dist` al que lleva una ruta de la web, o `null` si no existe.
 * @param {string} dir
 * @param {string} path Ruta sin la base, sin `/` inicial (`ejercicios/tema-1/`).
 */
function target(dir, path) {
	const clean = decodeURIComponent(path);
	const candidates = clean === '' || clean.endsWith('/') ? [`${clean}index.html`] : [clean, `${clean}/index.html`, `${clean}.html`];
	return candidates.find((candidate) => existsSync(join(dir, candidate)) && statSync(join(dir, candidate)).isFile()) ?? null;
}

/**
 * Enlaces internos rotos de una web compilada.
 * @param {string} dir Carpeta compilada (`dist`).
 * @param {string} [base] Base de la web (`/logica/`, o `/` en la portada).
 * @returns {{ page: string, href: string, problem: 'page' | 'anchor' | 'raw' }[]}
 */
export function brokenLinks(dir, base = '/') {
	const root = base.endsWith('/') ? base : `${base}/`;
	const pages = htmlFiles(dir);
	/** @type {Map<string, Set<string>>} */
	const idsOf = new Map();
	const ids = (/** @type {string} */ file) => {
		if (!idsOf.has(file)) idsOf.set(file, linksAndIds(readFileSync(join(dir, file), 'utf8')).ids);
		return /** @type {Set<string>} */ (idsOf.get(file));
	};
	/** @type {{ page: string, href: string, problem: 'page' | 'anchor' | 'raw' }[]} */
	const broken = [];
	for (const page of pages) {
		const html = readFileSync(join(dir, page), 'utf8');
		broken.push(...rawConceptLinks(html).map((href) => ({ page, href, problem: /** @type {const} */ ('raw') })));
		const { links } = linksAndIds(html);
		for (const href of new Set(links)) {
			if (href === '' || /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) continue;
			const [pathPart, anchor] = href.split('#', 2);
			const path = pathPart.split('?')[0];
			let file;
			if (path === '') file = page;
			else {
				const absolute = path.startsWith('/') ? path : posix.join('/', root, posix.dirname(page), path) + (path.endsWith('/') ? '/' : '');
				if (!absolute.startsWith(root) && `${absolute}/` !== root) continue;
				file = target(dir, absolute.slice(root.length));
			}
			if (!file) broken.push({ page, href, problem: 'page' });
			else if (anchor && file.endsWith('.html') && !ids(file).has(decodeURIComponent(anchor))) broken.push({ page, href, problem: 'anchor' });
		}
	}
	return broken;
}
