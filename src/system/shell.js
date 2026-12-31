// @ts-check
// Un intérprete de órdenes reducido, compatible con bash en lo que explica la asignatura, para la terminal de la web. Trabaja
// sobre el disco inventado de `files.js`; las órdenes están en `commands.js`. Todo se ejecuta en orden: una tubería pasa el
// texto entero de una orden a la siguiente. Lo que no conoce da un error propio (`ShellError`), nunca un resultado inventado.
import { COMMANDS } from './commands.js';
import { newFiles, HOME, SystemError, USER } from './files.js';

/** @typedef {import('./files.js').Files} Files */
/** Un trozo de una palabra: texto, variable, orden o cuenta; `q`, si va entre comillas. */
/** @typedef {{ kind: 'text' | 'var' | 'run' | 'math'; text: string; q: boolean; op?: string; arg?: Word; name?: string; list?: any }} Part */
/** @typedef {Part[]} Word */

export class ShellError extends Error {
	/** @param {string} code @param {string} [detail] */
	constructor(code, detail = '') {
		super(`${code} ${detail}`);
		this.code = code;
		this.detail = detail;
	}
}
/** Para salir de bucles, funciones y guiones. */
class Jump {
	/** @param {'break' | 'continue' | 'return' | 'exit'} kind @param {number} n */
	constructor(kind, n) {
		this.kind = kind;
		this.n = n;
	}
}

/** Lo que se lee, poco a poco. */
export class Input {
	constructor(text = '') {
		this.text = text;
		this.at = 0;
	}
	all() {
		const rest = this.text.slice(this.at);
		this.at = this.text.length;
		return rest;
	}
	/** Una línea, sin el salto, o `null` al acabar. */
	line() {
		if (this.at >= this.text.length) return null;
		const end = this.text.indexOf('\n', this.at);
		const line = this.text.slice(this.at, end < 0 ? undefined : end);
		this.at = end < 0 ? this.text.length : end + 1;
		return { line, whole: end >= 0 };
	}
}
/** Donde se escribe: un texto o un archivo. */
export class Output {
	/** @param {import('./files.js').Node} [node] */
	constructor(node, sink = false) {
		this.node = node;
		this.sink = sink;
		this.text = '';
	}
	/** @param {string} text */
	write(text) {
		if (this.sink) return;
		if (this.node) this.node.data += text;
		else this.text += text;
		if ((this.node?.data ?? this.text).length > 400000) throw new ShellError('endless');
	}
}

// ── Leer la orden ────────────────────────────────────────────────────────────────────────────────────────────────────────
const OPERATORS = ['&&', '||', ';;', '<<', '>>', '>&', '<&', '&>', '>|', '|&', '((', ';', '|', '&', '<', '>', '(', ')', '\n'];
const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'in', 'while', 'until', 'do', 'done', 'case', 'esac', '{', '}', '!', 'function', '[[', 'select', 'time']);

