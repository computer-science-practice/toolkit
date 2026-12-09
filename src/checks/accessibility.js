// @ts-check
// Revisión automática de accesibilidad (axe) sobre la web compilada: una página de cada tipo, en
// los dos idiomas. Solo cuentan los problemas graves (impacto «serious» o «critical»).
//
// Necesita `playwright-core` y `axe-core`, que no son dependencias de toolkit (pesan y solo hacen
// falta aquí): el flujo de despliegue los instala aparte. Usa el Chrome del sistema.
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = /** @type {Record<string, string>} */ ({
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.woff2': 'font/woff2',
});

/**
 * Páginas que se revisan: la de inicio y la primera de cada sección (`temario/tema-1/`,
 * `conceptos/…`), en español y en inglés. Rutas sin la base.
 * @param {string} dist
 */
export function samplePages(dist) {
	/** @type {string[]} */
	const pages = [];
	for (const prefix of ['', 'en/']) {
		const folder = join(dist, prefix);
		if (!existsSync(join(folder, 'index.html'))) continue;
		pages.push(prefix);
		const sections = readdirSync(folder)
			.filter((name) => name !== 'en' && !name.startsWith('_') && statSync(join(folder, name)).isDirectory())
			.sort();
		for (const section of sections) {
			const first = firstPage(join(folder, section));
			if (first !== null) pages.push(`${prefix}${section}/${first}`);
		}
	}
	return pages;
}

/** La primera página de una sección: la primera subpágina si la hay; si no, la propia sección. */
function firstPage(/** @type {string} */ dir) {
	const children = readdirSync(dir)
		.filter((name) => statSync(join(dir, name)).isDirectory() && existsSync(join(dir, name, 'index.html')))
		.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
	if (children.length > 0) return `${children[0]}/`;
	return existsSync(join(dir, 'index.html')) ? '' : null;
}

/** Sirve `dist` bajo la base, como GitHub Pages. */
function serve(/** @type {string} */ dist, /** @type {string} */ base) {
	const server = createServer((request, response) => {
		const url = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
		let path = url.startsWith(base) ? join(dist, url.slice(base.length)) : '';
		if (path && existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
		if (!path || !existsSync(path)) {
			response.writeHead(404).end();
			return;
		}
		response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
		response.end(readFileSync(path));
	});
	return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/**
 * @param {string} dist
 * @param {string} base
 * @returns {Promise<{ page: string, id: string, impact: string, help: string, nodes: string[] }[]>}
 */
export async function accessibilityProblems(dist, base) {
	// Se buscan en el repositorio que se comprueba, donde los instala el flujo.
	const require = createRequire(join(process.cwd(), 'package.json'));
	const playwright = await import(pathToFileURL(require.resolve('playwright-core')).href);
	const { chromium } = playwright.default ?? playwright;
	const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
	const server = /** @type {import('node:http').Server} */ (await serve(dist, base));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	const browser = await chromium.launch({ channel: 'chrome' });
	/** @type {{ page: string, id: string, impact: string, help: string, nodes: string[] }[]} */
	const problems = [];
	try {
		for (const scheme of /** @type {const} */ (['light', 'dark'])) {
			const context = await browser.newContext({ colorScheme: scheme });
			const tab = await context.newPage();
			for (const page of samplePages(dist)) {
				await tab.goto(`http://127.0.0.1:${port}${base}${page}`, { waitUntil: 'load' });
				await tab.addScriptTag({ content: axe });
				const violations = await tab.evaluate(async () => {
					// @ts-ignore
					const result = await window.axe.run(document, { resultTypes: ['violations'] });
					return result.violations.map((/** @type {any} */ v) => ({
						id: v.id,
						impact: v.impact,
						help: v.help,
						nodes: v.nodes.slice(0, 3).map((/** @type {any} */ node) => node.target.join(' ')),
					}));
				});
				for (const violation of violations) {
					if (violation.impact === 'serious' || violation.impact === 'critical') {
						problems.push({ page: `${page || '(inicio)'} [${scheme === 'light' ? 'claro' : 'oscuro'}]`, ...violation });
					}
				}
			}
			await context.close();
		}
	} finally {
		await browser.close();
		server.close();
	}
	return problems;
}
