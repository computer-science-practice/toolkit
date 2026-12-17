// @ts-check
// Árbol de llamadas de una función recursiva: una caja por llamada, con lo que recibe y lo que devuelve. Las
// llamadas las da el intérprete al ejecutar el programa, así que el dibujo no se hace a mano. Lo usan
// `Llamadas.astro` y los ejercicios.
//
// Solo salen la función y las que se llaman en círculo con ella: las auxiliares, no.

/** @typedef {import('../language/run.js').Made} Made */
/** @typedef {import('../language/ast.js').Function} Function */
/** @typedef {'es' | 'en'} Lang */
/**
 * @typedef {object} Options
 * @property {string | { es: string; en: string }} [funcion] Si no se dice, la única recursiva del programa.
 * @property {string} [entrada] Lo que lee el programa.
 * @property {number} [vez] Qué llamada del programa principal a esa función, desde 1.
 * @property {string | { es: string; en: string }} [resalta] Las llamadas que se resaltan, como salen: `fib(2)`.
 * @property {boolean} [resultados] `false`: sin lo que devuelve cada una.
 * @property {boolean} [cuenta] `false`: sin decir cuántas llamadas y niveles hay.
 */
/** Una llamada ya colocada: dónde va respecto a la que la hace y lo que ocupa cada nivel por debajo. @typedef {{ call: Made; text: string; width: number; at: number; below: Placed[]; edges: [number, number][] }} Placed */

const WORDS = {
	es: { tree: 'Árbol de llamadas', returns: 'devuelve', base: 'caso base', dashed: 'Borde discontinuo: caso base', times: 'veces', once: 'vez', call: 'llamada', calls: 'llamadas', level: 'nivel', levels: 'niveles' },
	en: { tree: 'Call tree', returns: 'returns', base: 'base case', dashed: 'Dashed border: base case', times: 'times', once: 'time', call: 'call', calls: 'calls', level: 'level', levels: 'levels' },
};

/** Más llamadas no se leen bien. */
const MAX_CALLS = 31;
/** Si en una línea no cabe en la columna del texto, lo que devuelve va debajo. */
const MAX_WIDTH = 540;
/** Hasta dónde encoge antes de desplazarse de lado. */
const SMALLEST = 0.8;
const CHARACTER = 7.9;
const LINE = 18;
const GAP = 14;
const LEVEL = 34;

