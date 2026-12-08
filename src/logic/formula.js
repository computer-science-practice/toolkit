// @ts-check
// Intérprete de fórmulas de la lógica de enunciados: lee texto con la notación habitual en
// España (¬ ∧ ∨ → ↔) o con teclado normal (~ & | -> <->) y lo escribe de vuelta.
// La lectura depende del convenio de prioridad elegido (ver conventions.js).

import { getConvention, levelOf } from './conventions.js';

/** @typedef {import('./conventions.js').BinaryOperator} BinaryOperator */
/** @typedef {import('./conventions.js').Convention} Convention */

/**
 * @typedef {{ type: 'atom'; name: string }
 *   | { type: 'not'; arg: Formula }
 *   | { type: BinaryOperator; left: Formula; right: Formula }} Formula
 */

/**
 * Error de lectura. `code` identifica el problema para mostrarlo traducido; `position` es el
 * índice del carácter donde se detecta.
 */
export class FormulaError extends Error {
	/**
	 * @param {'empty' | 'invalid-character' | 'unexpected-token' | 'unexpected-end'
	 *   | 'unclosed-paren' | 'ambiguous-mix' | 'ambiguous-chain'} code
	 * @param {number} position
	 * @param {string} message
	 * @param {Record<string, unknown>} [details]
	 */
	constructor(code, position, message, details = {}) {
		super(message);
		this.name = 'FormulaError';
		this.code = code;
		this.position = position;
		this.details = details;
	}
}

/** Símbolos aceptados para cada conectiva. El primero es el que se usa al escribir. */
export const SYMBOLS = /** @type {const} */ ({
	not: ['¬', '~', '!'],
	and: ['∧', '&', '^'],
	or: ['∨', '|'],
	imp: ['→', '->', '=>'],
	iff: ['↔', '<->', '<=>'],
});

/** Símbolos para escribir con teclado normal. */
const ASCII = { not: '~', and: '&', or: '|', imp: '->', iff: '<->' };

const BINARY = /** @type {BinaryOperator[]} */ (['and', 'or', 'imp', 'iff']);

/** Símbolo → conectiva, con los símbolos largos primero para que `<->` no se lea como `<`. */
const SYMBOL_TABLE = Object.entries(SYMBOLS)
	.flatMap(([op, symbols]) => symbols.map((symbol) => ({ op, symbol })))
	.sort((a, b) => b.symbol.length - a.symbol.length);

const ATOM = /[A-Za-z][0-9]*/y;

/**
 * @typedef {{ kind: 'op'; op: string; position: number }
 *   | { kind: 'atom'; name: string; position: number }
 *   | { kind: '(' | ')'; position: number }} Token
 */

/**
 * @param {string} text
 * @returns {Token[]}
 */
function tokenize(text) {
	/** @type {Token[]} */
	const tokens = [];
	let i = 0;
	while (i < text.length) {
		const char = text[i];
		if (/\s/.test(char)) {
			i++;
			continue;
		}
		if (char === '(' || char === ')') {
			tokens.push({ kind: char, position: i });
			i++;
			continue;
		}
		const match = SYMBOL_TABLE.find(({ symbol }) => text.startsWith(symbol, i));
		if (match) {
			tokens.push({ kind: 'op', op: match.op, position: i });
			i += match.symbol.length;
			continue;
		}
		ATOM.lastIndex = i;
		const atom = ATOM.exec(text);
		if (atom) {
			tokens.push({ kind: 'atom', name: atom[0], position: i });
			i += atom[0].length;
			continue;
		}
		throw new FormulaError('invalid-character', i, `Carácter no válido: «${char}».`, { character: char });
	}
	return tokens;
}

/**
 * Lee una fórmula con el convenio indicado.
 * @param {string} text
 * @param {string} [conventionId] Convenio de prioridad; por defecto, el estricto.
 * @returns {Formula}
 * @throws {FormulaError}
 */
