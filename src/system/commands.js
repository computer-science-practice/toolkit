// @ts-check
// Las órdenes de la terminal de la web (`shell.js`), con las opciones que explica la asignatura y los mensajes de las de GNU.
// Una opción que no está aquí da `ShellError('option')`: mejor avisar que hacer otra cosa.
import { brackets, globSource, Input, Output, order, ShellError } from './shell.js';
import { bytes, letters, NOW, SystemError, USER } from './files.js';

/** @typedef {import('./files.js').Node} Node */
/** @typedef {{ shell: import('./shell.js').Shell; files: import('./files.js').Files; io: import('./shell.js').IO; args: string[]; name: string }} Call */

/**
 * Separa opciones y operandos. `known`: las letras que valen, con `:` detrás si llevan valor (`n:`); `long`: los nombres largos.
 * @param {Call} c @param {string} known @param {Record<string, string>} [long]
 */
function options(c, known, long = {}) {
	/** @type {Record<string, any>} */
	const on = {};
	const rest = [];
	const args = [...c.args];
	while (args.length) {
		const a = /** @type {string} */ (args.shift());
		if (a === '--') return { on, rest: [...rest, ...args] };
		if (a.startsWith('--')) {
			const [name, value] = a.slice(2).split('=');
			const key = long[name];
			if (!key) throw new ShellError('option', `${c.name} ${a}`);
			on[key] = value ?? true;
		} else if (a.startsWith('-') && a.length > 1) {
			for (let i = 1; i < a.length; i++) {
				const at = known.indexOf(a[i]);
				if (at < 0 || a[i] === ':') throw new ShellError('option', `${c.name} -${a[i]}`);
				if (known[at + 1] !== ':') {
					on[a[i]] = true;
					continue;
				}
				const value = a.slice(i + 1) || args.shift();
				if (value === undefined) throw new ShellError('option', `${c.name} -${a[i]}`);
				// `-e` se puede repetir en `grep` y en `sed`: una línea por cada uno.
				on[a[i]] = a[i] === 'e' && typeof on.e === 'string' ? `${on.e}\n${value}` : value;
				break;
			}
		} else rest.push(a);
	}
	return { on, rest };
}
/** @param {Call} c @param {string} text */
function fail(c, text, status = 1) {
	c.io.err.write(`${c.name}: ${text}\n`);
	return status;
}
/** Repite algo con cada operando; un fallo del sistema se cuenta y se sigue. @param {Call} c @param {string[]} paths @param {(path: string) => number | void} act @param {(path: string, error: SystemError) => string} say */
function each(c, paths, act, say) {
	let status = 0;
	for (const path of paths) {
		try {
			status = act(path) || status;
		} catch (error) {
			if (!(error instanceof SystemError)) throw error;
			status = fail(c, say(path, error));
		}
	}
	return status;
}
/** El texto de cada archivo, o de la entrada si no hay ninguno (o es `-`). @param {Call} c @param {string[]} paths @param {(text: string, name: string) => void} act */
function texts(c, paths, act, status = 1, say = '') {
	if (!paths.length) return act(c.io.in.all(), ''), 0;
	return each(c, paths, (path) => void act(path === '-' ? c.io.in.all() : c.files.read(path, c.shell.cwd), path), (path, error) => `${say}${path}: ${error.message}`) && status;
}
/** @param {string} text */
const linesOf = (text) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));
/** @param {Output} out @param {string[]} lines */
const put = (out, lines) => lines.length && out.write(`${lines.join('\n')}\n`);
/** @param {string} path */
const base = (path) => path.replace(/(.)\/+$/, '$1').replace(/^.*\/(?=[^/])/, '');
/** @param {string} dir @param {string} name */
const joined = (dir, name) => `${dir.replace(/\/$/, '')}/${name}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
const human = (/** @type {number} */ n) => {
	let i = 0;
	while (n >= 1024 && i < 4) (n /= 1024), i++;
	return i ? `${n < 10 ? (Math.ceil(n * 10) / 10).toFixed(1) : Math.ceil(n)}${' KMGT'[i]}` : String(n);
};
const size = (/** @type {Node} */ n) => (n.type === 'd' ? 4096 : bytes(n.data));
const blocks = (/** @type {Node} */ n) => (n.type === 'l' ? 0 : Math.ceil(size(n) / 4096) * 4);

// ── Expresiones regulares ──
/** De `grep` y `sed` a JavaScript. `extended`: `-E`. @param {string} source @param {boolean} [extended] */
export function regex(source, extended = false, flags = '') {
	let out = '';
	for (let i = 0; i < source.length; i++) {
		const c = source[i];
		const start = out === '' || /(^|[^\\])(\(|\|)$/.test(out);
		if (c === '[') {
			let end = i + 1;
			if (source[end] === '^') end++;
			if (source[end] === ']') end++;
			while (end < source.length && source[end] !== ']') end += source.startsWith('[:', end) ? Math.max(1, source.indexOf(':]', end) + 2 - end) : 1;
			if (end >= source.length) throw new ShellError('regex', source);
			const not = source[i + 1] === '^';
			const inside = source.slice(i + 1 + Number(not), end).replace(/^\]/, '\\]').replace(/\\(?!\])/g, '\\\\');
			out += `[${not ? '^' : ''}${brackets(inside).replace(/\\\\\\\\/g, '\\\\')}]`;
			i = end;
		} else if (c === '\\') {
			const d = source[++i];
			if (d === undefined) throw new ShellError('regex', source);
			if (d === '<') out += '\\b(?=\\w)';
			else if (d === '>') out += '\\b(?<=\\w)';
			else if (!extended && '(){}|+?'.includes(d)) out += d;
			else if (/[wWsSbB1-9]/.test(d)) out += `\\${d}`;
			else out += /\w/.test(d) ? d : `\\${d}`;
		} else if (!extended && '(){}|+?'.includes(c)) out += `\\${c}`;
		else if (c === '*' && start) out += '\\*';
		else if (!extended && c === '^' && !start) out += '\\^';
		else if (!extended && c === '$' && i < source.length - 1 && !source.startsWith('\\)', i + 1) && !source.startsWith('\\|', i + 1)) out += '\\$';
		else out += c === '/' ? '\\/' : c;
	}
	try {
		return new RegExp(out, flags);
	} catch {
		throw new ShellError('regex', source);
	}
}

/** Una línea de `ls -l`. @param {string} name @param {Node} n @param {number[]} widths */
function longLine(name, n, widths, h = false, inode = false) {
	const d = new Date(n.time * 1000);
	const old = Math.abs(NOW - n.time) > 15778476;
	const when = `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${old ? ` ${d.getUTCFullYear()}` : `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`}`;
	const s = n.type === 'l' ? bytes(n.data) : size(n);
	return `${inode ? `${n.ino} ` : ''}${n.type === 'f' ? '-' : n.type}${letters(n.type === 'l' ? 0o777 : n.mode)} ${String(n.links).padStart(widths[0])} ${n.user.padEnd(widths[1])} ${n.group.padEnd(widths[2])} ${(h ? human(s) : String(s)).padStart(widths[3])} ${when} ${name}${n.type === 'l' ? ` -> ${n.data}` : ''}`;
}

/** @param {number} mode @param {string} text @param {boolean} dir @param {number} umask @returns {number | null} */
export function newMode(mode, text, dir, umask = 0o022) {
	if (/^[0-7]{1,4}$/.test(text)) return parseInt(text, 8);
	let now = mode;
	for (const clause of text.split(',')) {
		const m = /^([ugoa]*)((?:[-+=](?:[ugo](?![rwxXstugo])|[rwxXst]*))+)$/.exec(clause);
		if (!m) return null;
		const who = m[1].includes('a') || !m[1] ? 'ugo' : m[1];
		for (const [, op, what] of m[2].matchAll(/([-+=])([ugo]|[rwxXst]*)/g)) {
			for (const [w, shift] of /** @type {[string, number][]} */ ([['u', 6], ['g', 3], ['o', 0]])) {
				if (!who.includes(w)) continue;
				let bits = 0;
				if (/^[ugo]$/.test(what)) bits = (now >> { u: 6, g: 3, o: 0 }[/** @type {'u'} */ (what)]) & 7;
				else {
					if (what.includes('r')) bits |= 4;
					if (what.includes('w')) bits |= 2;
					if (what.includes('x') || (what.includes('X') && (dir || mode & 0o111))) bits |= 1;
				}
				if (!m[1]) bits &= ~(umask >> shift) & 7;
				if (op === '+') now |= bits << shift;
				else if (op === '-') now &= ~(bits << shift);
				else now = (now & ~(7 << shift)) | (bits << shift);
				if (what.includes('s') && w !== 'o') now = op === '-' ? now & ~(w === 'u' ? 0o4000 : 0o2000) : now | (w === 'u' ? 0o4000 : 0o2000);
			}
			if (what.includes('t')) now = op === '-' ? now & ~0o1000 : now | 0o1000;
		}
	}
	return now;
}

/** Copia un inodo entero. @param {Call} c @param {Node} from @param {boolean} keep @returns {Node} */
function duplicate(c, from, keep) {
	if (!c.files.can(from, from.type === 'd' ? 5 : 4)) throw new SystemError('EACCES');
	const n = c.files.node(from.type, keep ? from.mode : from.mode & ~c.files.umask);
	if (keep) n.time = from.time;
	n.data = from.data;
	for (const [name, child] of from.entries) {
		n.entries.set(name, duplicate(c, child, keep));
		if (child.type === 'd') n.links++;
	}
	return n;
}
const quoted = (/** @type {string} */ path) => `'${path}'`;

/** `cp`, `mv` y `ln`: a dónde va cada cosa. @param {Call} c @param {string[]} rest @returns {{ from: string; to: string }[] | number} */
function targets(c, rest) {
	if (!rest.length) return fail(c, `missing file operand\nTry '${c.name} --help' for more information.`);
	if (rest.length === 1) return fail(c, `missing destination file operand after ${quoted(rest[0])}\nTry '${c.name} --help' for more information.`);
	const to = /** @type {string} */ (rest[rest.length - 1]);
	const from = rest.slice(0, -1);
	let dir = false;
	try {
		dir = c.files.find(to, c.shell.cwd).node?.type === 'd';
	} catch {}
	if (!dir && from.length > 1) return fail(c, `target ${quoted(to)}: ${exists(c, to) ? 'Not a directory' : 'No such file or directory'}`);
	return from.map((f) => ({ from: f, to: dir ? joined(to, base(f)) : to }));
}
const exists = (/** @type {Call} */ c, /** @type {string} */ path, follow = true) => {
	try {
		return Boolean(c.files.find(path, c.shell.cwd, follow).node);
	} catch {
		return false;
	}
};

/** El primer entero de un operando de `head`, `tail`… @param {Call} c */
function shorthand(c) {
	if (/^-\d+$/.test(c.args[0] ?? '')) c.args = ['-n', c.args[0].slice(1), ...c.args.slice(1)];
}

/** Las cuentas de `[ … ]`. @param {Call} c @param {string[]} a @returns {boolean | null} */
function check(c, a) {
	const or = a.indexOf('-o');
	if (or > 0) return Boolean(check(c, a.slice(0, or)) || check(c, a.slice(or + 1)));
	const and = a.indexOf('-a');
	if (and > 0 && a.length > 3) return Boolean(check(c, a.slice(0, and)) && check(c, a.slice(and + 1)));
	if (!a.length) return false;
	if (a[0] === '!' && a.length > 1) return !check(c, a.slice(1));
	if (a.length === 1) return a[0] !== '';
	if (a.length === 2) {
		if (a[0] === '-z') return a[1] === '';
		if (a[0] === '-n') return a[1] !== '';
		if (a[0] === '-t') return false;
		let n;
		try {
			n = c.files.find(a[1], c.shell.cwd, !['-L', '-h'].includes(a[0])).node;
		} catch {
			n = undefined;
		}
		const tests = /** @type {Record<string, () => boolean>} */ ({
			'-e': () => Boolean(n), '-f': () => n?.type === 'f', '-d': () => n?.type === 'd', '-L': () => n?.type === 'l', '-h': () => n?.type === 'l',
			'-s': () => Boolean(n && size(n) > 0), '-r': () => Boolean(n && c.files.can(n, 4)), '-w': () => Boolean(n && c.files.can(n, 2)), '-x': () => Boolean(n && c.files.can(n, 1)),
		});
		if (!Object.hasOwn(tests, a[0])) return null;
		return tests[a[0]]();
	}
	if (a.length === 3) {
		const [x, op, y] = a;
		if (op === '=' || op === '==') return x === y;
		if (op === '!=') return x !== y;
		if (op === '<') return x < y;
		if (op === '>') return x > y;
		if (op === '-nt' || op === '-ot') {
			const [p, q] = [x, y].map((f) => (exists(c, f) ? c.files.get(f, c.shell.cwd).time : -1));
			return op === '-nt' ? p > q : p < q;
		}
		const nums = /** @type {Record<string, (p: number, q: number) => boolean>} */ ({ '-eq': (p, q) => p === q, '-ne': (p, q) => p !== q, '-lt': (p, q) => p < q, '-le': (p, q) => p <= q, '-gt': (p, q) => p > q, '-ge': (p, q) => p >= q });
		if (Object.hasOwn(nums, op)) {
			for (const v of [x, y]) if (!/^\s*[-+]?\d+\s*$/.test(v)) throw new NotNumber(v);
			return nums[op](Number(x), Number(y));
		}
	}
	return null;
}
class NotNumber extends Error {}

/** Un número como lo leen `sort -n` y `test`. */
const numeric = (/** @type {string} */ s) => Number(/^\s*(-?\d*\.?\d*)/.exec(s)?.[1] || 0) || 0;

/** `find`: la expresión, como función. @param {Call} c @param {string[]} args */
function finder(c, args) {
	const state = { acts: false, max: Infinity, min: 0, deep: false, batches: /** @type {{ cmd: string[]; files: string[] }[]} */ ([]) };
	/** @typedef {(path: string, n: Node, depth: number) => boolean} Test */
	let p = 0;
	const next = () => {
		if (p >= args.length) throw new ShellError('option', `find ${args[p - 1]}`);
		return args[p++];
	};
	const compare = (/** @type {string} */ text, /** @type {(n: Node) => number} */ of) => {
		const m = /^([-+]?)(\d+)$/.exec(text);
		if (!m) throw new ShellError('option', `find ${text}`);
		return (/** @type {string} */ _, /** @type {Node} */ n) => (m[1] === '+' ? of(n) > Number(m[2]) : m[1] === '-' ? of(n) < Number(m[2]) : of(n) === Number(m[2]));
	};
	/** @returns {Test} */
	function or() {
		let a = and();
		while (args[p] === '-o') {
			p++;
			const [l, r] = [a, and()];
			a = (x, n, d) => l(x, n, d) || r(x, n, d);
		}
		return a;
	}
	/** @returns {Test} */
	function and() {
		let a = one();
		while (p < args.length && args[p] !== '-o' && args[p] !== ')') {
			if (args[p] === '-a') p++;
			const [l, r] = [a, one()];
			a = (x, n, d) => l(x, n, d) && r(x, n, d);
		}
		return a;
	}
	/** @returns {Test} */
	function one() {
		const t = next();
		if (t === '!' || t === '-not') {
			const inner = one();
			return (x, n, d) => !inner(x, n, d);
		}
		if (t === '(') {
			const inner = or();
			if (next() !== ')') throw new ShellError('option', 'find (');
			return inner;
		}
		if (t === '-name' || t === '-iname') {
			const re = new RegExp(`^(?:${globSource(next())})$`, t === '-iname' ? 'iu' : 'u');
			return (x) => re.test(base(x));
		}
		if (t === '-path') {
			const re = new RegExp(`^(?:${globSource(next())})$`, 'u');
			return (x) => re.test(x);
		}
		if (t === '-type') {
			const type = next();
			return (_, n) => n.type === type;
		}
		if (t === '-size') {
			const m = /^([-+]?\d+)([ckMG]?)$/.exec(next());
			if (!m) throw new ShellError('option', 'find -size');
			const unit = { c: 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3, '': 512 }[/** @type {'c'} */ (m[2])];
			return compare(m[1], (n) => Math.ceil(size(n) / unit));
		}
		if (t === '-links') return compare(next(), (n) => n.links);
		if (t === '-empty') return (_, n) => (n.type === 'd' ? !n.entries.size : n.type === 'f' && !n.data);
		if (t === '-user') {
			const who = next();
			return (_, n) => n.user === who;
		}
		if (t === '-perm') {
			const m = /^([-/]?)([0-7]+)$/.exec(next());
			if (!m) throw new ShellError('option', 'find -perm');
			const want = parseInt(m[2], 8);
			return (_, n) => (m[1] === '-' ? (n.mode & want) === want : m[1] === '/' ? !want || (n.mode & want) !== 0 : (n.mode & 0o7777) === want);
		}
		if (t === '-maxdepth' || t === '-mindepth') {
			state[t === '-maxdepth' ? 'max' : 'min'] = Number(next());
			return () => true;
		}
		if (t === '-print') {
			state.acts = true;
			return (x) => (c.io.out.write(`${x}\n`), true);
		}
		if (t === '-delete') {
			state.acts = state.deep = true;
			return (x) => {
				const at = c.files.find(x, c.shell.cwd, false);
				if (at.node?.type === 'd' && at.node.entries.size) return fail(c, `cannot delete ${quoted(x)}: Directory not empty`) === 0;
				c.files.unlink(at.parent, at.name);
				return true;
			};
		}
		if (t === '-exec') {
			state.acts = true;
			const cmd = [];
			for (;;) {
				const a = next();
				if (a === ';') break;
				if (a === '+' && cmd[cmd.length - 1] === '{}') {
					const batch = { cmd: cmd.slice(0, -1), files: /** @type {string[]} */ ([]) };
					state.batches.push(batch);
					return (x) => (batch.files.push(x), true);
				}
				cmd.push(a);
			}
			return (x) => {
				const [name, ...rest] = cmd.map((a) => a.split('{}').join(x));
				return c.shell.call(name, rest, c.io) === 0;
			};
		}
		throw new ShellError('option', `find ${t}`);
	}
	const test = args.length ? or() : () => true;
	if (p < args.length) throw new ShellError('option', `find ${args[p]}`);
	return { test, state };
}

/** Los conjuntos de `tr`. @param {string} text */
function charset(text) {
	const plain = text.replace(/\\([nt\\])/g, (_, x) => ({ n: '\n', t: '\t', '\\': '\\' })[/** @type {'n'} */ (x)]).replace(/\[:(\w+):\]/g, (_, name) => {
		const inside = brackets(`[:${name}:]`);
		if (!inside) throw new ShellError('option', `tr [:${name}:]`);
		const re = new RegExp(`[${inside}]`);
		return [...Array(127).keys()].map((k) => String.fromCharCode(k)).filter((x) => re.test(x)).map((x) => (x === '-' ? '\0' : x)).join('');
	});
	if (/[^\0-\x7f]/.test(plain)) throw new ShellError('ascii', 'tr');
	const out = [];
	for (let i = 0; i < plain.length; i++) {
		if (plain[i + 1] === '-' && plain[i + 2]) {
			for (let k = plain.charCodeAt(i); k <= plain.charCodeAt(i + 2); k++) out.push(String.fromCharCode(k));
			i += 2;
		} else out.push(plain[i] === '\0' ? '-' : plain[i]);
	}
	return out;
}

/** `sed`: las órdenes de un guion. @param {string} script @param {boolean} extended */
function sedScript(script, extended) {
	const out = [];
	let i = 0;
	const skip = (/** @type {RegExp} */ re) => {
		while (i < script.length && re.test(script[i])) i++;
	};
	/** Hasta el separador, sin contar los que llevan barra. @param {string} stop */
	const until = (stop) => {
		let text = '';
		for (; script[i] !== stop; i++) {
			if (i >= script.length) throw new ShellError('sed', script);
			if (script[i] === '\\' && script[i + 1] === stop) text += script[++i];
			else if (script[i] === '\\') text += script[i] + (script[++i] ?? '');
			else if (script[i] === '[') {
				let end = script.indexOf(']', i + (script[i + 1] === '^' ? 3 : 2));
				if (end < 0) end = i;
				text += script.slice(i, end + 1);
				i = end;
			} else text += script[i];
		}
		i++;
		return text;
	};
	const address = () => {
		if (/\d/.test(script[i] ?? '')) {
			const m = /** @type {RegExpExecArray} */ (/^\d+/.exec(script.slice(i)));
			i += m[0].length;
			return Number(m[0]);
		}
		if (script[i] === '$') return i++, '$';
		if (script[i] === '/') return i++, regex(until('/'), extended);
		return undefined;
	};
	for (;;) {
		skip(/[\s;]/);
		if (i >= script.length) return out;
		const from = address();
		let to;
		if (from !== undefined && script[i] === ',') {
			i++;
			to = address();
			if (to === undefined) throw new ShellError('sed', script);
		}
		skip(/\s/);
		const not = script[i] === '!';
		if (not) i++;
		const cmd = script[i++];
		if (cmd === 's' || cmd === 'y') {
			const stop = script[i++];
			const a = until(stop);
			let b = '';
			for (; script[i] !== stop; i++) {
				if (i >= script.length) throw new ShellError('sed', script);
				b += script[i] === '\\' ? script[i] + (script[++i] ?? '') : script[i];
			}
			i++;
			if (cmd === 'y') {
				out.push({ from, to, not, cmd, map: new Map([...a].map((x, k) => [x, [...b][k]])) });
				continue;
			}
			const flags = /** @type {RegExpExecArray} */ (/^[gIip\d]*/.exec(script.slice(i)))[0];
			i += flags.length;
			out.push({ from, to, not, cmd, re: regex(a, extended, `g${/[Ii]/.test(flags) ? 'i' : ''}`), b, all: flags.includes('g'), nth: Number(/\d+/.exec(flags)?.[0] ?? 1), print: flags.includes('p') });
		} else if (cmd !== undefined && 'dpq='.includes(cmd)) out.push({ from, to, not, cmd });
		else throw new ShellError('sed', script);
		skip(/[^\S\n]/);
		if (i < script.length && !';\n'.includes(script[i])) throw new ShellError('sed', script);
	}
}

/** @type {Record<string, (c: Call) => number>} */
export const COMMANDS = {
	true: () => 0,
	false: () => 1,
	clear({ io }) {
		io.out.write('\x1b[H\x1b[2J\x1b[3J');
		return 0;
	},
	pwd({ shell, io }) {
		io.out.write(`${shell.cwd}\n`);
		return 0;
	},
	whoami({ io }) {
		io.out.write(`${USER}\n`);
		return 0;
	},
	id({ io }) {
		io.out.write('uid=1000(ana) gid=1000(radio) groups=1000(radio)\n');
		return 0;
	},
	echo({ io, args }) {
		let [line, escapes] = [true, false];
		let i = 0;
		for (; /^-[neE]+$/.test(args[i] ?? ''); i++) {
			if (args[i].includes('n')) line = false;
			if (args[i].includes('e')) escapes = true;
		}
		const text = args.slice(i).join(' ');
		io.out.write((escapes ? text.replace(/\\([nt\\])/g, (_, x) => ({ n: '\n', t: '\t', '\\': '\\' })[/** @type {'n'} */ (x)]) : text) + (line ? '\n' : ''));
		return 0;
	},
	printf(c) {
		const [format, ...values] = c.args;
		if (format === undefined) throw new ShellError('option', 'printf');
		const text = format.replace(/\\([nt\\"])/g, (_, x) => ({ n: '\n', t: '\t', '\\': '\\', '"': '"' })[/** @type {'n'} */ (x)]);
		let status = 0;
		do {
			let used = 0;
			c.io.out.write(text.replace(/%([-0+ ]*)(\d*)(?:\.(\d+))?([sdxocf%])/g, (_, flags, width, precision, kind) => {
				if (kind === '%') return '%';
				const v = values[0] ?? (kind === 's' || kind === 'c' ? '' : '0');
				if (values.length) values.shift(), used++;
				let s;
				if (kind === 's') s = precision === undefined ? v : v.slice(0, Number(precision));
				else if (kind === 'c') s = v.slice(0, 1);
				else if (kind === 'f') s = Number(v).toFixed(precision === undefined ? 6 : Number(precision));
				else {
					if (!/^-?\d+$/.test(v)) c.io.err.write(`${c.shell.who()}printf: ${v}: invalid number\n`), (status = 1);
					const n = parseInt(v, 10) || 0;
					s = kind === 'd' ? String(n) : n.toString(kind === 'x' ? 16 : 8);
				}
				if (flags.includes('+') && kind === 'd' && !s.startsWith('-')) s = `+${s}`;
				return flags.includes('-') ? s.padEnd(Number(width)) : flags.includes('0') && kind !== 's' ? (s.startsWith('-') ? `-${s.slice(1).padStart(Number(width) - 1, '0')}` : s.padStart(Number(width), '0')) : s.padStart(Number(width));
			}));
			if (!used) break;
		} while (values.length);
		return status;
	},
	seq(c) {
		const sep = c.args[0] === '-s' ? c.args.splice(0, 2)[1] : c.args[0]?.startsWith('-s') ? /** @type {string} */ (c.args.shift()).slice(2) : '\n';
		const n = c.args.map(Number);
		if (!n.length || n.some(Number.isNaN)) return fail(c, `invalid floating point argument: ${quoted(c.args.find((a) => Number.isNaN(Number(a))) ?? '')}\nTry 'seq --help' for more information.`);
		const [a, by, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n;
		if (!by || (b - a) / by > 50000) throw new ShellError('endless');
		const out = [];
		for (let x = a; by > 0 ? x <= b : x >= b; x += by) out.push(x);
		if (out.length) c.io.out.write(`${out.join(sep)}\n`);
		return 0;
	},
	expr(c) {
		const a = c.args;
		if (a.length === 3 && ['+', '-', '*', '/', '%'].includes(a[1])) {
			const [x, y] = [Number(a[0]), Number(a[2])];
			if (!Number.isInteger(x) || !Number.isInteger(y) || !a[0] || !a[2]) return fail(c, 'non-integer argument', 2);
			if (!y && '/%'.includes(a[1])) return fail(c, 'division by zero', 2);
			const r = /** @type {number} */ ({ '+': x + y, '-': x - y, '*': x * y, '/': Math.trunc(x / y), '%': x % y }[/** @type {'+'} */ (a[1])]);
			c.io.out.write(`${r || 0}\n`);
			return r ? 0 : 1;
		}
		throw new ShellError('option', 'expr');
	},
	basename(c) {
		if (!c.args.length) return fail(c, "missing operand\nTry 'basename --help' for more information.");
		const name = base(c.args[0]);
		const end = c.args[1] ?? '';
		c.io.out.write(`${end && name !== end && name.endsWith(end) ? name.slice(0, -end.length) : name}\n`);
		return 0;
	},
	dirname(c) {
		if (!c.args.length) return fail(c, "missing operand\nTry 'dirname --help' for more information.");
		const p = c.args[0].replace(/(.)\/+$/, '$1');
		const at = p.lastIndexOf('/');
		c.io.out.write(`${at < 0 ? '.' : at === 0 ? '/' : p.slice(0, at)}\n`);
		return 0;
	},
	env(c) {
		if (c.args.length) throw new ShellError('option', 'env');
		put(c.io.out, [...c.shell.vars].filter(([k]) => c.shell.exported.has(k)).map(([k, v]) => `${k}=${v}`));
		return 0;
	},

	ls(c) {
		const { on, rest } = options(c, 'laAdRrSthi1FU', { all: 'a', recursive: 'R', 'human-readable': 'h', reverse: 'r' });
		const paths = rest.length ? rest : ['.'];
		/** @typedef {{ name: string; n: Node }} Item */
		const sorted = (/** @type {Item[]} */ items) => {
			if (!on.U) items.sort((a, b) => (on.S ? size(b.n) - size(a.n) : on.t ? b.n.time - a.n.time : 0) || order(a.name, b.name));
			if (on.r) items.reverse();
			return items;
		};
		const mark = (/** @type {Item} */ { name, n }) => name + (on.F ? (n.type === 'd' ? '/' : n.type === 'l' ? (on.l ? '' : '@') : n.mode & 0o111 ? '*' : '') : '');
		const show = (/** @type {Item[]} */ items) => {
			if (on.l) {
				const of = (/** @type {(n: Node) => string} */ f) => Math.max(0, ...items.map((x) => f(x.n).length));
				const w = [of((n) => String(n.links)), of((n) => n.user), of((n) => n.group), of((n) => { const s = n.type === 'l' ? bytes(n.data) : size(n); return on.h ? human(s) : String(s); })];
				put(c.io.out, items.map((x) => longLine(mark(x), x.n, w, on.h, on.i)));
			} else put(c.io.out, items.map((x) => (on.i ? `${x.n.ino} ` : '') + mark(x)));
		};
		let status = 0;
		/** @type {Item[]} */
		const singles = [];
		/** @type {Item[]} */
		const dirs = [];
		for (const path of paths) {
			try {
				const plain = c.files.get(path, c.shell.cwd, false);
				let n = plain;
				if (plain.type === 'l' && !on.l && !on.d) {
					try {
						n = c.files.get(path, c.shell.cwd);
					} catch {}
				}
				(n.type === 'd' && !on.d ? dirs : singles).push({ name: path, n: n.type === 'd' && !on.d ? n : plain });
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `cannot access ${quoted(path)}: ${error.message}`, 2);
			}
		}
		show(sorted(singles));
		let first = !singles.length;
		const many = paths.length > 1 || on.R;
		const open = (/** @type {Item} */ { name, n }) => {
			if (!c.files.can(n, 4)) {
				status = fail(c, `cannot open directory ${quoted(name)}: Permission denied`, 2);
				return;
			}
			if (many) c.io.out.write(`${first ? '' : '\n'}${name}:\n`);
			first = false;
			const items = [...n.entries].filter(([k]) => on.a || on.A || !k.startsWith('.')).map(([k, m]) => ({ name: k, n: m }));
			if (on.a) items.push({ name: '.', n }, { name: '..', n: c.files.get(joined(name, '..'), c.shell.cwd) });
			sorted(items);
			const total = items.reduce((s, x) => s + blocks(x.n), 0);
			if (on.l) c.io.out.write(`total ${on.h && total ? human(total * 1024) : total}\n`);
			show(items);
			if (on.R) for (const x of items) if (x.n.type === 'd' && !/^\.\.?$/.test(x.name)) open({ name: joined(name, x.name), n: x.n });
		};
		for (const d of sorted(dirs)) open(d);
		return status;
	},
	cat(c) {
		const { on, rest } = options(c, 'n');
		let k = 0;
		return texts(c, rest, (text) => c.io.out.write(on.n ? text.replace(/^(?=[\s\S])/gm, () => '').split(/(?<=\n)/).map((l) => `${String(++k).padStart(6)}\t${l}`).join('') : text));
	},
	nl(c) {
		const { on, rest } = options(c, 'b:');
		let k = 0;
		return texts(c, rest, (text) => put(c.io.out, linesOf(text).map((l) => (l || on.b === 'a' ? `${String(++k).padStart(6)}\t${l}` : '       '))));
	},
	tac(c) {
		return texts(c, options(c, '').rest, (text) => put(c.io.out, linesOf(text).reverse()));
	},
	rev(c) {
		return texts(c, options(c, '').rest, (text) => put(c.io.out, linesOf(text).map((l) => [...l].reverse().join(''))));
	},
	mkdir(c) {
		const { on, rest } = options(c, 'pm:v', { parents: 'p' });
		if (!rest.length) return fail(c, "missing operand\nTry 'mkdir --help' for more information.");
		return each(c, rest, (path) => {
			const mode = on.m ? /** @type {number} */ (newMode(0o777, on.m, true)) : undefined;
			if (!on.p) return void c.files.mkdir(path, c.shell.cwd, mode);
			const parts = path.split('/');
			for (let i = 1; i <= parts.length; i++) {
				const p = parts.slice(0, i).join('/');
				if (!p) continue;
				const { node } = c.files.find(p, c.shell.cwd);
				if (!node) c.files.mkdir(p, c.shell.cwd, i === parts.length ? mode : undefined);
				else if (node.type !== 'd') throw new SystemError(i === parts.length ? 'EEXIST' : 'ENOTDIR');
			}
		}, (path, error) => `cannot create directory ${quoted(path)}: ${error.message}`);
	},
	rmdir(c) {
		const { rest } = options(c, '');
		if (!rest.length) return fail(c, "missing operand\nTry 'rmdir --help' for more information.");
		return each(c, rest, (path) => {
			const at = c.files.find(path, c.shell.cwd, false);
			if (!at.node) throw new SystemError('ENOENT');
			if (at.node.type !== 'd') throw new SystemError('ENOTDIR');
			if (at.node.entries.size) throw new SystemError('ENOTEMPTY');
			c.files.unlink(at.parent, at.name);
		}, (path, error) => `failed to remove ${quoted(path)}: ${error.message}`);
	},
	rm(c) {
		const { on, rest } = options(c, 'rRfv', { recursive: 'r', force: 'f' });
		if (on.v) throw new ShellError('option', 'rm -v');
		if (!rest.length) return on.f ? 0 : fail(c, "missing operand\nTry 'rm --help' for more information.");
		return each(c, rest, (path) => {
			const at = c.files.find(path, c.shell.cwd, false);
			if (!at.node) {
				if (on.f) return;
				throw new SystemError('ENOENT');
			}
			if (at.node.type === 'd') {
				if (!on.r && !on.R) throw new SystemError('EISDIR');
				if (/(^|\/)\.\.?\/*$/.test(path)) return fail(c, `refusing to remove '.' or '..' directory: skipping ${quoted(path)}`);
				if (at.node.entries.size && !c.files.can(at.node, 7)) throw new SystemError('EACCES');
			}
			c.files.unlink(at.parent, at.name);
		}, (path, error) => (error.code === 'ENOENT' && on.f ? '' : `cannot remove ${quoted(path)}: ${error.message}`));
	},
	touch(c) {
		const { on, rest } = options(c, 'c');
		if (!rest.length) return fail(c, "missing file operand\nTry 'touch --help' for more information.");
		return each(c, rest, (path) => {
			const { node } = c.files.find(path, c.shell.cwd);
			if (node) {
				if (node.user !== USER && !c.files.can(node, 2)) throw new SystemError('EACCES');
				node.time = c.files.clock;
			} else if (!on.c) c.files.open(path, c.shell.cwd, true);
		}, (path, error) => `cannot touch ${quoted(path)}: ${error.message}`);
	},
	cp(c) {
		const { on, rest } = options(c, 'rRpafv', { recursive: 'r' });
		if (on.v) throw new ShellError('option', 'cp -v');
		const list = targets(c, rest);
		if (typeof list === 'number') return list;
		let status = 0;
		for (const { from, to } of list) {
			try {
				const source = c.files.get(from, c.shell.cwd, !(on.r || on.R || on.a));
				if (source.type === 'd' && !(on.r || on.R || on.a)) {
					status = fail(c, `-r not specified; omitting directory ${quoted(from)}`);
					continue;
				}
				let at;
				try {
					at = c.files.find(to, c.shell.cwd);
				} catch (error) {
					status = fail(c, `cannot create ${source.type === 'd' ? 'directory' : 'regular file'} ${quoted(to)}: ${/** @type {Error} */ (error).message}`);
					continue;
				}
				if (at.node === source) {
					status = fail(c, `${quoted(from)} and ${quoted(to)} are the same file`);
					continue;
				}
				const keep = Boolean(on.p || on.a);
				if (source.type === 'd' && at.node) {
					if (at.node.type !== 'd') {
						status = fail(c, `cannot overwrite non-directory ${quoted(to)} with directory ${quoted(from)}`);
						continue;
					}
					for (const [name, child] of duplicate(c, source, keep).entries) c.files.link(at.node, name, child);
				} else if (source.type === 'd' || source.type === 'l') {
					if (at.real.join('/').startsWith(`${c.files.find(from, c.shell.cwd).real.join('/')}/`)) {
						status = fail(c, `cannot copy a directory, ${quoted(from)}, into itself, ${quoted(to)}`);
						continue;
					}
					c.files.link(at.parent, at.name, duplicate(c, source, keep));
				} else {
					if (!c.files.can(source, 4)) {
						status = fail(c, `cannot open ${quoted(from)} for reading: Permission denied`);
						continue;
					}
					const isNew = !at.node;
					try {
						const node = c.files.open(to, c.shell.cwd, false);
						node.data = source.data;
						if (isNew || keep) node.mode = keep ? source.mode : source.mode & ~c.files.umask;
						if (keep) node.time = source.time;
					} catch (error) {
						if (!(error instanceof SystemError)) throw error;
						status = fail(c, `cannot create regular file ${quoted(to)}: ${error.message}`);
					}
				}
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `cannot stat ${quoted(from)}: ${error.message}`);
			}
		}
		return status;
	},
	mv(c) {
		const { on, rest } = options(c, 'fnv');
		if (on.v) throw new ShellError('option', 'mv -v');
		const list = targets(c, rest);
		if (typeof list === 'number') return list;
		let status = 0;
		for (const { from, to } of list) {
			let a;
			try {
				a = c.files.find(from.replace(/(.)\/+$/, '$1'), c.shell.cwd, false);
				if (!a.node) throw new SystemError('ENOENT');
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `cannot stat ${quoted(from)}: ${error.message}`);
				continue;
			}
			try {
				const b = c.files.find(to.replace(/(.)\/+$/, '$1'), c.shell.cwd, false);
				if (on.n && b.node) continue;
				if (b.node === a.node) {
					status = fail(c, `${quoted(from)} and ${quoted(to)} are the same file`);
					continue;
				}
				if (b.real.join('/').startsWith(`${a.real.join('/')}/`)) {
					status = fail(c, `cannot move ${quoted(from)} to a subdirectory of itself, ${quoted(to)}`);
					continue;
				}
				if (b.node && b.node.type === 'd' && a.node.type !== 'd') {
					status = fail(c, `cannot overwrite directory ${quoted(to)} with non-directory`);
					continue;
				}
				if (b.node && b.node.type !== 'd' && a.node.type === 'd') {
					status = fail(c, `cannot overwrite non-directory ${quoted(to)} with directory ${quoted(from)}`);
					continue;
				}
				if (!c.files.can(a.parent, 3) || !c.files.can(b.parent, 3)) throw new SystemError('EACCES');
				if (b.node) c.files.unlink(b.parent, b.name);
				const time = a.node.time;
				a.node.links++;
				c.files.unlink(a.parent, a.name);
				if (a.node.type === 'd') a.node.links--;
				c.files.link(b.parent, b.name, a.node);
				a.node.time = time;
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `cannot move ${quoted(from)} to ${quoted(to)}: ${error.message}`);
			}
		}
		return status;
	},
	ln(c) {
		const { on, rest } = options(c, 'sf');
		if (rest.length < 2) throw new ShellError('option', 'ln');
		const list = targets(c, rest);
		if (typeof list === 'number') return list;
		let status = 0;
		for (const { from, to } of list) {
			const kind = on.s ? 'symbolic link' : 'hard link';
			try {
				let node;
				if (on.s) {
					node = c.files.node('l', 0o777);
					node.data = from;
				} else {
					try {
						node = c.files.get(from, c.shell.cwd, false);
					} catch (error) {
						status = fail(c, `failed to access ${quoted(from)}: ${/** @type {Error} */ (error).message}`);
						continue;
					}
					if (node.type === 'd') {
						status = fail(c, `${from}: hard link not allowed for directory`);
						continue;
					}
				}
				const at = c.files.find(to, c.shell.cwd, false);
				if (at.node) {
					if (!on.f) throw new SystemError('EEXIST');
					c.files.unlink(at.parent, at.name);
				}
				if (!on.s) node.links++;
				c.files.link(at.parent, at.name, node);
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `failed to create ${kind} ${quoted(to)}${on.s || error.code === 'EEXIST' ? '' : ` => ${quoted(from)}`}: ${error.message}`);
			}
		}
		return status;
	},
	readlink(c) {
		const { rest } = options(c, '');
		let status = 0;
		for (const path of rest) {
			const n = exists(c, path, false) ? c.files.get(path, c.shell.cwd, false) : undefined;
			if (n?.type === 'l') c.io.out.write(`${n.data}\n`);
			else status = 1;
		}
		return status;
	},
	chmod(c) {
		// Un modo como -x o -w,g+r parece una opción.
		const args = [...c.args];
		const all = args[0] === '-R' && Boolean(args.shift());
		const [mode, ...rest] = args;
		if (!mode || !rest.length) return fail(c, `missing operand${mode ? ` after ${quoted(mode)}` : ''}\nTry 'chmod --help' for more information.`);
		if (newMode(0, mode, false) === null) return fail(c, `invalid mode: ${quoted(mode)}\nTry 'chmod --help' for more information.`);
		const change = (/** @type {Node} */ n, /** @type {string} */ path) => {
			if (n.user !== USER) return fail(c, `changing permissions of ${quoted(path)}: Operation not permitted`);
			n.mode = /** @type {number} */ (newMode(n.mode, mode, n.type === 'd', c.files.umask));
			let status = 0;
			if (all && n.type === 'd') {
				if (!c.files.can(n, 5)) return fail(c, `cannot read directory ${quoted(path)}: Permission denied`);
				for (const [name, m] of n.entries) if (m.type !== 'l') status = change(m, joined(path, name)) || status;
			}
			return status;
		};
		return each(c, rest, (path) => change(c.files.get(path, c.shell.cwd), path), (path, error) => `cannot access ${quoted(path)}: ${error.message}`);
	},
	chown(c) {
		return each(c, c.args.slice(1), (path) => (c.files.get(path, c.shell.cwd), fail(c, `changing ownership of ${quoted(path)}: Operation not permitted`)), (path, error) => `cannot access ${quoted(path)}: ${error.message}`);
	},

	head(c) {
		shorthand(c);
		const { on, rest } = options(c, 'n:c:q');
		return cut(c, rest, on, (/** @type {string[]} */ l, /** @type {string} */ n) => (n.startsWith('-') ? l.slice(0, Math.max(0, l.length + Number(n))) : l.slice(0, Number(n))));
	},
	tail(c) {
		shorthand(c);
		const { on, rest } = options(c, 'n:c:q');
		return cut(c, rest, on, (/** @type {string[]} */ l, /** @type {string} */ n) => (n.startsWith('+') ? l.slice(Math.max(0, Number(n) - 1)) : Math.abs(Number(n)) ? l.slice(-Math.abs(Number(n))) : []));
	},
	wc(c) {
		const { on, rest } = options(c, 'lwcmL');
		if (on.L) throw new ShellError('option', 'wc -L');
		const any = on.l || on.w || on.c || on.m;
		/** @type {{ v: number[]; name: string }[]} */
		const rows = [];
		const status = texts(c, rest, (text, name) => {
			const v = [];
			if (on.l || !any) v.push(text.split('\n').length - 1);
			if (on.w || !any) v.push(text.split(/\s+/).filter(Boolean).length);
			if (on.m) v.push([...text].length);
			if (on.c || !any) v.push(bytes(text));
			rows.push({ v, name });
		});
		if (rest.length > 1) rows.push({ v: rows.reduce((/** @type {number[]} */ s, r) => r.v.map((x, i) => x + s[i]), [on.l, on.w, on.m, on.c].filter((x) => x || !any).map(() => 0).slice(any ? 0 : 1)), name: 'total' });
		// El ancho sale del tamaño total de los archivos; leyendo de la entrada, 7, salvo que haya una sola cuenta.
		const sizes = rest.reduce((s, p) => s + (p !== '-' && exists(c, p) ? size(c.files.get(p, c.shell.cwd)) : 0), 0);
		const special = !rest.length || rest.some((p) => p === '-' || (exists(c, p) && c.files.get(p, c.shell.cwd).type === 'd'));
		const width = (rows[0]?.v.length ?? 1) === 1 && rest.length <= 1 ? 1 : special ? 7 : String(sizes).length;
		put(c.io.out, rows.map((r) => r.v.map((x) => String(x).padStart(width)).join(' ') + (r.name ? ` ${r.name}` : '')));
		return status;
	},
	sort(c) {
		const { on, rest } = options(c, 'nrufk:t:ho:b');
		if (on.h) throw new ShellError('option', 'sort -h');
		/** @type {string[]} */
		const lines = [];
		const status = texts(c, rest, (text) => lines.push(...linesOf(text)), 2, 'cannot read: ');
		if (status) return status;
		const m = on.k && /^(\d+)([nrfb]*)(?:,(\d+)([nrfb]*))?$/.exec(on.k);
		if (on.k && !m) throw new ShellError('option', `sort -k ${on.k}`);
		const flags = m ? m[2] + (m[4] ?? '') : '';
		const [num, back, fold] = [flags ? flags.includes('n') : on.n, flags ? flags.includes('r') : on.r, flags ? flags.includes('f') : on.f];
		const key = (/** @type {string} */ l) => {
			if (!m) return l;
			const from = Number(m[1]) - 1;
			const to = m[3] === undefined ? Infinity : Number(m[3]);
			if (on.t) return l.split(on.t).slice(from, to).join(on.t);
			// Sin -t, cada campo lleva delante sus espacios.
			return (l.match(/[ \t]*[^ \t]+/g) ?? []).slice(from, to).join('').replace(num || on.b ? /^[ \t]+/ : /^$/, '');
		};
		const plain = (/** @type {string} */ s) => (fold ? s.toUpperCase() : s);
		const by = (/** @type {string} */ a, /** @type {string} */ b) => (num ? numeric(key(a)) - numeric(key(b)) : order(plain(key(a)), plain(key(b)))) * (back ? -1 : 1);
		lines.sort((a, b) => by(a, b) || (on.u ? 0 : order(a, b) * (on.r ? -1 : 1)));
		const kept = on.u ? lines.filter((l, i) => !i || by(lines[i - 1], l)) : lines;
		if (on.o) c.files.open(on.o, c.shell.cwd, false).data = kept.map((l) => `${l}\n`).join('');
		else put(c.io.out, kept);
		return 0;
	},
	uniq(c) {
		const { on, rest } = options(c, 'cdui');
		return texts(c, rest.slice(0, 1), (text) => {
			/** @type {[string, number][]} */
			const groups = [];
			for (const l of linesOf(text)) {
				const last = groups[groups.length - 1];
				if (last && (on.i ? last[0].toLowerCase() === l.toLowerCase() : last[0] === l)) last[1]++;
				else groups.push([l, 1]);
			}
			put(c.io.out, groups.filter(([, n]) => (!on.d || n > 1) && (!on.u || n === 1)).map(([l, n]) => (on.c ? `${String(n).padStart(7)} ${l}` : l)));
		});
	},
	cut(c) {
		const { on, rest } = options(c, 'd:f:c:s', { complement: 'complement' });
		if (on.complement || (!on.f && !on.c)) throw new ShellError('option', 'cut');
		const ranges = (on.f ?? on.c).split(',').map((/** @type {string} */ r) => {
			const m = /^(\d*)(-?)(\d*)$/.exec(r);
			if (!m || (!m[1] && !m[3])) throw new ShellError('option', `cut ${r}`);
			return [Number(m[1] || 1), m[2] ? Number(m[3] || Infinity) : Number(m[1])];
		});
		const chosen = (/** @type {number} */ i) => ranges.some(([a, b]) => i + 1 >= a && i + 1 <= b);
		const d = on.d ?? '\t';
		return texts(c, rest, (text) => put(c.io.out, linesOf(text).filter((l) => !(on.f && on.s && !l.includes(d))).map((l) => (on.c ? [...l].filter((_, i) => chosen(i)).join('') : l.includes(d) ? l.split(d).filter((_, i) => chosen(i)).join(d) : l))));
	},
	tr(c) {
		const { on, rest } = options(c, 'dsc');
		if (rest.length < (on.d || on.s ? 1 : 2)) throw new ShellError('option', 'tr');
		let text = c.io.in.all();
		const a = charset(rest[0]);
		const inA = (/** @type {string} */ x) => a.includes(x) !== Boolean(on.c);
		let b = rest[1] !== undefined ? charset(rest[1]) : [];
		if (on.d) text = [...text].filter((x) => !inA(x)).join('');
		else if (b.length) {
			while (b.length < a.length) b.push(b[b.length - 1]);
			text = [...text].map((x) => (inA(x) ? (on.c ? b[b.length - 1] : b[a.lastIndexOf(x)]) : x)).join('');
		}
		if (on.s) {
			const inS = b.length ? (/** @type {string} */ x) => b.includes(x) : inA;
			text = [...text].filter((x, i, all) => !(i && all[i - 1] === x && inS(x))).join('');
		}
		c.io.out.write(text);
		return 0;
	},
	grep(c) {
		const { on, rest } = options(c, 'ivcnlLoqwxEFrRhHse:m:', { 'ignore-case': 'i', count: 'c', recursive: 'r' });
		if (on.L || on.H) throw new ShellError('option', 'grep');
		const pattern = on.e ?? rest.shift();
		if (pattern === undefined) throw new ShellError('option', 'grep');
		const sources = String(pattern).split('\n').map((l) => regex(on.F ? l.replace(/[.*[\]^$\\]/g, '\\$&') : l, on.E).source);
		const re = new RegExp(sources.length > 1 ? sources.map((l) => `(?:${l})`).join('|') : sources[0], `g${on.i ? 'i' : ''}`);
		const alone = (/** @type {string} */ l, /** @type {RegExpMatchArray} */ m) => !/\w/.test(l[/** @type {number} */ (m.index) - 1] ?? ' ') && !/\w/.test(l[/** @type {number} */ (m.index) + m[0].length] ?? ' ');
		const find = (/** @type {string} */ l) => [...l.matchAll(re)].filter((m) => (!on.w || alone(l, m)) && (!on.x || m[0] === l));
		let [status, error] = [1, 0];
		const recursive = on.r || on.R;
		/** @type {string[]} */
		const paths = [];
		const walk = (/** @type {string} */ path, /** @type {Node} */ n) => {
			if (!c.files.can(n, 5)) {
				c.io.err.write(`grep: ${path}: Permission denied\n`), (error = 2);
				return;
			}
			for (const [name, m] of [...n.entries].sort(([a], [b]) => order(a, b))) m.type === 'd' ? walk(path ? joined(path, name) : name, m) : m.type === 'f' && paths.push(path ? joined(path, name) : name);
		};
		for (const p of rest.length ? rest : recursive ? [''] : []) {
			const n = p === '' ? c.files.get('.', c.shell.cwd) : exists(c, p) ? c.files.get(p, c.shell.cwd) : undefined;
			if (n?.type === 'd') {
				if (recursive) walk(p.replace(/(.)\/$/, '$1'), n);
				else c.io.err.write(`grep: ${p}: Is a directory\n`), (error = 2);
			} else paths.push(p);
		}
		const named = (paths.length > 1 || rest.length > 1 || recursive) && !on.h;
		const scan = (/** @type {string} */ text, /** @type {string} */ name) => {
			let count = 0;
			for (const [i, l] of linesOf(text).entries()) {
				if (count >= Number(on.m ?? Infinity)) break;
				const found = find(l);
				if (Boolean(found.length) === Boolean(on.v)) continue;
				count++;
				if (on.c || on.l || on.q) continue;
				const lead = `${named ? `${name}:` : ''}${on.n ? `${i + 1}:` : ''}`;
				if (!on.o) c.io.out.write(`${lead}${l}\n`);
				else if (!on.v) for (const m of found) if (m[0]) c.io.out.write(`${lead}${m[0]}\n`);
			}
			if (count) status = 0;
			if (on.q) return;
			if (on.l) count && c.io.out.write(`${name || '(standard input)'}\n`);
			else if (on.c) c.io.out.write(`${named ? `${name}:` : ''}${count}\n`);
		};
		if (!paths.length && !recursive && !rest.length) scan(c.io.in.all(), '');
		else for (const p of paths) {
			try {
				scan(p === '-' ? c.io.in.all() : c.files.read(p, c.shell.cwd), p);
			} catch (e) {
				if (!(e instanceof SystemError)) throw e;
				if (!on.s) c.io.err.write(`grep: ${p}: ${e.message}\n`);
				error = 2;
			}
		}
		return on.q && !status ? 0 : error || status;
	},
	sed(c) {
		const { on, rest } = options(c, 'nEre:i');
		const script = sedScript(on.e ?? rest.shift() ?? '', on.E || on.r);
		const edit = (/** @type {string} */ text) => {
			const out = [];
			const lines = linesOf(text);
			const open = script.map(() => 0);
			const hit = (/** @type {any} */ at, /** @type {number} */ i, /** @type {string} */ l) => (at === '$' ? i === lines.length : typeof at === 'number' ? i === at : at.test(l));
			lines: for (let i = 1; i <= lines.length; i++) {
				let l = lines[i - 1];
				for (const [k, s] of script.entries()) {
					let on_ = true;
					if (s.from !== undefined && s.to === undefined) on_ = hit(s.from, i, l);
					else if (s.from !== undefined) {
						if (open[k]) {
							if (typeof s.to === 'number' ? i >= s.to : hit(s.to, i, l)) open[k] = 0;
							on_ = !(typeof s.to === 'number' && i > s.to);
						} else if (hit(s.from, i, l)) open[k] = typeof s.to === 'number' && s.to <= i ? 0 : 1;
						else on_ = false;
					}
					if (on_ === s.not) continue;
					if (s.cmd === 'd') continue lines;
					if (s.cmd === 'p') out.push(l);
					else if (s.cmd === '=') out.push(String(i));
					else if (s.cmd === 'q') {
						if (!on.n) out.push(l);
						break lines;
					} else if (s.cmd === 'y') l = [...l].map((x) => s.map?.get(x) ?? x).join('');
					else {
						let k2 = 0;
						let done = false;
						l = l.replace(/** @type {RegExp} */ (s.re), (...m) => {
							k2++;
							if (k2 < /** @type {number} */ (s.nth) || (k2 > /** @type {number} */ (s.nth) && !s.all)) return m[0];
							done = true;
							return /** @type {string} */ (s.b).replace(/\\([\s\S])|&/g, (t, x) => (t === '&' ? m[0] : /\d/.test(x) ? (x === '0' ? m[0] : (m[Number(x)] ?? '')) : x === 'n' ? '\n' : x === 't' ? '\t' : x));
						});
						if (done && s.print) out.push(l);
					}
				}
				if (!on.n) out.push(l);
			}
			return out.length ? out.join('\n') + (text.endsWith('\n') || out.length > lines.length ? '\n' : '') : '';
		};
		if (!on.i) {
			let all = '';
			const status = texts(c, rest, (text) => (all += text), 2);
			c.io.out.write(edit(all));
			return status;
		}
		return each(c, rest, (path) => {
			const text = c.files.read(path, c.shell.cwd);
			c.files.get(path, c.shell.cwd).data = edit(text);
		}, (path, error) => `can't read ${path}: ${error.message}`) && 2;
	},
	tee(c) {
		const { on, rest } = options(c, 'a');
		const text = c.io.in.all();
		c.io.out.write(text);
		return each(c, rest, (path) => {
			if (path === '/dev/null') return;
			c.files.open(path, c.shell.cwd, on.a).data += text;
		}, (path, error) => `${path}: ${error.message}`);
	},
	xargs(c) {
		const args = [...c.args];
		let [n, swap] = [Infinity, ''];
		for (;;) {
			if (args[0] === '-n') n = Number(args.splice(0, 2)[1]);
			else if (args[0] === '-I') swap = args.splice(0, 2)[1];
			else if (args[0]?.startsWith('-I')) swap = /** @type {string} */ (args.shift()).slice(2);
			else if (/^-n\d+$/.test(args[0] ?? '')) n = Number(/** @type {string} */ (args.shift()).slice(2));
			else if (args[0]?.startsWith('-')) throw new ShellError('option', `xargs ${args[0]}`);
			else break;
		}
		const [name = 'echo', ...rest] = args;
		const text = c.io.in.all();
		const run = (/** @type {string[]} */ a) => c.shell.call(name, a, { ...c.io, in: new Input() });
		let bad = 0;
		if (swap) for (const l of linesOf(text)) bad = run(rest.map((a) => a.split(swap).join(l.trim()))) || bad;
		else {
			const words = text.split(/\s+/).filter(Boolean);
			if (/['"\\]/.test(text)) throw new ShellError('unsupported', 'xargs');
			for (let i = 0; i < Math.max(1, words.length); i += n) bad = run([...rest, ...words.slice(i, i + n)]) || bad;
		}
		return bad ? 123 : 0;
	},
	find(c) {
		const at = c.args.findIndex((a) => /^[-(!]/.test(a));
		const paths = at < 0 ? c.args : c.args.slice(0, at);
		const { test, state } = finder(c, at < 0 ? [] : c.args.slice(at));
		let status = 0;
		const walk = (/** @type {string} */ path, /** @type {Node} */ n, /** @type {number} */ depth) => {
			const visit = () => {
				if (depth >= state.min && test(path, n, depth) && !state.acts) c.io.out.write(`${path}\n`);
			};
			if (!state.deep) visit();
			if (n.type === 'd' && depth < state.max) {
				if (!c.files.can(n, 4)) status = fail(c, `${quoted(path)}: Permission denied`);
				else for (const [name, m] of [...n.entries].sort(([a], [b]) => order(a, b))) walk(joined(path, name), m, depth + 1);
			}
			if (state.deep) visit();
		};
		for (const path of paths.length ? paths : ['.']) {
			try {
				walk(path, c.files.get(path, c.shell.cwd, false), 0);
			} catch (error) {
				if (!(error instanceof SystemError)) throw error;
				status = fail(c, `${quoted(path)}: ${error.message}`);
			}
		}
		for (const b of state.batches) if (b.files.length) c.shell.call(b.cmd[0], [...b.cmd.slice(1), ...b.files], c.io);
		return status;
	},
	test(c) {
		try {
			const r = check(c, c.args);
			if (r === null) {
				c.io.err.write(`${c.shell.who()}${c.name}: ${c.args.length === 2 ? `${c.args[0]}: unary operator expected` : c.args.length === 3 ? `${c.args[1]}: binary operator expected` : 'too many arguments'}\n`);
				return 2;
			}
			return r ? 0 : 1;
		} catch (error) {
			if (!(error instanceof NotNumber)) throw error;
			c.io.err.write(`${c.shell.who()}${c.name}: ${error.message}: integer expression expected\n`);
			return 2;
		}
	},
	'['(c) {
		if (c.args[c.args.length - 1] !== ']') {
			c.io.err.write(`${c.shell.who()}[: missing \`]'\n`);
			return 2;
		}
		return COMMANDS.test({ ...c, args: c.args.slice(0, -1) });
	},
};

/** `head` y `tail`. @param {Call} c @param {string[]} paths @param {Record<string, any>} on @param {(items: string[], n: string) => string[]} take */
function cut(c, paths, on, take) {
	let first = true;
	return texts(c, paths, (text, name) => {
		if (paths.length > 1 && !on.q) c.io.out.write(`${first ? '' : '\n'}==> ${name} <==\n`);
		first = false;
		if (on.c) c.io.out.write(take([...text], on.c).join(''));
		else c.io.out.write(take(text.match(/[^\n]*\n|[^\n]+$/g) ?? [], String(on.n ?? 10)).join(''));
	});
}
