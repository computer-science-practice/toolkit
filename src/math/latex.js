// @ts-check
// De expresión escrita a LaTeX, para la vista previa de las respuestas: el alumno escribe
// `3/4 + raiz(2)x^2` y ve $\frac{3}{4}+\sqrt{2}\,x^{2}$. Trabaja sobre el árbol del motor de la
// calculadora, así que lo que se ve es exactamente lo que se ha leído: los paréntesis
// que sobran no salen y los que hacen falta se ponen.

import { infinityOf, isNoLimit, read, readEquations, readMatrix, readMatrixText, readSet, splitCoordinates, splitList, splitVectors } from './answer.js';

/** @typedef {import('../calculator/engine.js').Node} Node */
/** @typedef {import('./complex.js').PolarNode} PolarNode */

/** Prioridad de cada nodo al escribirlo: las fracciones y las llamadas no necesitan paréntesis. */
const SUM = 10;
const PRODUCT = 20;
const SIGN = 30;
const POWER = 40;
const POSTFIX = 50;
const ATOM = 100;

/** @param {Node | PolarNode} node */
function precedence(node) {
	switch (node.type) {
		case 'neg':
			return SIGN;
		case 'bin':
			if (node.op === '+' || node.op === '-') return SUM;
			if (node.op === '/' || node.op === 'ncr') return ATOM;
			if (node.op === '^') return POWER;
			return PRODUCT;
		case 'post':
			return ['%', '!', '°'].includes(node.op) ? POSTFIX : POWER;
		case 'num':
			return /E/.test(node.text) ? PRODUCT : ATOM;
		default:
			return ATOM;
	}
}

const paren = (/** @type {string} */ tex) => `\\left(${tex}\\right)`;

/** Nombres de las funciones en LaTeX: los que KaTeX no tiene, con `\operatorname`. */
const FUNCTION_NAMES = /** @type {Record<string, string>} */ ({
	cos: '\\cos',
	ln: '\\ln',
	log: '\\log',
	senh: '\\operatorname{senh}',
	cosh: '\\cosh',
});

/** @param {string} name */
const functionName = (name) => FUNCTION_NAMES[name] ?? `\\operatorname{${name}}`;

/**
 * Escribe un número con la coma decimal y la notación científica como potencia de 10.
 * @param {string} text Como lo escribió el alumno (`2.5`, `1,6E-19`).
 */
function number(text) {
	const [mantissa, exponent] = text.split('E');
	const decimal = mantissa.replace(/[.,]/, '{,}').replace(/\{,\}$/, '');
	if (exponent === undefined) return decimal;
	return `${decimal} \\cdot 10^{${Number(exponent.replace('−', '-'))}}`;
}

/**
 * Lo de la derecha de una multiplicación sin signo necesita el punto: un número (`2 · 3`, no
 * `23`) o una fracción (`2 · ¾`, no el número mixto `2¾`).
 */
const needsDot = (/** @type {string} */ tex) => /^\d/.test(tex) || tex.startsWith('\\dfrac');

/**
 * Árbol → LaTeX.
 * @param {Node | PolarNode} node
 * @returns {string}
 */
export function toLatex(node) {
	/** Escribe un hijo, con paréntesis si su prioridad es menor que `min`. */
	const child = (/** @type {Node} */ node, /** @type {number} */ min) => {
		const tex = toLatex(node);
		return precedence(node) < min ? paren(tex) : tex;
	};

	switch (node.type) {
		case 'polar':
			return `{${child(node.modulus, POWER)}}_{${toLatex(node.argument)}}`;
		case 'num':
			return number(node.text);
		case 'const':
			return { π: '\\pi', e: 'e', ans: '\\mathrm{Ans}', m: 'M' }[node.name];
		case 'var':
			return node.name.length === 1 ? node.name : `\\mathit{${node.name}}`;
		case 'neg': {
			// `-(-2)` y `-(a+b)` llevan paréntesis; `-2^2` no.
			const inner = node.arg.type === 'neg' ? paren(toLatex(node.arg)) : child(node.arg, SIGN);
			return `-${inner}`;
		}
		case 'bin': {
			const { op, left, right } = node;
			if (op === '+' || op === '-') {
				// Lo de la derecha de una resta lleva paréntesis si es otra suma: `a-(b+c)`.
				const r = right.type === 'neg' ? paren(toLatex(right)) : child(right, op === '-' ? SUM + 1 : SUM);
				return `${toLatex(left)} ${op === '+' ? '+' : '-'} ${r}`;
			}
			if (op === '/') return `\\dfrac{${toLatex(left)}}{${toLatex(right)}}`;
			if (op === '^') {
				const base = left.type === 'neg' || precedence(left) <= POWER || left.op === '/' ? paren(toLatex(left)) : toLatex(left);
				return `${base}^{${toLatex(right)}}`;
			}
			if (op === 'ncr') return `\\dbinom{${toLatex(left)}}{${toLatex(right)}}`;
			const l = child(left, PRODUCT);
			const r = right.type === 'neg' ? paren(toLatex(right)) : child(right, PRODUCT + 1);
			if (op === 'mod') return `${l} \\bmod ${r}`;
			if (op === 'npr') return `V_{${l},\\,${r}}`;
			// Multiplicación: con punto si se escribió o si se juntarían dos números.
			if (!node.implicit || needsDot(r)) return `${l} \\cdot ${r}`;
			return `${l}\\,${r}`;
		}
		case 'post': {
			if (node.op === '!') return `${child(node.arg, POSTFIX)}!`;
			if (node.op === '°') return `${child(node.arg, POSTFIX)}^{\\circ}`;
			if (node.op === '%') return `${child(node.arg, POSTFIX)}\\%`;
			const exponent = { '²': '2', '³': '3', '⁻¹': '-1' }[node.op];
			const base = node.arg.type === 'neg' || precedence(node.arg) <= POWER || (node.arg.type === 'bin' && node.arg.op === '/') ? paren(toLatex(node.arg)) : toLatex(node.arg);
			return `${base}^{${exponent}}`;
		}
		case 'root':
			return node.index === 2 ? `\\sqrt{${toLatex(node.arg)}}` : `\\sqrt[3]{${toLatex(node.arg)}}`;
		case 'call': {
			const args = node.args.map(toLatex);
			switch (node.name) {
				case 'raiz':
					return args.length === 1 ? `\\sqrt{${args[0]}}` : `\\sqrt[${args[1]}]{${args[0]}}`;
				case 'abs':
					return `\\left|${args[0]}\\right|`;
				case 'exp':
					return `e^{${args[0]}}`;
				case 'log':
					return args.length === 1 ? `\\log${paren(args[0])}` : `\\log_{${args[1]}}${paren(args[0])}`;
				default:
					return `${functionName(node.name)}${paren(args.join(';\\,'))}`;
			}
		}
	}
}

