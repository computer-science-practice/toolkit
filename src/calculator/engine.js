// @ts-check
/**
 * Motor de la calculadora científica: lee una expresión escrita y la calcula, sin `eval`.
 *
 * Notación (la del temario, con alternativas habituales):
 * - Decimales con coma o con punto (`2,5` o `2.5`); `E` mayúscula para la notación científica
 *   (`3E8`, `1,6E-19`). Los argumentos de una función se separan con `;` (o con `,` seguida de
 *   un espacio): `log(8; 2)`, `mcd(12; 18)`.
 * - Operaciones: `+ - * / ^` y sus símbolos (`− × · ÷ :`), `!` (factorial), `%` (entre 100),
 *   `mod`, `nCr` y `nPr`, `²`, `³`, `⁻¹`, `√` y `∛`. Multiplicación implícita: `2π`, `3(1+2)`, `2sen(30)`.
 * - Funciones: `sen`/`sin`, `cos`, `tg`/`tan`, sus inversas (`arcsen`, `arccos`, `arctg`, y
 *   `asin`, `acos`, `atan`…), hiperbólicas (`senh`, `cosh`, `tgh` y sus inversas), `ln`,
 *   `log(x)` (decimal) y `log(x; b)` (en base b), `exp`, `raiz(x)` y `raiz(x; n)`, `abs`,
 *   `mcd`/`gcd`, `mcm`/`lcm`.
 * - Constantes y valores: `π`/`pi`, `e`, `Ans` (último resultado) y `M` (memoria).
 * - Los paréntesis que quedan abiertos al final se cierran solos, como en una calculadora.
 * - Fuera de la calculadora (p. ej., las respuestas de los ejercicios de Matemáticas) se pueden
 *   pedir **variables** (`x`, `y`…), quitar `Ans` y `M` y exigir los paréntesis cerrados: ver
 *   `parse` y `ParseOptions`. `parse` da el árbol de la expresión y `evaluateTree` la calcula
 *   con un valor para cada variable; `evaluate` hace las dos cosas.
 *
 * Prioridad, de menor a mayor: `+ -` · `× ÷ mod` e implícita · `nCr nPr` · signo · `^` (por la
 * derecha) · `! % ² ³ ⁻¹`. Así, `-2^2 = -4` y `2^3^2 = 2^9`.
 */

/** Error de la calculadora. `code` dice qué pasó, para mostrar un mensaje en cada idioma. */
export class CalculatorError extends Error {
	/**
	 * @param {'empty' | 'syntax' | 'parenthesis' | 'bars' | 'unknown' | 'arguments' | 'math' | 'overflow'} code
	 * @param {string} [detail] Nombre de la función o palabra afectada.
	 */
	constructor(code, detail) {
		super(detail ? `${code}: ${detail}` : code);
		this.name = 'CalculatorError';
		this.code = code;
		this.detail = detail;
	}
}

/**
 * @typedef {object} Context
 * @property {'deg' | 'rad'} angle Unidad de los ángulos.
 * @property {number} ans Último resultado.
 * @property {number} memory Valor de la memoria.
 */

/** @typedef {{ type: 'num'; value: number; text: string } | { type: 'name'; value: string } | { type: 'var'; value: string } | { type: 'op'; value: string } | { type: 'end'; value: '' }} Token */

/**
 * Nodo del árbol de una expresión. `bin` lleva `implicit` si la multiplicación no se escribió
 * (`2x`); `num` guarda cómo se escribió el número (`2,50`).
 * @typedef {{ type: 'num'; value: number; text: string }
 *   | { type: 'const'; name: 'π' | 'e' | 'ans' | 'm' }
 *   | { type: 'var'; name: string }
 *   | { type: 'neg'; arg: Node }
 *   | { type: 'bin'; op: string; left: Node; right: Node; implicit?: boolean }
 *   | { type: 'post'; op: string; arg: Node }
 *   | { type: 'root'; index: 2 | 3; arg: Node }
 *   | { type: 'call'; name: string; args: Node[] }} Node
 */