export function parse(text, conventionId) {
	const convention = getConvention(conventionId);
	const tokens = tokenize(text);
	if (tokens.length === 0) throw new FormulaError('empty', 0, 'La fórmula está vacía.');

	let index = 0;
	const peek = () => tokens[index];
	const end = () => text.length;

	/** @param {number} levelIndex @returns {Formula} */
	function parseLevel(levelIndex) {
		if (levelIndex === convention.levels.length) return parseUnary();
		const level = convention.levels[levelIndex];

		let left = parseLevel(levelIndex + 1);
		/** @type {BinaryOperator | null} */
		let previous = null;

		for (;;) {
			const token = peek();
			if (token?.kind !== 'op' || !level.ops.includes(/** @type {BinaryOperator} */ (token.op))) {
				return left;
			}
			const op = /** @type {BinaryOperator} */ (token.op);
			if (previous && previous !== op && !level.mix) {
				throw new FormulaError(
					'ambiguous-mix',
					token.position,
					'Mezclar estas conectivas sin paréntesis se lee distinto según el convenio: añade paréntesis.',
					{ ops: [previous, op] },
				);
			}
			if (previous === op && level.assoc === 'none') {
				throw new FormulaError(
					'ambiguous-chain',
					token.position,
					'Encadenar esta conectiva sin paréntesis se lee distinto según el convenio: añade paréntesis.',
					{ op },
				);
			}
			index++;
			if (level.assoc === 'right' && !level.mix) {
				return { type: op, left, right: parseLevel(levelIndex) };
			}
			left = { type: op, left, right: parseLevel(levelIndex + 1) };
			previous = op;
		}
	}

	/** @returns {Formula} */
	function parseUnary() {
		const token = peek();
		if (!token) throw new FormulaError('unexpected-end', end(), 'La fórmula está incompleta.');
		if (token.kind === 'op' && token.op === 'not') {
			index++;
			return { type: 'not', arg: parseUnary() };
		}
		if (token.kind === 'atom') {
			index++;
			return { type: 'atom', name: token.name };
		}
		if (token.kind === '(') {
			index++;
			const inner = parseLevel(0);
			const close = peek();
			if (close?.kind !== ')') {
				throw new FormulaError('unclosed-paren', token.position, 'Falta cerrar un paréntesis.');
			}
			index++;
			return inner;
		}
		throw unexpected(token);
	}

	/** @param {Token} token */
	function unexpected(token) {
		return new FormulaError('unexpected-token', token.position, 'Aquí no se esperaba este símbolo.', {
			token: token.kind === 'atom' ? token.name : token.kind === 'op' ? token.op : token.kind,
		});
	}

	const formula = parseLevel(0);
	const rest = peek();
	if (rest) throw unexpected(rest);
	return formula;
}

/**
 * Escribe una fórmula con los paréntesis justos para el convenio indicado.
 * @param {Formula} formula
 * @param {string} [conventionId]
 * @param {{ ascii?: boolean }} [options] `ascii`: símbolos de teclado normal.
 * @returns {string}
 */
export function format(formula, conventionId, { ascii = false } = {}) {
	const convention = getConvention(conventionId);
	/** @param {keyof typeof SYMBOLS} op */
	const symbol = (op) => (ascii ? ASCII[op] : SYMBOLS[op][0]);

	/** @param {Formula} node @returns {string} */
	function write(node) {
		if (node.type === 'atom') return node.name;
		if (node.type === 'not') {
			const inner = write(node.arg);
			return symbol('not') + (isBinary(node.arg) ? `(${inner})` : inner);
		}
		const left = wrap(node.left, node.type, 'left');
		const right = wrap(node.right, node.type, 'right');
		return `${left} ${symbol(node.type)} ${right}`;
	}

	/** @param {Formula} child @param {BinaryOperator} parent @param {'left' | 'right'} side */
	function wrap(child, parent, side) {
		const text = write(child);
		return needsParens(child, parent, side, convention) ? `(${text})` : text;
	}

	return write(formula);
}

/** @param {Formula} node @returns {node is Extract<Formula, { left: Formula }>} */
function isBinary(node) {
	return BINARY.includes(/** @type {BinaryOperator} */ (node.type));
}

/**
 * @param {Formula} child
 * @param {BinaryOperator} parent
 * @param {'left' | 'right'} side
 * @param {Convention} convention
 */
function needsParens(child, parent, side, convention) {
	if (!isBinary(child)) return false;
	const childLevel = levelOf(convention, child.type);
	const parentLevel = levelOf(convention, parent);
	if (childLevel !== parentLevel) return childLevel < parentLevel;
	const level = convention.levels[childLevel];
	if (child.type !== parent && !level.mix) return true;
	if (level.assoc === 'left') return side === 'right';
	if (level.assoc === 'right') return side === 'left';
	return true;
}

/**
 * Si dos fórmulas son idénticas (misma estructura), no solo equivalentes.
 * @param {Formula} a
 * @param {Formula} b
 * @returns {boolean}
 */
export function sameFormula(a, b) {
	if (a.type !== b.type) return false;
	if (a.type === 'atom') return a.name === /** @type {typeof a} */ (b).name;
	if (a.type === 'not') return sameFormula(a.arg, /** @type {typeof a} */ (b).arg);
	const other = /** @type {typeof a} */ (b);
	return sameFormula(a.left, other.left) && sameFormula(a.right, other.right);
}
