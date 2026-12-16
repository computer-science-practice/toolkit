// @ts-check
// Formas que puede pedir un ejercicio además del valor: "escribe el resultado como fracción
// irreducible", "simplifica la raíz", "en notación científica"… Se miran en el árbol de lo que
// ha escrito el alumno (motor de la calculadora), no en el texto.

import { isBinomial, isPolar } from './complex.js';

/** @typedef {import('../calculator/engine.js').Node} Node */

/**
 * Formas:
 * - `fraccion`: un entero o una fracción irreducible de enteros (`-3/4`, `5`).
 * - `decimal`: un número escrito con decimales o entero (`0,75`).
 * - `potencia`: una sola potencia (`2^7`, `(3/4)^-2`, `x^5`).
 * - `radical`: raíces simplificadas (sin factores que puedan salir), sin raíces en el
 *   denominador y con las fracciones simplificadas (`6√2`, `√2/2`, `(1+√3)/2`).
 * - `cientifica`: notación científica, `a · 10^n` con 1 ≤ |a| < 10 (o `3,2E5`).
 * - `expandida`: un polinomio desarrollado y reducido (`x^2 + 2xy + y^2`).
 * - `factorizada`: un polinomio escrito como producto de factores irreducibles: de grado 1 o de
 *   grado 2 sin raíces reales, con sus potencias y números delante (`2(x - 1)^2 (x + 3)`).
 * - `simplificada`: una fracción algebraica cuyo numerador y denominador no tienen factores
 *   comunes (`(x - 2)/x`), o un polinomio.
 * - `binomica`: un número complejo como `a + bi`, ya operado.
 * - `polar`: un número complejo como `r_θ`, `r e^(iθ)` o `r(cos θ + i sen θ)`.
 */
export const FORMS = /** @type {const} */ (['fraccion', 'decimal', 'potencia', 'radical', 'cientifica', 'expandida', 'factorizada', 'simplificada', 'binomica', 'polar']);

const gcd = (/** @type {number} */ a, /** @type {number} */ b) => {
	[a, b] = [Math.abs(a), Math.abs(b)];
	while (b) [a, b] = [b, a % b];
	return a;
};

/** Un entero escrito sin decimales ni exponente. */
const isInteger = (/** @type {Node} */ node) => node.type === 'num' && /^\d+$/.test(node.text);

/** Un número sin signo, entero o decimal. */
const isNumber = (/** @type {Node} */ node) => node.type === 'num' && !/E/.test(node.text);

/** Quita el signo de fuera. */
const unsigned = (/** @type {Node} */ node) => (node.type === 'neg' ? node.arg : node);

/** Un entero con o sin signo. */
const isSignedInteger = (/** @type {Node} */ node) => isInteger(unsigned(node));

/** Valor de un entero (con su signo). */
const integerValue = (/** @type {Node} */ node) =>
	node.type === 'neg' ? -integerValue(node.arg) : node.type === 'num' ? node.value : NaN;

/** `a/b` de enteros (el signo puede ir delante, en el numerador o en el denominador). */
function isIntegerFraction(/** @type {Node} */ node) {
	const inner = unsigned(node);
	return inner.type === 'bin' && inner.op === '/' && isSignedInteger(inner.left) && isSignedInteger(inner.right);
}

/** @param {Node} node */
function isIrreducibleFraction(node) {
	if (isSignedInteger(node)) return true;
	if (!isIntegerFraction(node)) return false;
	const inner = /** @type {Extract<Node, { type: 'bin' }>} */ (unsigned(node));
	const [numerator, denominator] = [integerValue(inner.left), integerValue(inner.right)];
	return Math.abs(denominator) > 1 && gcd(numerator, denominator) === 1;
}

/** Todos los nodos del árbol, con si están dentro de un denominador. */
function* walk(/** @type {Node} */ node, inDenominator = false) {
	yield { node, inDenominator };
	switch (node.type) {
		case 'neg':
		case 'post':
		case 'root':
			yield* walk(node.arg, inDenominator);
			break;
		case 'bin':
			yield* walk(node.left, inDenominator);
			yield* walk(node.right, inDenominator || node.op === '/');
			break;
		case 'call':
			for (const arg of node.args) yield* walk(arg, inDenominator);
			break;
	}
}