/**
 * Opciones de lectura.
 * @typedef {object} ParseOptions
 * @property {string[]} [variables] Letras (o palabras) que se leen como variables, en minúscula.
 *   Tienen prioridad sobre `M` y `mod`, pero no pueden ser `e` ni `pi` ni un nombre de función.
 * @property {boolean} [memory] Lee `Ans` y `M` (por defecto, sí).
 * @property {boolean} [degrees] Lee el símbolo de grado (`60°`): el ángulo, en la unidad que se use al
 *   calcular (por defecto, no).
 * @property {boolean} [bars] Lee el valor absoluto con barras: `|x|`, `ln|x|`, `2|x - 1|` (por
 *   defecto, no).
 * @property {boolean} [autoClose] Cierra solos los paréntesis abiertos al final (por defecto, sí).
 */

const math = (/** @type {boolean} */ ok) => {
	if (!ok) throw new CalculatorError('math');
};

const isInteger = (/** @type {number} */ x) => Number.isInteger(Number(x.toPrecision(15)));
const integer = (/** @type {number} */ x) => Math.round(Number(x.toPrecision(15)));

/** Ángulo de la unidad elegida a radianes, y al revés. */
const toRad = (/** @type {number} */ x, /** @type {Context} */ c) => (c.angle === 'deg' ? (x * Math.PI) / 180 : x);
const fromRad = (/** @type {number} */ x, /** @type {Context} */ c) => (c.angle === 'deg' ? (x * 180) / Math.PI : x);

/** En grados, `x` es múltiplo exacto de `step` desplazado `offset` (p. ej. 90 + 180k). */
const degMultiple = (/** @type {number} */ x, /** @type {number} */ step, offset = 0) =>
	isInteger((x - offset) / step);

/** Quita el ruido de coma flotante cerca de cero (sen π = 1,2·10⁻¹⁶ → 0). */
const clean = (/** @type {number} */ x) => (Math.abs(x) < 1e-14 ? 0 : x);

/** @type {(x: number, c: Context) => number} */
function sin(x, c) {
	if (c.angle === 'deg' && degMultiple(x, 180)) return 0;
	return clean(Math.sin(toRad(x, c)));
}

/** @type {(x: number, c: Context) => number} */
function cos(x, c) {
	if (c.angle === 'deg' && degMultiple(x, 180, 90)) return 0;
	return clean(Math.cos(toRad(x, c)));
}

/** @type {(x: number, c: Context) => number} */
function tan(x, c) {
	if (c.angle === 'deg') {
		if (degMultiple(x, 180)) return 0;
		math(!degMultiple(x, 180, 90));
	}
	const r = toRad(x, c);
	math(Math.abs(Math.cos(r)) > 1e-12);
	return clean(Math.tan(r));
}

/** @param {number} x */
function factorial(x) {
	math(isInteger(x) && x >= 0);
	const n = integer(x);
	if (n > 170) throw new CalculatorError('overflow');
	let result = 1;
	for (let i = 2; i <= n; i++) result *= i;
	return result;
}

/** Variaciones (`nPr`) o combinaciones (`nCr`) de n elementos tomados de k en k. */
function combinatorics(/** @type {number} */ n, /** @type {number} */ k, /** @type {boolean} */ order) {
	math(isInteger(n) && isInteger(k) && n >= 0 && k >= 0);
	const [a, b] = [integer(n), integer(k)];
	math(b <= a);
	let result = 1;
	for (let i = 0; i < b; i++) result = order ? result * (a - i) : (result * (a - i)) / (i + 1);
	return Math.round(result);
}

function gcd(/** @type {number} */ a, /** @type {number} */ b) {
	[a, b] = [Math.abs(a), Math.abs(b)];
	while (b) [a, b] = [b, a % b];
	return a;
}

