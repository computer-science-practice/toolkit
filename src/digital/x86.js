// @ts-check
// Un procesador x86-64 pequeño, para aprender ensamblador en la página. Lee la sintaxis de NASM y ejecuta las instrucciones
// de enteros que explica Estructura de Computadores. Lo que no está se dice como tal: no se cuenta como error del programa.
//
// Diferencias con uno de verdad: cada instrucción ocupa 4 posiciones (la longitud real varía) y no hay más llamadas al
// sistema que leer (0), escribir (1) y acabar (60). Los indicadores que la arquitectura deja sin definir (los de `mul`,
// ZF tras `div`…) se quedan como estaban, y `undefinedFlags` dice cuáles son.

export const TEXT = 0x401000n;
export const DATA = 0x402000n;
/** Donde quien prueba una subrutina deja los vectores y los textos que le pasa. */
export const BUFFERS = 0x500000n;
export const STACK_TOP = 0x7ffffffff000n;
export const STACK_SIZE = 0x10000n;
/** Adonde vuelve la subrutina que se llama desde fuera. */
const RETURN = 0x400000n;
const M64 = (1n << 64n) - 1n;

export const REGISTERS = ['rax', 'rbx', 'rcx', 'rdx', 'rsi', 'rdi', 'rbp', 'rsp', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13', 'r14', 'r15'];
export const ARGUMENTS = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];
export const PRESERVED = ['rbx', 'rbp', 'r12', 'r13', 'r14', 'r15'];
export const FLAGS = /** @type {const} */ (['cf', 'zf', 'sf', 'of', 'pf']);

/** Nombre → registro de 64 bits, tamaño en bytes y desplazamiento en bits. @type {Map<string, { reg: string; size: number; shift: bigint }>} */
const NAMES = new Map();
for (const reg of REGISTERS) {
	NAMES.set(reg, { reg, size: 8, shift: 0n });
	const numbered = /^r\d/.test(reg);
	const base = reg.slice(1);
	const [d, w, b] = numbered ? [`${reg}d`, `${reg}w`, `${reg}b`] : [`e${base}`, base, base.endsWith('x') ? `${base[0]}l` : `${base}l`];
	NAMES.set(d, { reg, size: 4, shift: 0n });
	NAMES.set(w, { reg, size: 2, shift: 0n });
	NAMES.set(b, { reg, size: 1, shift: 0n });
	if (base.endsWith('x') && !numbered) NAMES.set(`${base[0]}h`, { reg, size: 1, shift: 8n });
}

const SIZES = /** @type {Record<string, number>} */ ({ byte: 1, word: 2, dword: 4, qword: 8 });
const DEFINE = /** @type {Record<string, number>} */ ({ db: 1, dw: 2, dd: 4, dq: 8 });
const RESERVE = /** @type {Record<string, number>} */ ({ resb: 1, resw: 2, resd: 4, resq: 8 });

/** Condiciones de `jcc`, `setcc` y `cmovcc`. @type {Record<string, (f: Record<string, number>) => boolean>} */
const CONDITIONS = {
	e: (f) => !!f.zf, ne: (f) => !f.zf,
	l: (f) => f.sf !== f.of, ge: (f) => f.sf === f.of, le: (f) => !!f.zf || f.sf !== f.of, g: (f) => !f.zf && f.sf === f.of,
	b: (f) => !!f.cf, ae: (f) => !f.cf, be: (f) => !!(f.cf || f.zf), a: (f) => !f.cf && !f.zf,
	s: (f) => !!f.sf, ns: (f) => !f.sf, o: (f) => !!f.of, no: (f) => !f.of, p: (f) => !!f.pf, np: (f) => !f.pf,
};
const ALIAS = /** @type {Record<string, string>} */ ({ z: 'e', nz: 'ne', nge: 'l', nl: 'ge', ng: 'le', nle: 'g', c: 'b', nae: 'b', nc: 'ae', nb: 'ae', na: 'be', nbe: 'a', pe: 'p', po: 'np' });
/** @param {string} name */
const condition = (name) => CONDITIONS[ALIAS[name] ?? name];

/** Cuántos operandos lleva cada instrucción. @type {Record<string, number[]>} */
const OPERANDS = {
	mov: [2], movzx: [2], movsx: [2], movsxd: [2], lea: [2], xchg: [2], push: [1], pop: [1],
	add: [2], sub: [2], adc: [2], sbb: [2], and: [2], or: [2], xor: [2], cmp: [2], test: [2], inc: [1], dec: [1], neg: [1], not: [1],
	shl: [2], sal: [2], shr: [2], sar: [2], rol: [2], ror: [2], mul: [1], imul: [1, 2, 3], div: [1], idiv: [1],
	cbw: [0], cwde: [0], cdqe: [0], cwd: [0], cdq: [0], cqo: [0],
	jmp: [1], call: [1], ret: [0], leave: [0], loop: [1], nop: [0], syscall: [0],
};
/** @param {string} name */
function operandsOf(name) {
	if (Object.hasOwn(OPERANDS, name)) return OPERANDS[name];
	const m = /^(j|set|cmov)([a-z]+)$/.exec(name);
	return m && condition(m[2]) ? [m[1] === 'cmov' ? 2 : 1] : null;
}

export class X86Error extends Error {
	/** @param {string} code @param {number} line @param {string} [detail] */
	constructor(code, line, detail = '') {
		super(`${line}: ${code} ${detail}`);
		this.code = code;
		this.line = line;
		this.detail = detail;
	}
}

const mask = (/** @type {number} */ size) => (1n << BigInt(size * 8)) - 1n;
export const signed = (/** @type {bigint} */ value, size = 8) => BigInt.asIntN(size * 8, value);

