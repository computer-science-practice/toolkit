// @ts-check
// Números complejos en las respuestas matemáticas (ejercicios con `complejo: true`): la letra `i` es
// la unidad imaginaria (también la `j`, como en electricidad), los ángulos se escriben en radianes o en grados con `°`, y además de
// `2 e^(i pi/3)` y `2(cos(60°) + i sen(60°))` se lee la forma polar abreviada `2_60°`.
//
// Se calcula sobre el árbol del motor de la calculadora. Lo que en los complejos tiene varios
// valores no se calcula (`raiz(-4)`, una potencia fraccionaria de un complejo): sería ambiguo.

import { CalculatorError, evaluateTree } from '../calculator/engine.js';

/** @typedef {import('../calculator/engine.js').Node} Node */
/** @typedef {{ re: number; im: number }} Complex */
/**
 * Nodo propio de los complejos: la forma polar abreviada, `r_θ`.
 * @typedef {{ type: 'polar'; modulus: Node; argument: Node }} PolarNode
 */

const ZERO = 1e-12;

/** @returns {never} */
const impossible = () => {
	throw new CalculatorError('math');
};

const real = (/** @type {number} */ re) => ({ re, im: 0 });
const isReal = (/** @type {Complex} */ z) => Math.abs(z.im) <= ZERO * Math.max(1, Math.abs(z.re));
/** El valor de algo que tiene que ser real (el argumento de un coseno, un módulo). */
const toReal = (/** @type {Complex} */ z) => (isReal(z) ? z.re : impossible());
const modulus = (/** @type {Complex} */ z) => Math.hypot(z.re, z.im);
const multiply = (/** @type {Complex} */ a, /** @type {Complex} */ b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const fromPolar = (/** @type {number} */ r, /** @type {number} */ angle) => ({ re: r * Math.cos(angle), im: r * Math.sin(angle) });

/** @type {(a: Complex, b: Complex) => Complex} */
function divide(a, b) {
	const size = b.re * b.re + b.im * b.im;
	if (size === 0) impossible();
	return { re: (a.re * b.re + a.im * b.im) / size, im: (a.im * b.re - a.re * b.im) / size };
}

/** @type {(base: Complex, exponent: Complex) => Complex} */
function power(base, exponent) {
	const n = Math.round(exponent.re);
	if (isReal(exponent) && Math.abs(exponent.re - n) < ZERO && Math.abs(n) <= 1000) {
		if (modulus(base) === 0 && n <= 0) impossible();
		let result = real(1);
		for (let k = 0; k < Math.abs(n); k++) result = multiply(result, base);
		return n < 0 ? divide(real(1), result) : result;
	}
	// Con un exponente que no es entero, la base tiene que ser un número real positivo: `e^(i pi)`, `2^(1/2)`.
	const b = toReal(base);
	if (b <= 0) impossible();
	return fromPolar(Math.exp(exponent.re * Math.log(b)), exponent.im * Math.log(b));
}

/**
 * Calcula una expresión con números complejos (ángulos en radianes). Lanza `CalculatorError` si no
 * se puede.
 * @param {Node | PolarNode} node
 * @param {Record<string, Complex>} [values] Valor de cada variable (`i` ya está).
 * @returns {Complex}
 */
export function evaluateComplex(node, values = {}) {
	const run = (/** @type {Node} */ child) => evaluateComplex(child, values);
	/** Una operación que solo existe con números reales: la hace el motor de la calculadora. */
	const withReals = (/** @type {Node} */ tree) => real(evaluateTree(tree, { angle: 'rad' }));
	const number = (/** @type {Node} */ child) => /** @type {Node} */ ({ type: 'num', value: toReal(run(child)), text: '' });

	switch (node.type) {
		case 'polar': {
			const r = toReal(run(node.modulus));
			return r < 0 ? impossible() : fromPolar(r, toReal(run(node.argument)));
		}
		case 'var':
			if (node.name in values) return values[node.name];
			if (isI(node)) return { re: 0, im: 1 };
			throw new Error(`Falta el valor de la variable "${node.name}".`);
		case 'neg': {
			const z = run(node.arg);
			return { re: -z.re, im: -z.im };
		}
		case 'bin': {
			const [a, b] = [run(node.left), run(node.right)];
			if (node.op === '+') return { re: a.re + b.re, im: a.im + b.im };
			if (node.op === '-') return { re: a.re - b.re, im: a.im - b.im };
			if (node.op === '*') return multiply(a, b);
			if (node.op === '/') return divide(a, b);
			if (node.op === '^') return power(a, b);
			return withReals({ ...node, left: number(node.left), right: number(node.right) });
		}
		case 'post':
			if (node.op === '²') return power(run(node.arg), real(2));
			if (node.op === '³') return power(run(node.arg), real(3));
			if (node.op === '⁻¹') return divide(real(1), run(node.arg));
			return withReals({ ...node, arg: number(node.arg) });
		case 'root':
			return withReals({ ...node, arg: number(node.arg) });
		case 'call':
			if (node.name === 'exp') return power(real(Math.E), run(node.args[0]));
			if (node.name === 'abs') return real(modulus(run(node.args[0])));
			return withReals({ ...node, args: node.args.map(number) });
		default:
			return withReals(node);
	}
}

/** Dos complejos son iguales salvo el redondeo. */
export const closeComplex = (/** @type {Complex} */ a, /** @type {Complex} */ b) =>
	Number.isFinite(modulus(a)) && modulus({ re: a.re - b.re, im: a.im - b.im }) <= 1e-9 * Math.max(1, modulus(a), modulus(b));

/** La expresión contiene la unidad imaginaria (o es una forma polar). */
function hasI(/** @type {any} */ node) {
	if (!node || typeof node !== 'object') return false;
	if (node.type === 'polar' || isI(node)) return true;
	return [node.arg, node.left, node.right, ...(node.args ?? [])].some(hasI);
}

/** La expresión contiene una llamada a alguna de estas funciones. */
function hasCall(/** @type {any} */ node, /** @type {string[]} */ names) {
	if (!node || typeof node !== 'object') return false;
	if (node.type === 'call' && names.includes(node.name)) return true;
	return [node.arg, node.left, node.right, ...(node.args ?? [])].some((child) => hasCall(child, names));
}

/** Los términos de una suma, sin sus signos. @returns {Node[]} */
function terms(/** @type {Node} */ node) {
	if (node.type === 'neg') return terms(node.arg);
	if (node.type === 'bin' && (node.op === '+' || node.op === '-')) return [...terms(node.left), ...terms(node.right)];
	return [node];
}

/** Los factores de un producto. @returns {Node[]} */
function factors(/** @type {Node} */ node) {
	return node.type === 'bin' && node.op === '*' ? [...factors(node.left), ...factors(node.right)] : [node];
}

const isI = (/** @type {Node} */ node) => node.type === 'var' && (node.name === 'i' || node.name === 'j');

/** Un número entero o una fracción de enteros, sin signo: dos en la misma suma están sin sumar. */
const isRational = (/** @type {Node} */ node) =>
	node.type === 'num' || (node.type === 'bin' && node.op === '/' && node.left.type === 'num' && node.right.type === 'num');

/**
 * Forma binómica, `a + bi`, ya operada: un solo término con `i` y sin productos, potencias ni
 * senos o cosenos por calcular.
 * @param {Node | PolarNode} node
 * @returns {boolean}
 */
export function isBinomial(node) {
	if (node.type === 'polar' || hasCall(node, ['sen', 'cos', 'tg', 'exp', 'abs'])) return false;
	// `(1 + i)/2` es `1/2 + i/2` con el denominador común.
	if (node.type === 'bin' && node.op === '/' && !hasI(node.right) && terms(node.left).length > 1) return isBinomial(node.left);
	if (node.type === 'neg' && terms(node.arg).length > 1) return false;
	const parts = terms(node);
	const imaginary = parts.filter(hasI);
	if (imaginary.length > 1 || parts.filter(isRational).length > 1) return false;
	if (parts.some((part) => factors(part).filter(isRational).length > 1)) return false;
	return imaginary.every((part) => {
		// `bi`, `i b`, `(√3/2)i` o `3i/2`: `i` es un factor, una sola vez.
		const inner = part.type === 'bin' && part.op === '/' && !hasI(part.right) ? part.left : part;
		const list = factors(inner);
		return list.filter(isI).length === 1 && list.every((factor) => isI(factor) || !hasI(factor));
	});
}

/**
 * Forma polar: `r_θ`, `r e^(iθ)` o `r(cos θ + i sen θ)`, con `r` positivo.
 * @param {Node | PolarNode} node
 */
export function isPolar(node) {
	if (node.type === 'polar') return true;
	const list = factors(node);
	const turns = list.filter(hasI);
	if (turns.length !== 1 || !isTurn(turns[0])) return false;
	return list.every((factor) => factor === turns[0] || evaluateComplex(factor).re > 0);
}

/** `e^(iθ)` o `cos θ + i sen θ`. */
function isTurn(/** @type {Node} */ node) {
	const isUnit = (/** @type {Node} */ exponent) => Math.abs(evaluateComplex(exponent).re) < 1e-9;
	if (node.type === 'call' && node.name === 'exp') return isUnit(node.args[0]);
	if (node.type !== 'bin') return false;
	if (node.op === '^') return node.left.type === 'const' && node.left.name === 'e' && isUnit(node.right);
	if (node.op !== '+') return false;
	const sides = [node.left, node.right];
	const cosine = sides.find((side) => side.type === 'call' && side.name === 'cos');
	const sine = sides.find((side) => side !== cosine);
	if (cosine?.type !== 'call' || !sine) return false;
	const parts = factors(sine);
	const call = parts.find((part) => part.type === 'call' && part.name === 'sen');
	if (parts.length !== 2 || !parts.some(isI) || call?.type !== 'call') return false;
	return closeComplex(evaluateComplex(cosine.args[0]), evaluateComplex(call.args[0]));
}