/** Raíz n-ésima real: de un negativo, solo si n es impar. */
function root(/** @type {number} */ x, /** @type {number} */ n) {
	math(n !== 0);
	if (x < 0) {
		math(isInteger(n) && integer(n) % 2 !== 0);
		return -Math.pow(-x, 1 / n);
	}
	return Math.pow(x, 1 / n);
}

/** Potencia real: base negativa con exponente fraccionario de denominador impar, como raíz. */
function power(/** @type {number} */ base, /** @type {number} */ exponent) {
	math(!(base === 0 && exponent <= 0));
	if (base < 0 && !isInteger(exponent)) {
		const fraction = toFraction(exponent, 1000);
		math(fraction !== null && fraction.denominator % 2 !== 0);
		const { numerator, denominator } = /** @type {{ numerator: number; denominator: number }} */ (fraction);
		const magnitude = Math.pow(-base, numerator / denominator);
		return numerator % 2 === 0 ? magnitude : -magnitude;
	}
	return Math.pow(base, exponent);
}

/**
 * Funciones: argumentos admitidos y cálculo.
 * @type {Record<string, { args: [number, number]; run: (a: number[], c: Context) => number }>}
 */
const FUNCTIONS = {
	sen: { args: [1, 1], run: ([x], c) => sin(x, c) },
	cos: { args: [1, 1], run: ([x], c) => cos(x, c) },
	tg: { args: [1, 1], run: ([x], c) => tan(x, c) },
	arcsen: {
		args: [1, 1],
		run: ([x], c) => {
			math(Math.abs(x) <= 1 + 1e-12);
			return fromRad(Math.asin(Math.max(-1, Math.min(1, x))), c);
		},
	},
	arccos: {
		args: [1, 1],
		run: ([x], c) => {
			math(Math.abs(x) <= 1 + 1e-12);
			return fromRad(Math.acos(Math.max(-1, Math.min(1, x))), c);
		},
	},
	arctg: { args: [1, 1], run: ([x], c) => fromRad(Math.atan(x), c) },
	senh: { args: [1, 1], run: ([x]) => Math.sinh(x) },
	cosh: { args: [1, 1], run: ([x]) => Math.cosh(x) },
	tgh: { args: [1, 1], run: ([x]) => Math.tanh(x) },
	arcsenh: { args: [1, 1], run: ([x]) => Math.asinh(x) },
	arccosh: {
		args: [1, 1],
		run: ([x]) => {
			math(x >= 1);
			return Math.acosh(x);
		},
	},
	arctgh: {
		args: [1, 1],
		run: ([x]) => {
			math(Math.abs(x) < 1);
			return Math.atanh(x);
		},
	},
	ln: {
		args: [1, 1],
		run: ([x]) => {
			math(x > 0);
			return Math.log(x);
		},
	},
	log: {
		args: [1, 2],
		run: ([x, base = 10]) => {
			math(x > 0 && base > 0 && base !== 1);
			if (base === 10) return Math.log10(x);
			if (base === 2) return Math.log2(x);
			return Math.log(x) / Math.log(base);
		},
	},
	exp: { args: [1, 1], run: ([x]) => Math.exp(x) },
	raiz: {
		args: [1, 2],
		run: ([x, n = 2]) => root(x, n),
	},
	abs: { args: [1, 1], run: ([x]) => Math.abs(x) },
	mcd: {
		args: [2, 9],
		run: (values) => {
			math(values.every(isInteger));
			return values.map(integer).reduce(gcd);
		},
	},
	mcm: {
		args: [2, 9],
		run: (values) => {
			math(values.every(isInteger));
			return values.map(integer).reduce((a, b) => (a === 0 || b === 0 ? 0 : Math.abs(a * b) / gcd(a, b)));
		},
	},
};