/** @param {string} source */
function lex(source) {
	/** @type {({ op: string; line: number } | { word: Word; raw: string; line: number } | { fd: number; op: string; line: number })[]} */
	const out = [];
	let i = 0;
	let line = 1;
	/** @type {{ end: string; quoted: boolean; token: any }[]} */
	const docs = [];

	/** Hasta el paréntesis que cierra. @param {number} from */
	function closing(from, open = '(', close = ')') {
		let depth = 1;
		for (let k = from; k < source.length; k++) {
			const c = source[k];
			if (c === '\\') k++;
			else if (c === "'") k = quote(k, "'");
			else if (c === '"') k = quote(k, '"');
			else if (c === open) depth++;
			else if (c === close && --depth === 0) return k;
		}
		throw new ShellError('unclosed', open);
	}
	/** @param {number} k @param {string} q */
	function quote(k, q) {
		for (let e = k + 1; e < source.length; e++) {
			if (source[e] === '\\' && q === '"') e++;
			else if (source[e] === q) return e;
		}
		throw new ShellError('unclosed', q);
	}
	/** Lo que empieza por $ (o por `). @param {Word} word @param {boolean} q */
	function dollar(word, q) {
		if (source[i] === '`') {
			const end = source.indexOf('`', i + 1);
			if (end < 0) throw new ShellError('unclosed', '`');
			word.push({ kind: 'run', text: source.slice(i + 1, end), q });
			i = end + 1;
			return;
		}
		const next = source[i + 1] ?? '';
		if (source.startsWith('$((', i)) {
			const end = closing(i + 3);
			if (source[end + 1] !== ')') throw new ShellError('unclosed', '((');
			word.push({ kind: 'math', text: source.slice(i + 3, end), q });
			i = end + 2;
		} else if (next === '(') {
			const end = closing(i + 2);
			word.push({ kind: 'run', text: source.slice(i + 2, end), q });
			i = end + 1;
		} else if (next === '{') {
			const end = closing(i + 2, '{', '}');
			const m = /^(#?)([A-Za-z_]\w*|[@*#?$!\d]+)(?:(:[-=+?]|[-=+?]|%%?|##?|\/\/?)([\s\S]*))?$/.exec(source.slice(i + 2, end));
			if (!m || (m[1] && m[3])) throw new ShellError('substitution', source.slice(i, end + 1));
			word.push({ kind: 'var', text: m[2], q, op: m[1] ? 'length' : m[3], arg: m[3] ? /** @type {any} */ (wordOf(m[4])) : undefined });
			i = end + 1;
		} else {
			const m = /^([A-Za-z_]\w*|[@*#?$!\d])/.exec(source.slice(i + 1));
			if (!m) word.push({ kind: 'text', text: '$', q }), i++;
			else word.push({ kind: 'var', text: m[1], q }), (i += 1 + m[1].length);
		}
	}
	/** @param {Word} word @param {string} text @param {boolean} q */
	const add = (word, text, q) => {
		const last = word[word.length - 1];
		if (last?.kind === 'text' && last.q === q) last.text += text;
		else word.push({ kind: 'text', text, q });
	};
	function doubled(/** @type {Word} */ word, stop = '"') {
		const before = word.length;
		while (i < source.length && source[i] !== stop) {
			if (source[i] === '\\' && '$`"\\\n'.includes(source[i + 1] ?? ' ')) {
				if (source[i + 1] !== '\n') add(word, source[i + 1], true);
				i += 2;
			} else if (source[i] === '$' || source[i] === '`') dollar(word, true);
			else add(word, source[i++], true);
		}
		// "" es una palabra vacía; "$@" sin parámetros, ninguna.
		if (word.length === before) add(word, '', true);
	}

	while (i < source.length) {
		const c = source[i];
		if (c === ' ' || c === '\t') i++;
		else if (c === '\\' && source[i + 1] === '\n') (i += 2), line++;
		else if (c === '#') while (i < source.length && source[i] !== '\n') i++;
		else if (/\d/.test(c) && /^\d(<&|>&|>>|<<|<|>)/.test(source.slice(i, i + 3)) && !(/\w/.test(source[i - 1] ?? ' '))) {
			const op = /** @type {RegExpExecArray} */ (/^\d(<&|>&|>>|<<|<|>)/.exec(source.slice(i, i + 3)))[1];
			out.push({ fd: Number(c), op, line });
			i += 1 + op.length;
		} else {
			const op = OPERATORS.find((o) => source.startsWith(o, i));
			if (op === '((') {
				const end = closing(i + 2);
				if (source[end + 1] === ')') {
					out.push({ word: [{ kind: 'math', text: source.slice(i + 2, end), q: true }], raw: '((', line });
					i = end + 2;
					continue;
				}
				out.push({ op: '(', line });
				i++;
				continue;
			}
			if (op) {
				i += op.length;
				out.push({ op, line });
				if (op === '\n') {
					line++;
					while (docs.length) {
						const doc = /** @type {any} */ (docs.shift());
						let text = '';
						for (;;) {
							if (i >= source.length) break;
							let end = source.indexOf('\n', i);
							if (end < 0) end = source.length;
							const l = source.slice(i, end);
							i = end + 1;
							line++;
							if (l === doc.end) break;
							text += `${l}\n`;
						}
						if (doc.quoted) doc.token.doc = [{ kind: 'text', text, q: true }];
						else {
							const [s, at] = [source, i];
							source = text;
							i = 0;
							doc.token.doc = [];
							doubled(doc.token.doc, '\0');
							source = s;
							i = at;
						}
					}
				}
				continue;
			}
			const from = i;
			/** @type {Word} */
			const word = [];
			while (i < source.length && !/[\s;|&<>()]/.test(source[i])) {
				const d = source[i];
				if (d === '\\') add(word, source[i + 1] ?? '\\', true), (i += 2);
				else if (d === "'") {
					const end = quote(i, "'");
					add(word, source.slice(i + 1, end), true);
					line += source.slice(i, end).split('\n').length - 1;
					i = end + 1;
				} else if (d === '"') {
					quote(i, '"');
					i++;
					doubled(word);
					i++;
				} else if (d === '$' || d === '`') dollar(word, false);
				else add(word, d, false), i++;
			}
			const token = /** @type {any} */ ({ word, raw: source.slice(from, i), line });
			const before = /** @type {any} */ (out[out.length - 1]);
			if (before?.op === '<<' && !before.word) docs.push({ end: word.map((p) => p.text).join(''), quoted: word.some((p) => p.q), token });
			out.push(token);
		}
	}
	return out;
}
/** La parte de detrás de `${x:-…}`, como palabra. @param {string} text @returns {Word} */
function wordOf(text) {
	if (!text) return [];
	const escaped = text.replace(/[\s;|&<>()]/g, '\\$&');
	const [token] = /** @type {any[]} */ (lex(escaped));
	return token.word;
}

/** @param {string} source */
export function parse(source) {
	const tokens = /** @type {any[]} */ (lex(source));
	let p = 0;
	const peek = () => tokens[p];
	const isOp = (/** @type {string} */ op) => tokens[p]?.op === op && tokens[p].fd === undefined;
	const isWord = (/** @type {string} */ w) => tokens[p]?.raw === w;
	const wrong = () => new ShellError('syntax', tokens[p] ? (tokens[p].op === '\n' ? 'newline' : (tokens[p].op ?? tokens[p].raw)) : 'end');
	const blank = () => {
		while (isOp('\n')) p++;
	};
	const need = (/** @type {string} */ w) => {
		if (!isWord(w) && !isOp(w)) throw wrong();
		p++;
	};

	/** @param {string[]} ends @returns {any} */
	function list(ends = []) {
		const items = [];
		blank();
		while (peek() && !ends.some((e) => isWord(e) || isOp(e))) {
			let left = pipeline();
			while (isOp('&&') || isOp('||')) {
				const op = tokens[p++].op;
				blank();
				left = { type: op, left, right: pipeline() };
			}
			if (isOp('&')) (left = { type: 'back', body: left }), p++;
			else if (isOp(';')) p++;
			else if (!isOp('\n') && peek() && !ends.some((e) => isWord(e) || isOp(e))) throw wrong();
			items.push(left);
			blank();
		}
		return { type: 'list', items };
	}
	function body(/** @type {string[]} */ ends) {
		const l = list(ends);
		if (!l.items.length) throw wrong();
		return l;
	}
	function pipeline() {
		let not = false;
		while (isWord('!')) (not = !not), p++;
		const steps = [command()];
		while (isOp('|') || isOp('|&')) {
			if (tokens[p++].op === '|&') steps[steps.length - 1].redirects.push({ fd: 2, op: '>&', word: [{ kind: 'text', text: '1', q: false }] });
			blank();
			steps.push(command());
		}
		return steps.length === 1 && !not ? steps[0] : { type: 'pipe', steps, not };
	}
	function redirects(/** @type {any[]} */ into) {
		for (;;) {
			const t = peek();
			if (!t?.op || !['<', '>', '>>', '<<', '>&', '<&', '&>', '>|'].includes(t.op)) return into;
			p++;
			const target = tokens[p];
			if (!target?.word) throw wrong();
			p++;
			into.push({ fd: t.fd ?? (t.op.startsWith('<') ? 0 : 1), op: t.op, word: t.op === '<<' ? target.doc : target.word });
			if (t.op === '<<' && !target.doc) throw new ShellError('unclosed', '<<');
		}
	}
	/** @returns {any} */
	function command() {
		const t = peek();
		if (!t) throw wrong();
		const line = t.line;
		if (isOp('(')) {
			p++;
			const inside = body([')']);
			need(')');
			return { type: 'sub', body: inside, redirects: redirects([]), line };
		}
		if (t.raw === '((') {
			p++;
			return { type: 'math', text: t.word[0].text, redirects: redirects([]), line };
		}
		if (t.raw && RESERVED.has(t.raw)) return { ...compound(), redirects: redirects([]), line };
		if (!t.word && !t.op.match(/^[<>&]/)) throw wrong();
		if (t.raw && tokens[p + 1]?.op === '(' && /^[A-Za-z_][\w-]*$/.test(t.raw) && tokens[p + 2]?.op === ')') {
			p += 3;
			blank();
			return { type: 'function', name: t.raw, body: command(), redirects: [], line };
		}
		const words = /** @type {Word[]} */ ([]);
		const sets = /** @type {{ name: string; word: Word }[]} */ ([]);
		const reds = /** @type {any[]} */ ([]);
		for (;;) {
			redirects(reds);
			const w = peek();
			if (!w?.word) break;
			p++;
			const m = words.length ? null : /^([A-Za-z_]\w*)=/.exec(w.word[0]?.kind === 'text' && !w.word[0].q ? w.word[0].text : '');
			if (m) {
				if (!w.word[0].text.slice(m[0].length) && w.word.length === 1 && peek()?.op === '(') throw new ShellError('unsupported', 'x=(…)');
				sets.push({ name: m[1], word: [{ ...w.word[0], text: w.word[0].text.slice(m[0].length) }, ...w.word.slice(1)] });
			} else words.push(w.word);
		}
		if (!words.length && !sets.length && !reds.length) throw wrong();
		return { type: 'simple', words, sets, redirects: reds, line };
	}
	/** @returns {any} */
	function compound() {
		const word = tokens[p++].raw;
		if (word === '{') {
			const inside = body(['}']);
			need('}');
			return { type: 'group', body: inside };
		}
		if (word === 'if') {
			const arms = [];
			let other;
			for (;;) {
				const test = body(['then']);
				need('then');
				arms.push({ test, body: body(['elif', 'else', 'fi']) });
				if (isWord('elif')) {
					p++;
					continue;
				}
				if (isWord('else')) p++, (other = body(['fi']));
				need('fi');
				return { type: 'if', arms, other };
			}
		}
		if (word === 'while' || word === 'until') {
			const test = body(['do']);
			need('do');
			const inside = body(['done']);
			need('done');
			return { type: 'while', test, body: inside, until: word === 'until' };
		}
		if (word === 'for') {
			const name = tokens[p++]?.raw;
			if (name === '((') {
				const parts = tokens[p - 1].word[0].text.split(';');
				if (parts.length !== 3) throw new ShellError('syntax', '((');
				if (isOp(';')) p++;
				blank();
				need('do');
				const inside = body(['done']);
				need('done');
				return { type: 'count', parts, body: inside };
			}
			if (!/^[A-Za-z_]\w*$/.test(name ?? '')) throw new ShellError('identifier', name ?? '');
			/** @type {Word[] | undefined} */
			let words;
			blank();
			if (isWord('in')) {
				p++;
				words = [];
				while (peek()?.word) words.push(tokens[p++].word);
			}
			if (isOp(';')) p++;
			blank();
			need('do');
			const inside = body(['done']);
			need('done');
			return { type: 'for', name, words, body: inside };
		}
		if (word === 'case') {
			const subject = tokens[p++]?.word;
			if (!subject) throw wrong();
			blank();
			need('in');
			blank();
			const arms = [];
			while (!isWord('esac')) {
				if (isOp('(')) p++;
				const patterns = [];
				do {
					if (isOp('|')) p++;
					if (!peek()?.word) throw wrong();
					patterns.push(tokens[p++].word);
				} while (isOp('|'));
				need(')');
				arms.push({ patterns, body: list([';;', 'esac']) });
				if (isOp(';;')) p++;
				else if (!isWord('esac')) throw wrong();
				blank();
			}
			p++;
			return { type: 'case', subject, arms };
		}
		if (word === '[[') {
			const words = [];
			while (peek() && !isWord(']]')) {
				const t = tokens[p++];
				if (t.op === '(' || t.op === ')' || t.op === '\n') throw new ShellError('unsupported', '[[ ( ) ]]');
				words.push(t.word ? { word: t.word } : { op: t.op });
			}
			need(']]');
			return { type: 'cond', words };
		}
		if (word === 'function') {
			const name = tokens[p++]?.raw;
			if (isOp('(')) p++, need(')');
			blank();
			return { type: 'function', name, body: command() };
		}
		if (word === 'select' || word === 'time') throw new ShellError('unsupported', word);
		p--;
		throw wrong();
	}

	const all = list();
	if (peek()) throw wrong();
	return all;
}

// ── Patrones y cuentas ───────────────────────────────────────────────────────────────────────────────────────────────────
const CLASSES = /** @type {Record<string, string>} */ ({ alpha: 'a-zA-Z', digit: '0-9', alnum: 'a-zA-Z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9a-fA-F' });
/** Las clases de dentro de unos corchetes, para una expresión de JavaScript. @param {string} text */
export const brackets = (text) => text.replace(/\[:(\w+):\]/g, (_, name) => CLASSES[name] ?? '').replace(/\\(?![\w\-\/\[`])/g, '\\\\');

const SPECIAL = /[.*+?^${}()|[\]\\/]/g;
/** Un patrón de nombres (`*.txt`) como expresión de JavaScript. Lo que iba entre comillas llega marcado con \0. @param {string} pattern */
export function globSource(pattern, inPath = false) {
	let out = '';
	for (let i = 0; i < pattern.length; i++) {
		const c = pattern[i];
		if (c === '\0' || (c === '\\' && pattern[i + 1])) out += (pattern[++i] ?? '').replace(SPECIAL, '\\$&');
		else if (c === '*') out += inPath ? '[^/]*' : '[\\s\\S]*';
		else if (c === '?') out += inPath ? '[^/]' : '[\\s\\S]';
		else if (c === '[') {
			let end = i + 1;
			if ('!^'.includes(pattern[end])) end++;
			if (pattern[end] === ']') end++;
			while (end < pattern.length && pattern[end] !== ']') end += pattern.startsWith('[:', end) ? Math.max(1, pattern.indexOf(':]', end) + 2 - end) : 1;
			if (end >= pattern.length) out += '\\[';
			else {
				const inside = pattern.slice(i + 1, end).replace(/\0/g, '');
				const not = '!^'.includes(inside[0]);
				out += `[${not ? '^' : ''}${brackets(not ? inside.slice(1) : inside)}]`;
				i = end;
			}
		} else out += c.replace(SPECIAL, '\\$&');
	}
	return out;
}
/** @param {string} pattern @param {string} text */
export const matches = (pattern, text) => new RegExp(`^(?:${globSource(pattern)})$`, 'u').test(text);
const isPattern = (/** @type {string} */ text) => /(^|[^\0])(\*|\?|\[)/.test(text.replace(/\0[\s\S]/g, 'x'));
const bare = (/** @type {string} */ text) => text.replace(/\0([\s\S])/g, '$1');

/** Una cuenta de `$(( ))`, con enteros. @param {string} text @param {(name: string) => string} get @param {(name: string, value: string) => void} set @returns {number} */
export function arithmetic(text, get, set, depth = 0) {
	const all = text.match(/\s+|\d+|[A-Za-z_]\w*|\+\+|--|\*\*|<<|>>|[<>=!]=|&&|\|\||[-+*/%]=|./g) ?? [];
	const tokens = all.filter((t) => t.trim());
	/** El texto desde una pieza, para los mensajes. @param {number} n */
	const after = (n) => {
		let k = 0;
		return all.slice(all.findIndex((t) => t.trim() && k++ === n)).join('').trim();
	};
	let p = 0;
	const value = (/** @type {string} */ name) => {
		const v = get(name).trim();
		if (!v) return 0;
		if (/^-?\d+$/.test(v)) return parseInt(v, /^-?0\d/.test(v) ? 8 : 10);
		if (/^[A-Za-z_]\w*$/.test(v) && v !== name) return value(v);
		// Una variable puede guardar otra cuenta, como `4+1`.
		if (depth > 20) throw new ShellError('arithmetic', v);
		return arithmetic(v, get, set, depth + 1);
	};
	const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
	/** @param {number} level @returns {number} */
	function binary(level) {
		if (level === LEVELS.length) return power();
		let a = binary(level + 1);
		while (LEVELS[level].includes(tokens[p])) {
			const op = tokens[p++];
			const at = p;
			const b = binary(level + 1);
			if ((op === '/' || op === '%') && !b) throw new ShellError('zero', `${text.trim()}: division by 0 (error token is "${after(at)}")`);
			a = Number({ '||': () => a || b ? 1 : 0, '&&': () => (a && b ? 1 : 0), '|': () => a | b, '^': () => a ^ b, '&': () => a & b, '==': () => a === b, '!=': () => a !== b, '<': () => a < b, '>': () => a > b, '<=': () => a <= b, '>=': () => a >= b, '<<': () => a * 2 ** b, '>>': () => Math.floor(a / 2 ** b), '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => Math.trunc(a / b), '%': () => a % b }[op]?.());
			if (Object.is(a, -0)) a = 0;
		}
		return a;
	}
	/** @returns {number} */
	function power() {
		const a = unary();
		if (tokens[p] !== '**') return a;
		p++;
		return a ** power();
	}
	/** @returns {number} */
	function unary() {
		const t = tokens[p++];
		if (t === undefined) throw new ShellError('arithmetic', text.trim());
		if (t === '-') return -unary();
		if (t === '+') return unary();
		if (t === '!') return unary() ? 0 : 1;
		if (t === '~') return ~unary();
		if (t === '++' || t === '--') {
			const name = tokens[p++];
			const v = value(name) + (t === '++' ? 1 : -1);
			set(name, String(v));
			return v;
		}
		if (t === '(') {
			const v = ternary();
			if (tokens[p++] !== ')') throw new ShellError('arithmetic', text.trim());
			return v;
		}
		if (t === '$') return unary();
		if (/^\d+$/.test(t)) return parseInt(t, /^0\d/.test(t) ? 8 : 10);
		if (/^[A-Za-z_]/.test(t)) {
			if (tokens[p] === '++' || tokens[p] === '--') {
				const v = value(t);
				set(t, String(v + (tokens[p++] === '++' ? 1 : -1)));
				return v;
			}
			if (tokens[p] === '=' || /^[-+*/%]=$/.test(tokens[p] ?? '')) {
				const op = tokens[p++];
				const v = ternary();
				const r = op === '=' ? v : op === '+=' ? value(t) + v : op === '-=' ? value(t) - v : op === '*=' ? value(t) * v : op === '/=' ? Math.trunc(value(t) / v) : value(t) % v;
				set(t, String(r));
				return r;
			}
			return value(t);
		}
		throw new ShellError('arithmetic', text.trim());
	}
	/** @returns {number} */
	function ternary() {
		const a = binary(0);
		if (tokens[p] !== '?') return a;
		p++;
		const b = ternary();
		if (tokens[p++] !== ':') throw new ShellError('arithmetic', text.trim());
		const c = ternary();
		return a ? b : c;
	}
	if (!tokens.length) return 0;
	const result = ternary();
	if (p < tokens.length) throw new ShellError('arithmetic', text.trim());
	return result;
}

/** El archivo de `< archivo`, si la orden es solo eso. @param {any} tree @returns {Word | undefined} */
function alone(tree) {
	while (tree && ((tree.type === 'list' && tree.items.length === 1) || (tree.type === 'pipe' && tree.steps.length === 1))) tree = tree.items?.[0] ?? tree.steps[0];
	return tree?.type === 'simple' && !tree.words.length && !tree.sets.length && tree.redirects.length === 1 && tree.redirects[0].op === '<' ? tree.redirects[0].word : undefined;
}

// ── Ejecutar ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** @typedef {{ in: Input; out: Output; err: Output }} IO */

export class Shell {
	/** @param {Files} [files] @param {{ limit?: number; name?: string }} [options] */
	constructor(files = newFiles(), { limit = 60000, name = 'bash' } = {}) {
		this.files = files;
		this.cwd = HOME;
		/** @type {Map<string, string>} */
		this.vars = new Map([['HOME', HOME], ['USER', USER], ['PWD', HOME], ['PATH', '/usr/local/bin:/usr/bin:/bin'], ['SHELL', '/bin/bash']]);
		this.exported = new Set(['HOME', 'USER', 'PWD', 'PATH', 'SHELL']);
		/** @type {Map<string, any>} */
		this.functions = new Map();
		/** @type {string[]} */
		this.args = [];
		this.zero = name;
		this.status = 0;
		this.limits = { steps: 0, max: limit, used: /** @type {Set<string>} */ (new Set()) };
		this.locals = /** @type {Map<string, string | undefined>[]} */ ([]);
		this.depth = 0;
		/** El estado de la última orden sustituida, y dónde van sus errores. */
		this.last = 0;
		/** @type {Output | undefined} */
		this.errors = undefined;
		this.script = false;
		/** `set -e` y `set -u`. `watched`: cuántas condiciones hay abiertas; dentro de una, un fallo no para el guion. */
		this.stops = { e: false, u: false };
		this.watched = 0;
		this.line = 0;
	}

	/** Otro intérprete con lo mismo, para `( )` y las órdenes de una tubería: lo que cambia no sale de ahí. */
	fork() {
		const copy = new Shell(this.files);
		Object.assign(copy, this, { vars: new Map(this.vars), exported: new Set(this.exported), functions: new Map(this.functions), args: [...this.args], stops: { ...this.stops }, locals: this.locals.map((l) => new Map(l)) });
		return copy;
	}

	/** El intérprete que ejecuta un guion: solo hereda las variables exportadas. @param {string} name @param {string[]} args */
	child(name, args) {
		const copy = new Shell(this.files, { name });
		Object.assign(copy, { cwd: this.cwd, vars: new Map([...this.vars].filter(([k]) => this.exported.has(k))), exported: new Set(this.exported), args, limits: this.limits, depth: this.depth + 1, script: true });
		if (copy.depth > 60) throw new ShellError('endless');
		return copy;
	}

	/**
	 * Ejecuta un texto como si se escribiera en la terminal.
	 * @param {string} source @param {{ input?: string }} [options]
	 */
	run(source, { input = '' } = {}) {
		const io = { in: new Input(input), out: new Output(), err: new Output() };
		// En la terminal, la salida y los errores se ven mezclados, en el orden en que salen.
		const screen = { text: '' };
		for (const o of [io.out, io.err]) {
			const write = o.write.bind(o);
			o.write = (text) => {
				write(text);
				screen.text += text;
			};
		}
		let done = false;
		this.limits.steps = 0;
		try {
			const status = this.source(source, io);
			this.status = status;
		} catch (error) {
			if (error instanceof Jump) {
				if (error.kind === 'exit') (done = true), (this.status = error.n);
			} else if (error instanceof ShellError && (error.code === 'zero' || error.code === 'arithmetic')) {
				io.err.write(`bash: ${error.detail}${error.code === 'zero' ? '' : ': arithmetic syntax error'}\n`);
				this.status = 1;
			} else throw error;
		}
		return { out: io.out.text, err: io.err.text, screen: screen.text, status: this.status, exit: done };
	}

	/** @param {string} source @param {IO} io */
	source(source, io) {
		return this.exec(parse(source), io);
	}

	/** @param {string} name */
	get(name) {
		if (name === '?') return String(this.status);
		if (name === '#') return String(this.args.length);
		if (name === '$') return '4120';
		if (name === '!') return '';
		if (name === '0') return this.zero;
		if (name === '@' || name === '*') return this.args.join(' ');
		if (/^\d+$/.test(name)) return this.args[Number(name) - 1];
		return this.vars.get(name);
	}
	/** @param {string} name @param {string} value */
	set(name, value) {
		this.vars.set(name, value);
	}
	/** Los errores del propio intérprete llevan delante quién habla. */
	who(line = 0) {
		return this.script ? `${this.zero}: line ${line}: ` : 'bash: ';
	}

	/** Una orden cuyo fallo se mira (en un `if`, delante de `&&`…): con `set -e` no para. @param {any} node @param {IO} io */
	watch(node, io) {
		this.watched++;
		try {
			return this.exec(node, io);
		} finally {
			this.watched--;
		}
	}
	/** Con `set -e`, un fallo que nadie mira acaba el guion. @param {number} status */
	check(status) {
		if (status && this.stops.e && !this.watched) throw new Jump('exit', status);
		return status;
	}

	/** @param {any} node @param {IO} io @returns {number} */
	exec(node, io) {
		if (++this.limits.steps > this.limits.max) throw new ShellError('endless');
		switch (node.type) {
			case 'list':
				for (const item of node.items) this.status = this.exec(item, io);
				return node.items.length ? this.status : 0;
			case '&&':
				this.status = this.watch(node.left, io);
				return this.status ? this.status : this.exec(node.right, io);
			case '||':
				this.status = this.watch(node.left, io);
				return this.status ? this.exec(node.right, io) : 0;
			case 'back':
				this.inside(node.body, { ...io, in: new Input() });
				return 0;
			case 'pipe': {
				if (node.not && node.steps.length === 1) return this.watch(node.steps[0], io) ? 0 : 1;
				let status = 0;
				let input = io.in;
				node.steps.forEach((/** @type {any} */ step, /** @type {number} */ i) => {
					const last = i === node.steps.length - 1;
					const out = last ? io.out : new Output();
					status = node.steps.length === 1 ? this.exec(step, io) : this.inside(step, { in: input, out, err: io.err });
					if (!last) input = new Input(out.text);
				});
				return node.not ? (status ? 0 : 1) : node.steps.length > 1 ? this.check(status) : status;
			}
			default: {
				const status = this.redirected(node, io);
				return ['if', 'while', 'count', 'for', 'case', 'function', 'group'].includes(node.type) ? status : this.check(status);
			}
		}
	}

	/** En otro proceso. `strict`: si sigue valiendo `set -e`; en `$( )`, no. @param {any} node @param {IO} io */
	inside(node, io, strict = true) {
		const copy = this.fork();
		if (!strict) copy.stops.e = false;
		try {
			return copy.exec(node, io);
		} catch (error) {
			if (error instanceof Jump) return error.kind === 'exit' || error.kind === 'return' ? error.n : 0;
			throw error;
		}
	}

	/** @param {any} node @param {IO} io @returns {number} */
	redirected(node, io) {
		let own = { ...io };
		/** @type {Record<number, Output>} */
		const more = {};
		for (const r of node.redirects) {
			if (r.op === '<<') {
				own.in = new Input(this.expand(r.word));
				continue;
			}
			const names = this.fields(r.word);
			const name = names.length === 1 ? names[0] : '';
			if (names.length !== 1) {
				io.err.write(`${this.who(node.line)}${r.word.map((/** @type {Part} */ x) => (x.kind === 'var' ? `$${x.text}` : x.text)).join('')}: ambiguous redirect\n`);
				return 1;
			}
			if ((r.op === '>&' || r.op === '<&') && /^\d$/.test(name)) {
				const from = { 1: own.out, 2: own.err }[Number(name)] ?? more[Number(name)];
				if (!from || r.op === '<&') throw new ShellError('unsupported', `${r.op}${name}`);
				if (r.fd === 1) own.out = from;
				else if (r.fd === 2) own.err = from;
				continue;
			}
			try {
				if (r.op === '<') {
					own.in = new Input(name === '/dev/null' ? '' : this.files.read(name, this.cwd));
					continue;
				}
				const both = r.op === '&>' || (r.op === '>&' && !/^\d$/.test(name));
				const out = name === '/dev/null' ? new Output(undefined, true) : new Output(this.files.open(name, this.cwd, r.op === '>>'));
				if (both) own.out = own.err = out;
				else if (r.fd === 1) own.out = out;
				else if (r.fd === 2) own.err = out;
				else more[r.fd] = out;
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				io.err.write(`${this.who(node.line)}${name}: ${error.message}\n`);
				return 1;
			}
		}
		return this.command(node, own);
	}

	/** @param {any} node @param {IO} io @returns {number} */
	command(node, io) {
		switch (node.type) {
			case 'group': return this.exec(node.body, io);
			case 'sub': return this.inside(node.body, io);
			case 'math': return this.math(node.text) ? 0 : 1;
			case 'function':
				this.functions.set(node.name, node.body);
				return 0;
			case 'if':
				for (const arm of node.arms) if (!this.watch(arm.test, io)) return this.exec(arm.body, io);
				return node.other ? this.exec(node.other, io) : 0;
			case 'while': {
				let status = 0;
				while (!this.watch(node.test, io) !== node.until) {
					const r = this.turn(node.body, io);
					status = r.status;
					if (r.stop) break;
				}
				return status;
			}
			case 'count': {
				let status = 0;
				this.math(node.parts[0]);
				while (!node.parts[1].trim() || this.math(node.parts[1])) {
					const r = this.turn(node.body, io);
					status = r.status;
					if (r.stop) break;
					this.math(node.parts[2]);
				}
				return status;
			}
			case 'for': {
				let status = 0;
				for (const value of node.words ? node.words.flatMap((/** @type {Word} */ w) => this.fields(w)) : [...this.args]) {
					this.set(node.name, value);
					const r = this.turn(node.body, io);
					status = r.status;
					if (r.stop) break;
				}
				return status;
			}
			case 'case': {
				const text = this.expand(node.subject);
				for (const arm of node.arms) if (arm.patterns.some((/** @type {Word} */ w) => matches(this.pattern(w), text))) return this.exec(arm.body, io);
				return 0;
			}
			case 'cond': return this.condition(node.words) ? 0 : 1;
			default: return this.simple(node, io);
		}
	}

	/** Una vuelta de un bucle. @param {any} body @param {IO} io */
	turn(body, io) {
		try {
			return { status: this.exec(body, io), stop: false };
		} catch (error) {
			if (!(error instanceof Jump) || error.kind === 'return' || error.kind === 'exit') throw error;
			if (error.n > 1) throw new Jump(error.kind, error.n - 1);
			return { status: 0, stop: error.kind === 'break' };
		}
	}

	/** Lo que va entre `[[` y `]]`. @param {any[]} words @returns {boolean} */
	condition(words) {
		for (const op of ['||', '&&']) {
			const at = words.findIndex((w) => w.op === op);
			if (at >= 0) return op === '||' ? this.condition(words.slice(0, at)) || this.condition(words.slice(at + 1)) : this.condition(words.slice(0, at)) && this.condition(words.slice(at + 1));
		}
		const texts = words.map((w) => (w.word ? w.word.map((/** @type {Part} */ x) => x.text).join('') : w.op));
		if (texts[0] === '!') return !this.condition(words.slice(1));
		if (words.length === 3) {
			const [a, op, b] = [this.expand(words[0].word), texts[1], words[2].word];
			if (op === '==' || op === '=') return matches(this.pattern(b), a);
			if (op === '!=') return !matches(this.pattern(b), a);
			if (op === '<') return a < this.expand(b);
			if (op === '>') return a > this.expand(b);
			if (op === '=~') return new RegExp(this.expand(b)).test(a);
		}
		const io = { in: new Input(), out: new Output(), err: new Output() };
		return COMMANDS.test({ shell: this, files: this.files, io, args: words.map((w) => this.expand(w.word)), name: '[[' }) === 0;
	}

	/** @param {any} node @param {IO} io @returns {number} */
	simple(node, io) {
		this.errors = io.err;
		this.line = node.line;
		const words = node.words.flatMap((/** @type {Word} */ w) => this.fields(w));
		if (!words.length) {
			let status = 0;
			for (const { name, word } of node.sets) {
				this.last = 0;
				this.set(name, this.expand(word, true));
				status = this.last;
			}
			return status;
		}
		const [name, ...args] = words;
		if (!node.sets.length) return this.call(name, args, io, node.line);
		const before = new Map(node.sets.map((/** @type {any} */ s) => [s.name, [this.vars.get(s.name), this.exported.has(s.name)]]));
		for (const s of node.sets) this.set(s.name, this.expand(s.word, true)), this.exported.add(s.name);
		try {
			return this.call(name, args, io, node.line);
		} finally {
			for (const [k, [v, e]] of /** @type {any} */ (before)) {
				if (v === undefined) this.vars.delete(k);
				else this.vars.set(k, v);
				if (!e) this.exported.delete(k);
			}
		}
	}

	/** @param {string} name @param {string[]} args @param {IO} io @returns {number} */
	call(name, args, io, line = 0) {
		if (++this.limits.steps > this.limits.max) throw new ShellError('endless');
		this.limits.used.add(name);
		const own = this.functions.get(name);
		if (own) {
			if (this.locals.length > 200) throw new ShellError('endless');
			const before = this.args;
			this.args = args;
			const frame = new Map();
			this.locals.push(frame);
			try {
				return this.exec(own, io);
			} catch (error) {
				if (error instanceof Jump && error.kind === 'return') return error.n;
				throw error;
			} finally {
				this.args = before;
				this.locals.pop();
				for (const [k, v] of frame) v === undefined ? this.vars.delete(k) : this.vars.set(k, v);
			}
		}
		const builtin = BUILTINS[name];
		if (builtin) return builtin.call(this, args, io, line);
		const program = Object.hasOwn(COMMANDS, name.replace(/^\/(usr\/)?bin\//, '')) ? COMMANDS[name.replace(/^\/(usr\/)?bin\//, '')] : undefined;
		if (program) {
			try {
				return program({ shell: this, files: this.files, io, args, name });
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				io.err.write(`${name}: ${error.message}\n`);
				return 1;
			}
		}
		if (!name.includes('/')) {
			if (UNKNOWN.has(name)) throw new ShellError('unknown', name);
			io.err.write(`${this.who(line)}${name}: command not found\n`);
			return 127;
		}
		try {
			const node = this.files.get(name, this.cwd);
			if (node.type === 'd') {
				io.err.write(`${this.who(line)}${name}: Is a directory\n`);
				return 126;
			}
			if (!this.files.can(node, 1)) throw new SystemError('EACCES');
			return this.runScript(name, args, io, this.files.read(name, this.cwd));
		} catch (error) {
			if (!(error instanceof SystemError)) throw error;
			io.err.write(`${this.who(line)}${name}: ${error.message}\n`);
			return error.code === 'ENOENT' ? 127 : 126;
		}
	}

	/** @param {string} name @param {string[]} args @param {IO} io @param {string} text */
	runScript(name, args, io, text) {
		const child = this.child(name, args);
		try {
			return child.source(text, io);
		} catch (error) {
			if (error instanceof Jump) return error.n;
			throw error;
		}
	}

	// ── Sustituciones ──
	/** Con `set -u`, una variable que no existe acaba el guion. @param {string} name @returns {never} */
	unbound(name) {
		this.errors?.write(`${this.who(this.line)}${/^\d/.test(name) ? '$' : ''}${name}: unbound variable\n`);
		throw new Jump('exit', 1);
	}
	/** @param {string} text */
	math(text) {
		const plain = this.expand(/** @type {Word} */ (partsOf(text)));
		return arithmetic(plain, (n) => this.get(n) ?? (this.stops.u ? this.unbound(n) : ''), (n, v) => this.set(n, v));
	}

	/** El valor de un trozo; una lista, si es `$@` o `$*`. @param {Part} part @returns {string | string[]} */
	value(part) {
		if (part.kind === 'text') return part.text;
		if (part.kind === 'math') return String(this.math(part.text));
		if (part.kind === 'run') {
			const out = new Output();
			const tree = parse(part.text);
			this.status = this.last = this.inside(tree, { in: new Input(), out, err: this.errors ?? new Output(undefined, true) }, false);
			const only = alone(tree);
			// `$(< archivo)`: el contenido del archivo.
			if (only && !this.status) return this.files.read(this.expand(only), this.cwd).replace(/\n+$/, '');
			return out.text.replace(/\n+$/, '');
		}
		if ((part.text === '@' || part.text === '*') && !part.op) return part.text === '*' && part.q ? this.args.join((this.vars.get('IFS') ?? ' ')[0] ?? '') : this.args;
		const value = this.get(part.text);
		const op = part.op;
		if (value === undefined && this.stops.u && (!op || op === 'length')) this.unbound(part.text);
		if (!op) return value ?? '';
		if (op === 'length') return String([...(part.text === '@' || part.text === '*' ? this.args : (value ?? ''))].length);
		const arg = /** @type {Word} */ (part.arg);
		const missing = op.startsWith(':') ? !value : value === undefined;
		switch (op.replace(':', '')) {
			case '-': return missing ? this.expand(arg) : /** @type {string} */ (value);
			case '=':
				if (missing) this.set(part.text, this.expand(arg));
				return this.get(part.text) ?? '';
			case '+': return missing ? '' : this.expand(arg);
			case '?':
				if (missing) throw new ShellError('unsupported', '${x:?}');
				return /** @type {string} */ (value);
		}
		const text = value ?? '';
		if (op.startsWith('/')) {
			const whole = this.pattern(arg);
			const cut = whole.search(/(?<!\0)\//);
			const [from, to] = cut < 0 ? [whole, ''] : [whole.slice(0, cut), bare(whole.slice(cut + 1))];
			return from ? text.replace(new RegExp(globSource(from), op === '//' ? 'gu' : 'u'), () => to) : text;
		}
		const source = globSource(this.pattern(arg));
		// El trozo más corto o el más largo que coincide, por delante o por detrás.
		const sizes = [...Array(text.length + 1).keys()];
		if (op.length === 2) sizes.reverse();
		const whole = new RegExp(`^(?:${source})$`, 'u');
		for (const n of sizes) {
			if (op[0] === '#' && whole.test(text.slice(0, n))) return text.slice(n);
			if (op[0] === '%' && whole.test(text.slice(text.length - n))) return text.slice(0, text.length - n);
		}
		return text;
	}

	/** Todo seguido, sin separar en palabras. @param {Word} word @returns {string} */
	expand(word, assign = false) {
		return word.map((part, i) => {
			const v = i === 0 && part.kind === 'text' && !part.q ? tilde(part.text, assign) : this.value(part);
			return Array.isArray(v) ? v.join(' ') : v;
		}).join('');
	}

	/** Como patrón: lo que iba entre comillas se marca. @param {Word} word */
	pattern(word) {
		return word.map((part) => {
			const v = this.value(part);
			const text = Array.isArray(v) ? v.join(' ') : v;
			return part.q ? text.replace(/[\s\S]/g, '\0$&') : text.replace(/\\([\s\S])/g, '\0$1');
		}).join('');
	}

	/** Las palabras que salen de una: se separan por espacios y se buscan archivos con `*`, `?` y `[ ]`. @param {Word} word @returns {string[]} */
	fields(word) {
		/** @type {(string | null)[]} */
		const out = [null];
		const put = (/** @type {string} */ text, /** @type {boolean} */ q) => (out[out.length - 1] = (out[out.length - 1] ?? '') + (q ? text.replace(/[\s\S]/g, '\0$&') : text));
		const brace = word.length === 1 && word[0].kind === 'text' && !word[0].q ? braces(word[0].text) : null;
		if (brace && brace.length > 1) return brace.flatMap((text) => this.fields([{ kind: 'text', text, q: false }]));
		word.forEach((part, i) => {
			if (part.kind === 'text') {
				put(i === 0 && !part.q ? tilde(part.text) : part.text, part.q);
				return;
			}
			const v = this.value(part);
			if (Array.isArray(v)) {
				v.forEach((x, k) => {
					if (k) out.push(null);
					if (part.q) put(x, true);
					else split(x, put, out, this.vars.get('IFS'));
				});
			} else if (part.q) put(v, true);
			else split(v, put, out, this.vars.get('IFS'));
		});
		return /** @type {string[]} */ (out.filter((x) => x !== null)).flatMap((x) => (isPattern(x) ? this.glob(x) : [bare(x)]));
	}

	/** @param {string} pattern @returns {string[]} */
	glob(pattern) {
		const absolute = pattern.startsWith('/');
		const parts = pattern.split('/').filter((p, i, all) => p || i === all.length - 1);
		let found = [absolute ? '/' : ''];
		parts.forEach((part, i) => {
			const last = i === parts.length - 1;
			const next = /** @type {string[]} */ ([]);
			for (const base of found) {
				if (!part) {
					next.push(base);
					continue;
				}
				let dir;
				try {
					dir = this.files.get(base || '.', this.cwd);
					if (dir.type !== 'd' || !this.files.can(dir, 4)) continue;
				} catch {
					continue;
				}
				const names = isPattern(part) ? [...dir.entries.keys()].filter((n) => (n.startsWith('.') ? part.replace(/^\0/, '').startsWith('.') : true) && matches(part, n)).sort(order) : dir.entries.has(bare(part)) || /^\.\.?$/.test(bare(part)) ? [bare(part)] : [];
				for (const name of names) {
					if (!last) {
						try {
							if (this.files.get(`${base}${name}`, this.cwd).type !== 'd') continue;
						} catch {
							continue;
						}
					}
					next.push(`${base}${name}${last ? '' : '/'}`);
				}
			}
			found = next;
		});
		return found.length ? found.sort(order) : [bare(pattern)];
	}
}

/** El orden de la terminal: el de los códigos de los caracteres. @param {string} a @param {string} b */
export const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** @param {string} text @returns {Word} */
const partsOf = (text) => (/[$`]/.test(text) ? /** @type {any} */ (lex(`"${text.replace(/"/g, '')}"`))[0].word : [{ kind: 'text', text, q: true }]);
const tilde = (/** @type {string} */ text, assign = false) => (text === '~' || text.startsWith('~/') ? HOME + text.slice(1) : text);

/** @param {string} text @param {(t: string, q: boolean) => void} put @param {(string | null)[]} out */
function split(text, put, out, ifs = ' \t\n') {
	if (!ifs) return put(text.replace(/\\/g, '\0\\'), false);
	const words = text.split(/^[ \t\n]+$/.test(ifs) ? new RegExp(`[${ifs}]+`) : new RegExp(`[${ifs.replace(/[\]\\^-]/g, '\\$&')}]`));
	words.forEach((w, i) => {
		if (i && (words[i - 1] || out[out.length - 1] !== null) && (w || i < words.length - 1)) out.push(null);
		else if (i && !w && out[out.length - 1] !== null) out.push(null);
		if (w) put(w.replace(/\\/g, '\0\\'), false);
	});
}

/** `{a,b}` y `{1..5}`. @param {string} text @returns {string[]} */
function braces(text) {
	for (let i = 0; i < text.length; i++) {
		if (text[i] !== '{') continue;
		let depth = 0;
		const cuts = [i];
		for (let k = i; k < text.length; k++) {
			if (text[k] === '{') depth++;
			else if (text[k] === ',' && depth === 1) cuts.push(k);
			else if (text[k] === '}' && --depth === 0) {
				const [before, inside, after] = [text.slice(0, i), text.slice(i + 1, k), text.slice(k + 1)];
				const m = /^(-?\d+|[a-zA-Z])\.\.(-?\d+|[a-zA-Z])$/.exec(inside);
				/** @type {string[]} */
				let items = [];
				if (m && /\d/.test(m[1]) === /\d/.test(m[2])) {
					const num = /\d/.test(m[1]);
					const [a, b] = num ? [Number(m[1]), Number(m[2])] : [m[1].charCodeAt(0), m[2].charCodeAt(0)];
					const pad = num && /^-?0\d/.test(m[1]) ? m[1].length : 0;
					for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? 1 : -1) items.push(num ? String(x).padStart(pad, '0') : String.fromCharCode(x));
				} else if (cuts.length > 1) {
					items = cuts.map((c, j) => text.slice(c + 1, cuts[j + 1] ?? k)).flatMap(braces);
				} else break;
				return items.flatMap((item) => braces(after).map((rest) => before + item + rest));
			}
		}
	}
	return [text];
}

/** Órdenes que existen y que esta terminal no tiene: se avisa en lugar de decir que no existen. */
const UNKNOWN = new Set('awk gawk vi vim nano emacs less more man top htop ps kill killall jobs fg bg sudo su apt ssh scp curl wget tar gzip gunzip zip unzip diff cmp comm join paste date cal df du mount umount ping ifconfig ip gcc cc make python python3 perl git docker sleep nohup nice crontab at trap wait exec eval alias umount stat file dd od xxd split column watch time free uname hostname'.split(' '));

/** @type {Record<string, (this: Shell, args: string[], io: IO, line: number) => number>} */
const BUILTINS = {
	':': () => 0,
	cd(args, io, line) {
		const to = args[0] === '-' ? (this.vars.get('OLDPWD') ?? this.cwd) : (args[0] ?? HOME);
		try {
			if (args.length > 1) {
				io.err.write(`${this.who(line)}cd: too many arguments\n`);
				return 1;
			}
			const node = this.files.get(to, this.cwd);
			if (node.type !== 'd') throw new SystemError('ENOTDIR');
			if (!this.files.can(node, 1)) throw new SystemError('EACCES');
			this.vars.set('OLDPWD', this.cwd);
			// Por un enlace, la carpeta conserva el nombre por el que se ha entrado.
			const parts = /** @type {string[]} */ ([]);
			for (const p of this.files.split(to, this.cwd)) p === '..' ? parts.pop() : parts.push(p);
			this.cwd = `/${parts.join('/')}`;
			this.vars.set('PWD', this.cwd);
			if (args[0] === '-') io.out.write(`${this.cwd}\n`);
			return 0;
		} catch (error) {
			if (!(error instanceof SystemError)) throw error;
			io.err.write(`${this.who(line)}cd: ${to}: ${error.message}\n`);
			return 1;
		}
	},
	exit(args) {
		throw new Jump('exit', args[0] === undefined ? this.status : ((Number(args[0]) % 256) + 256) % 256);
	},
	return(args) {
		throw new Jump('return', args[0] === undefined ? this.status : ((Number(args[0]) % 256) + 256) % 256);
	},
	break(args) {
		throw new Jump('break', Number(args[0] ?? 1));
	},
	continue(args) {
		throw new Jump('continue', Number(args[0] ?? 1));
	},
	shift(args) {
		const n = Number(args[0] ?? 1);
		if (n > this.args.length) return 1;
		this.args = this.args.slice(n);
		return 0;
	},
	export(args) {
		for (const a of args) {
			const [name, ...value] = a.split('=');
			if (value.length) this.set(name, value.join('='));
			this.exported.add(name);
		}
		return 0;
	},
	unset(args) {
		for (const a of args) this.vars.delete(a), this.functions.delete(a);
		return 0;
	},
	local(args) {
		const frame = this.locals[this.locals.length - 1];
		if (!frame) throw new ShellError('unsupported', 'local');
		for (const a of args) {
			const [name, ...value] = a.split('=');
			if (!frame.has(name)) frame.set(name, this.vars.get(name));
			this.set(name, value.join('='));
		}
		return 0;
	},
	set(args) {
		const [a = '', b] = args;
		if (a === '--') this.args = args.slice(1);
		else if (/^[-+][eu]+$/.test(a) && b === undefined) for (const f of a.slice(1)) this.stops[/** @type {'e' | 'u'} */ (f)] = a[0] === '-';
		else throw new ShellError('unsupported', 'set');
		return 0;
	},
	read(args, io) {
		const names = args.filter((a) => a !== '-r');
		if (names.some((n) => n.startsWith('-') && n !== '-p')) throw new ShellError('unsupported', `read ${names.join(' ')}`);
		if (names[0] === '-p') io.err.write(names[1]), names.splice(0, 2);
		const got = io.in.line();
		// Los espacios de IFS se juntan; los demás separadores, no.
		const ifs = this.vars.get('IFS') ?? ' \t\n';
		const own = [...ifs].filter((x) => !' \t\n'.includes(x)).map((x) => `\\${x}`).join('');
		const blank = [...ifs].filter((x) => ' \t'.includes(x)).join('');
		const spaces = blank ? `[${blank}]*` : '';
		let text = (got?.line ?? '').replace(blank ? new RegExp(`^[${blank}]+|[${blank}]+$`, 'g') : /^$/, '');
		if (!args.includes('-r')) text = text.replace(/\\(.)/g, '$1');
		if (!names.length) this.set('REPLY', got?.line ?? '');
		names.forEach((name, i) => {
			if (i === names.length - 1) this.set(name, text);
			else {
				const m = /** @type {RegExpExecArray} */ (new RegExp(own || blank ? `^([^${own}${blank}]*)${spaces}${own ? `[${own}]?${spaces}` : ''}([\\s\\S]*)$` : '^([\\s\\S]*)()$').exec(text));
				this.set(name, m[1]);
				text = m[2];
			}
		});
		return got?.whole ? 0 : 1;
	},
	umask(args, io) {
		if (!args.length) io.out.write(`${this.files.umask.toString(8).padStart(4, '0')}\n`);
		else if (/^[0-7]{1,4}$/.test(args[0])) this.files.umask = parseInt(args[0], 8);
		else throw new ShellError('unsupported', `umask ${args[0]}`);
		return 0;
	},
	bash(args, io) {
		if (args[0] === '-c') return this.runScript(args[2] ?? 'bash', args.slice(3), io, args[1] ?? '');
		if (!args.length) return this.runScript('bash', [], { ...io, in: new Input() }, io.in.all());
		if (args[0].startsWith('-')) throw new ShellError('unsupported', `bash ${args[0]}`);
		try {
			return this.runScript(args[0], args.slice(1), io, this.files.read(args[0], this.cwd));
		} catch (error) {
			if (!(error instanceof SystemError)) throw error;
			io.err.write(`bash: ${args[0]}: ${error.message}\n`);
			return error.code === 'ENOENT' ? 127 : 126;
		}
	},
	source(args, io) {
		try {
			return this.source(this.files.read(args[0] ?? '', this.cwd), io);
		} catch (error) {
			if (!(error instanceof SystemError)) throw error;
			io.err.write(`bash: ${args[0]}: ${error.message}\n`);
			return 1;
		}
	},
	type(args, io, line) {
		let status = 0;
		for (const a of args) {
			if (this.functions.has(a)) throw new ShellError('unsupported', 'type');
			if (Object.hasOwn(BUILTINS, a) && a !== 'bash' && a !== 'sh') io.out.write(`${a} is a shell builtin\n`);
			else if (['echo', 'pwd', 'test', '[', 'printf', 'true', 'false'].includes(a)) io.out.write(`${a} is a shell builtin\n`);
			else if (RESERVED.has(a)) io.out.write(`${a} is a shell keyword\n`);
			else if (Object.hasOwn(COMMANDS, a) || a === 'bash' || UNKNOWN.has(a)) io.out.write(`${a} is /usr/bin/${a}\n`);
			else io.err.write(`${this.who(line)}type: ${a}: not found\n`), (status = 1);
		}
		return status;
	},
};
BUILTINS.sh = BUILTINS.bash;
BUILTINS['.'] = BUILTINS.source;

export const KNOWN = [...Object.keys(BUILTINS), 'if', 'for', 'while', 'until', 'case', 'function'];
