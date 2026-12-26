// @ts-check
// Funciones lógicas: leer una expresión escrita a mano, evaluarla, compararla con otra y saber si es una suma
// de productos mínima. Sin dependencias del navegador.
//
// Se puede escribir de varias formas:
//   negación   a'  !a  ~a  ¬a  NOT a  a̅ (con el guion de Unicode encima)
//   producto   ab  a b  a·b  a*b  a&b  a AND b
//   suma       a+b  a|b  a OR b
//   o exclusiva a⊕b  a^b  a XOR b
// Primero se hacen las negaciones; después los productos, las ⊕ y las sumas.

/**
 * @typedef {{ op: 'var', name: string } | { op: 'const', value: 0 | 1 } | { op: 'not', of: Node } | { op: 'and' | 'or' | 'xor', of: Node[] }} Node
 * @typedef {{ mask: number, value: number }} Term Un producto: `mask`, las variables que aparecen; `value`, las que van sin negar.
 */

export class LogicError extends Error {
	/** @param {'empty' | 'unknown' | 'symbol' | 'parenthesis' | 'operand'} code @param {string} [detail] */
	constructor(code, detail = '') {
		super(`${code}${detail ? `: ${detail}` : ''}`);
		this.code = code;
		this.detail = detail;
	}
}

const WORDS = { and: '·', or: '+', not: '!', xor: '⊕' };
const SYMBOLS = { '*': '·', '&': '·', '.': '·', '∧': '·', '|': '+', '∨': '+', '~': '!', '¬': '!', '^': '⊕', '’': "'", '´': "'", '`': "'", '\u0305': "'", '\u0304': "'", '[': '(', ']': ')' };

/** @param {string} source @param {string[]} variables */
function tokenize(source, variables) {
	const names = [...variables].sort((a, b) => b.length - a.length);
	// Sin distinguir mayúsculas, salvo que la función tenga dos variables que solo se distinguen en eso.
	const fold = new Set(variables.map((v) => v.toLowerCase())).size === variables.length;
	const same = (/** @type {string} */ a, /** @type {string} */ b) => (fold ? a.toLowerCase() === b.toLowerCase() : a === b);
	/** @type {string[]} */
	const tokens = [];
	let i = 0;
	while (i < source.length) {
		const char = source[i];
		if (/\s/.test(char)) {
			i++;
			continue;
		}
		const word = /^\p{L}+/u.exec(source.slice(i))?.[0] ?? '';
		const name = names.find((n) => same(source.slice(i, i + n.length), n));
		const key = word.toLowerCase();
		if (key in WORDS && !(name && name.length >= word.length)) {
			tokens.push(WORDS[/** @type {keyof typeof WORDS} */ (key)]);
			i += word.length;
		} else if (name) {
			tokens.push(`v${name}`);
			i += name.length;
		} else if (char === '&' && source[i + 1] === '&') i += (tokens.push('·'), 2);
		else if (char === '|' && source[i + 1] === '|') i += (tokens.push('+'), 2);
		else if ("01+·⊕!'()".includes(char)) {
			tokens.push(char);
			i++;
		} else if (char in SYMBOLS) {
			tokens.push(SYMBOLS[/** @type {keyof typeof SYMBOLS} */ (char)]);
			i++;
		} else throw new LogicError(/[\p{L}\d]/u.test(char) ? 'unknown' : 'symbol', char);
	}
	return tokens;
}

/**
 * Lee una expresión. Lanza `LogicError` si no se entiende.
 * @param {string} source
 * @param {string[]} variables
 * @returns {Node}
 */
export function parse(source, variables) {
	const tokens = tokenize(source, variables);
	if (!tokens.length) throw new LogicError('empty');
	let at = 0;
	/** @param {'or' | 'xor' | 'and'} op @param {() => Node} next @param {() => boolean} more */
	const chain = (op, next, more) => {
		const list = [next()];
		while (more()) list.push(next());
		return list.length === 1 ? list[0] : /** @type {Node} */ ({ op, of: list });
	};
	const skip = (/** @type {string} */ symbol) => () => tokens[at] === symbol && Boolean(++at);
	const sum = () => chain('or', exclusive, skip('+'));
	const exclusive = () => chain('xor', product, skip('⊕'));
	// Dos factores seguidos se multiplican aunque no haya un punto.
	const product = () => chain('and', factor, () => skip('·')() || (at < tokens.length && !"+⊕)'".includes(tokens[at])));
	/** @returns {Node} */
	const factor = () => {
		const token = tokens[at++];
		/** @type {Node} */
		let node;
		if (token === '!') return { op: 'not', of: factor() };
		if (token === '(') {
			node = sum();
			if (tokens[at++] !== ')') throw new LogicError('parenthesis');
		} else if (token === '0' || token === '1') node = { op: 'const', value: token === '1' ? 1 : 0 };
		else if (token?.[0] === 'v') node = { op: 'var', name: token.slice(1) };
		else throw new LogicError(token === ')' ? 'parenthesis' : 'operand');
		while (skip("'")()) node = { op: 'not', of: node };
		return node;
	};
	const tree = sum();
	if (at < tokens.length) throw new LogicError(tokens[at] === ')' ? 'parenthesis' : 'operand');
	return tree;
}