/** Otros nombres de cada función (inglés y abreviaturas). */
const ALIASES = {
	sin: 'sen',
	tan: 'tg',
	asen: 'arcsen',
	asin: 'arcsen',
	arcsin: 'arcsen',
	acos: 'arccos',
	atg: 'arctg',
	atan: 'arctg',
	arctan: 'arctg',
	sinh: 'senh',
	tanh: 'tgh',
	asenh: 'arcsenh',
	asinh: 'arcsenh',
	arcsinh: 'arcsenh',
	acosh: 'arccosh',
	atgh: 'arctgh',
	atanh: 'arctgh',
	arctanh: 'arctgh',
	raíz: 'raiz',
	root: 'raiz',
	sqrt: 'raiz',
	gcd: 'mcd',
	lcm: 'mcm',
	pi: 'π',
};

/** Palabras que son constantes u operadores, no funciones. */
const WORDS = ['π', 'e', 'ans', 'm', 'mod', 'ncr', 'npr'];

const byLength = (/** @type {string[]} */ names) => [...names].sort((a, b) => b.length - a.length);

const NAMES = byLength([...Object.keys(FUNCTIONS), ...Object.keys(ALIASES), ...WORDS]);

/**
 * Nombres que se reconocen con unas opciones: los de la calculadora, sin `Ans` ni `M` si no
 * hay memoria, y las variables (que ganan a una palabra igual, como `m` o `mod`).
 * @param {ParseOptions} options
 */
function namesFor({ variables = [], memory = true }) {
	for (const variable of variables) {
		if (!/^\p{Ll}+$/u.test(variable) || variable in FUNCTIONS || variable in ALIASES || ['e', 'π'].includes(variable)) {
			throw new Error(`"${variable}" no puede ser una variable.`);
		}
	}
	const words = WORDS.filter((word) => !variables.includes(word) && (memory || !['ans', 'm'].includes(word)));
	return byLength([...Object.keys(FUNCTIONS), ...Object.keys(ALIASES), ...words, ...variables]);
}

/** Símbolos equivalentes a cada operador. */
const SYMBOLS = /** @type {Record<string, string>} */ ({
	'+': '+',
	'-': '-',
	'−': '-',
	'–': '-',
	'*': '*',
	'×': '*',
	'·': '*',
	'⋅': '*',
	'/': '/',
	'÷': '/',
	':': '/',
	'^': '^',
	'!': '!',
	'%': '%',
	'(': '(',
	')': ')',
	';': ';',
	'√': '√',
	'∛': '∛',
	'²': '²',
	'³': '³',
});

/**
 * Parte la expresión en piezas.
 * @param {string} text
 * @param {ParseOptions} [options]
 * @returns {Token[]}
 */
export function tokenize(text, options = {}) {
	const variables = options.variables ?? [];
	const names = variables.length || options.memory === false ? namesFor(options) : NAMES;
	/** @type {Token[]} */
	const tokens = [];
	let i = 0;
	while (i < text.length) {
		const rest = text.slice(i);
		const space = /^\s+/.exec(rest);
		if (space) {
			i += space[0].length;
			continue;
		}
		// Número: decimales con coma o punto (la coma, solo entre cifras) y exponente con E.
		const number = /^(?:\d+(?:[.,]\d+|\.)?|\.\d+)(?:E[+\-−]?\d+)?/.exec(rest);
		if (number) {
			tokens.push({ type: 'num', value: Number(number[0].replace(',', '.').replace('−', '-')), text: number[0] });
			i += number[0].length;
			continue;
		}
		if (rest.startsWith('⁻¹')) {
			tokens.push({ type: 'op', value: '⁻¹' });
			i += 2;
			continue;
		}
		// Una coma suelta (no entre cifras) separa argumentos, como el punto y coma.
		if (rest[0] === ',') {
			tokens.push({ type: 'op', value: ';' });
			i += 1;
			continue;
		}
		// `º`, la tecla del teclado español, vale como símbolo de grado.
		if (options.degrees && /^[°º]/.test(rest)) {
			tokens.push({ type: 'op', value: '°' });
			i += 1;
			continue;
		}
		if (options.bars && rest[0] === '|') {
			tokens.push({ type: 'op', value: '|' });
			i += 1;
			continue;
		}
		if (SYMBOLS[rest[0]]) {
			tokens.push({ type: 'op', value: SYMBOLS[rest[0]] });
			i += 1;
			continue;
		}
		const word = /^[\p{L}π]+/u.exec(rest);
		if (word) {
			// Las letras seguidas se leen como los nombres más largos posibles: "2pie" = 2·π·e.
			let letters = word[0].toLowerCase();
			while (letters) {
				const name = names.find((candidate) => letters.startsWith(candidate));
				if (!name) throw new CalculatorError('unknown', word[0]);
				if (variables.includes(name)) tokens.push({ type: 'var', value: name });
				else tokens.push({ type: 'name', value: ALIASES[/** @type {keyof typeof ALIASES} */ (name)] ?? name });
				letters = letters.slice(name.length);
			}
			i += word[0].length;
			continue;
		}
		throw new CalculatorError('unknown', rest[0]);
	}
	tokens.push({ type: 'end', value: '' });
	return tokens;
}

