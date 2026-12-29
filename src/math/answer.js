// @ts-check
// Corrección de las respuestas matemáticas: por lo que valen, no por cómo se escriben. `0,75`,
// `3/4` y `6/8` son la misma respuesta; `2x+2` y `2(x+1)` también (se comparan dando valores a
// las variables). Si el ejercicio pide una forma (fracción irreducible, raíz simplificada…), se
// comprueba aparte: el valor puede estar bien y la forma no.
//
// La respuesta se lee con el motor de la calculadora (la misma notación: `sen`, `tg`,
// coma decimal, `raiz(2)`, `pi`…), sin `Ans` ni memoria y con los paréntesis cerrados. El valor
// absoluto se escribe `abs(x)` o con barras, `|x|`.
//
// Variantes (una por ejercicio):
// - `valor`: una expresión.
// - `limite`: una expresión, más o menos infinito (`+inf`, `-inf`) o "no existe", con su casilla.
//   Sirve para límites, integrales impropias y sumas de series: así el campo no dice si es finito.
// - `soluciones`: varias, en cualquier orden, separadas por `;` (o por una coma y un espacio);
//   sin soluciones, la casilla "No tiene solución".
// - `punto`: coordenadas en orden, con o sin paréntesis: `(1; -2)`.
// - `intervalo`: intervalos unidos con `U` o `∪`: `(-inf; 2] U [3; +inf)`, `R`, `∅`.
// - `matriz`: una casilla por elemento (`cells`, por filas). También se lee escrita en una línea,
//   por filas, con los elementos separados por una coma y un espacio y las filas por `;`:
//   `1, 2; 3, 4` (así la usan las pruebas y el generador).
//
// Y las que tienen muchas respuestas válidas, que se corrigen por lo que cumplen (ver linear.js):
// - `base`: vectores que generan el mismo subespacio que los esperados, sin sobrar ninguno:
//   `(1; 0; 2), (0; 1; 1)`. Con uno solo, cualquier múltiplo no nulo (un vector propio, el director
//   de una recta). Con `condicion`, además ortogonales u ortonormales.
// - `ecuaciones`: ecuaciones lineales con las mismas soluciones que las esperadas: un plano, una
//   recta, un subespacio. `x + y = 1; y - 2z = 0`, y también `(x - 1)/2 = y = z/3`.
// - `parametrica`: todas las soluciones, con uno o más parámetros (las `variables`): `(1 + 2t; -t; t)`.
// - `matriz` con `diagonaliza`: cualquier matriz que diagonalice a la del enunciado.
//
// Con `complejo: true`, la letra `i` es la unidad imaginaria, y también la `j`, como en electricidad (ver complex.js). Con `angulo: true`,
// el valor es un ángulo: en radianes o en grados con `°`, y vale sumarle vueltas enteras.

import { CalculatorError, evaluateTree, parse } from '../calculator/engine.js';
import { closeComplex, evaluateComplex } from './complex.js';
import { FORMS, matchesForm } from './forms.js';
import { diagonalizes, orthogonal, rank, reduce, spans, unitary } from './linear.js';

/**
 * Lo que se lee: una expresión del motor o, con números complejos, también `r_θ`.
 * @typedef {import('../calculator/engine.js').Node | import('./complex.js').PolarNode} Node
 * @typedef {import('./complex.js').Complex} Complex
 * @typedef {{ complex?: boolean; degrees?: boolean }} ReadOptions `complex`: con números complejos;
 *   `degrees`: se lee el símbolo de grado.
 */

export { FORMS };

/** Variantes de respuesta. */
export const VARIANTS = /** @type {const} */ (['valor', 'limite', 'soluciones', 'punto', 'intervalo', 'matriz', 'base', 'ecuaciones', 'parametrica']);