const escape = (/** @type {string} */ text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const round = (/** @type {number} */ value) => Math.round(value * 10) / 10;
const written = (/** @type {Made} */ { name, args }) => `${name}(${args.join(', ')})`;
/** @param {Made} call @returns {Made[]} */
const all = (call) => [call, ...call.calls.flatMap(all)];
/** @param {Made} call @returns {number} */
const depth = (call) => 1 + Math.max(0, ...call.calls.map(depth));

/** Las funciones que se llaman dentro de una. @param {Function} called */
function inside(called) {
	/** @type {Set<Function>} */
	const found = new Set();
	const visit = (/** @type {any} */ node) => {
		if (Array.isArray(node)) return node.forEach(visit);
		if (node === null || typeof node !== 'object') return;
		if (node.kind === 'call' && node.calls) found.add(node.calls);
		for (const [key, value] of Object.entries(node)) if (!['calls', 'variable', 'type', 'position'].includes(key)) visit(value);
	};
	visit(called.body);
	return found;
}

/** Todas las funciones a las que se llega desde una; ella también, si es recursiva. @param {Function} called */
export function reach(called) {
	const found = inside(called);
	for (const each of found) inside(each).forEach((next) => found.add(next));
	return found;
}

/** @param {Function[]} functions @param {string | undefined} name */
function choose(functions, name) {
	const recursive = functions.filter((each) => each.body && reach(each).has(each));
	if (name === undefined && recursive.length !== 1) throw new Error(`Árbol de llamadas: hay ${recursive.length} funciones recursivas. Con "funcion" se dice cuál.`);
	const root = name === undefined ? recursive[0] : recursive.find((each) => each.name === name);
	if (!root) throw new Error(`Árbol de llamadas: "${name}" no es una función recursiva del programa.`);
	return { root: root.name, shown: new Set([...reach(root)].filter((each) => reach(each).has(root)).map((each) => each.name)) };
}

/**
 * Las llamadas de una función recursiva al ejecutar el programa.
 * @param {string} source @param {import('../language/ast.js').Language} language
 * @param {{ name?: string; input?: string; time?: number }} options @param {typeof import('../language/index.js')} interpreter
 * @returns {Made}
 */
export function callTree(source, language, { name, input = '', time = 1 }, { analyze, execute }) {
	const { program, errors } = analyze(source, language);
	if (!program) throw errors[0];
	const { root, shown } = choose(program.functions, name);
	const { calls, error } = execute(program, { input, calls: true });
	if (error) throw error;
	/** @param {Made[]} made @returns {Made[]} */
	const first = (made) => made.flatMap((call) => (call.name === root ? [call] : first(call.calls)));
	const found = first(calls)[time - 1];
	if (!found) throw new Error(`Árbol de llamadas: el programa no llama ${time} veces a "${root}".`);
	/** @param {Made} call @returns {Made} */
	const trim = (call) => ({ ...call, calls: call.calls.filter((each) => shown.has(each.name)).map(trim) });
	const tree = trim(found);
	const total = all(tree).length;
	if (total > MAX_CALLS) throw new Error(`Árbol de llamadas: "${written(tree)}" hace ${total} llamadas y caben ${MAX_CALLS}.`);
	return tree;
}

/**
 * Coloca un árbol: cada llamada, centrada sobre las que hace, y las ramas tan juntas como se pueda.
 * @param {Made} call @param {boolean} results @param {boolean} two Lo que devuelve, en otra línea. @returns {Placed}
 */
function place(call, results, two) {
	const result = results && call.result !== null ? `→ ${call.result}` : '';
	const lines = two ? [written(call), result] : [[written(call), result].filter(Boolean).join(' ')];
	const width = Math.max(...lines.map((line) => [...line].length)) * CHARACTER + 20;
	const below = call.calls.map((each) => place(each, results, two));
	/** Hasta dónde llega lo ya colocado, por niveles. @type {number[]} */
	const right = [];
	for (const each of below) {
		each.at = Math.max(right.length ? -Infinity : 0, ...each.edges.map(([left], level) => (right[level] ?? -Infinity) + GAP - left));
		each.edges.forEach(([, edge], level) => (right[level] = each.at + edge));
	}
	const middle = below.length ? (below[0].at + below[below.length - 1].at) / 2 : 0;
	/** @type {[number, number][]} */
	const edges = [[-width / 2, width / 2]];
	for (const each of below) {
		each.at -= middle;
		each.edges.forEach(([left, edge], level) => {
			const [l, r] = edges[level + 1] ?? [Infinity, -Infinity];
			edges[level + 1] = [Math.min(l, each.at + left), Math.max(r, each.at + edge)];
		});
	}
	return { call, text: lines.join('\n'), width, at: 0, below, edges };
}

const span = (/** @type {Placed} */ { edges }) => [Math.min(...edges.map(([left]) => left)), Math.max(...edges.map(([, right]) => right))];

/** El árbol como lista, para quien no ve el dibujo. @param {Made} call @param {boolean} results @param {Lang} lang @returns {string} */
function list(call, results, lang) {
	const words = WORDS[lang];
	const text = [written(call), ...(results && call.result !== null ? [`${words.returns} ${call.result}`] : []), ...(call.calls.length ? [] : [words.base])].join(', ');
	return `<li>${escape(text)}${call.calls.length ? `<ul>${call.calls.map((each) => list(each, results, lang)).join('')}</ul>` : ''}</li>`;
}

/**
 * @param {string} source @param {import('../language/ast.js').Language} language @param {Lang} lang
 * @param {Options} options @param {typeof import('../language/index.js')} interpreter
 */
export function drawCalls(source, language, lang, options, interpreter) {
	const unknown = Object.keys(options).find((key) => !['funcion', 'entrada', 'vez', 'resalta', 'resultados', 'cuenta'].includes(key));
	if (unknown) throw new Error(`Árbol de llamadas: no existe la opción "${unknown}".`);
	const { entrada, vez, resultados = true, cuenta = true } = options;
	const [name, marked] = [options.funcion, options.resalta].map((value) => (typeof value === 'object' ? value[lang] : value));
	const words = WORDS[lang];
	const tree = callTree(source, language, { name, input: entrada, time: vez }, interpreter);
	const calls = all(tree);
	const times = calls.filter((call) => written(call) === marked).length;
	if (marked !== undefined && times === 0) throw new Error(`Árbol de llamadas: "${marked}" no está. Están ${[...new Set(calls.map(written))].join('; ')}.`);

	let two = false;
	let placed = place(tree, resultados, two);
	let [left, right] = span(placed);
	if (resultados && right - left > MAX_WIDTH && calls.some(({ result }) => result !== null)) {
		two = true;
		placed = place(tree, resultados, two);
		[left, right] = span(placed);
	}
	const high = (two ? 2 : 1) * LINE + 12;
	let lines = '';
	let boxes = '';
	/** @param {Placed} node @param {number} x @param {number} y */
	const draw = ({ call, text, width, below }, x, y) => {
		for (const each of below) {
			lines += `<path d="M${round(x)} ${round(y + high)}L${round(x + each.at)} ${round(y + high + LEVEL)}"/>`;
		}
		const names = ['llamadas-caja', ...(below.length ? [] : ['llamadas-base']), ...(written(call) === marked ? ['llamadas-resaltada'] : [])];
		const rows = text.split('\n').map((line, index) => `<text x="${round(x)}" y="${round(y + 19.5 + index * LINE)}" text-anchor="middle">${escape(line)}</text>`);
		boxes += `<g class="${names.join(' ')}"><rect x="${round(x - width / 2)}" y="${round(y)}" width="${round(width)}" height="${high}" rx="5"/>${rows.join('')}</g>`;
		below.forEach((each) => draw(each, x + each.at, y + high + LEVEL));
	};
	draw(placed, 2 - left, 2);
	const [width, height] = [Math.ceil(right - left + 4), depth(tree) * (high + LEVEL) - LEVEL + 4];

	const count = (/** @type {number} */ number, /** @type {string} */ one, /** @type {string} */ many) => `${number} ${number === 1 ? one : many}`;
	const legend = [
		...(cuenta ? [count(calls.length, words.call, words.calls), count(depth(tree), words.level, words.levels)] : []),
		...(cuenta && marked !== undefined ? [`${marked}: ${count(times, words.once, words.times)}`] : []),
		words.dashed,
	];
	return `<div class="llamadas not-content"><div class="llamadas-marcha" tabindex="0" role="group" aria-label="${words.tree}"><div class="llamadas-dibujo" style="max-width:${width}px;min-width:${Math.ceil(width * SMALLEST)}px"><span class="llamadas-inicio" style="left:${round((100 * (2 - left)) / width)}%"></span><svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><g class="llamadas-lineas">${lines}</g>${boxes}</svg></div><ul class="sr-only">${list(tree, resultados, lang)}</ul></div><p>${legend.map(escape).join(' · ')}</p></div>`;
}