/** Parte por comas, sin tocar las de dentro de comillas o corchetes. @param {string} text */
function split(text) {
	const parts = [''];
	let quote = '';
	let depth = 0;
	for (const c of text) {
		if (quote) quote = c === quote ? '' : quote;
		else if (/["'`]/.test(c)) quote = c;
		else if (c === '[') depth++;
		else if (c === ']') depth--;
		if (c === ',' && !quote && !depth) parts.push('');
		else parts[parts.length - 1] += c;
	}
	return parts.map((p) => p.trim());
}

/** Quita el comentario. @param {string} text */
function uncomment(text) {
	let quote = '';
	for (let i = 0; i < text.length; i++) {
		if (quote) quote = text[i] === quote ? '' : quote;
		else if (/["'`]/.test(text[i])) quote = text[i];
		else if (text[i] === ';') return text.slice(0, i);
	}
	return text;
}

/** @param {string} text */
function literal(text) {
	const m = /^(?:0x([0-9a-f_]+)|(\d[0-9a-f]*)h|0b([01_]+)|([01][01_]*)b|(\d[\d_]*))$/i.exec(text);
	if (m) return BigInt((m[1] ?? m[2] ? '0x' : m[3] ?? m[4] ? '0b' : '') + (m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).replaceAll('_', ''));
	const c = /^(["'`])(.{1,8})\1$/su.exec(text);
	if (!c) return null;
	return [...new TextEncoder().encode(c[2])].reduceRight((n, byte) => (n << 8n) | BigInt(byte), 0n);
}

/**
 * Una cuenta con números, etiquetas y registros (con escala): `tabla + rbx*4 - 8`, `($ - tabla) / 8`.
 * @param {string} text @param {number} line @param {(name: string) => bigint} symbol @param {bigint} [here]
 */
function expression(text, line, symbol, here = 0n) {
	const bad = (code = 'expression', detail = text) => new X86Error(code, line, detail);
	const tokens = text.match(/'[^']*'|"[^"]*"|`[^`]*`|[-+*/()]|[^\s\-+*/()'"`]+|\S/g) ?? [];
	let i = 0;
	/** @typedef {{ value: bigint; regs: { name: string; scale: bigint }[] }} Sum */
	/** @returns {Sum} */
	const factor = () => {
		const token = tokens[i++];
		if (token === '-' || token === '+') return times(factor(), token === '-' ? -1n : 1n);
		if (token === '(') {
			const inner = sum();
			if (tokens[i++] !== ')') throw bad();
			return inner;
		}
		if (token === undefined) throw bad();
		const register = NAMES.get(token.toLowerCase());
		if (register) {
			if (register.size !== 8) throw bad('address-size', token);
			return { value: 0n, regs: [{ name: token.toLowerCase(), scale: 1n }] };
		}
		const number = literal(token);
		if (number !== null) return { value: number, regs: [] };
		if (token === '$') return { value: here, regs: [] };
		if (!/^[\p{L}_.][\p{L}\d_.]*$/u.test(token)) throw bad();
		return { value: symbol(token), regs: [] };
	};
	/** @param {Sum} a @param {bigint} k @returns {Sum} */
	const times = (a, k) => ({ value: a.value * k, regs: a.regs.map((r) => ({ ...r, scale: r.scale * k })) });
	const product = () => {
		let a = factor();
		while (tokens[i] === '*' || tokens[i] === '/') {
			const op = tokens[i++];
			const b = factor();
			if (op === '/') {
				if (a.regs.length || b.regs.length || !b.value) throw bad();
				a = { value: a.value / b.value, regs: [] };
			} else if (a.regs.length && b.regs.length) throw bad('address');
			else a = b.regs.length ? times(b, a.value) : times(a, b.value);
		}
		return a;
	};
	const sum = () => {
		let a = product();
		while (tokens[i] === '+' || tokens[i] === '-') {
			const minus = tokens[i++] === '-';
			const b = times(product(), minus ? -1n : 1n);
			a = { value: a.value + b.value, regs: [...a.regs, ...b.regs] };
		}
		return a;
	};
	const { value, regs } = sum();
	if (i < tokens.length) throw bad();
	/** @type {{ base: string | null; index: string | null; scale: number; value: bigint }} */
	const out = { base: null, index: null, scale: 1, value };
	for (const { name, scale } of regs) {
		if (![1n, 2n, 4n, 8n].includes(scale)) throw bad('address');
		if (scale === 1n && !out.base) out.base = name;
		else if (!out.index && !(name === 'rsp' && scale !== 1n)) [out.index, out.scale] = [name, Number(scale)];
		else throw bad('address');
	}
	return out;
}

/**
 * @typedef {{ kind: 'reg'; name: string; reg: string; size: number; shift: bigint }} Register
 * @typedef {{ kind: 'imm'; value: bigint }} Immediate
 * @typedef {{ kind: 'mem'; size: number; base: string | null; index: string | null; scale: number; value: bigint }} Memory
 * @typedef {Register | Immediate | Memory} Operand
 * @typedef {{ name: string; args: Operand[]; line: number; text: string }} Instruction
 * @typedef {{ code: Instruction[]; bytes: number[]; size: number; labels: Map<string, bigint>; places: { name: string; at: bigint; size: number; count: number }[] }} Program
 */

/** Traduce un programa. @param {string} source @returns {Program} */
export function assemble(source) {
	/** @type {Map<string, bigint>} */
	const labels = new Map();
	/** @type {{ line: number; name: string; rest: string; text: string; scope: string }[]} */
	const code = [];
	/** @type {{ line: number; size: number; items: string[]; at: number }[]} */
	const values = [];
	/** @type {Program['places']} */
	const places = [];
	let section = '.text';
	let scope = '';
	let data = 0;
	const full = (/** @type {string} */ name, /** @type {string} */ within) => (name.startsWith('.') ? within + name : name);
	const lookup = (/** @type {number} */ line, /** @type {string} */ within) => (/** @type {string} */ name) => {
		const value = labels.get(full(name, within));
		if (value === undefined) throw new X86Error('unknown', line, name);
		return value;
	};
	source.split('\n').forEach((raw, i) => {
		const line = i + 1;
		let text = uncomment(raw).trim();
		if (!text) return;
		const directive = /^(section|segment|global|extern|default|bits)\b\s*(.*)$/i.exec(text);
		if (directive) {
			if (/^(section|segment)$/i.test(directive[1])) {
				section = directive[2].trim().split(/\s/)[0].toLowerCase();
				if (!['.text', '.data', '.bss', '.rodata'].includes(section)) throw new X86Error('section', line, directive[2]);
			}
			return;
		}
		const define = (/** @type {string} */ name, /** @type {bigint} */ value) => {
			if (!/^[\p{L}_.][\p{L}\d_.]*$/u.test(name) || NAMES.has(name.toLowerCase()) || operandsOf(name.toLowerCase()) || Object.hasOwn(SIZES, name.toLowerCase())) throw new X86Error('label', line, name);
			if (!name.startsWith('.')) scope = name;
			if (labels.has(full(name, scope))) throw new X86Error('repeated', line, name);
			labels.set(full(name, scope), value);
		};
		const here = () => (section === '.text' ? TEXT + BigInt(code.length * 4) : DATA + BigInt(data));
		const constant = /^(\S+)\s+equ\s+(.+)$/i.exec(text);
		if (constant) {
			const before = scope;
			const { base, index, value } = expression(constant[2], line, lookup(line, scope), here());
			if (base || index) throw new X86Error('expression', line, constant[2]);
			define(constant[1], value);
			scope = before;
			return;
		}
		const named = /^([\p{L}_.][\p{L}\d_.]*)\s*(?::|(?=\s+(?:d[bwdq]|res[bwdq]|times)\b))/iu.exec(text);
		let name = '';
		if (named && !operandsOf(named[1].toLowerCase())) {
			name = named[1];
			define(name, here());
			text = text.slice(named[0].length).trim();
			if (!text) return;
		}
		const [, word, rest] = /** @type {RegExpExecArray} */ (/^(\S+)\s*(.*)$/s.exec(text));
		const lower = word.toLowerCase();
		if (section === '.text') {
			if (Object.hasOwn(DEFINE, lower) || Object.hasOwn(RESERVE, lower)) throw new X86Error('data-in-text', line, word);
			const counts = operandsOf(lower);
			if (!counts) throw new X86Error('instruction', line, word);
			code.push({ line, name: lower, rest, text, scope });
			return;
		}
		let times = 1;
		let [kind, list] = [lower, rest];
		if (kind === 'times') {
			const m = /^(.+?)\s+(d[bwdq]|res[bwdq])\s+(.*)$/is.exec(rest);
			const n = m && expression(m[1], line, lookup(line, scope)).value;
			if (!m || n === null || n < 0n || n > 65536n) throw new X86Error('expression', line, rest);
			[times, kind, list] = [Number(n), m[2].toLowerCase(), m[3]];
		}
		const at = data;
		if (Object.hasOwn(RESERVE, kind)) {
			const n = expression(list, line, lookup(line, scope)).value;
			if (n < 0n || n > 65536n) throw new X86Error('range', line, list);
			data += RESERVE[kind] * Number(n) * times;
			places.push({ name, at: DATA + BigInt(at), size: RESERVE[kind], count: Number(n) * times });
		} else if (Object.hasOwn(DEFINE, kind)) {
			if (section === '.bss') throw new X86Error('data-in-bss', line, word);
			const size = DEFINE[kind];
			const items = split(list);
			if (items.some((item) => !item)) throw new X86Error('operands', line, word);
			const expanded = items.flatMap((item) => {
				const s = /^(["'`])(.*)\1$/su.exec(item);
				if (!s || (size !== 1 && new TextEncoder().encode(s[2]).length <= size)) return [item];
				if (size !== 1) throw new X86Error('string', line, item);
				return [...new TextEncoder().encode(s[2])].map(String);
			});
			for (let n = 0; n < times; n++) {
				values.push({ line, size, items: expanded, at: data });
				data += size * expanded.length;
			}
			places.push({ name, at: DATA + BigInt(at), size, count: expanded.length * times });
		} else throw new X86Error(operandsOf(kind) ? 'code-in-data' : 'instruction', line, word);
	});
	if (data > 1 << 20) throw new X86Error('range', 1, String(data));

	const bytes = Array(data).fill(0);
	for (const { line, size, items, at } of values) {
		items.forEach((item, i) => {
			const { base, index, value } = expression(item, line, lookup(line, ''));
			if (base || index) throw new X86Error('expression', line, item);
			const bits = BigInt(size * 8);
			if (value >= 1n << bits || value < -(1n << (bits - 1n))) throw new X86Error('range', line, item);
			for (let k = 0; k < size; k++) bytes[at + i * size + k] = Number((value >> BigInt(8 * k)) & 255n);
		});
	}
	const program = code.map(({ line, name, rest, text, scope: within }) => {
		const args = rest ? split(rest).map((a) => operand(a, line, lookup(line, within))) : [];
		const instruction = { name, args, line, text };
		check(instruction);
		return instruction;
	});
	return { code: program, bytes, size: data, labels, places };
}

/** @param {string} text @param {number} line @param {(name: string) => bigint} symbol @returns {Operand} */
function operand(text, line, symbol) {
	if (!text) throw new X86Error('operands', line);
	const register = NAMES.get(text.toLowerCase());
	if (register) return { kind: 'reg', name: text.toLowerCase(), ...register };
	const m = /^(?:(byte|word|dword|qword)\s*(ptr\b)?\s*)?\[(.*)\]$/is.exec(text);
	if (m) {
		if (m[2]) throw new X86Error('ptr', line, text);
		const { base, index, scale, value } = expression(m[3].replace(/^\s*rel\s+/i, ''), line, symbol);
		return { kind: 'mem', size: m[1] ? SIZES[m[1].toLowerCase()] : 0, base, index, scale, value };
	}
	const { base, index, value } = expression(text.replace(/^(?:byte|word|dword|qword|short|near)\s+/i, ''), line, symbol);
	if (base || index) throw new X86Error('expression', line, text);
	return { kind: 'imm', value };
}

/** Comprueba los operandos y deduce el tamaño de los que están en memoria. @param {Instruction} instruction */
function check({ name, args, line }) {
	const fail = (/** @type {string} */ code, detail = name) => {
		throw new X86Error(code, line, detail);
	};
	if (!operandsOf(name)?.includes(args.length)) fail('operands');
	const [a, b, c] = args;
	const jump = /^j|^call$|^loop$/.test(name);
	if (jump) {
		if (a.kind === 'mem' && !a.size) a.size = 8;
		if (a.kind !== 'imm' && (!/^(jmp|call)$/.test(name) || a.size !== 8)) fail('target');
		return;
	}
	if (args.filter((x) => x.kind === 'mem').length > 1) fail('two-memory');
	if (a?.kind === 'imm' && name !== 'push') fail('destination');
	if (name === 'lea') {
		if (a.kind !== 'reg' || b.kind !== 'mem' || a.size === 1) fail('lea');
		return;
	}
	if (/^mov(zx|sx|sxd)$/.test(name)) {
		if (a.kind !== 'reg') fail('destination');
		if (b.kind === 'imm') fail('operand-kind');
		if (b.kind === 'mem' && !b.size) name === 'movsxd' ? (b.size = 4) : fail('size');
		const [to, from] = [/** @type {Register} */ (a).size, /** @type {Register} */ (b).size];
		if (name === 'movsxd' ? to !== 8 || from !== 4 : from >= to || from === 4) fail('extend');
		return;
	}
	if (/^set/.test(name)) {
		if (a.kind === 'mem' && !a.size) a.size = 1;
		if (/** @type {Register} */ (a).size !== 1) fail('one-byte');
		return;
	}
	if (/^(shl|sal|shr|sar|rol|ror)$/.test(name)) {
		if (a.kind === 'mem' && !a.size) fail('size');
		if (!(b.kind === 'imm' ? b.value >= 0n && b.value < 256n : b.kind === 'reg' && b.name === 'cl')) fail('shift');
		return;
	}
	if (/^(push|pop)$/.test(name)) {
		if (a.kind === 'mem' && !a.size) fail('size');
		if (a.kind !== 'imm' && a.size !== 8) fail('stack-size');
		if (a.kind === 'imm' && a.value !== BigInt.asIntN(32, a.value)) fail('range', String(a.value));
		return;
	}
	if (/^(imul|cmov.*)$/.test(name) && args.length > 1) {
		if (a.kind !== 'reg') fail('destination');
		if (/** @type {Register} */ (a).size === 1) fail('extend');
		if (/^cmov/.test(name) && b.kind === 'imm') fail('operand-kind');
		if (args.length === 3 && (b.kind === 'imm' || c.kind !== 'imm')) fail('operand-kind');
	}
	if (/^(xchg|test)$/.test(name) && b.kind === 'imm' && name === 'xchg') fail('operand-kind');
	const size = args.map((x) => (x.kind === 'imm' ? 0 : x.size)).find(Boolean) ?? 0;
	if (args.length && !size) fail('size');
	for (const x of args) {
		if (x.kind === 'mem' && !x.size) x.size = size;
		if (x.kind !== 'imm' && x.size !== size) fail('sizes');
		if (x.kind === 'imm') {
			const wide = name === 'mov' && a.kind === 'reg' && size === 8;
			const bits = BigInt(8 * (wide ? 8 : Math.min(size, 4)));
			const top = size === 8 && !wide ? 1n << (bits - 1n) : 1n << bits;
			// 0xFFFFFFFFFFFFFFF0 es −16: cabe en 32 bits con signo.
			if (size === 8 && !wide && x.value > 0n && x.value < 1n << 64n && BigInt.asIntN(64, x.value) >= -top) x.value = BigInt.asIntN(64, x.value);
			if (x.value >= top || x.value < -(1n << (bits - 1n))) fail('range', String(x.value));
		}
	}
}

export class X86 {
	/**
	 * @param {Program} program
	 * @param {{ input?: string; loose?: boolean; extra?: number }} [options] `loose`: al pasar de la última instrucción, acaba
	 *   (para probar unas líneas sueltas); `extra`, cuántos bytes hay en `BUFFERS`.
	 */
	constructor(program, { input = '', loose = false, extra = 0 } = {}) {
		this.loose = loose;
		this.extra = new Uint8Array(extra);
		this.program = program;
		/** @type {Record<string, bigint>} */
		this.registers = Object.fromEntries(REGISTERS.map((name) => [name, 0n]));
		this.registers.rsp = STACK_TOP - 0x100n;
		/** @type {Record<string, number>} */
		this.flags = Object.fromEntries(FLAGS.map((name) => [name, 0]));
		/** @type {Set<string>} */
		this.undefinedFlags = new Set();
		this.data = Uint8Array.from(program.bytes);
		this.stack = new Uint8Array(Number(STACK_SIZE));
		this.rip = program.labels.get('_start') ?? program.labels.get('main') ?? TEXT;
		this.halted = false;
		this.exit = 0;
		this.steps = 0;
		this.output = '';
		this.input = [...new TextEncoder().encode(input)];
		/** Lo que cambió en la última instrucción. @type {Set<string>} */
		this.changed = new Set();
	}

	get current() {
		const i = this.rip - TEXT;
		return i >= 0n && i % 4n === 0n ? this.program.code[Number(i / 4n)] : undefined;
	}

	/** @param {string} code @param {string} [detail] @returns {never} */
	fail(code, detail) {
		throw new X86Error(code, this.line, detail);
	}
	line = 0;

	/** Dónde está un trozo de memoria. @param {bigint} at @param {number} size @returns {[Uint8Array, number]} */
	place(at, size) {
		const end = BigInt(size);
		if (at >= DATA && at + end <= DATA + BigInt(this.data.length)) return [this.data, Number(at - DATA)];
		if (at >= STACK_TOP - STACK_SIZE && at + end <= STACK_TOP) return [this.stack, Number(at - STACK_TOP + STACK_SIZE)];
		if (at >= BUFFERS && at + end <= BUFFERS + BigInt(this.extra.length)) return [this.extra, Number(at - BUFFERS)];
		return this.fail('segfault', `0x${at.toString(16)}`);
	}

	/** @param {bigint} at @param {number} size */
	load(at, size) {
		const [bytes, i] = this.place(at, size);
		let value = 0n;
		for (let k = size - 1; k >= 0; k--) value = (value << 8n) | BigInt(bytes[i + k]);
		return value;
	}

	/** @param {bigint} at @param {number} size @param {bigint} value */
	store(at, size, value) {
		const [bytes, i] = this.place(at, size);
		for (let k = 0; k < size; k++) bytes[i + k] = Number((value >> BigInt(8 * k)) & 255n);
		this.changed.add(`m${at}`);
	}

	/** @param {Memory} m */
	address(m) {
		const at = m.value + (m.base ? this.registers[m.base] : 0n) + (m.index ? this.registers[m.index] * BigInt(m.scale) : 0n);
		return at & M64;
	}

	/** @param {Operand} x @param {number} [size] para un número, el tamaño al que se extiende */
	read(x, size = 8) {
		if (x.kind === 'imm') return x.value & mask(size);
		if (x.kind === 'mem') return this.load(this.address(x), x.size);
		return (this.registers[x.reg] >> x.shift) & mask(x.size);
	}

	/** @param {Operand} x @param {bigint} value */
	write(x, value) {
		if (x.kind === 'mem') return this.store(this.address(x), x.size, value & mask(x.size));
		if (x.kind !== 'reg') return;
		const bits = mask(x.size);
		// Escribir los 32 bits bajos pone a 0 los 32 altos; con 8 o 16, lo demás no cambia.
		this.registers[x.reg] = x.size >= 4 ? value & bits : (this.registers[x.reg] & ~(bits << x.shift)) | ((value & bits) << x.shift);
		this.changed.add(x.reg);
	}

	/** @param {Record<string, unknown>} values @param {string[]} [unknown] los que quedan sin definir */
	flag(values, unknown = []) {
		for (const [name, value] of Object.entries(values)) {
			this.flags[name] = value ? 1 : 0;
			this.undefinedFlags.delete(name);
			this.changed.add(name);
		}
		for (const name of unknown) this.undefinedFlags.add(name);
	}

	/** ZF, SF y PF de un resultado. @param {bigint} value @param {number} size */
	result(value, size) {
		const v = value & mask(size);
		let ones = 0;
		for (let b = v & 255n; b; b >>= 1n) ones += Number(b & 1n);
		return { zf: v === 0n, sf: (v >> BigInt(size * 8 - 1)) & 1n, pf: ones % 2 === 0 };
	}

	/** @param {bigint} value */
	push(value) {
		this.registers.rsp = (this.registers.rsp - 8n) & M64;
		this.store(this.registers.rsp, 8, value);
		this.changed.add('rsp');
	}

	pop() {
		const value = this.load(this.registers.rsp, 8);
		this.registers.rsp = (this.registers.rsp + 8n) & M64;
		this.changed.add('rsp');
		return value;
	}

	/** Ejecuta una instrucción. */
	step() {
		if (this.halted) return;
		const instruction = this.current;
		if (!instruction) this.fail('no-code');
		const { name, args, line } = /** @type {Instruction} */ (instruction);
		this.line = line;
		this.changed = new Set();
		this.rip += 4n;
		this.steps++;
		this.execute(name, args);
		if (this.rip === RETURN || (this.loose && this.rip === TEXT + BigInt(this.program.code.length * 4))) this.halted = true;
	}

	/** Hasta que acabe; como mucho, `limit` instrucciones. ¿Ha acabado? @param {number} [limit] */
	run(limit = 200000) {
		for (let i = 0; i < limit && !this.halted; i++) this.step();
		return this.halted;
	}

	/** Llama a una subrutina con sus parámetros, como lo haría C. @param {string} name @param {bigint[]} args */
	call(name, args) {
		const at = this.program.labels.get(name);
		if (at === undefined || at < TEXT || at >= DATA) throw new X86Error('missing', 0, name);
		args.slice(0, 6).forEach((value, i) => (this.registers[ARGUMENTS[i]] = value & M64));
		// Como pide el convenio, la pila está alineada a 16 justo antes del `call`.
		if (args.length > 6 && args.length % 2) this.registers.rsp -= 8n;
		for (const value of args.slice(6).reverse()) this.push(value & M64);
		this.push(RETURN);
		this.rip = at;
		this.changed = new Set();
	}

	/** @param {string} name @param {Operand[]} args */
	execute(name, args) {
		const [a, b, c] = args;
		const r = this.registers;
		const size = args.map((x) => (x.kind === 'imm' ? 0 : x.size)).find(Boolean) ?? 8;
		const bits = BigInt(size * 8);
		const top = (/** @type {bigint} */ v) => (v >> (bits - 1n)) & 1n;
		const jump = (/** @type {bigint} */ at) => {
			this.rip = at;
			this.changed.add('rip');
		};
		const conditional = /^(j|set|cmov)([a-z]+)$/.exec(name);
		if (conditional && name !== 'jmp' && condition(conditional[2])) {
			const yes = condition(conditional[2])(this.flags);
			if (conditional[1] === 'j') return void (yes && jump(this.read(a)));
			if (conditional[1] === 'set') return this.write(a, yes ? 1n : 0n);
			const value = this.read(b);
			return this.write(a, yes ? value : this.read(a));
		}
		switch (name) {
			case 'nop': return;
			case 'mov': return this.write(a, this.read(b, size));
			case 'movzx': return this.write(a, this.read(b));
			case 'movsx':
			case 'movsxd': return this.write(a, signed(this.read(b), /** @type {Register} */ (b).size));
			case 'lea': return this.write(a, this.address(/** @type {Memory} */ (b)));
			case 'xchg': {
				const [x, y] = [this.read(a), this.read(b)];
				this.write(a, y);
				return this.write(b, x);
			}
			case 'push': return this.push(this.read(a));
			case 'pop': return this.write(a, this.pop());
			case 'add':
			case 'adc':
			case 'sub':
			case 'sbb':
			case 'cmp': {
				const [x, y] = [this.read(a), this.read(b, size)];
				const carry = name === 'adc' || name === 'sbb' ? BigInt(this.flags.cf) : 0n;
				const plus = name.startsWith('ad');
				const full = plus ? x + y + carry : x - y - carry;
				const value = full & mask(size);
				this.flag({ ...this.result(value, size), cf: full < 0n || full > mask(size), of: plus ? top(~(x ^ y) & (x ^ value)) : top((x ^ y) & (x ^ value)) });
				return name === 'cmp' ? undefined : this.write(a, value);
			}
			case 'inc':
			case 'dec': {
				const value = (this.read(a) + (name === 'inc' ? 1n : -1n)) & mask(size);
				const edge = name === 'inc' ? 1n << (bits - 1n) : (1n << (bits - 1n)) - 1n;
				this.flag({ ...this.result(value, size), of: value === edge });
				return this.write(a, value);
			}
			case 'neg': {
				const x = this.read(a);
				const value = -x & mask(size);
				this.flag({ ...this.result(value, size), cf: x !== 0n, of: x === 1n << (bits - 1n) });
				return this.write(a, value);
			}
			case 'not': return this.write(a, ~this.read(a));
			case 'and':
			case 'or':
			case 'xor':
			case 'test': {
				const [x, y] = [this.read(a), this.read(b, size)];
				const value = name === 'or' ? x | y : name === 'xor' ? x ^ y : x & y;
				this.flag({ ...this.result(value, size), cf: 0, of: 0 });
				return name === 'test' ? undefined : this.write(a, value);
			}
			case 'shl':
			case 'sal':
			case 'shr':
			case 'sar':
			case 'rol':
			case 'ror': return this.shift(name, a, this.read(b, 1), size);
			case 'mul': return this.multiply(this.read(a), size, false);
			case 'imul': {
				if (!b) return this.multiply(this.read(a), size, true);
				const [x, y] = c ? [b, c] : [a, b];
				const full = signed(this.read(x), size) * signed(this.read(y, size), size);
				const over = full !== signed(full & mask(size), size);
				this.flag({ cf: over, of: over }, ['zf', 'sf', 'pf']);
				return this.write(a, full);
			}
			case 'div':
			case 'idiv': return this.divide(this.read(a), size, name === 'idiv');
			case 'cbw': return this.write(reg('ax'), signed(r.rax, 1));
			case 'cwde': return this.write(reg('eax'), signed(r.rax, 2));
			case 'cdqe': return this.write(reg('rax'), signed(r.rax, 4));
			case 'cwd': return this.write(reg('dx'), signed(r.rax, 2) >> 15n);
			case 'cdq': return this.write(reg('edx'), signed(r.rax, 4) >> 31n);
			case 'cqo': return this.write(reg('rdx'), signed(r.rax, 8) >> 63n);
			case 'jmp': return jump(this.read(a));
			case 'call': {
				const at = this.read(a);
				this.push(this.rip);
				return jump(at);
			}
			case 'ret': return jump(this.pop());
			case 'leave':
				this.write(reg('rsp'), r.rbp);
				return this.write(reg('rbp'), this.pop());
			case 'loop':
				this.write(reg('rcx'), r.rcx - 1n);
				return void (r.rcx && jump(this.read(a)));
			case 'syscall': return this.system();
			default: this.fail('instruction', name);
		}
	}

	/** @param {string} name @param {Operand} a @param {bigint} amount @param {number} size */
	shift(name, a, amount, size) {
		const bits = BigInt(size * 8);
		const n = amount & (size === 8 ? 63n : 31n);
		const x = this.read(a);
		// Sin desplazamiento no cambian los indicadores, pero con 32 bits el registro se escribe (y su mitad alta pasa a 0).
		if (!n) return this.write(a, x);
		const high = (/** @type {bigint} */ v) => (v >> (bits - 1n)) & 1n;
		if (name === 'rol' || name === 'ror') {
			const k = n % bits;
			const left = name === 'rol' ? k : (bits - k) % bits;
			const value = ((x << left) | (x >> (bits - left))) & mask(size);
			const cf = name === 'rol' ? value & 1n : high(value);
			const of = name === 'rol' ? high(value) ^ (value & 1n) : high(value) ^ ((value >> (bits - 2n)) & 1n);
			this.flag(n === 1n ? { cf, of } : { cf }, n === 1n ? [] : ['of']);
			return this.write(a, value);
		}
		const left = name === 'shl' || name === 'sal';
		const value = (left ? x << n : name === 'shr' ? x >> n : signed(x, size) >> n) & mask(size);
		const out = left ? (x >> (bits - n)) & 1n : name === 'sar' ? (signed(x, size) >> (n - 1n)) & 1n : (x >> (n - 1n)) & 1n;
		const beyond = n > bits || (n === bits && size < 4);
		const of = left ? high(value) ^ out : name === 'shr' ? high(x) : 0n;
		const unknown = [...(n === 1n ? [] : ['of']), ...(beyond && name !== 'sar' ? ['cf'] : [])];
		this.flag({ ...this.result(value, size), ...(unknown.includes('cf') ? {} : { cf: out }), ...(n === 1n ? { of } : {}) }, unknown);
		return this.write(a, value);
	}

	/** Un operando: el resultado, en RDX:RAX (o AX, con 8 bits). @param {bigint} x @param {number} size @param {boolean} sign */
	multiply(x, size, sign) {
		const rax = this.registers.rax & mask(size);
		const full = sign ? signed(rax, size) * signed(x, size) : rax * x;
		const over = sign ? full !== signed(full & mask(size), size) : full > mask(size);
		if (size === 1) this.write(reg('ax'), full);
		else {
			this.write(half('rax', size), full);
			this.write(half('rdx', size), full >> BigInt(size * 8));
		}
		this.flag({ cf: over, of: over }, ['zf', 'sf', 'pf']);
	}

	/** @param {bigint} x @param {number} size @param {boolean} sign */
	divide(x, size, sign) {
		if (x === 0n) this.fail('divide-zero');
		const bits = BigInt(size * 8);
		const { rax, rdx } = this.registers;
		const whole = size === 1 ? rax & mask(2) : ((rdx & mask(size)) << bits) | (rax & mask(size));
		const dividend = sign ? BigInt.asIntN(size * 16, whole) : whole;
		const divisor = sign ? signed(x, size) : x;
		const quotient = dividend / divisor;
		if (sign ? quotient !== signed(quotient, size) : quotient > mask(size)) this.fail('divide-range');
		const rest = dividend % divisor;
		if (size === 1) this.write(reg('ax'), ((rest & 255n) << 8n) | (quotient & 255n));
		else {
			this.write(half('rax', size), quotient);
			this.write(half('rdx', size), rest);
		}
		this.flag({}, [...FLAGS]);
	}

	system() {
		const { rax, rdi, rsi, rdx } = this.registers;
		this.registers.rcx = this.rip;
		this.registers.r11 = 0x202n;
		if (rax === 60n) {
			this.halted = true;
			this.exit = Number(rdi & 255n);
			return;
		}
		if (rax > 1n) this.fail('syscall', String(rax));
		if (rdx > 65536n) this.fail('range', String(rdx));
		const count = Number(rdx);
		if (rax === 1n) {
			if (rdi !== 1n && rdi !== 2n) this.fail('descriptor', String(rdi));
			const [bytes, i] = this.place(rsi, count);
			this.output += new TextDecoder().decode(bytes.slice(i, i + count));
			this.write(reg('rax'), rdx);
		} else {
			if (rdi !== 0n) this.fail('descriptor', String(rdi));
			const line = this.input.indexOf(10);
			const taken = this.input.splice(0, Math.min(count, line < 0 ? this.input.length : line + 1));
			const [bytes, i] = this.place(rsi, taken.length);
			bytes.set(taken, i);
			this.changed.add(`m${rsi}`);
			this.write(reg('rax'), BigInt(taken.length));
		}
	}
}

/** @param {string} name @returns {Register} */
const reg = (name) => ({ kind: 'reg', name, .../** @type {{ reg: string; size: number; shift: bigint }} */ (NAMES.get(name)) });
/** @param {string} name @param {number} size @returns {Register} */
const half = (name, size) => ({ kind: 'reg', name, reg: name, size, shift: 0n });

/** El valor de un registro, por cualquiera de sus nombres. @param {X86} cpu @param {string} name */
export const valueOf = (cpu, name) => cpu.read(reg(name));

/**
 * @typedef {{ db: number[] } | { dw: number[] } | { dd: number[] } | { dq: (number | string)[] } | { txt: string }} Buffer
 * @typedef {number | string | { int: number } | Buffer} Argument un número de 64 bits (con comillas, si es muy grande), uno de 32, o un puntero a unos datos
 * @typedef {{
 *   args?: Argument[]; registros?: Record<string, number | string>; datos?: Record<string, number | number[]>; entrada?: string;
 *   espera: { devuelve?: number | string; args?: Record<string, Buffer>; registros?: Record<string, number | string>; datos?: Record<string, number | number[]>; salida?: string; codigo?: number };
 * }} Case
 * @typedef {{ name?: string; returns?: number; max?: number; without?: string[]; needs?: string[]; limit?: number }} Rules
 */
const UNIT = /** @type {Record<string, number>} */ ({ db: 1, dw: 2, dd: 4, dq: 8, txt: 1 });
/** Los valores de unos datos. @param {Buffer} buffer @returns {[number, bigint[]]} */
const unpack = (buffer) => {
	const [[kind, list]] = Object.entries(buffer);
	return [UNIT[kind], kind === 'txt' ? [...new TextEncoder().encode(list), 0].map(BigInt) : list.map(BigInt)];
};
/** Lo que hay en los registros al empezar, para que se note si se usa uno sin darle valor. */
const NOISE = 0x1234567800n;
const FILL = 0x5a;

/** Prepara el procesador para un caso. @param {Program} program @param {Case} example @param {Rules} [rules] */
export function prepare(program, example, { name } = {}) {
	const loose = !name && !program.labels.has('_start');
	const args = example.args ?? [];
	const isBuffer = (/** @type {Argument} */ a) => typeof a === 'object' && !('int' in a);
	const room = (/** @type {Argument} */ a) => {
		if (!isBuffer(a)) return 0;
		const [size, list] = unpack(/** @type {Buffer} */ (a));
		// Detrás de cada uno, 16 bytes con un valor cualquiera: se nota si se lee o se escribe fuera.
		return ((size * list.length + 7) & ~7) + 16;
	};
	const cpu = new X86(program, { input: example.entrada, loose, extra: args.reduce((/** @type {number} */ n, a) => n + room(a), 0) });
	REGISTERS.forEach((reg, i) => reg !== 'rsp' && (cpu.registers[reg] = NOISE + BigInt(i)));
	if (!name) for (const reg of REGISTERS) if (reg !== 'rsp') cpu.registers[reg] = 0n;
	cpu.extra.fill(FILL);
	let next = BUFFERS;
	/** @type {[number, number][]} */
	const gaps = [];
	/** @type {(bigint | null)[]} */
	const pointers = [];
	const values = args.map((a) => {
		pointers.push(null);
		if (typeof a !== 'object') return BigInt(a);
		if ('int' in a) return BigInt(a.int) & mask(4);
		const at = next;
		const [size, list] = unpack(a);
		list.forEach((v, k) => cpu.store(at + BigInt(k * size), size, v & mask(size)));
		const from = Number(at - BUFFERS) + list.length * size;
		next += BigInt(room(a));
		gaps.push([from, Number(next - BUFFERS)]);
		pointers[pointers.length - 1] = at;
		return at;
	});
	for (const [label, value] of Object.entries(example.datos ?? {})) {
		const { at, size } = placeOf(program, label);
		[value].flat().forEach((v, k) => cpu.store(at + BigInt(k * size), size, BigInt(v) & mask(size)));
	}
	for (const [reg, value] of Object.entries(example.registros ?? {})) cpu.write(register(reg), BigInt(value));
	if (name) cpu.call(name, values);
	cpu.changed = new Set();
	return { cpu, pointers, gaps, start: { ...cpu.registers } };
}

/** @param {string} name */
const register = (name) => reg(name.toLowerCase());
/** @param {Program} program @param {string} name */
function placeOf(program, name) {
	const place = program.places.find((p) => p.name === name);
	if (!place) throw new X86Error('missing', 0, name);
	return place;
}

/**
 * Corrige un programa, una subrutina (`name`) o unas líneas sueltas: lo ejecuta con cada caso y mira el resultado, los
 * registros que hay que conservar y la pila. Lanza `X86Error` si no se puede traducir.
 * @param {string} source @param {Case[]} cases @param {Rules} [rules]
 */
export function checkCode(source, cases, rules = {}) {
	const { name, returns = 8, max, without = [], needs = [], limit = 200000 } = rules;
	const program = assemble(source);
	const used = program.code.map((i) => i.name);
	let passed = 0;
	/** @type {{ reason: string; case: number; name?: string; got?: string; wanted?: string; line?: number; detail?: string } | null} */
	let failure = null;
	const one = (/** @type {Case} */ example, /** @type {number} */ i) => {
		/** @param {string} reason @param {object} [more] */
		const bad = (reason, more = {}) => ({ reason, case: i, ...more });
		const { cpu, pointers, gaps, start } = prepare(program, example, rules);
		try {
			if (!cpu.run(limit)) return bad('endless');
		} catch (error) {
			if (!(error instanceof X86Error)) throw error;
			return bad(`error.${error.code}`, { line: error.line, detail: error.detail });
		}
		if (name) {
			if (cpu.registers.rsp !== (start.rsp + 8n)) return bad('stack');
			const lost = PRESERVED.find((r) => cpu.registers[r] !== start[r]);
			if (lost) return bad('preserved', { name: lost });
		}
		if (gaps.some(([from, to]) => cpu.extra.subarray(from, to).some((byte) => byte !== FILL))) return bad('outside');
		const { devuelve, args = {}, registros = {}, datos = {}, salida, codigo } = example.espera;
		/** @param {string} label @param {bigint} got @param {bigint} wanted @param {number} size */
		const same = (label, got, wanted, size) => ((got & mask(size)) === (wanted & mask(size)) ? null : bad('result', { name: label, got: String(signed(got, size)), wanted: String(wanted) }));
		if (devuelve !== undefined) {
			const wrong = same(returns === 8 ? 'rax' : returns === 4 ? 'eax' : 'al', cpu.registers.rax, BigInt(devuelve), returns);
			if (wrong) return wrong;
		}
		for (const [r, value] of Object.entries(registros)) {
			const wrong = same(r, valueOf(cpu, r.toLowerCase()), BigInt(value), register(r).size);
			if (wrong) return wrong;
		}
		/** @param {string} label @param {bigint} at @param {number} size @param {bigint[]} wanted */
		const list = (label, at, size, wanted) => {
			const got = wanted.map((_, k) => cpu.load(at + BigInt(k * size), size));
			return got.every((v, k) => v === (wanted[k] & mask(size))) ? null : bad('result', { name: label, got: got.map((v) => signed(v, size)).join(', '), wanted: wanted.join(', ') });
		};
		for (const [k, buffer] of Object.entries(args)) {
			const [size, wanted] = unpack(buffer);
			const wrong = list(`[${ARGUMENTS[Number(k)]}]`, /** @type {bigint} */ (pointers[Number(k)]), size, wanted);
			if (wrong) return wrong;
		}
		for (const [label, value] of Object.entries(datos)) {
			const { at, size } = placeOf(program, label);
			const wrong = list(label, at, size, [value].flat().map(BigInt));
			if (wrong) return wrong;
		}
		if (salida !== undefined && cpu.output !== salida) return bad('output', { got: cpu.output, wanted: salida });
		if (codigo !== undefined && cpu.exit !== codigo) return bad('exit', { got: String(cpu.exit), wanted: String(codigo) });
		return null;
	};
	cases.forEach((example, i) => {
		const wrong = one(example, i);
		if (wrong) failure ??= wrong;
		else passed++;
	});
	if (failure) return { correct: false, score: passed / cases.length / 2, .../** @type {object} */ (failure) };
	const banned = used.find((n) => without.includes(n));
	if (banned) return { correct: false, score: 0.5, reason: 'without', name: banned };
	const absent = needs.find((n) => !used.includes(n));
	if (absent) return { correct: false, score: 0.5, reason: 'needs', name: absent };
	if (max && used.length > max) return { correct: false, score: 0.5, reason: 'long', count: used.length };
	return { correct: true, score: 1 };
}

/** Los huecos de un código: `<<rax|eax>>`. @param {string} code @returns {(string | string[])[]} */
export const gapsOf = (code) => code.split(/(<<.+?>>)/).map((part) => (/^<<.+>>$/.test(part) ? part.slice(2, -2).split('|') : part));
const tidy = (/** @type {string} */ text) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ ?([,+*\-[\]():]) ?/g, '$1').replace(/\b0x0*(?=[\da-f])/g, '0x');

/**
 * Corrige los huecos de un código. Vale lo que coincide con una de las respuestas y, si hay casos, cualquier otra cosa con la
 * que el programa funcione.
 * @param {string} code @param {string[]} answers @param {Case[]} [cases] @param {Rules} [rules]
 */
export function checkGaps(code, answers, cases = [], rules = {}) {
	const parts = gapsOf(code);
	let i = 0;
	const right = parts.filter(Array.isArray).map((options, k) => options.some((o) => tidy(o) === tidy(answers[k] ?? '')));
	if (right.includes(false) && cases.length && answers.every((a) => a.trim() && !/[\n;]/.test(a))) {
		try {
			if (checkCode(parts.map((p) => (Array.isArray(p) ? answers[i++] : p)).join(''), cases, rules).correct) return right.map(() => true);
		} catch (error) {
			if (!(error instanceof X86Error)) throw error;
		}
	}
	return right;
}