const BINARY = /** @type {Record<string, number>} */ ({ '+': 10, '-': 10, '*': 20, '/': 20, mod: 20, ncr: 25, npr: 25, '^': 40 });
const POSTFIX = ['!', '%', '²', '³', '⁻¹', '°'];
const IMPLICIT = 20;
const SIGN = 30;
const RADICAL = 40;

/** La pieza puede empezar un operando (para la multiplicación implícita). */
const startsOperand = (/** @type {Token} */ token) =>
	token.type === 'var' ||
	(token.type === 'name' && !(token.value in BINARY)) ||
	(token.type === 'op' && ['(', '√', '∛', '|'].includes(token.value));

/**
 * Lee una expresión y da su árbol, sin calcularla.
 * @param {string} text
 * @param {ParseOptions} [options]
 * @returns {Node}
 */
export function parse(text, options = {}) {
	const { autoClose = true } = options;
	if (!text.trim()) throw new CalculatorError('empty');
	const tokens = tokenize(text, options);
	let position = 0;
	const peek = () => tokens[position];
	const next = () => tokens[position++];
	const isOp = (/** @type {Token} */ token, /** @type {string} */ value) =>
		(token.type === 'op' || token.type === 'name') && token.value === value;

	/** Cierra un paréntesis; si la expresión se acaba antes, se da por cerrado (si se puede). */
	const close = () => {
		if (isOp(peek(), ')')) next();
		else if (peek().type !== 'end') throw new CalculatorError('syntax');
		else if (!autoClose) throw new CalculatorError('parenthesis');
	};

	/** Hay una barra abierta en el paréntesis actual: la siguiente, tras un operando, la cierra. */
	let openBar = false;

	/**
	 * Lee lo que va dentro de unos paréntesis (`bar`: falso) o de unas barras.
	 * @template T
	 * @param {boolean} bar
	 * @param {() => T} content
	 */
	const inside = (bar, content) => {
		const outer = openBar;
		openBar = bar;
		const result = content();
		openBar = outer;
		return result;
	};

	/** El valor absoluto, ya leída su primera barra. @returns {Node} */
	const absolute = () => {
		const arg = inside(true, () => expression(0));
		if (peek().type === 'end') throw new CalculatorError('bars');
		if (!isOp(next(), '|')) throw new CalculatorError('syntax');
		return { type: 'call', name: 'abs', args: [arg] };
	};

	/**
	 * @param {number} bindingPower
	 * @returns {Node}
	 */
	const expression = (bindingPower) => {
		let left = prefix(next());
		for (;;) {
			const token = peek();
			if (token.type === 'op' && POSTFIX.includes(token.value)) {
				next();
				left = { type: 'post', op: token.value, arg: left };
			} else if ((token.type === 'op' || token.type === 'name') && token.value in BINARY) {
				const power = BINARY[token.value];
				if (power <= bindingPower) break;
				next();
				// La potencia se asocia por la derecha.
				const right = expression(token.value === '^' ? power - 1 : power);
				left = { type: 'bin', op: token.value, left, right };
			} else if (startsOperand(token) && !(openBar && isOp(token, '|'))) {
				if (IMPLICIT <= bindingPower) break;
				left = { type: 'bin', op: '*', left, right: expression(IMPLICIT), implicit: true };
			} else break;
		}
		return left;
	};

	/**
	 * @param {Token} token
	 * @returns {Node}
	 */
	const prefix = (token) => {
		if (token.type === 'num') {
			// Dos números seguidos (`2 3`) no tienen sentido.
			if (peek().type === 'num') throw new CalculatorError('syntax');
			return { type: 'num', value: token.value, text: token.text };
		}
		if (token.type === 'var') return { type: 'var', name: token.value };
		if (token.type === 'name') {
			if (['π', 'e', 'ans', 'm'].includes(token.value)) {
				return { type: 'const', name: /** @type {'π' | 'e' | 'ans' | 'm'} */ (token.value) };
			}
			const fn = FUNCTIONS[token.value];
			if (!fn) throw new CalculatorError('syntax');
			return call(token.value, fn);
		}
		if (token.type === 'op') {
			if (token.value === '(') {
				const value = inside(false, () => expression(0));
				close();
				return value;
			}
			if (token.value === '|') return absolute();
			if (token.value === '-') return { type: 'neg', arg: expression(SIGN) };
			if (token.value === '+') return expression(SIGN);
			if (token.value === '√') return { type: 'root', index: 2, arg: expression(RADICAL) };
			if (token.value === '∛') return { type: 'root', index: 3, arg: expression(RADICAL) };
		}
		throw new CalculatorError('syntax');
	};

	/**
	 * Llamada a una función: el nombre, un paréntesis y los argumentos separados por `;`. Con
	 * barras, `ln|x|` es `ln(|x|)`.
	 * @param {string} name
	 * @param {(typeof FUNCTIONS)[string]} fn
	 * @returns {Node}
	 */
	const call = (name, fn) => {
		const opening = next();
		if (isOp(opening, '|')) return { type: 'call', name, args: [absolute()] };
		if (!isOp(opening, '(')) throw new CalculatorError('syntax');
		const args = inside(false, () => {
			const values = [expression(0)];
			while (isOp(peek(), ';')) {
				next();
				values.push(expression(0));
			}
			return values;
		});
		close();
		const [min, max] = fn.args;
		if (args.length < min || args.length > max) throw new CalculatorError('arguments', name);
		return { type: 'call', name, args };
	};

	const result = expression(0);
	const rest = peek();
	if (rest.type !== 'end') throw new CalculatorError(isOp(rest, ')') ? 'parenthesis' : 'syntax');
	return result;
}

