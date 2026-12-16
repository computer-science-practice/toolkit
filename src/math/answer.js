// @ts-check
// Corrección de las respuestas matemáticas: por lo que valen, no por cómo se escriben. `0,75`,
// `3/4` y `6/8` son la misma respuesta; `2x+2` y `2(x+1)` también (se comparan dando valores a
// las variables). Si el ejercicio pide una forma (fracción irreducible, raíz simplificada…), se
// comprueba aparte: el valor puede estar bien y la forma no.
//
// La respuesta se lee con el motor de la calculadora (la misma notación: `sen`, `tg`,
// coma decimal, `raiz(2)`, `pi`…), sin `Ans` ni memoria y con los paréntesis cerrados.
//
// Variantes (una por ejercicio):
// - `valor`: una expresión.
// - `soluciones`: varias, en cualquier orden, separadas por `;` (o por una coma y un espacio);
//   sin soluciones, la casilla "No tiene solución".
// - `punto`: coordenadas en orden, con o sin paréntesis: `(1; -2)`.
// - `intervalo`: intervalos unidos con `U` o `∪`: `(-inf; 2] U [3; +inf)`, `R`, `∅`.
// - `matriz`: una casilla por elemento (`cells`, por filas). También se lee escrita en una línea,
//   por filas, con los elementos separados por una coma y un espacio y las filas por `;`:
//   `1, 2; 3, 4` (así la usan las pruebas y el generador).

import { CalculatorError, evaluateTree, parse } from '../calculator/engine.js';
import { FORMS, matchesForm } from './forms.js';

/** @typedef {import('../calculator/engine.js').Node} Node */

export { FORMS };

/** Variantes de respuesta. */
export const VARIANTS = /** @type {const} */ (['valor', 'soluciones', 'punto', 'intervalo', 'matriz']);

/** Error al leer lo que ha escrito el alumno; `code` elige el mensaje. */
export class AnswerError extends Error {
	/**
	 * @param {string} code `empty`, `syntax`, `parenthesis`, `unknown`, `arguments`, `math`,
	 *   `overflow` (del motor) o `separator`, `bracket`, `infinity`, `order`, `size` (de las listas
	 *   e intervalos) o `rows`, `dimension` (de las matrices).
	 * @param {string} [detail]
	 */
	constructor(code, detail) {
		super(detail ? `${code}: ${detail}` : code);
		this.name = 'AnswerError';
		this.code = code;
		this.detail = detail;
		/** @type {number | string | undefined} Elemento de la lista (desde 1) o casilla de la matriz. */
		this.item = undefined;
	}
}

/**
 * Lee una expresión con las variables del ejercicio.
 * @param {string} text
 * @param {string[]} [variables]
 * @returns {Node}
 */
export function read(text, variables = []) {
	try {
		return parse(text, { variables, memory: false, autoClose: false });
	} catch (error) {
		if (error instanceof CalculatorError) throw new AnswerError(error.code, error.detail);
		throw error;
	}
}

/** Dos números son iguales salvo el redondeo de la coma flotante. */
export const close = (/** @type {number} */ a, /** @type {number} */ b) =>
	a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

/** Calcula, o `null` si en ese punto no se puede (fuera del dominio). Ángulos en radianes. */
function value(/** @type {Node} */ node, /** @type {Record<string, number>} */ values = {}) {
	try {
		return evaluateTree(node, { angle: 'rad' }, values);
	} catch (error) {
		if (error instanceof CalculatorError) return null;
		throw error;
	}
}

/** Generador de números pseudoaleatorios con semilla: la corrección no cambia de una vez a otra. */
function random(seed = 12345) {
	let state = seed;
	return () => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state / 2147483648;
	};
}

/**
 * Las dos expresiones valen lo mismo. Sin variables, se calculan; con variables, se comparan en
 * muchos puntos: donde la esperada existe, la del alumno tiene que existir y valer lo mismo.
 * @param {Node} expected
 * @param {Node} given
 * @param {string[]} [variables]
 */