/** @param {Node} node @param {Record<string, number>} values @returns {0 | 1} */
export function evaluate(node, values) {
	switch (node.op) {
		case 'var':
			return values[node.name] ? 1 : 0;
		case 'const':
			return node.value;
		case 'not':
			return evaluate(node.of, values) ? 0 : 1;
		case 'and':
			return node.of.every((n) => evaluate(n, values)) ? 1 : 0;
		case 'or':
			return node.of.some((n) => evaluate(n, values)) ? 1 : 0;
		default:
			return node.of.reduce((/** @type {number} */ s, n) => s ^ evaluate(n, values), 0) ? 1 : 0;
	}
}

/** Los valores de las variables en la fila `row` de la tabla de verdad (la primera es la de más peso). @param {string[]} variables @param {number} row */
export const rowValues = (variables, row) => Object.fromEntries(variables.map((name, i) => [name, (row >> (variables.length - 1 - i)) & 1]));

/** La columna de la tabla de verdad. @param {Node} node @param {string[]} variables */
export const truth = (node, variables) => Array.from({ length: 2 ** variables.length }, (_, row) => evaluate(node, rowValues(variables, row)));

/**
 * Los productos de una suma de productos, o `null` si la expresión no lo es. Un 1 es el producto sin variables.
 * @param {Node} node
 * @param {string[]} variables
 * @returns {Term[] | null}
 */
export function sumOfProducts(node, variables) {
	/** @param {Node} n @returns {Term | null} */
	const term = (n) => {
		const literals = n.op === 'and' ? flatten(n, 'and') : [n];
		let mask = 0;
		let value = 0;
		for (const literal of literals) {
			const negated = literal.op === 'not';
			const base = negated ? literal.of : literal;
			if (base.op !== 'var') return literals.length === 1 && n.op === 'const' && n.value === 1 ? { mask: 0, value: 0 } : null;
			const bit = 1 << (variables.length - 1 - variables.indexOf(base.name));
			if (mask & bit) return null;
			mask |= bit;
			if (!negated) value |= bit;
		}
		return { mask, value };
	};
	if (node.op === 'const' && node.value === 0) return [];
	const terms = (node.op === 'or' ? flatten(node, 'or') : [node]).map(term);
	return terms.some((t) => t === null) ? null : /** @type {Term[]} */ (terms);
}

/** @param {Node} node @param {'and' | 'or'} op @returns {Node[]} */
const flatten = (node, op) => (node.op === op ? node.of.flatMap((n) => flatten(n, op)) : [node]);

const bits = (/** @type {number} */ n) => {
	let count = 0;
	for (; n; n &= n - 1) count++;
	return count;
};

/** Implicantes primos de la función con esos unos e indiferentes (Quine-McCluskey). @param {number[]} ones @param {number[]} free @param {number} n @returns {Term[]} */
export function primes(ones, free, n) {
	const full = 2 ** n - 1;
	let level = new Map([...ones, ...free].map((v) => [`${full}:${v}`, { mask: full, value: v }]));
	/** @type {Term[]} */
	const result = [];
	while (level.size) {
		const next = new Map();
		const used = new Set();
		for (const [key, t] of level) {
			for (let b = 1; b <= full; b <<= 1) {
				if (!(t.mask & b)) continue;
				const other = `${t.mask}:${t.value ^ b}`;
				if (!level.has(other)) continue;
				used.add(key);
				const mask = t.mask & ~b;
				next.set(`${mask}:${t.value & mask}`, { mask, value: t.value & mask });
			}
		}
		for (const [key, t] of level) if (!used.has(key)) result.push(t);
		level = next;
	}
	return result;
}