/** Un extremo de un intervalo en LaTeX. */
function endpointLatex(/** @type {string} */ text) {
	const infinite = infinityOf(text);
	if (infinite !== null) return infinite > 0 ? '+\\infty' : '-\\infty';
	return toLatex(read(text));
}

/**
 * Vista previa de una respuesta según su variante. Lanza `AnswerError` si no se lee.
 * @param {string} text
 * @param {(typeof import('./answer.js').VARIANTS)[number]} variant
 * @param {string[]} [variables]
 * @param {import('./answer.js').ReadOptions & { size?: number }} [options] Cómo se lee y, en un
 *   punto o unos vectores, cuántas coordenadas se esperan.
 */
export function previewLatex(text, variant, variables = [], { size = 0, ...options } = {}) {
	const item = (/** @type {string} */ part) => toLatex(read(part, variables, options));
	const vector = (/** @type {string[]} */ parts) => `\\left(${parts.map(item).join(';\\ ')}\\right)`;
	switch (variant) {
		case 'valor':
			return item(text);
		case 'limite':
			if (isNoLimit(text)) return '\\nexists';
			return infinityOf(text) === null ? item(text) : endpointLatex(text);
		case 'soluciones':
			return splitList(text).map(item).join(';\\quad ');
		case 'punto':
		case 'parametrica':
			return vector(splitCoordinates(text, size));
		case 'base':
			return splitVectors(text, size).map(vector).join(',\\ ');
		case 'ecuaciones':
			readEquations(text, variables);
			return splitList(text)
				.map((equation) => equation.split('=').map(item).join(' = '))
				.join(';\\quad ');
		case 'intervalo': {
			readSet(text);
			const compact = text.trim();
			if (/^(∅|\{\s*\}|vacio|vacío)$/i.test(compact)) return '\\varnothing';
			if (/^(r|ℝ)$/i.test(compact)) return '\\mathbb{R}';
			return compact
				.split(/\s*(?:∪|\bU\b|\bu\b)\s*/)
				.map((piece) => {
					const match = /** @type {RegExpExecArray} */ (/^([[(])(.*)([\])])$/.exec(piece.trim()));
					const [low, high] = splitList(match[2]).map(endpointLatex);
					return `\\left${match[1]}${low};\\ ${high}\\right${match[3]}`;
				})
				.join(' \\cup ');
		}
		case 'matriz':
			return matrixLatex(readMatrixText(text), variables, options);
	}
}

/**
 * Vista previa de una matriz a partir de sus casillas; las vacías salen como un cuadradito.
 * Lanza `AnswerError` (con la casilla) si alguna no se lee.
 * @param {string[][]} cells
 * @param {string[]} [variables]
 * @param {import('./answer.js').ReadOptions} [options]
 */
export function matrixLatex(cells, variables = [], options = {}) {
	const filled = cells.map((row) => row.map((cell) => (cell.trim() ? cell : '0')));
	const nodes = readMatrix(filled, variables, options);
	const body = nodes.map((row, r) => row.map((node, c) => (cells[r][c].trim() ? toLatex(node) : '\\square')).join(' & ')).join(' \\\\ ');
	return `\\begin{pmatrix} ${body} \\end{pmatrix}`;
}