export function equivalent(expected, given, variables = []) {
	if (variables.length === 0) {
		const [a, b] = [value(expected), value(given)];
		return a !== null && b !== null && close(a, b);
	}
	const next = random();
	let agreed = 0;
	for (let attempt = 0; attempt < 200 && agreed < 12; attempt++) {
		// Puntos entre -5 y 5; uno de cada tres, cerca de 0 (donde cambian muchas funciones).
		const spread = attempt % 3 === 0 ? 1 : 5;
		const values = Object.fromEntries(variables.map((name) => [name, (next() * 2 - 1) * spread]));
		const a = value(expected, values);
		if (a === null) continue;
		const b = value(given, values);
		if (b === null || !close(a, b)) return false;
		agreed++;
	}
	return agreed >= 6;
}

/**
 * Dos primitivas: su diferencia es la misma en todos los puntos (con la constante `C` a 0).
 * @param {Node} expected
 * @param {Node} given
 * @param {string[]} variables
 */
export function sameUpToConstant(expected, given, variables) {
	const next = random();
	let difference = null;
	let agreed = 0;
	for (let attempt = 0; attempt < 200 && agreed < 12; attempt++) {
		const spread = attempt % 3 === 0 ? 1 : 5;
		const values = { ...Object.fromEntries(variables.map((name) => [name, (next() * 2 - 1) * spread])), c: 0 };
		const a = value(expected, values);
		if (a === null) continue;
		const b = value(given, values);
		if (b === null) return false;
		if (difference === null) difference = b - a;
		else if (Math.abs(b - a - difference) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) return false;
		agreed++;
	}
	return agreed >= 6;
}

/**
 * Parte una lista: por `;` si hay alguno; si no, por las comas que no están entre dos cifras
 * (`2, 5` son dos elementos; `2,5` es un decimal). Solo en el primer nivel de paréntesis.
 * @param {string} text
 */
export function splitList(text) {
	const semicolon = topLevel(text).some((index) => text[index] === ';');
	const parts = [];
	let start = 0;
	for (const index of topLevel(text)) {
		const character = text[index];
		const decimal = /\d/.test(text[index - 1] ?? '') && /\d/.test(text[index + 1] ?? '');
		if (character === ';' || (!semicolon && character === ',' && !decimal)) {
			parts.push(text.slice(start, index));
			start = index + 1;
		}
	}
	parts.push(text.slice(start));
	return parts.map((part) => part.trim());
}

/** Posiciones de `;` y `,` fuera de paréntesis. */
function topLevel(/** @type {string} */ text) {
	const positions = [];
	let depth = 0;
	for (let index = 0; index < text.length; index++) {
		const character = text[index];
		if ('([{'.includes(character)) depth++;
		else if (')]}'.includes(character)) depth--;
		else if (depth === 0 && (character === ';' || character === ',')) positions.push(index);
	}
	return positions;
}

/**
 * Resultado de corregir.
 * @typedef {{ result: 'correct' }
 *   | { result: 'incorrect'; reason?: 'missing' | 'extra' | 'none' | 'some' }
 *   | { result: 'form'; form: string }
 *   | { result: 'error'; code: string; detail?: string; item?: number | string }} Check
 */

/**
 * Ejercicio, tal como está en su YAML.
 * @typedef {object} MathExercise
 * @property {{ valor?: string; soluciones?: string[]; punto?: string[]; intervalo?: string; matriz?: string[][] }} respuesta
 * @property {string[]} [variables]
 * @property {string} [forma]
 * @property {boolean} [constante] La respuesta es una primitiva: vale cualquiera que se diferencie
 *   en una constante, escrita o no con `C`.
 */

/** Variables con las que se lee la respuesta: con `constante`, también la `C` (en minúscula). */
export const answerVariables = (/** @type {MathExercise} */ exercise) =>
	exercise.constante ? [...(exercise.variables ?? []), 'c'] : (exercise.variables ?? []);

/** Variante de un ejercicio. */
export const variantOf = (/** @type {MathExercise} */ exercise) =>
	/** @type {(typeof VARIANTS)[number]} */ (VARIANTS.find((variant) => exercise.respuesta[variant] !== undefined));

/**
 * Corrige una respuesta.
 * @param {MathExercise} exercise
 * @param {{ text?: string; none?: boolean; cells?: string[][] }} answer `none`: marcada "No tiene
 *   solución"; `cells`: las casillas de una matriz, por filas.
 * @returns {Check}
 */
