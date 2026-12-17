// @ts-check
// Lo que comparten las dos lecturas: el recorrido del texto, los números, los caracteres y las cadenas.
import { ProgramError } from './errors.js';
import { INT_MAX } from './types.js';

/** @typedef {import('./errors.js').Position} Position */
/**
 * @typedef {object} Token
 * @property {'word' | 'int' | 'real' | 'char' | 'string' | 'sign' | 'end'} kind
 * @property {string} text Como está escrito.
 * @property {number | string} [value]
 * @property {boolean} [single] Número real con `f` al final (C).
 * @property {Position} position
 * @property {Position} after Justo detrás: donde falta lo que tendría que seguir.
 */

/** Texto con la línea y la columna por las que se va. */
export class Reader {
	/** @param {string} source */
	constructor(source) {
		this.source = source.replace(/\r\n?/g, '\n');
		/** El texto entero, aunque solo se lea una parte. */
		this.whole = this.source;
		this.index = 0;
		this.line = 1;
		this.lineStart = 0;
	}

	get position() {
		return { line: this.line, column: this.index - this.lineStart + 1 };
	}

	get done() {
		return this.index >= this.source.length;
	}

	peek(length = 1) {
		return this.source.substr(this.index, length);
	}

	/** @param {number} length */
	skip(length) {
		for (let i = 0; i < length; i++) {
			if (this.source[this.index++] === '\n') {
				this.line++;
				this.lineStart = this.index;
			}
		}
	}

	/** Lee lo que encaje aquí con una expresión regular con la marca `y`. @param {RegExp} pattern */
	match(pattern) {
		pattern.lastIndex = this.index;
		const found = pattern.exec(this.source);
		if (!found) return null;
		this.skip(found[0].length);
		return found[0];
	}
}

/** @type {Record<string, string>} */
const ESCAPES = { n: '\n', t: '\t', '\\': '\\', "'": "'", '"': '"', 0: '\0' };

/**
 * Un carácter (`'a'`) o una cadena (`"hola"`), con `\n`, `\t`, `\\` y las comillas con barra.
 * @param {Reader} reader @returns {Token}
 */
export function readQuoted(reader) {
	const { position, index } = reader;
	const quote = reader.peek();
	const isChar = quote === "'";
	reader.skip(1);
	let value = '';
	while (reader.peek() !== quote) {
		if (reader.done || reader.peek() === '\n') throw new ProgramError(isChar ? 'char-unclosed' : 'string-unclosed', position);
		if (reader.peek() === '\\') {
			const escaped = reader.peek(2)[1] ?? '';
			if (!(escaped in ESCAPES)) throw new ProgramError('bad-escape', reader.position, { text: `\\${escaped}` });
			value += ESCAPES[escaped];
			reader.skip(2);
		} else {
			const char = String.fromCodePoint(/** @type {number} */ (reader.source.codePointAt(reader.index)));
			value += char;
			reader.skip(char.length);
		}
	}
	reader.skip(1);
	const text = reader.source.slice(index, reader.index);
	if (!isChar) return { kind: 'string', text, value, position, after: reader.position };
	if ([...value].length !== 1) throw new ProgramError(value === '' ? 'char-empty' : 'char-long', position, { text });
	return { kind: 'char', text, value: /** @type {number} */ (value.codePointAt(0)), position, after: reader.position };
}

/**
 * Un número: entero, o real si lleva punto o exponente.
 * @param {Reader} reader @param {boolean} isC @returns {Token}
 */
export function readNumber(reader, isC) {
	const { position, index } = reader;
	const digits = /** @type {string} */ (reader.match(/(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/y));
	const single = isC && reader.match(/[fF](?!\w)/y) !== null;
	const tail = reader.match(/\w+/y);
	const text = reader.source.slice(index, reader.index);
	// `3,5`: la coma decimal se ve al leer lo que sigue; aquí, un nombre que empieza por un número.
	if (tail !== null) throw new ProgramError('bad-number', position, { text });
	const after = reader.position;
	const isInt = /^\d+$/.test(digits);
	if (single && isInt) throw new ProgramError('bad-number', position, { text });
	if (!isInt) return { kind: 'real', text, value: Number(digits), single, position, after };
	if (isC && /^0\d/.test(digits)) throw new ProgramError('leading-zero', position, { text });
	const value = Number(digits);
	if (value > INT_MAX) throw new ProgramError('int-too-big', position, { text });
	return { kind: 'int', text, value, position, after };
}

/** Recorrido de los tokens, con lo que necesitan las dos lecturas. */
export class Tokens {
	/** @param {Token[]} tokens El último es de tipo `end`. @param {string} source */
	constructor(tokens, source) {
		this.tokens = tokens;
		this.lines = source.split('\n');
		this.index = 0;
	}

	get current() {
		return this.tokens[this.index];
	}

	get previous() {
		return this.tokens[Math.max(0, this.index - 1)];
	}

	/** @param {number} [offset] */
	ahead(offset = 1) {
		return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)];
	}

	next() {
		const token = this.current;
		if (token.kind !== 'end') this.index++;
		return token;
	}

	/** ¿Es este signo o esta palabra? @param {string} text @param {Token} [token] */
	is(text, token = this.current) {
		return (token.kind === 'sign' || token.kind === 'word') && token.text === text;
	}

	/** Si está, lo lee. @param {string} text */
	accept(text) {
		if (!this.is(text)) return false;
		this.index++;
		return true;
	}

	/** Tiene que estar. @param {string} text */
	expect(text) {
		if (this.is(text)) return this.next();
		const comma = this.decimalComma();
		if (comma) throw comma;
		throw this.missing(text);
	}

	/** El programa tal como está escrito entre dos sitios, en una línea. @param {Position} from @param {Position} to */
	between(from, to) {
		const lines = this.lines.slice(from.line - 1, to.line);
		lines[lines.length - 1] = lines[lines.length - 1].slice(0, to.column - 1);
		lines[0] = lines[0].slice(from.column - 1);
		return lines.join(' ').trim().replace(/\s+/g, ' ');
	}

	/** `3,5` en vez de `3.5`, si es eso lo que hay aquí. */
	decimalComma() {
		const { previous, current } = this;
		const next = this.ahead();
		if (!this.is(',') || previous.kind !== 'int' || next.kind !== 'int') return null;
		if (next.position.line !== previous.after.line || next.position.column !== previous.after.column + 1) return null;
		return new ProgramError('decimal-comma', previous.position, { text: `${previous.text}${current.text}${next.text}`, expected: `${previous.text}.${next.text}` });
	}

	/** El error de que falte algo: se señala detrás de lo último que estaba bien. @param {string} expected */
	missing(expected) {
		const { current, previous } = this;
		// Lo que falta al final de una línea (un `;`) se señala en esa línea, no en la siguiente.
		if (current.kind === 'end' || current.position.line > previous.position.line) {
			return new ProgramError('missing', previous.after, { expected });
		}
		return new ProgramError('expected', current.position, { expected, found: current.text });
	}
}