/**
 * Calcula el árbol de una expresión.
 * @param {Node} node
 * @param {Partial<Context>} [context]
 * @param {Record<string, number>} [values] Valor de cada variable.
 * @returns {number}
 */
export function evaluateTree(node, context = {}, values = {}) {
	/** @type {Context} */
	const c = { angle: 'deg', ans: 0, memory: 0, ...context };
	/** @type {(node: Node) => number} */
	const run = (node) => {
		switch (node.type) {
			case 'num':
				return node.value;
			case 'const':
				return { π: Math.PI, e: Math.E, ans: c.ans, m: c.memory }[node.name];
			case 'var':
				if (!(node.name in values)) throw new Error(`Falta el valor de la variable "${node.name}".`);
				return values[node.name];
			case 'neg':
				return -run(node.arg);
			case 'bin':
				return binary(node.op, run(node.left), run(node.right));
			case 'post':
				if (node.op === '°') return c.angle === 'deg' ? run(node.arg) : (run(node.arg) * Math.PI) / 180;
				return postfix(node.op, run(node.arg));
			case 'root':
				return finite(root(run(node.arg), node.index));
			case 'call':
				return finite(FUNCTIONS[node.name].run(node.args.map(run), c));
		}
	};
	return run(node);
}

/**
 * Calcula una expresión.
 * @param {string} text
 * @param {Partial<Context>} [context]
 * @param {ParseOptions & { values?: Record<string, number> }} [options] Opciones de lectura y
 *   valor de cada variable.
 * @returns {number}
 */