/** Índice y radicando de una raíz (`√`, `∛`, `raiz(x)`, `raiz(x; n)`), o `null`. */
function rootOf(/** @type {Node} */ node) {
	if (node.type === 'root') return { index: node.index, radicand: node.arg };
	if (node.type === 'call' && node.name === 'raiz') {
		const index = node.args[1] ? (isInteger(node.args[1]) ? node.args[1].value : NaN) : 2;
		return { index, radicand: node.args[0] };
	}
	return null;
}

/** `n` tiene un factor que es potencia `index`-ésima (y se puede sacar de la raíz). */
function hasPowerFactor(/** @type {number} */ n, /** @type {number} */ index) {
	for (let factor = 2; factor ** index <= n; factor++) if (n % factor ** index === 0) return true;
	return false;
}

/**
 * Factor entero de un término (`6√2` → 6, `√2` → 1, `3·2·√5` → null: está sin multiplicar).
 * @returns {number | null}
 */
function coefficient(/** @type {Node} */ node) {
	const inner = unsigned(node);
	if (isInteger(inner)) return inner.value;
	if (rootOf(inner) || inner.type === 'var' || inner.type === 'const') return 1;
	if (inner.type === 'bin' && inner.op === '*') {
		const [left, right] = [coefficient(inner.left), coefficient(inner.right)];
		if (left === null || right === null) return null;
		// Dos números multiplicados sin operar: no está simplificado.
		if (left !== 1 && right !== 1) return null;
		return left * right;
	}
	return null;
}

/** Factor común de los términos de una suma. */
function contentOf(/** @type {Node} */ node) {
	const inner = unsigned(node);
	if (inner.type === 'bin' && (inner.op === '+' || inner.op === '-')) {
		const [left, right] = [contentOf(inner.left), contentOf(inner.right)];
		return left === null || right === null ? null : gcd(left, right);
	}
	return coefficient(inner);
}

/** Raíces de un término (`3√2` → `2√2`), para ver si dos términos se pueden sumar. */
function rootSignature(/** @type {Node} */ node) {
	return [...walk(node)]
		.map(({ node: part }) => rootOf(part))
		.filter((root) => root !== null)
		.map((root) => `${root?.index}√${root?.radicand.type === 'num' ? root.radicand.value : '?'}`)
		.sort()
		.join('·');
}

/** @param {Node} node */
function isSimplifiedRadical(node) {
	for (const { node: part, inDenominator } of walk(node)) {
		const root = rootOf(part);
		if (root) {
			if (inDenominator) return false;
			if (!Number.isInteger(root.index) || root.index < 2) return false;
			// El radicando, un entero positivo sin factores que salgan.
			if (!isInteger(root.radicand) || root.radicand.value < 2) return false;
			if (hasPowerFactor(root.radicand.value, root.index)) return false;
		}
		if (part.type !== 'bin') continue;
		// Potencias de exponente fraccionario: mejor como raíz.
		if (part.op === '^' && unsigned(part.right).type === 'bin') return false;
		// Productos operados: `6√2`, no `2·3√2` ni `√2·√3`.
		if (part.op === '*' && (coefficient(part) === null || rootSignature(part).includes('·'))) return false;
		// Sumas reducidas: sin dos términos semejantes (`2 + 3`, `√2 + 3√2`).
		if (part.op === '+' || part.op === '-') {
			const signatures = terms(part).map(rootSignature);
			if (new Set(signatures).size !== signatures.length) return false;
		}
		// Fracciones simplificadas, con un entero en el denominador.
		if (part.op === '/') {
			if (!isSignedInteger(part.right) || Math.abs(integerValue(part.right)) === 1) return false;
			const content = contentOf(part.left);
			if (content === null || gcd(content, integerValue(part.right)) !== 1) return false;
		}
	}
	return true;
}

/** @param {Node} node */
function isScientific(node) {
	const inner = unsigned(node);
	if (inner.type === 'num' && /E/.test(inner.text)) {
		const mantissa = Math.abs(Number(inner.text.split('E')[0].replace(',', '.')));
		return mantissa >= 1 && mantissa < 10;
	}
	const isPowerOfTen = (/** @type {Node} */ part) =>
		part.type === 'bin' && part.op === '^' && isInteger(part.left) && part.left.value === 10 && isSignedInteger(part.right);
	if (isPowerOfTen(inner)) return true;
	if (inner.type !== 'bin' || inner.op !== '*' || inner.implicit) return false;
	const { left, right } = inner;
	return isNumber(left) && left.value >= 1 && left.value < 10 && isPowerOfTen(right);
}

