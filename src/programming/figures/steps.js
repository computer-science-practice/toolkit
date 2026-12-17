// @ts-check
// Recuento de pasos de una función según el tamaño de los datos. Un paso es una instrucción que se ejecuta o una
// condición que se comprueba; los cuenta el intérprete al ejecutar el programa con cada tamaño. Dos dibujos:
//
// - La tabla: las veces que se ejecuta cada línea, con uno o varios tamaños (`Pasos.astro`).
// - La gráfica: cómo crecen los pasos de uno o varios programas (`Crecimiento.astro`).
//
// El programa lee el tamaño y prepara los datos: lo que hace fuera de la función no cuenta.
import { evaluateTree, parse } from '../../calculator/engine.js';
import { renderMath } from '../../math/index.js';
import { toLatex } from '../../math/latex.js';
import { highlightLines } from '../language/highlight.js';
import { analyze, execute } from '../language/index.js';
import { reach } from './calls.js';

/** @typedef {'es' | 'en'} Lang */
/** @typedef {import('../language/ast.js').Language} Language */
/** @typedef {import('../language/ast.js').Function} Function */
/** @typedef {string | { es: string; en: string }} Text */
/**
 * @typedef {object} TableOptions
 * @property {Text} [funcion] La que se estudia; se cuentan también las funciones a las que llama. Si no se dice, la
 *   única del programa.
 * @property {number[]} tamanos
 * @property {string} [entrada] Lo que lee el programa, con `{n}` donde va el tamaño (`{n}` si no se dice).
 * @property {string} [formula] Los pasos en función de `n`, en la notación de la calculadora: `3n + 4`, `n^2/2`,
 *   `2log(n; 2) + 3`. Tiene que cuadrar con lo contado en todos los tamaños, del menor al mayor.
 * @property {boolean} [soloEsos] La fórmula solo vale para los tamaños de la tabla (p. ej. potencias de 2).
 * @property {(number | 'total' | 'formula')[]} [oculta] Lo que sale como `?`: la columna de un tamaño, los totales o la fórmula.
 */
/** @typedef {{ source: string; language: Language; funcion?: Text; entrada?: string; etiqueta: Text }} Series */
/**
 * @typedef {object} GrowthOptions
 * @property {number} hasta
 * @property {number} [desde] 1 si no se dice.
 * @property {number} [paso] De cuánto en cuánto crece el tamaño.
 * @property {boolean} [datos] `false`: sin la tabla con los datos.
 */

const WORDS = {
	es: { table: 'Pasos de cada línea', line: 'Línea', steps: 'Pasos', hidden: 'sin decir', growth: 'Pasos según el tamaño de los datos', size: 'Tamaño de los datos (n)', data: 'Ver los datos' },
	en: { table: 'Steps of each line', line: 'Line', steps: 'Steps', hidden: 'not given', growth: 'Steps by data size', size: 'Data size (n)', data: 'See the data' },
};
const MAX_SERIES = 4;
/** El ancho de la gráfica: cabe entera en un móvil sin que la letra quede demasiado pequeña. */
const TOTAL = 460;
/** Con cuántos tamaños se comprueba una fórmula, como mucho. */
const MAX_SIZES = 200;

const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
const pick = (/** @type {Text | undefined} */ text, /** @type {Lang} */ lang) => (typeof text === 'object' ? text[lang] : text);
/** Miles separados, desde 10 000. @param {number} value */
const digits = (value) => (value < 10000 ? String(value) : String(value).replace(/\B(?=(\d{3})+$)/g, '\u202f'));

/** Las líneas de una función en las que se dan pasos, aunque no se llegue a ellas. @param {Function} called */
function countable(called) {
	/** @type {Set<number>} */
	const lines = new Set();
	const visit = (/** @type {import('../language/ast.js').Statement} */ statement) => {
		const { kind, position } = statement;
		if (kind === 'do') lines.add(statement.end.line);
		else if (kind === 'declare' ? statement.value : kind === 'for' ? statement.condition || statement.update : kind !== 'block' && kind !== 'empty') lines.add(position.line);
		if (kind === 'block') statement.body.forEach(visit);
		if (kind === 'if') [statement.then, ...(statement.otherwise ? [statement.otherwise] : [])].forEach(visit);
		if (kind === 'while' || kind === 'do' || kind === 'for' || kind === 'count') visit(statement.body);
		if (kind === 'for') statement.start.forEach(visit);
		if (kind === 'switch') statement.cases.forEach(({ body }) => body.forEach(visit));
	};
	/** @type {import('../language/ast.js').Block} */ (called.body).body.forEach(visit);
	return lines;
}