export function checkAnswer(exercise, { text = '', none = false, cells }) {
	const variables = exercise.variables ?? [];
	const variant = variantOf(exercise);
	try {
		switch (variant) {
			case 'valor':
				if (exercise.constante) {
					const names = answerVariables(exercise);
					return sameUpToConstant(read(exercise.respuesta.valor ?? '', names), read(text, names), variables) ? { result: 'correct' } : { result: 'incorrect' };
				}
				return checkValue(read(exercise.respuesta.valor ?? '', variables), read(text, variables), variables, exercise.forma);
			case 'soluciones':
				return checkSolutions(exercise, text, none);
			case 'punto':
				return checkPoint(exercise, text);
			case 'intervalo':
				return sameSet(readSet(exercise.respuesta.intervalo ?? ''), readSet(text)) ? { result: 'correct' } : { result: 'incorrect' };
			case 'matriz':
				return checkMatrix(exercise, cells ?? readMatrixText(text));
		}
	} catch (error) {
		if (error instanceof AnswerError) return { result: 'error', code: error.code, detail: error.detail, item: error.item };
		throw error;
	}
}

/**
 * @param {Node} expected
 * @param {Node} given
 * @param {string[]} variables
 * @param {string} [form]
 * @returns {Check}
 */
function checkValue(expected, given, variables, form) {
	if (!equivalent(expected, given, variables)) return { result: 'incorrect' };
	if (form && !matchesForm(given, form)) return { result: 'form', form };
	return { result: 'correct' };
}

/** Lee los elementos de una lista; un error dice en cuál está (desde 1). */
function readItems(/** @type {string} */ text, /** @type {string[]} */ variables) {
	return splitList(text).map((part, index) => {
		try {
			return read(part, variables);
		} catch (error) {
			if (error instanceof AnswerError) Object.assign(error, { item: index + 1 });
			throw error;
		}
	});
}

/**
 * @param {MathExercise} exercise
 * @param {string} text
 * @param {boolean} none
 * @returns {Check}
 */
function checkSolutions(exercise, text, none) {
	const variables = exercise.variables ?? [];
	const expected = (exercise.respuesta.soluciones ?? []).map((solution) => read(solution, variables));
	if (none) return expected.length === 0 ? { result: 'correct' } : { result: 'incorrect', reason: 'some' };
	if (!text.trim()) throw new AnswerError('empty');
	if (expected.length === 0) return { result: 'incorrect', reason: 'none' };
	// Sin repetidas: una raíz doble se escribe una vez (o dos, da igual).
	const given = readItems(text, variables).filter(
		(item, index, all) => !all.slice(0, index).some((other) => equivalent(other, item, variables)),
	);
	if (given.some((item) => !expected.some((solution) => equivalent(solution, item, variables)))) {
		return { result: 'incorrect', reason: 'extra' };
	}
	if (expected.some((solution) => !given.some((item) => equivalent(solution, item, variables)))) {
		return { result: 'incorrect', reason: 'missing' };
	}
	const wrongForm = exercise.forma && given.find((item) => !matchesForm(item, /** @type {string} */ (exercise.forma)));
	if (wrongForm) return { result: 'form', form: /** @type {string} */ (exercise.forma) };
	return { result: 'correct' };
}

/** Quita un par de paréntesis que envuelva todo: `(1; 2)` → `1; 2`. */
export function unwrap(/** @type {string} */ text) {
	const trimmed = text.trim();
	if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return trimmed;
	let depth = 0;
	for (let index = 0; index < trimmed.length; index++) {
		if (trimmed[index] === '(') depth++;
		else if (trimmed[index] === ')') depth--;
		if (depth === 0 && index < trimmed.length - 1) return trimmed;
	}
	return trimmed.slice(1, -1);
}

/**
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkPoint(exercise, text) {
	const variables = exercise.variables ?? [];
	const expected = (exercise.respuesta.punto ?? []).map((coordinate) => read(coordinate, variables));
	if (!text.trim()) throw new AnswerError('empty');
	const given = readItems(unwrap(text), variables);
	if (given.length !== expected.length) throw new AnswerError('size', String(expected.length));
	for (let index = 0; index < expected.length; index++) {
		if (!equivalent(expected[index], given[index], variables)) return { result: 'incorrect' };
	}
	if (exercise.forma && given.some((item) => !matchesForm(item, /** @type {string} */ (exercise.forma)))) {
		return { result: 'form', form: /** @type {string} */ (exercise.forma) };
	}
	return { result: 'correct' };
}