/** @param {Node} node */
function isSinglePower(node) {
	if (node.type !== 'bin' || node.op !== '^') return false;
	const base = unsigned(node.left);
	const exponent = node.right;
	const goodBase = isNumber(base) || base.type === 'var' || base.type === 'const' || isIntegerFraction(base);
	const goodExponent = isSignedInteger(exponent) || isIntegerFraction(exponent);
	return goodBase && goodExponent;
}

/**
 * Firma de un monomio (`3x^2y` → `x^2·y`), o `null` si no es un monomio.
 * @returns {string | null}
 */
function monomial(/** @type {Node} */ node) {
	/** @type {Map<string, number>} */
	const powers = new Map();
	let numbers = 0;
	/** @returns {boolean} */
	const visit = (/** @type {Node} */ part) => {
		if (part.type === 'num') return ++numbers <= 1;
		// `-2x^3` se lee como `(-2)·x^3`: el signo va pegado al coeficiente.
		if (part.type === 'neg' && part.arg.type === 'num') return ++numbers <= 1;
		if (part.type === 'var') {
			if (powers.has(part.name)) return false;
			powers.set(part.name, 1);
			return true;
		}
		if (part.type === 'bin' && part.op === '^' && part.left.type === 'var' && isInteger(part.right)) {
			if (powers.has(part.left.name) || part.right.value < 2) return false;
			powers.set(part.left.name, part.right.value);
			return true;
		}
		if (part.type === 'post' && (part.op === '²' || part.op === '³') && part.arg.type === 'var') {
			if (powers.has(part.arg.name)) return false;
			powers.set(part.arg.name, part.op === '²' ? 2 : 3);
			return true;
		}
		if (part.type === 'bin' && part.op === '*') return visit(part.left) && visit(part.right);
		// Coeficiente fraccionario: `x^2/4` o `3/4 x`.
		if (part.type === 'bin' && part.op === '/' && isInteger(part.right)) return visit(part.left);
		return false;
	};
	if (!visit(unsigned(node))) return null;
	return [...powers.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, power]) => (power === 1 ? name : `${name}^${power}`))
		.join('·');
}

/** Términos de una suma. */
function terms(/** @type {Node} */ node) {
	/** @type {Node[]} */
	const list = [];
	const visit = (/** @type {Node} */ part) => {
		if (part.type === 'bin' && (part.op === '+' || part.op === '-')) {
			visit(part.left);
			visit(part.right);
		} else list.push(part);
	};
	visit(node);
	return list;
}

/** @param {Node} node */
function isExpanded(node) {
	const signatures = terms(node).map(monomial);
	if (signatures.some((signature) => signature === null)) return false;
	// Reducido: sin dos términos semejantes.
	return new Set(signatures).size === signatures.length;
}

// ---------------------------------------------------------------- polinomios

/** @typedef {number[]} Poly Coeficientes de menor a mayor grado. */

const EPS = 1e-9;
const trim = (/** @type {Poly} */ p) => {
	const q = [...p];
	while (q.length > 1 && Math.abs(q[q.length - 1]) < EPS) q.pop();
	return q;
};
const degree = (/** @type {Poly} */ p) => trim(p).length - 1;
const addP = (/** @type {Poly} */ a, /** @type {Poly} */ b, sign = 1) =>
	trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + sign * (b[i] ?? 0)));
const mulP = (/** @type {Poly} */ a, /** @type {Poly} */ b) => {
	const out = new Array(a.length + b.length - 1).fill(0);
	a.forEach((x, i) => b.forEach((y, j) => (out[i + j] += x * y)));
	return trim(out);
};

/**
 * Lee el árbol como un polinomio en una sola variable, o `null` si no lo es.
 * @param {Node} node
 * @returns {Poly | null}
 */
function polynomialOf(node) {
	/** @type {string | null} */
	let variable = null;
	/** @returns {Poly | null} */
	const visit = (/** @type {Node} */ part) => {
		switch (part.type) {
			case 'num':
				return [part.value];
			case 'var':
				if (variable !== null && variable !== part.name) return null;
				variable = part.name;
				return [0, 1];
			case 'neg': {
				const p = visit(part.arg);
				return p && p.map((c) => -c);
			}
			case 'post': {
				if (part.op !== '²' && part.op !== '³') return null;
				const p = visit(part.arg);
				return p && (part.op === '²' ? mulP(p, p) : mulP(mulP(p, p), p));
			}
			case 'bin': {
				const [l, r] = [visit(part.left), visit(part.right)];
				if (!l || !r) return null;
				if (part.op === '+') return addP(l, r);
				if (part.op === '-') return addP(l, r, -1);
				if (part.op === '*') return mulP(l, r);
				if (part.op === '/') return degree(r) === 0 && Math.abs(r[0]) > EPS ? l.map((c) => c / r[0]) : null;
				if (part.op === '^') {
					if (degree(r) !== 0 || !Number.isInteger(r[0]) || r[0] < 0 || r[0] > 20) return null;
					let out = [1];
					for (let k = 0; k < r[0]; k++) out = mulP(out, l);
					return out;
				}
				return null;
			}
			default:
				return null;
		}
	};
	const p = visit(node);
	return p && trim(p);
}

