#!/usr/bin/env node
// @ts-check
// Comprobaciones de calidad de una web del proyecto, después de compilarla (ver README).
// Uso: csp-comprobar [--base /logica/] [--dist dist]
// Sale con código 1 si encuentra algún problema; si no, con 0.
import { parseArgs } from 'node:util';
import { brokenLinks } from '../src/checks/links.js';

const { values } = parseArgs({
	options: { base: { type: 'string', default: '/' }, dist: { type: 'string', default: 'dist' } },
});
const base = /** @type {string} */ (values.base);
const dist = /** @type {string} */ (values.dist);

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
		problem === 'page' ? `${page}: «${href}» lleva a una página que no existe` : `${page}: «${href}» lleva a un ancla que no existe`,
	),
);

if (problems > 0) {
	console.log(`\n${problems} problema(s).`);
	process.exit(1);
}