/** Todas las sumas de productos mínimas: primero, menos productos; después, menos variables. @param {number[]} ones @param {number[]} free @param {number} n @returns {Term[][]} */
export function minimalSums(ones, free, n) {
	if (!ones.length) return [[]];
	const all = primes(ones, free, n);
	const covers = (/** @type {Term} */ t, /** @type {number} */ v) => (v & t.mask) === t.value;
	/** @type {Term[][]} */
	let best = [];
	let cost = [Infinity, Infinity];
	/** @param {Term[]} chosen @param {number[]} left @param {number} literals */
	const search = (chosen, left, literals) => {
		if (chosen.length > cost[0] || (chosen.length === cost[0] && literals > cost[1])) return;
		if (!left.length) {
			if (chosen.length < cost[0] || literals < cost[1]) [best, cost] = [[], [chosen.length, literals]];
			const key = (/** @type {Term[]} */ s) => s.map((t) => `${t.mask}:${t.value}`).sort().join();
			if (!best.some((s) => key(s) === key(chosen))) best.push(chosen);
			return;
		}
		if (chosen.length === cost[0]) return;
		// La fila con menos opciones, primero: así se prueban muchas menos combinaciones.
		const row = left.reduce((a, b) => (all.filter((t) => covers(t, b)).length < all.filter((t) => covers(t, a)).length ? b : a));
		for (const t of all) if (covers(t, row)) search([...chosen, t], left.filter((v) => !covers(t, v)), literals + bits(t.mask));
	};
	search([], ones, 0);
	return best;
}

/** Un producto como texto: `a'bd`. @param {Term} term @param {string[]} variables */
export const termText = (term, variables) =>
	variables.filter((_, i) => term.mask & (1 << (variables.length - 1 - i))).map((name) => name + (term.value & (1 << (variables.length - 1 - variables.indexOf(name))) ? '' : "'")).join(variables.some((v) => v.length > 1) ? '·' : '') || '1';

/** Una suma de productos como texto. @param {Term[]} terms @param {string[]} variables */
export const sumText = (terms, variables) => terms.map((t) => termText(t, variables)).join(' + ') || '0';

/**
 * Corrige una respuesta. `form`: `libre` (cualquier expresión equivalente), `suma` (una suma de productos), `canonica`
 * (la suma de mintérminos) o `minima` (una suma de productos mínima). En las filas de `free` da igual lo que valga.
 * @param {string} source
 * @param {{ variables: string[]; solution: string; form?: string; free?: number[] }} exercise
 * @returns {{ correct: boolean; reason?: 'different' | 'sum' | 'canonical' | 'minimal'; row?: number; got?: number }}
 */
export function checkFunction(source, { variables, solution, form = 'libre', free = [] }) {
	const node = parse(source, variables);
	const [got, wanted] = [truth(node, variables), truth(parse(solution, variables), variables)];
	const row = got.findIndex((v, i) => v !== wanted[i] && !free.includes(i));
	if (row >= 0) return { correct: false, reason: 'different', row, got: got[row] };
	if (form === 'libre') return { correct: true };
	const terms = sumOfProducts(node, variables);
	if (!terms) return { correct: false, reason: 'sum' };
	if (form === 'canonica') {
		const full = 2 ** variables.length - 1;
		const values = new Set(terms.map((t) => t.value));
		return terms.every((t) => t.mask === full) && values.size === terms.length ? { correct: true } : { correct: false, reason: 'canonical' };
	}
	if (form === 'minima') {
		const ones = wanted.flatMap((v, i) => (v && !free.includes(i) ? [i] : []));
		const [best] = minimalSums(ones, free, variables.length);
		const size = (/** @type {Term[]} */ s) => s.reduce((n, t) => n + bits(t.mask), 0);
		return terms.length === best.length && size(terms) === size(best) ? { correct: true } : { correct: false, reason: 'minimal' };
	}
	return { correct: true };
}

const escape = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const LEVEL = { or: 0, xor: 1, and: 2, not: 3, var: 3, const: 3 };
/** Una variable con su número de subíndice: q1 → q₁. @param {string} name */
const nameHtml = (name) => {
	const m = /^(\p{L}+)(\d+)$/u.exec(name);
	return m ? `${escape(m[1])}<sub>${m[2]}</sub>` : escape(name);
};

/** La expresión en HTML, con la negación como una raya encima: así se ve cómo se ha entendido. @param {Node} node @returns {string} */
export function html(node) {
	switch (node.op) {
		case 'var':
			return `<i>${nameHtml(node.name)}</i>`;
		case 'const':
			return String(node.value);
		case 'not':
			return `<span class="logic-not">${html(node.of)}</span>`;
		default: {
			const sign = { or: ' + ', xor: ' ⊕ ', and: '·' }[node.op];
			// Los paréntesis se ven también donde no hacen falta, entre ⊕ y +: es donde más se duda.
			return node.of.map((n) => (LEVEL[n.op] < LEVEL[node.op] || (node.op === 'or' && n.op === 'xor') || n.op === node.op ? `(${html(n)})` : html(n))).join(sign);
		}
	}
}