/**
 * Un programa preparado para contar los pasos de una función con cualquier tamaño.
 * @param {string} source @param {Language} language @param {{ name?: string; input?: string }} options
 */
export function counter(source, language, { name, input = '{n}' }) {
	const { program, errors } = analyze(source, language);
	if (!program) throw errors[0];
	const functions = program.functions.filter(({ body }) => body);
	if (name === undefined && functions.length !== 1) throw new Error(`Recuento de pasos: el programa tiene ${functions.length} funciones. Con "funcion" se dice cuál.`);
	const studied = name === undefined ? functions[0] : functions.find((each) => each.name === name);
	if (!studied) throw new Error(`Recuento de pasos: el programa no tiene ninguna función "${name}".`);
	if (!input.includes('{n}')) throw new Error('Recuento de pasos: en "entrada" falta "{n}", el sitio del tamaño.');
	const shown = [...new Set([studied, ...reach(studied)])].sort((a, b) => a.position.line - b.position.line);
	return {
		functions: shown,
		/** Los pasos de cada línea, y el total. @param {number} n */
		count(n) {
			const { counts, error } = execute(program, { input: input.replaceAll('{n}', String(n)), count: studied.name });
			if (error) throw error;
			const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
			if (total === 0) throw new Error(`Recuento de pasos: con n = ${n} no se llama a "${studied.name}".`);
			return { counts, total };
		},
	};
}

/** La fórmula, comprobada con lo que se ha contado. @param {string} formula @param {number[]} sizes @param {(n: number) => number} total */
function checked(formula, sizes, total) {
	const tree = parse(formula, { variables: ['n'], memory: false, autoClose: false });
	for (const n of sizes) {
		const [expected, found] = [evaluateTree(tree, { angle: 'rad' }, { n }), total(n)];
		if (!(Math.abs(expected - found) < 1e-6)) throw new Error(`Recuento de pasos: con n = ${n}, "${formula}" da ${expected} y se han contado ${found}.`);
	}
	return toLatex(tree);
}

/** @param {object} options @param {string[]} known */
function onlyKnown(options, known) {
	const unknown = Object.keys(options).find((key) => !known.includes(key));
	if (unknown) throw new Error(`Recuento de pasos: no existe la opción "${unknown}".`);
}

/** La tabla. @param {string} source @param {Language} language @param {Lang} lang @param {TableOptions} options */
export function drawSteps(source, language, lang, options) {
	onlyKnown(options, ['funcion', 'tamanos', 'entrada', 'formula', 'soloEsos', 'oculta']);
	const { tamanos: sizes, entrada, formula, soloEsos = false, oculta: hidden = [] } = options;
	if (!Array.isArray(sizes) || sizes.length === 0) throw new Error('Recuento de pasos: faltan los tamaños.');
	const wrong = hidden.find((each) => each !== 'total' && each !== 'formula' && !sizes.includes(each));
	if (wrong !== undefined || (hidden.includes('formula') && !formula)) throw new Error(`Recuento de pasos: no se puede ocultar "${wrong ?? 'formula'}", porque no está.`);
	const [least, most] = [Math.min(...sizes), Math.max(...sizes)];
	if (formula && !soloEsos && most - least > MAX_SIZES) throw new Error(`Recuento de pasos: del ${least} al ${most} hay demasiados tamaños para comprobar la fórmula. Con "soloEsos" se comprueba solo con los de la tabla.`);
	const words = WORDS[lang];
	const { functions, count } = counter(source, language, { name: pick(options.funcion, lang), input: entrada });
	const columns = sizes.map((n) => ({ n, ...count(n), hidden: hidden.includes(n) }));
	const tex = formula && checked(formula, soloEsos ? sizes : Array.from({ length: most - least + 1 }, (_, index) => least + index), (n) => columns.find((column) => column.n === n)?.total ?? count(n).total);

	const unknown = `<span class="pasos-oculto" role="img" aria-label="${words.hidden}">?</span>`;
	// `j--` no se parte entre los dos guiones.
	const lines = highlightLines(source, language).map((line) => line.replace(/--/g, '<span class="pasos-junto">--</span>'));
	const groups = functions.map((called) => {
		const steps = countable(called);
		const rows = [];
		for (let line = called.position.line; line <= /** @type {import('../language/errors.js').Position} */ (called.end).line; line++) {
			const cells = columns.map(({ counts, hidden: covered }) => `<td>${steps.has(line) ? (covered ? unknown : digits(counts.get(line) ?? 0)) : ''}</td>`);
			rows.push(`<tr><th scope="row"><code style="--sangria:${/^\s*/.exec(source.split('\n')[line - 1])?.[0].length}">${lines[line - 1]}</code></th>${cells.join('')}</tr>`);
		}
		return `<tbody>${rows.join('')}</tbody>`;
	});
	const totals = columns.map(({ total, hidden: covered }) => `<td>${covered || hidden.includes('total') ? unknown : digits(total)}</td>`);
	const answer = tex ? `<p>${hidden.includes('formula') ? `${renderMath('T(n) =')} ${unknown}` : renderMath(`T(n) = ${tex}`)}</p>` : '';
	return `<div class="pasos codigo not-content"><div class="pasos-marcha" role="group" tabindex="0" aria-label="${words.table}"><table><thead><tr><th scope="col">${words.line}</th>${sizes.map((n) => `<th scope="col"><var>n</var> = ${n}</th>`).join('')}</tr></thead>${groups.join('')}<tfoot><tr><th scope="row">${words.steps}</th>${totals.join('')}</tr></tfoot></table></div>${answer}</div>`;
}