/** Quita unos corchetes que envuelvan todo: `[1, 2; 3, 4]` → `1, 2; 3, 4`. */
function unwrapBrackets(/** @type {string} */ text) {
	const trimmed = unwrap(text);
	if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return trimmed;
	let depth = 0;
	for (let index = 0; index < trimmed.length; index++) {
		if ('([{'.includes(trimmed[index])) depth++;
		else if (')]}'.includes(trimmed[index])) depth--;
		if (depth === 0 && index < trimmed.length - 1) return trimmed;
	}
	return trimmed.slice(1, -1);
}

/**
 * Parte una matriz escrita por filas, `1, 2; 3, 4`, en sus casillas. Todas las filas tienen que
 * tener los mismos elementos.
 * @param {string} text
 * @returns {string[][]}
 */
export function readMatrixText(text) {
	if (!text.trim()) throw new AnswerError('empty');
	const rows = rowTexts(unwrapBrackets(text)).map((row) => splitList(row));
	if (rows.some((row) => row.length !== rows[0].length)) throw new AnswerError('rows');
	return rows;
}

/**
 * Lee las casillas de una matriz; un error dice en cuál está ("(fila, columna)").
 * @param {string[][]} cells
 * @param {string[]} [variables]
 * @returns {Node[][]}
 */
export function readMatrix(cells, variables = []) {
	return cells.map((row, r) =>
		row.map((cell, c) => {
			try {
				return read(cell, variables);
			} catch (error) {
				if (error instanceof AnswerError) error.item = `(${r + 1}, ${c + 1})`;
				throw error;
			}
		}),
	);
}

/** Las filas: el texto partido por los `;` de primer nivel. */
function rowTexts(/** @type {string} */ text) {
	const rows = [];
	let start = 0;
	let depth = 0;
	for (let index = 0; index < text.length; index++) {
		const character = text[index];
		if ('([{'.includes(character)) depth++;
		else if (')]}'.includes(character)) depth--;
		else if (depth === 0 && character === ';') {
			rows.push(text.slice(start, index));
			start = index + 1;
		}
	}
	rows.push(text.slice(start));
	return rows;
}

/**
 * @param {MathExercise} exercise
 * @param {string[][]} cells
 * @returns {Check}
 */
function checkMatrix(exercise, cells) {
	const variables = exercise.variables ?? [];
	const expected = (exercise.respuesta.matriz ?? []).map((row) => row.map((cell) => read(cell, variables)));
	const given = readMatrix(cells, variables);
	if (given.length !== expected.length || given[0].length !== expected[0].length) {
		throw new AnswerError('dimension', `${expected.length} × ${expected[0].length}`);
	}
	const same = expected.every((row, r) => row.every((cell, c) => equivalent(cell, given[r][c], variables)));
	if (!same) return { result: 'incorrect' };
	if (exercise.forma && given.flat().some((item) => !matchesForm(item, /** @type {string} */ (exercise.forma)))) {
		return { result: 'form', form: /** @type {string} */ (exercise.forma) };
	}
	return { result: 'correct' };
}

/** @typedef {{ low: number; high: number; lowClosed: boolean; highClosed: boolean }} Interval */

/** Un extremo: un número o ±infinito. */
function endpoint(/** @type {string} */ text) {
	const compact = text.replace(/\s+/g, '').toLowerCase();
	if (/^\+?(inf|∞|infinito|infinity)$/.test(compact)) return Infinity;
	if (/^[-−](inf|∞|infinito|infinity)$/.test(compact)) return -Infinity;
	const number = value(read(text));
	if (number === null) throw new AnswerError('math', text.trim());
	return number;
}

/**
 * Lee un conjunto de números escrito con intervalos: `[1; 3) U (5; +inf)`, `R`, `∅`.
 * Devuelve los intervalos ordenados y unidos donde se tocan.
 * @param {string} text
 * @returns {Interval[]}
 */
