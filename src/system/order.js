// @ts-check
// Corrige los ejercicios de escribir una orden o un guion de shell: lo escrito y la solución se ejecutan sobre copias del mismo
// disco, y tiene que ser igual lo que sale por la pantalla y cómo quedan los archivos. Con `otros` se repite con otros datos.
import { newFiles } from './files.js';
import { Shell } from './shell.js';

/**
 * @typedef {object} Order
 * @property {Record<string, string>} [archivos] El disco de partida (ver `Files.fill`).
 * @property {Record<string, string>[]} [otros] Otros archivos con los que también tiene que funcionar, encima de los primeros.
 * @property {string} [carpeta] Dónde se está al empezar.
 * @property {string} [entrada] Lo que se escribe con el teclado.
 * @property {string} [guion] El nombre del guion, si lo que se escribe es un guion.
 * @property {string[]} [pruebas] Con qué órdenes se prueba el guion.
 * @property {boolean} [enorden] `false`: da igual en qué orden salgan las líneas.
 * @property {string[]} [con] Órdenes que hay que usar.
 * @property {string[]} [sin] Órdenes que no se pueden usar.
 */

const plain = (/** @type {string} */ text) => (text && !text.endsWith('\n') ? `${text}\n` : text);

/** Ejecuta lo escrito en un disco recién hecho. @param {string} source @param {Order} order @param {number} [data] Con qué datos: 0, los que se ven. */
export function runOrder(source, order, data = 0) {
	const { archivos = {}, otros = [], carpeta, entrada = '', guion, pruebas = [] } = order;
	const files = newFiles({ ...archivos, ...(data ? otros[data - 1] : {}), ...(guion ? { [`${guion} 755`]: `${source}\n` } : {}) });
	const shell = new Shell(files);
	if (carpeta) shell.run(`cd "${carpeta}"`);
	shell.limits.used.clear();
	const runs = (guion ? pruebas : [source]).map((line) => ({ line, ...shell.run(line, { input: entrada }) }));
	const disk = files.snapshot();
	if (guion) delete disk[guion];
	return { runs, disk, used: shell.limits.used };
}

/** Los archivos que no quedan igual. @param {Record<string, string>} a @param {Record<string, string>} b */
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((path) => a[path] !== b[path]);

/**
 * ¿Hace lo mismo que la solución? Lo que la terminal no entiende lanza `ShellError`.
 * @param {string} source @param {string} solution @param {Order} order
 * @returns {{ correct: boolean; score: number; reason?: 'needs' | 'without' | 'output' | 'disk'; detail?: string; hidden?: boolean }}
 */
export function checkOrder(source, solution, order) {
	const { otros = [], enorden = true, con = [], sin = [] } = order;
	const wrong = (/** @type {any} */ reason, detail = '', hidden = false) => ({ correct: false, score: 0, reason, detail, hidden });
	for (let data = 0; data <= otros.length; data++) {
		const mine = runOrder(source, order, data);
		const good = runOrder(solution, order, data);
		const text = (/** @type {string} */ out) => (enorden ? plain(out) : plain(out).split('\n').sort().join('\n'));
		const bad = mine.runs.find((run, i) => text(run.out) !== text(good.runs[i].out) || (order.guion && run.status !== good.runs[i].status));
		if (bad) return wrong('output', order.guion ? bad.line : '', data > 0);
		const [path] = changed(mine.disk, good.disk);
		if (path) return wrong('disk', path, data > 0);
		if (data) continue;
		const missing = con.find((name) => !mine.used.has(name));
		if (missing) return wrong('needs', missing);
		const banned = sin.find((name) => mine.used.has(name));
		if (banned) return wrong('without', banned);
	}
	return { correct: true, score: 1 };
}

/** Lo que muestra un programa: no cuentan los espacios del final de cada línea ni las líneas vacías del principio y del final. */
export const sameText = (/** @type {string} */ a, /** @type {string} */ b) => {
	const clean = (/** @type {string} */ t) => t.replace(/\r/g, '').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '');
	return clean(a) === clean(b);
};