/** Marcas redondas para un eje de 0 a `most`: 1, 2, 2.5 o 5 por una potencia de 10. @param {number} most @param {number} about */
function ticks(most, about) {
	const raw = most / about;
	const power = 10 ** Math.floor(Math.log10(raw));
	const step = Math.max(1, /** @type {number} */ ([1, 2, 2.5, 5, 10].map((times) => times * power).find((each) => each >= raw && (each >= 10 || Number.isInteger(each))) ?? 10 * power));
	return Array.from({ length: Math.floor(most / step + 1e-9) + 1 }, (_, index) => index * step);
}

const MARKS = [
	(/** @type {number} */ x, /** @type {number} */ y) => `<circle cx="${round(x)}" cy="${round(y)}" r="4"/>`,
	(/** @type {number} */ x, /** @type {number} */ y) => `<rect x="${round(x - 4)}" y="${round(y - 4)}" width="8" height="8"/>`,
	(/** @type {number} */ x, /** @type {number} */ y) => `<path d="M${round(x)} ${round(y - 5)}L${round(x + 5)} ${round(y + 4)}L${round(x - 5)} ${round(y + 4)}Z"/>`,
	(/** @type {number} */ x, /** @type {number} */ y) => `<path d="M${round(x)} ${round(y - 5.5)}L${round(x + 5.5)} ${round(y)}L${round(x)} ${round(y + 5.5)}L${round(x - 5.5)} ${round(y)}Z"/>`,
];