/** Error al leer lo que ha escrito el alumno; `code` elige el mensaje. */
export class AnswerError extends Error {
	/**
	 * @param {string} code `empty`, `syntax`, `parenthesis`, `bars`, `unknown`, `arguments`, `math`,
	 *   `overflow` (del motor) o `separator`, `bracket`, `infinity`, `order`, `size` (de las listas
	 *   e intervalos), `rows`, `dimension` (de las matrices) o `equation`, `linear`, `parameter` (de
	 *   las ecuaciones y las soluciones con parámetros).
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
 * @param {ReadOptions} [options]
 * @returns {Node}
 */
export function read(text, variables = [], { complex = false, degrees = complex } = {}) {
	try {
		const options = { variables: complex ? [...variables, 'i', ...(variables.includes('j') ? [] : ['j'])] : variables, degrees, bars: true, memory: false, autoClose: false };
		// `e^(i 4pi/3)`: la `i` (o la `j`) delante de un número también multiplica.
		if (complex) text = text.replace(/(?<!\p{L})([ij])\s*(?=\d)/gu, '$1*');
		const polar = complex ? /^([^_]+)_([^_]+)$/.exec(text) : null;
		if (polar) {
			const argument = polar[2].trim().replace(/^\{(.*)\}$/, '$1');
			return { type: 'polar', modulus: parse(polar[1], options), argument: parse(argument, options) };
		}
		return parse(text, options);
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
		if (node.type === 'polar') return null;
		return evaluateTree(node, { angle: 'rad' }, values);
	} catch (error) {
		if (error instanceof CalculatorError) return null;
		throw error;
	}
}

/** Lo mismo, con números complejos. */
function complexValue(/** @type {Node} */ node, /** @type {Record<string, Complex>} */ values = {}) {
	try {
		return evaluateComplex(node, values);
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

/** Valores que se prueban en cada variable natural: del 1 a este. */
const NATURALS = 12;

/**
 * Las dos expresiones valen lo mismo. Sin variables, se calculan; con variables, se comparan en
 * muchos puntos: donde la esperada existe, la del alumno tiene que existir y valer lo mismo.
 * @param {Node} expected
 * @param {Node} given
 * @param {string[]} [variables]
 * @param {boolean} [complex] Con números complejos.
 * @param {string[]} [naturals] Las variables que solo toman valores naturales (el índice de una
 *   sucesión): `(-1)^n` y `n!` no existen en los demás.
 */
export function equivalent(expected, given, variables = [], complex = false, naturals = []) {
	if (complex) {
		const next = random();
		// Sin variables, una vez; con variables, en varios puntos del plano.
		for (let attempt = 0; attempt < (variables.length === 0 ? 1 : 12); attempt++) {
			const values = Object.fromEntries(variables.map((name) => [name, { re: next() * 4 - 2, im: next() * 4 - 2 }]));
			const [a, b] = [complexValue(expected, values), complexValue(given, values)];
			if (a === null || b === null || !closeComplex(a, b)) return false;
		}
		return true;
	}
	if (variables.length === 0) {
		const [a, b] = [value(expected), value(given)];
		return a !== null && b !== null && close(a, b);
	}
	const next = random();
	let agreed = 0;
	const enough = naturals.length === 0 ? 12 : NATURALS ** naturals.length;
	for (let attempt = 0; attempt < 200 && agreed < enough; attempt++) {
		// Puntos entre -5 y 5; uno de cada tres, cerca de 0 (donde cambian muchas funciones).
		const spread = attempt % 3 === 0 ? 1 : 5;
		const values = Object.fromEntries(variables.map((name) => [name, (next() * 2 - 1) * spread]));
		// Los naturales, seguidos desde el 1, cada variable a su ritmo para que no valgan siempre lo mismo.
		naturals.forEach((name, index) => (values[name] = 1 + (Math.floor(attempt / NATURALS ** index) % NATURALS)));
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
 *   | { result: 'incorrect'; reason?: string }
 *   | { result: 'form'; form: string }
 *   | { result: 'error'; code: string; detail?: string; item?: number | string }} Check
 */

/**
 * Ejercicio, tal como está en su YAML.
 * @typedef {object} MathExercise
 * @property {{ valor?: string; limite?: string; soluciones?: string[]; punto?: string[]; intervalo?: string; matriz?: string[][]; base?: string[][]; ecuaciones?: string[]; parametrica?: string[] }} respuesta
 * @property {string[]} [variables]
 * @property {string[]} [naturales] Las `variables` que solo toman valores naturales (`n`).
 * @property {string} [forma]
 * @property {number} [decimales] Se pide un resultado aproximado: vale redondeado con estos
 *   decimales, con más o exacto.
 * @property {boolean} [constante] La respuesta es una primitiva: vale cualquiera que se diferencie
 *   en una constante, escrita o no con `C`.
 * @property {boolean} [complejo] Con números complejos: `i` es la unidad imaginaria.
 * @property {boolean} [angulo] El valor es un ángulo: vale sumarle vueltas enteras.
 * @property {'ortogonal' | 'ortonormal'} [condicion] Lo que además tiene que cumplir una base.
 * @property {string[][]} [diagonaliza] La matriz que tiene que diagonalizar la respuesta.
 */

/** Variables con las que se lee la respuesta: con `constante`, también la `C` (en minúscula). */
export const answerVariables = (/** @type {MathExercise} */ exercise) =>
	exercise.constante ? [...(exercise.variables ?? []), 'c'] : (exercise.variables ?? []);

/** Cómo se lee la respuesta de un ejercicio. @returns {ReadOptions} */
export const readOptions = (/** @type {MathExercise} */ exercise) => ({
	complex: Boolean(exercise.complejo),
	degrees: Boolean(exercise.complejo || exercise.angulo),
});

/** Variante de un ejercicio. */
export const variantOf = (/** @type {MathExercise} */ exercise) =>
	/** @type {(typeof VARIANTS)[number]} */ (VARIANTS.find((variant) => exercise.respuesta[variant] !== undefined));

/**
 * Corrige una respuesta.
 * @param {MathExercise} exercise
 * @param {{ text?: string; none?: boolean; cells?: string[][] }} answer `none`: marcada "No tiene
 *   solución" (o "No existe", en un límite); `cells`: las casillas de una matriz, por filas.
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
				if (exercise.angulo) return checkAngle(exercise, text);
				return checkValue(exercise, text);
			case 'limite':
				return checkLimit(exercise, text, none);
			case 'soluciones':
				return checkSolutions(exercise, text, none);
			case 'punto':
				return checkPoint(exercise, text);
			case 'intervalo':
				return sameSet(readSet(exercise.respuesta.intervalo ?? ''), readSet(text)) ? { result: 'correct' } : { result: 'incorrect' };
			case 'matriz':
				return checkMatrix(exercise, cells ?? readMatrixText(text));
			case 'base':
				return checkBasis(exercise, text);
			case 'ecuaciones':
				return checkEquations(exercise, text);
			case 'parametrica':
				return checkParametric(exercise, text);
		}
	} catch (error) {
		if (error instanceof AnswerError) return { result: 'error', code: error.code, detail: error.detail, item: error.item };
		throw error;
	}
}

/**
 * Lee y compara con las opciones de un ejercicio (sus variables y si hay números complejos).
 * @param {MathExercise} exercise
 */
function toolsOf(exercise) {
	const variables = exercise.variables ?? [];
	const { decimales } = exercise;
	/** Los dos números se diferencian, como mucho, en `margin` (con holgura para la coma flotante). */
	const within = (/** @type {Node} */ a, /** @type {Node} */ b, /** @type {number} */ margin) => {
		const [x, y] = [value(a), value(b)];
		return x !== null && y !== null && Math.abs(x - y) <= margin * (1 + 1e-9) + 1e-12 * Math.max(1, Math.abs(x));
	};
	return {
		read: (/** @type {string} */ text) => read(text, variables, readOptions(exercise)),
		same: (/** @type {Node} */ a, /** @type {Node} */ b) =>
			// Un número bien redondeado se diferencia del exacto en media unidad del último decimal.
			decimales === undefined ? equivalent(a, b, variables, exercise.complejo, exercise.naturales) : within(a, b, 0.5 * 10 ** -decimales),
		/** Se piden decimales y el número se acerca, pero le faltan o están mal redondeados. */
		almost: (/** @type {Node} */ a, /** @type {Node} */ b) => decimales !== undefined && within(a, b, 10 ** (1 - decimales)),
	};
}

/**
 * Un límite: un número, más o menos infinito, o que no existe.
 * @param {MathExercise} exercise
 * @param {string} text
 * @param {boolean} none Marcada la casilla "No existe".
 * @returns {Check}
 */
function checkLimit(exercise, text, none) {
	const solution = exercise.respuesta.limite ?? '';
	const [expected, given] = [infinityOf(solution), infinityOf(text)];
	if (none || isNoLimit(text)) {
		if (isNoLimit(solution)) return { result: 'correct' };
		return expected === null ? { result: 'incorrect' } : { result: 'incorrect', reason: 'infinite' };
	}
	if (!text.trim()) throw new AnswerError('empty');
	if (given !== null) return { result: given === expected ? 'correct' : 'incorrect' };
	if (expected === null && !isNoLimit(solution)) return checkValue(exercise, text, solution);
	// Un número, donde no lo hay: antes de darlo por incorrecto, que se pueda leer.
	read(text, exercise.variables ?? [], readOptions(exercise));
	return { result: 'incorrect' };
}

/**
 * @param {MathExercise} exercise
 * @param {string} text
 * @param {string} [solution]
 * @returns {Check}
 */
function checkValue(exercise, text, solution = exercise.respuesta.valor ?? '') {
	const { read, same, almost } = toolsOf(exercise);
	const form = exercise.forma;
	const expected = read(solution);
	const given = read(text);
	if (!same(expected, given)) {
		if (almost(expected, given)) return { result: 'incorrect', reason: 'decimals' };
		// `2_60` son 60 radianes: casi siempre, unos grados sin su símbolo.
		const degrees = given.type === 'polar' && same(expected, { ...given, argument: { type: 'post', op: '°', arg: given.argument } });
		return degrees ? { result: 'incorrect', reason: 'degrees' } : { result: 'incorrect' };
	}
	if (form && !matchesForm(/** @type {any} */ (given), form)) return { result: 'form', form };
	return { result: 'correct' };
}

/**
 * Un ángulo: vale cualquiera que se diferencie en vueltas enteras.
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkAngle(exercise, text) {
	const { read } = toolsOf(exercise);
	const [expected, given] = [value(read(exercise.respuesta.valor ?? '')), value(read(text))];
	if (expected === null || given === null) return { result: 'incorrect' };
	const turns = (/** @type {number} */ angle) => {
		const count = (angle - expected) / (2 * Math.PI);
		return Math.abs(count - Math.round(count)) < 1e-9;
	};
	if (turns(given)) return { result: 'correct' };
	return turns((given * Math.PI) / 180) ? { result: 'incorrect', reason: 'degrees' } : { result: 'incorrect' };
}

/**
 * Lee los elementos de una lista; un error dice en cuál está (desde 1).
 * @param {string[]} parts
 * @param {string[]} variables
 * @param {ReadOptions} [options]
 */
function readItems(parts, variables, options) {
	return parts.map((part, index) => {
		try {
			return read(part, variables, options);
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
	const { read, same, almost } = toolsOf(exercise);
	const expected = (exercise.respuesta.soluciones ?? []).map(read);
	if (none) return expected.length === 0 ? { result: 'correct' } : { result: 'incorrect', reason: 'some' };
	if (!text.trim()) throw new AnswerError('empty');
	if (expected.length === 0) return { result: 'incorrect', reason: 'none' };
	// Sin repetidas: una raíz doble se escribe una vez (o dos, da igual).
	const given = readItems(splitList(text), variables, readOptions(exercise)).filter(
		(item, index, all) => !all.slice(0, index).some((other) => same(other, item)),
	);
	if (given.some((item) => !expected.some((solution) => same(solution, item)))) {
		const near = given.every((item) => expected.some((solution) => almost(solution, item)));
		return { result: 'incorrect', reason: near ? 'decimals' : 'extra' };
	}
	if (expected.some((solution) => !given.some((item) => same(solution, item)))) return { result: 'incorrect', reason: 'missing' };
	const wrongForm = exercise.forma && given.find((item) => !matchesForm(/** @type {any} */ (item), /** @type {string} */ (exercise.forma)));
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
 * Las coordenadas de un punto o un vector, con o sin paréntesis. `(1,2,3)` se lee como tres
 * coordenadas si son tres las que se esperan; si no, la coma entre cifras es decimal.
 * @param {string} text
 * @param {number} size Coordenadas que se esperan.
 */
export function splitCoordinates(text, size) {
	const inner = unwrap(text);
	const parts = splitList(inner);
	if (parts.length === size || inner.includes(';')) return parts;
	const commas = topLevel(inner);
	if (commas.length !== size - 1) return parts;
	return [...commas, inner.length].map((end, index) => inner.slice(index === 0 ? 0 : commas[index - 1] + 1, end).trim());
}

/**
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkPoint(exercise, text) {
	const variables = exercise.variables ?? [];
	const { read, same, almost } = toolsOf(exercise);
	const expected = (exercise.respuesta.punto ?? []).map(read);
	if (!text.trim()) throw new AnswerError('empty');
	const given = readItems(splitCoordinates(text, expected.length), variables, readOptions(exercise));
	if (given.length !== expected.length) throw new AnswerError('size', String(expected.length));
	if (expected.some((item, index) => !same(item, given[index]))) {
		return expected.every((item, index) => almost(item, given[index])) ? { result: 'incorrect', reason: 'decimals' } : { result: 'incorrect' };
	}
	if (exercise.forma && given.some((item) => !matchesForm(/** @type {any} */ (item), /** @type {string} */ (exercise.forma)))) {
		return { result: 'form', form: /** @type {string} */ (exercise.forma) };
	}
	return { result: 'correct' };
}

/** El número que vale una expresión sin variables; un error si no se puede calcular. */
function numberOf(/** @type {Node} */ node) {
	const number = value(node);
	if (number === null) throw new AnswerError('math');
	return number;
}

/**
 * Los vectores de una lista, `(1; 0; 2), (0; 1; 1)`, cada uno con sus coordenadas. Uno solo se puede
 * escribir sin paréntesis.
 * @param {string} text
 * @param {number} size Coordenadas de cada vector.
 * @returns {string[][]}
 */
export function splitVectors(text, size) {
	const pieces = [];
	let depth = 0;
	let start = 0;
	for (let index = 0; index < text.length; index++) {
		if ('([{'.includes(text[index])) depth++;
		else if (')]}'.includes(text[index]) && --depth === 0) {
			pieces.push(text.slice(start, index + 1));
			// Entre dos vectores puede haber una coma, un punto y coma, una "y" o solo un espacio.
			const gap = /^\s*(?:[;,]|y|and)?\s*(?=\()/.exec(text.slice(index + 1));
			start = index + 1 + (gap?.[0].length ?? 0);
		}
	}
	const rest = text.slice(start).trim();
	const isList = pieces.length > 0 && !rest && pieces.every((piece) => /^\(.*\)$/s.test(piece.trim()));
	const vectors = (isList ? pieces : [text]).map((piece) => splitCoordinates(piece, size));
	if (vectors.some((vector) => vector.length !== size)) throw new AnswerError('size', String(size));
	return vectors;
}

/**
 * Vectores que generan el mismo subespacio que los esperados y son independientes.
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkBasis(exercise, text) {
	if (!text.trim()) throw new AnswerError('empty');
	const expected = (exercise.respuesta.base ?? []).map((vector) => vector.map((item) => numberOf(read(item))));
	const given = splitVectors(text, expected[0].length).map((vector, index) => {
		try {
			return readItems(vector, []).map(numberOf);
		} catch (error) {
			if (error instanceof AnswerError) error.item = index + 1;
			throw error;
		}
	});
	const incorrect = (/** @type {string} */ reason) => /** @type {Check} */ ({ result: 'incorrect', reason });
	if (given.some((vector) => rank([vector]) === 0)) return incorrect('zero');
	if (!spans(expected, given)) return expected.length === 1 ? { result: 'incorrect' } : incorrect('outside');
	if (rank(given) < given.length) return incorrect('dependent');
	if (given.length < expected.length) return incorrect('fewVectors');
	if (exercise.condicion && !orthogonal(given)) return incorrect('orthogonal');
	if (exercise.condicion === 'ortonormal' && !unitary(given)) return incorrect('unit');
	return { result: 'correct' };
}

/**
 * Los coeficientes de una expresión lineal en las variables y, al final, su término independiente;
 * `null` si no es lineal.
 * @param {(values: Record<string, number>) => number | null} expression
 * @param {string[]} variables
 */
function coefficients(expression, variables) {
	const at = (/** @type {(name: string, index: number) => number} */ choose) =>
		expression(Object.fromEntries(variables.map((name, index) => [name, choose(name, index)])));
	const constant = at(() => 0);
	if (constant === null) return null;
	const row = variables.map((name) => {
		const one = at((other) => (other === name ? 1 : 0));
		return one === null ? NaN : one - constant;
	});
	const next = random();
	for (let attempt = 0; attempt < 5; attempt++) {
		const point = variables.map(() => next() * 10 - 5);
		const result = at((_, index) => point[index]);
		const linear = row.reduce((sum, coefficient, index) => sum + coefficient * point[index], constant);
		if (result === null || Number.isNaN(linear) || Math.abs(result - linear) > 1e-8 * Math.max(1, Math.abs(linear))) return null;
	}
	return [...row, constant];
}

/**
 * Lee unas ecuaciones lineales, `x + y = 1; y = 2z`, o encadenadas, `(x - 1)/2 = y = z/3`. Cada fila
 * son los coeficientes y el término independiente, todo en el primer miembro.
 * @param {string} text
 * @param {string[]} variables
 */
export function readEquations(text, variables) {
	if (!text.trim()) throw new AnswerError('empty');
	return splitList(text).flatMap((part, index) => {
		try {
			const sides = part.split('=');
			if (sides.length < 2) throw new AnswerError('equation', part);
			const nodes = sides.map((side) => read(side, variables));
			return nodes.slice(1).map((right, position) => {
				const row = coefficients((values) => {
					const [a, b] = [value(nodes[position], values), value(right, values)];
					return a === null || b === null ? null : a - b;
				}, variables);
				if (!row) throw new AnswerError('linear', part);
				return row;
			});
		} catch (error) {
			if (error instanceof AnswerError) error.item ??= index + 1;
			throw error;
		}
	});
}

/**
 * Ecuaciones con las mismas soluciones que las esperadas.
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkEquations(exercise, text) {
	const variables = exercise.variables ?? [];
	const expected = readEquations((exercise.respuesta.ecuaciones ?? []).join('; '), variables);
	const given = readEquations(text, variables);
	if (!spans(expected, given)) return { result: 'incorrect' };
	if (rank(given) < rank(expected)) return { result: 'incorrect', reason: 'fewEquations' };
	return { result: 'correct' };
}

/**
 * Un conjunto de soluciones escrito con parámetros: un punto y las direcciones.
 * @param {string[]} coordinates
 * @param {string[]} parameters
 */
function readParametric(coordinates, parameters) {
	const rows = readItems(coordinates, parameters).map((node, index) => {
		const row = coefficients((values) => value(node, values), parameters);
		if (!row) throw Object.assign(new AnswerError('parameter'), { item: index + 1 });
		return row;
	});
	return {
		point: rows.map((row) => row[parameters.length]),
		directions: reduce(parameters.map((_, column) => rows.map((row) => row[column]))),
	};
}

/**
 * Las mismas soluciones que las esperadas, con otro punto o con otras direcciones si hace falta.
 * @param {MathExercise} exercise
 * @param {string} text
 * @returns {Check}
 */
function checkParametric(exercise, text) {
	if (!text.trim()) throw new AnswerError('empty');
	const parameters = exercise.variables ?? [];
	const solution = exercise.respuesta.parametrica ?? [];
	const expected = readParametric(solution, parameters);
	const coordinates = splitCoordinates(text, solution.length);
	if (coordinates.length !== solution.length) throw new AnswerError('size', String(solution.length));
	const given = readParametric(coordinates, parameters);
	const gap = expected.point.map((coordinate, index) => coordinate - given.point[index]);
	if (!spans(expected.directions, [...given.directions, gap])) return { result: 'incorrect' };
	if (given.directions.length < expected.directions.length) return { result: 'incorrect', reason: 'fewParameters' };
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
 * @param {ReadOptions} [options]
 * @returns {Node[][]}
 */
export function readMatrix(cells, variables = [], options) {
	return cells.map((row, r) =>
		row.map((cell, c) => {
			try {
				return read(cell, variables, options);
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
	const { read, same } = toolsOf(exercise);
	const expected = (exercise.respuesta.matriz ?? []).map((row) => row.map(read));
	const given = readMatrix(cells, exercise.variables ?? [], readOptions(exercise));
	if (given.length !== expected.length || given[0].length !== expected[0].length) {
		throw new AnswerError('dimension', `${expected.length} × ${expected[0].length}`);
	}
	if (exercise.diagonaliza) {
		const matrix = exercise.diagonaliza.map((row) => row.map((cell) => numberOf(read(cell))));
		const { invertible, diagonal } = diagonalizes(matrix, given.map((row) => row.map(numberOf)));
		if (!invertible) return { result: 'incorrect', reason: 'singular' };
		return diagonal ? { result: 'correct' } : { result: 'incorrect' };
	}
	if (expected.some((row, r) => row.some((cell, c) => !same(cell, given[r][c])))) return { result: 'incorrect' };
	if (exercise.forma && given.flat().some((item) => !matchesForm(/** @type {any} */ (item), /** @type {string} */ (exercise.forma)))) {
		return { result: 'form', form: /** @type {string} */ (exercise.forma) };
	}
	return { result: 'correct' };
}

/** @typedef {{ low: number; high: number; lowClosed: boolean; highClosed: boolean }} Interval */

/** Más o menos infinito, como se escribe en un intervalo o en un límite; `null` si es otra cosa. */
export function infinityOf(/** @type {string} */ text) {
	const compact = text.replace(/\s+/g, '').toLowerCase();
	if (/^\+?(inf|∞|infinito|infinity)$/.test(compact)) return Infinity;
	if (/^[-−](inf|∞|infinito|infinity)$/.test(compact)) return -Infinity;
	return null;
}

/** El límite no existe, escrito con palabras en vez de marcar la casilla. */
export const isNoLimit = (/** @type {string} */ text) => /^(no existe|∄|does not exist|dne)$/i.test(text.trim().replace(/\s+/g, ' '));

/** Un extremo: un número o ±infinito. */
function endpoint(/** @type {string} */ text) {
	const infinite = infinityOf(text);
	if (infinite !== null) return infinite;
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
 * La solución, escrita como la escribiría el alumno.
 * @param {MathExercise} exercise
 */
export function solutionText({ respuesta }) {
	const vector = (/** @type {string[]} */ items) => `(${items.join('; ')})`;
	if (respuesta.valor !== undefined) return respuesta.valor;
	if (respuesta.limite !== undefined) return respuesta.limite;
	if (respuesta.soluciones) return respuesta.soluciones.join('; ');
	if (respuesta.punto) return vector(respuesta.punto);
	if (respuesta.matriz) return respuesta.matriz.map((row) => row.join(', ')).join('; ');
	if (respuesta.base) return respuesta.base.map(vector).join(', ');
	if (respuesta.ecuaciones) return respuesta.ecuaciones.join('; ');
	if (respuesta.parametrica) return vector(respuesta.parametrica);
	return respuesta.intervalo ?? '';
}

/**
 * Problemas propios de las respuestas que se corrigen por lo que cumplen: la de muestra tiene que
 * darse por buena y los campos, ir con su variante.
 * @param {MathExercise} exercise
 * @returns {string | null}
 */
function propertyProblem(exercise) {
	const { base, ecuaciones, parametrica, matriz, valor, limite } = exercise.respuesta;
	if (limite !== undefined && exercise.complejo) return 'Un `limite` es de números reales.';
	const variables = exercise.variables ?? [];
	if (exercise.condicion && !base) return '`condicion` es de las respuestas `base`.';
	if (exercise.diagonaliza && !matriz) return '`diagonaliza` es de las respuestas `matriz`.';
	if (exercise.decimales !== undefined) {
		const { soluciones, punto } = exercise.respuesta;
		if (valor === undefined && limite === undefined && !soluciones && !punto) return '`decimales` es de las respuestas `valor`, `limite`, `soluciones` y `punto`.';
		if (variables.length > 0 || exercise.complejo || exercise.angulo || exercise.constante || exercise.forma) {
			return '`decimales` es de un número real, sin `variables`, `angulo`, `constante` ni `forma`.';
		}
		const { same } = toolsOf(exercise);
		const numbers = (soluciones ?? []).map((text) => read(text));
		if (numbers.some((a, index) => numbers.slice(0, index).some((b) => same(a, b)))) return 'Con esos `decimales`, dos soluciones se confunden.';
	}
	const naturals = exercise.naturales ?? [];
	if (naturals.some((name) => !variables.includes(name))) return 'Las `naturales` tienen que estar también en `variables`.';
	if (naturals.length > 2) return 'Como mucho, dos variables naturales.';
	if (naturals.length > 0 && (exercise.complejo || exercise.constante || base || ecuaciones || parametrica || limite !== undefined || exercise.respuesta.intervalo)) {
		return '`naturales` es de las respuestas `valor`, `soluciones`, `punto` y `matriz`, con números reales.';
	}
	if (exercise.angulo && valor === undefined) return '`angulo` es de las respuestas `valor`.';
	if (exercise.complejo && variables.includes('i')) return 'Con `complejo`, `i` no puede ser una variable.';
	if (exercise.complejo && (base || ecuaciones || parametrica)) return 'Las respuestas que se corrigen por lo que cumplen son de números reales.';
	if ((ecuaciones || parametrica) && variables.length === 0) return 'Faltan las `variables`.';
	if (base && (base.length === 0 || base.some((vector) => vector.length !== base[0].length))) return 'Todos los vectores tienen que tener las mismas coordenadas.';
	if (ecuaciones) {
		const rows = readEquations(ecuaciones.join('; '), variables);
		if (rank(rows.map((row) => row.slice(0, -1))) < rank(rows)) return 'Las ecuaciones no tienen solución.';
	}
	if (parametrica && readParametric(parametrica, variables).directions.length < variables.length) return 'Sobra algún parámetro.';
	if (base || ecuaciones || parametrica || exercise.diagonaliza || exercise.angulo) {
		const check = checkAnswer(exercise, { text: solutionText(exercise) });
		if (check.result !== 'correct') return `La solución no se da por buena: ${JSON.stringify(check)}.`;
	}
	return null;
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
		const problem = propertyProblem(exercise);
		if (problem || ['base', 'ecuaciones', 'parametrica'].includes(variant)) return problem;
		/** @type {string[]} */
		const texts =
			variant === 'valor'
				? [exercise.respuesta.valor ?? '']
				: variant === 'limite'
					? [exercise.respuesta.limite ?? ''].filter((text) => infinityOf(text) === null && !isNoLimit(text))
					: variant === 'intervalo'
						? []
						: variant === 'matriz'
							? (exercise.respuesta.matriz ?? []).flat()
							: /** @type {string[]} */ (exercise.respuesta[variant] ?? []);
		for (const text of texts) {
			const node = read(text, variables, readOptions(exercise));
			if (variables.length === 0 && (exercise.complejo ? complexValue(node) : value(node)) === null) return `"${text}" no se puede calcular.`;
			// Una fórmula que casi nunca se puede calcular no se podría corregir.
			if (exercise.naturales?.length && !equivalent(node, node, variables, false, exercise.naturales)) return `"${text}" no se puede calcular en los naturales.`;
			if (exercise.forma && !matchesForm(/** @type {any} */ (node), exercise.forma)) return `"${text}" no tiene la forma "${exercise.forma}".`;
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