export function readSet(text) {
	const compact = text.trim();
	if (!compact) throw new AnswerError('empty');
	if (/^(∅|\{\s*\}|vacio|vacío)$/i.test(compact)) return [];
	if (/^(r|ℝ)$/i.test(compact)) return [{ low: -Infinity, high: Infinity, lowClosed: false, highClosed: false }];
	const pieces = compact.split(/\s*(?:∪|\bU\b|\bu\b)\s*/);
	/** @type {Interval[]} */
	const intervals = pieces.map((piece) => {
		const match = /^([[(])(.*)([\])])$/.exec(piece.trim());
		if (!match) throw new AnswerError('bracket', piece.trim());
		const ends = splitList(match[2]);
		if (ends.length !== 2) throw new AnswerError('separator', piece.trim());
		const [low, high] = ends.map(endpoint);
		const lowClosed = match[1] === '[';
		const highClosed = match[3] === ']';
		if ((low === -Infinity && lowClosed) || (high === Infinity && highClosed) || low === Infinity || high === -Infinity) {
			throw new AnswerError('infinity', piece.trim());
		}
		if (low > high || (low === high && !(lowClosed && highClosed))) throw new AnswerError('order', piece.trim());
		return { low, high, lowClosed, highClosed };
	});
	intervals.sort((a, b) => a.low - b.low || Number(b.lowClosed) - Number(a.lowClosed));
	/** @type {Interval[]} */
	const merged = [];
	for (const interval of intervals) {
		const last = merged.at(-1);
		const touches = last && (interval.low < last.high || (close(interval.low, last.high) && (interval.lowClosed || last.highClosed)));
		if (!last || !touches) {
			merged.push({ ...interval });
		} else if (interval.high > last.high || (close(interval.high, last.high) && interval.highClosed)) {
			last.highClosed = close(interval.high, last.high) ? last.highClosed || interval.highClosed : interval.highClosed;
			last.high = Math.max(last.high, interval.high);
		}
	}
	return merged;
}

/** Los dos conjuntos son el mismo. */
export function sameSet(/** @type {Interval[]} */ a, /** @type {Interval[]} */ b) {
	return (
		a.length === b.length &&
		a.every(
			(interval, index) =>
				close(interval.low, b[index].low) &&
				close(interval.high, b[index].high) &&
				interval.lowClosed === b[index].lowClosed &&
				interval.highClosed === b[index].highClosed,
		)
	);
}

/**
 * La respuesta del ejercicio se lee y, si pide una forma, la cumple. Para detener los errores al
 * compilar. Devuelve el problema o `null`.
 * @param {MathExercise} exercise
 * @returns {string | null}
 */
export function exerciseProblem(exercise) {
	const variables = answerVariables(exercise);
	const variant = variantOf(exercise);
	const given = VARIANTS.filter((name) => exercise.respuesta[name] !== undefined);
	if (given.length !== 1) return `La respuesta tiene que tener una sola variante (${VARIANTS.join(', ')}).`;
	try {
		/** @type {string[]} */
		const texts =
			variant === 'valor'
				? [exercise.respuesta.valor ?? '']
				: variant === 'intervalo'
					? []
					: variant === 'matriz'
						? (exercise.respuesta.matriz ?? []).flat()
						: (exercise.respuesta[variant] ?? []);
		for (const text of texts) {
			const node = read(text, variables);
			if (variables.length === 0 && value(node) === null) return `"${text}" no se puede calcular.`;
			if (exercise.forma && !matchesForm(node, exercise.forma)) return `"${text}" no tiene la forma "${exercise.forma}".`;
		}
		if (variant === 'intervalo') readSet(exercise.respuesta.intervalo ?? '');
		if (variant === 'punto' && texts.length < 2) return 'Un punto tiene al menos dos coordenadas.';
		if (variant === 'matriz') {
			const rows = exercise.respuesta.matriz ?? [];
			if (rows.length === 0 || rows.some((row) => row.length === 0 || row.length !== rows[0].length)) {
				return 'Una matriz tiene al menos una fila, y todas con los mismos elementos.';
			}
		}
		return null;
	} catch (error) {
		if (error instanceof AnswerError) return `La respuesta no se lee: ${error.message}`;
		throw error;
	}
}
