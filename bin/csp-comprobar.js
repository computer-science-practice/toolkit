#!/usr/bin/env node
// @ts-check
// Comprobaciones de calidad de una web del proyecto, después de compilarla (ver README).
// Uso: csp-comprobar [--base /logica/] [--dist dist] [--accesibilidad]   (desde la carpeta del repositorio)
// Con --accesibilidad revisa también la accesibilidad; necesita playwright-core y axe-core instalados.
// Sale con código 1 si encuentra algún problema; si no, con 0.
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { accessibilityProblems } from '../src/checks/accessibility.js';
import { conceptProblems } from '../src/checks/concepts.js';
import { untranslatedKeys, untranslatedPages } from '../src/checks/languages.js';
import { brokenLinks } from '../src/checks/links.js';

const { values } = parseArgs({
	options: {
		base: { type: 'string', default: '/' },
		dist: { type: 'string', default: 'dist' },
		accesibilidad: { type: 'boolean', default: false },
	},
});
const base = /** @type {string} */ (values.base);
const dist = /** @type {string} */ (values.dist);

if (!existsSync(dist)) {
	console.error(`No existe la carpeta "${dist}": compila la web antes de comprobarla.`);
	process.exit(1);
}

let problems = 0;
const report = (/** @type {string} */ title, /** @type {string[]} */ lines) => {
	if (lines.length === 0) {
		console.log(`✓ ${title}`);
		return;
	}
	problems += lines.length;
	console.log(`✗ ${title} (${lines.length})`);
	for (const line of lines) console.log(`  ${line}`);
};

report(
	'Enlaces internos',
	brokenLinks(dist, base).map(({ page, href, problem }) =>
		problem === 'raw'
			? `${page}: "${href}…" se ha quedado sin convertir en enlace`
			: `${page}: "${href}" lleva a ${problem === 'page' ? 'una página' : 'un ancla'} que no existe`,
	),
);

const LANGUAGE = { es: 'español', en: 'inglés' };
report('Dos idiomas: páginas', untranslatedPages('.').map(({ page, missing }) => `${page}: falta en ${LANGUAGE[missing]}`));
report(
	'Dos idiomas: textos de la interfaz',
	untranslatedKeys('.').map(({ file, key }) => `${file}: falta la clave "${key}"`),
);
report(
	'Conceptos explicados en el contenido',
	conceptProblems('.').map(({ concept, problem, lang, page }) =>
		problem === 'unknown'
			? `${page}: <Explica concepto="${concept}"> no tiene ficha`
			: `${concept}: no se explica en ningún apartado (${LANGUAGE[lang]})`,
	),
);

if (values.accesibilidad) {
	report(
		'Accesibilidad (problemas graves)',
		(await accessibilityProblems(dist, base.endsWith('/') ? base : `${base}/`)).map(
			({ page, id, impact, help, nodes }) => `${page}: ${id} (${impact}) ${help} → ${nodes.join(', ')}`,
		),
	);
}

if (problems > 0) {
	console.log(`\n${problems} problema(s).`);
	process.exit(1);
}