/** La gráfica. Cada serie lleva su color, su trazo y su marca. @param {Series[]} series @param {Lang} lang @param {GrowthOptions} options */
export function drawGrowth(series, lang, options) {
	onlyKnown(options, ['desde', 'hasta', 'paso', 'datos']);
	const { desde = 1, hasta, paso = 1, datos = true } = options;
	if (!(hasta > desde) || !(paso > 0)) throw new Error('Recuento de pasos: la gráfica necesita "hasta", mayor que "desde".');
	if (series.length === 0 || series.length > MAX_SERIES) throw new Error(`Recuento de pasos: en una gráfica caben de 1 a ${MAX_SERIES} programas.`);
	const words = WORDS[lang];
	const sizes = Array.from({ length: Math.floor((hasta - desde) / paso) + 1 }, (_, index) => desde + index * paso);
	const last = sizes[sizes.length - 1];
	const lines = series.map(({ source, language, funcion, entrada, etiqueta }) => {
		const label = pick(etiqueta, lang);
		if (!label) throw new Error('Recuento de pasos: a un programa de la gráfica le falta "etiqueta".');
		const { count } = counter(source, language, { name: pick(funcion, lang), input: entrada });
		return { label, totals: sizes.map((n) => count(n).total) };
	});

	// Se marcan unos pocos tamaños: los que salen también en la tabla de datos.
	const every = Math.max(1, Math.ceil(sizes.length / 8));
	const marked = sizes.map((_, index) => index).filter((index) => (sizes.length - 1 - index) % every === 0);
	const most = Math.max(...lines.flatMap(({ totals }) => totals));
	const vertical = ticks(most, 5);
	const top = Math.max(most, vertical[vertical.length - 1]);
	const [left, height] = [digits(vertical[vertical.length - 1]).length * 7.5 + 14, 240];
	const y = (/** @type {number} */ steps) => 26 + height - (steps / top) * height;

	// El nombre, al final de cada línea si no se pisan; si no, en una leyenda.
	const ends = lines.map(({ totals }) => y(totals[totals.length - 1])).sort((a, b) => a - b);
	const direct = ends.every((end, index) => index === 0 || end - ends[index - 1] >= 18) && lines.every(({ label }) => label.length <= 24);
	const right = direct ? Math.max(...lines.map(({ label }) => label.length)) * 7.4 + 22 : 14;
	const width = TOTAL - left - right;
	const x = (/** @type {number} */ n) => left + (n / last) * width;
	const down = 26 + height;

	const grid = vertical.map((steps) => `<path class="crecimiento-cuadricula" d="M${round(left)} ${round(y(steps))}H${round(left + width)}"/><text x="${round(left - 8)}" y="${round(y(steps) + 4)}" text-anchor="end">${digits(steps)}</text>`);
	const axis = ticks(last, 6).map((n) => `<text x="${round(x(n))}" y="${down + 18}" text-anchor="middle">${n}</text>`);
	const drawn = lines.map(({ label, totals }, index) => {
		const path = `<path class="crecimiento-linea" d="M${totals.map((steps, at) => `${round(x(sizes[at]))} ${round(y(steps))}`).join('L')}"/>`;
		const points = marked.map((at) => `<g class="crecimiento-marca"><title>${escape(label)}: n = ${sizes[at]}, ${digits(totals[at])} ${words.steps.toLowerCase()}</title>${MARKS[index](x(sizes[at]), y(totals[at]))}</g>`);
		const name = direct ? `<text class="crecimiento-nombre" x="${round(left + width + 12)}" y="${round(y(totals[totals.length - 1]) + 4)}">${escape(label)}</text>` : '';
		return `<g class="crecimiento-serie crecimiento-${index + 1}">${path}${points.join('')}${name}</g>`;
	});
	const alt = `${words.growth}. ${lines.map(({ label, totals }) => `${label}: ${[0, totals.length - 1].map((at) => `n = ${sizes[at]}, ${totals[at]}`).join('; ')}`).join('. ')}.`;
	const svg = `<svg viewBox="0 0 ${TOTAL} ${down + 44}" role="img" aria-label="${escape(alt)}"><text x="0" y="12">${words.steps}</text>${grid.join('')}<path class="crecimiento-eje" d="M${round(left)} ${down}H${round(left + width)}"/>${axis.join('')}<text x="${round(left + width / 2)}" y="${down + 38}" text-anchor="middle">${words.size}</text>${drawn.join('')}</svg>`;
	const legend = direct ? '' : `<ul class="crecimiento-leyenda">${lines.map(({ label }, index) => `<li><svg class="crecimiento-serie crecimiento-${index + 1}" viewBox="0 0 34 14" width="34" height="14" aria-hidden="true"><path class="crecimiento-linea" d="M1 7H33"/><g class="crecimiento-marca">${MARKS[index](17, 7)}</g></svg>${escape(label)}</li>`).join('')}</ul>`;
	const table = datos
		? `<details><summary>${words.data}</summary><div class="pasos-marcha" role="group" tabindex="0" aria-label="${words.growth}"><table><thead><tr><th scope="col"><var>n</var></th>${lines.map(({ label }) => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead><tbody>${marked.map((at) => `<tr><th scope="row">${sizes[at]}</th>${lines.map(({ totals }) => `<td>${digits(totals[at])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`
		: '';
	return `<div class="crecimiento not-content"><div class="crecimiento-marcha" role="group" tabindex="0" aria-label="${words.growth}">${svg}</div>${legend}${table}</div>`;
}