export function evaluate(text, context = {}, options = {}) {
	return evaluateTree(parse(text, options), context, options.values);
}

/** @param {number} value */
function finite(value) {
	if (Number.isNaN(value)) throw new CalculatorError('math');
	if (!Number.isFinite(value)) throw new CalculatorError('overflow');
	return value;
}

/** @type {(operator: string, left: number, right: number) => number} */
function binary(operator, left, right) {
	switch (operator) {
		case '+':
			return finite(left + right);
		case '-':
			return finite(left - right);
		case '*':
			return finite(left * right);
		case '/':
			math(right !== 0);
			return finite(left / right);
		case 'mod':
			math(right !== 0);
			return finite(((left % right) + right) % right);
		case 'ncr':
			return finite(combinatorics(left, right, false));
		case 'npr':
			return finite(combinatorics(left, right, true));
		default:
			return finite(power(left, right));
	}
}

/** @type {(operator: string, value: number) => number} */
function postfix(operator, value) {
	switch (operator) {
		case '!':
			return factorial(value);
		case '%':
			return value / 100;
		case '²':
			return finite(value * value);
		case '³':
			return finite(value * value * value);
		default:
			math(value !== 0);
			return finite(1 / value);
	}
}

/**
 * Fracción que vale `x` (con denominador hasta `maxDenominator`), o `null` si no la hay.
 * @param {number} x
 * @param {number} [maxDenominator]
 */
export function toFraction(x, maxDenominator = 10000) {
	if (!Number.isFinite(x)) return null;
	const sign = x < 0 ? -1 : 1;
	const target = Math.abs(x);
	// Fracciones continuas: cada paso da una fracción más cercana.
	let [h0, h1, k0, k1] = [0, 1, 1, 0];
	let rest = target;
	for (let step = 0; step < 40; step++) {
		const a = Math.floor(rest);
		[h0, h1] = [h1, a * h1 + h0];
		[k0, k1] = [k1, a * k1 + k0];
		if (k1 > maxDenominator) return null;
		if (Math.abs(target - h1 / k1) <= 1e-10 * Math.max(1, target)) {
			return { numerator: sign * h1, denominator: k1 };
		}
		const fractional = rest - a;
		if (fractional < 1e-15) return null;
		rest = 1 / fractional;
	}
	return null;
}

/**
 * Escribe un resultado con 10 cifras significativas, sin ruido de coma flotante. Los muy
 * grandes o muy pequeños, en notación científica (`1,5E12`), que se puede volver a escribir.
 * @param {number} x
 * @param {{ decimal?: string }} [options]
 */
export function formatNumber(x, { decimal = ',' } = {}) {
	if (!Number.isFinite(x)) throw new CalculatorError('overflow');
	const rounded = Number(x.toPrecision(10));
	if (rounded === 0) return '0';
	const size = Math.abs(rounded);
	let text;
	if (size >= 1e10 || size < 1e-6) {
		const [mantissa, exponent] = rounded.toExponential(9).split('e');
		text = `${mantissa.replace(/\.?0+$/, '')}E${Number(exponent)}`;
	} else {
		text = String(rounded);
	}
	return text.replace('.', decimal);
}

/**
 * Escribe un resultado como fracción (`-3/4`), o `null` si no es una fracción sencilla o es entero.
 * @param {number} x
 */
export function formatFraction(x) {
	const fraction = toFraction(Number(x.toPrecision(12)));
	if (!fraction || fraction.denominator === 1) return null;
	return `${fraction.numerator}/${fraction.denominator}`;
}