/** Factor irreducible: de grado 1, o de grado 2 sin raíces reales. */
function isIrreducible(/** @type {Poly} */ p) {
	const d = degree(p);
	if (d === 1) return true;
	if (d === 2) return p[1] * p[1] - 4 * p[2] * p[0] < -EPS;
	return false;
}

/** Factores de un producto (los signos y los números de delante no cuentan). */
function factors(/** @type {Node} */ node) {
	/** @type {Node[]} */
	const list = [];
	const visit = (/** @type {Node} */ part) => {
		if (part.type === 'neg') visit(part.arg);
		else if (part.type === 'bin' && part.op === '*') {
			visit(part.left);
			visit(part.right);
		} else if (part.type === 'bin' && part.op === '/' && degree(polynomialOf(part.right) ?? [0, 1]) === 0) visit(part.left);
		else list.push(part);
	};
	visit(node);
	return list;
}

/** @param {Node} node */
function isFactored(node) {
	if (!polynomialOf(node)) return false;
	return factors(node).every((factor) => {
		let base = factor;
		if (factor.type === 'bin' && factor.op === '^') base = factor.left;
		else if (factor.type === 'post' && (factor.op === '²' || factor.op === '³')) base = factor.arg;
		const p = polynomialOf(base);
		return p !== null && (degree(p) === 0 || isIrreducible(p));
	});
}

/** Máximo común divisor de dos polinomios (algoritmo de Euclides, con coma flotante). */
function gcdP(/** @type {Poly} */ a, /** @type {Poly} */ b) {
	const norm = (/** @type {Poly} */ p) => {
		const lead = p[p.length - 1];
		return p.map((c) => c / lead);
	};
	let [x, y] = [trim(a), trim(b)];
	while (!(y.length === 1 && Math.abs(y[0]) < 1e-7)) {
		// resto de x entre y
		let r = [...x];
		const dy = degree(y);
		while (degree(r) >= dy && !(r.length === 1 && Math.abs(r[0]) < 1e-7)) {
			const k = r[r.length - 1] / y[dy];
			const shift = degree(r) - dy;
			r = trim(r.map((c, i) => (i >= shift && i - shift <= dy ? c - k * y[i - shift] : c)));
			r[r.length - 1] = Math.abs(r[r.length - 1]) < 1e-7 ? 0 : r[r.length - 1];
			r = trim(r);
			if (r.length - 1 === degree(r) && r.length === 1) break;
		}
		[x, y] = [y, r.map((c) => (Math.abs(c) < 1e-7 ? 0 : c))];
		y = trim(y);
	}
	return norm(x);
}

/** @param {Node} node */
function isSimplifiedFraction(node) {
	const inner = unsigned(node);
	if (polynomialOf(inner)) return true;
	if (inner.type !== 'bin' || inner.op !== '/') return false;
	const [n, d] = [polynomialOf(inner.left), polynomialOf(inner.right)];
	if (!n || !d) return false;
	return degree(gcdP(n, d)) === 0;
}

/**
 * El árbol tiene la forma pedida.
 * @param {Node} node
 * @param {string} form
 */
export function matchesForm(node, form) {
	switch (form) {
		case 'fraccion':
			return isIrreducibleFraction(node);
		case 'decimal':
			return isNumber(unsigned(node));
		case 'potencia':
			return isSinglePower(node);
		case 'radical':
			return isSimplifiedRadical(node);
		case 'cientifica':
			return isScientific(node);
		case 'expandida':
			return isExpanded(node);
		case 'factorizada':
			return isFactored(node);
		case 'simplificada':
			return isSimplifiedFraction(node);
		case 'binomica':
			return isBinomial(node);
		case 'polar':
			return isPolar(node);
		default:
			throw new Error(`Forma desconocida: "${form}".`);
	}
}
