// @ts-check
// Brote, el procesador inventado para enseñar cómo funciona un computador. Palabras de 16 bits, 256 posiciones de memoria
// para instrucciones y datos, cuatro registros (R0 a R3) y dos indicadores: Z (el último resultado fue 0) y N (fue
// negativo). Cada instrucción ocupa una palabra: código (4 bits), dos registros (2 y 2) y un número o dirección (8).
//
//   0 HALT             5 ADD Rd, Rs       A SHR Rd
//   1 LOAD Rd, dir     6 SUB Rd, Rs       B LOAD Rd, [Rs]
//   2 STORE Rd, dir    7 AND Rd, Rs       C STORE Rd, [Rs]
//   3 SET Rd, n        8 OR Rd, Rs        D JMP dir
//   4 MOV Rd, Rs       9 NOT Rd           E JZ dir     F JN dir
//
// Z y N solo cambian con ADD, SUB, AND, OR, NOT y SHR. Cada instrucción tarda tres ciclos: búsqueda, descodificación y
// ejecución. En ensamblador, además, etiquetas (`bucle:`), datos (`DATA 18, 21`) y comentarios (`;`).

export const MEMORY = 256;
export const WORD = 0x10000;

/** Cómo se escribe cada instrucción: `d` y `s`, registros; `a`, dirección; `n`, constante; `p`, dirección en un registro. */
export const INSTRUCTIONS = /** @type {const} */ ([
	['HALT', ''], ['LOAD', 'da'], ['STORE', 'da'], ['SET', 'dn'], ['MOV', 'ds'], ['ADD', 'ds'], ['SUB', 'ds'], ['AND', 'ds'],
	['OR', 'ds'], ['NOT', 'd'], ['SHR', 'd'], ['LOAD', 'dp'], ['STORE', 'dp'], ['JMP', 'a'], ['JZ', 'a'], ['JN', 'a'],
]);
const NAMES = new Set([...INSTRUCTIONS.map(([name]) => name), 'DATA']);

export class AssemblyError extends Error {
	/** @param {string} code @param {number} line @param {string} [detail] */
	constructor(code, line, detail = '') {
		super(`${line}: ${code} ${detail}`);
		this.code = code;
		this.line = line;
		this.detail = detail;
	}
}

export const signed = (/** @type {number} */ word) => (word & 0x8000 ? word - WORD : word);
export const hex = (/** @type {number} */ value, digits = 4) => value.toString(16).toUpperCase().padStart(digits, '0');

/** @param {string} text */
function number(text) {
	const m = /^([+-]?)(?:0x([0-9a-f]+)|0b([01]+)|(\d[0-9a-f]*)h|(\d+))$/i.exec(text);
	if (!m) return null;
	const value = m[2] ? parseInt(m[2], 16) : m[3] ? parseInt(m[3], 2) : m[4] ? parseInt(m[4], 16) : parseInt(m[5], 10);
	return m[1] === '-' ? -value : value;
}

/**
 * Traduce un programa a las palabras de la memoria, desde la dirección 0. Lanza `AssemblyError`.
 * @param {string} source
 * @returns {{ words: number[]; lines: number[]; labels: Record<string, number>; data: number[] }} `lines`: de qué línea sale cada palabra; `data`: direcciones de datos.
 */
export function assemble(source) {
	/** @type {Map<string, number>} */
	const labels = new Map();
	/** @type {{ line: number; name: string; args: string[]; at: number }[]} */
	const items = [];
	let at = 0;
	source.split('\n').forEach((raw, i) => {
		const line = i + 1;
		let text = raw.replace(/;.*$/, '').trim();
		for (let m; (m = /^([^\s:,[\]]+)\s*:/.exec(text)); text = text.slice(m[0].length).trim()) {
			const label = m[1].toLowerCase();
			if (!/^[\p{L}_][\p{L}\d_]*$/u.test(label) || /^r\d+$/.test(label) || NAMES.has(label.toUpperCase())) throw new AssemblyError('label', line, m[1]);
			if (labels.has(label)) throw new AssemblyError('repeated', line, m[1]);
			labels.set(label, at);
		}
		if (!text) return;
		const [, name, rest] = /** @type {RegExpExecArray} */ (/^(\S+)\s*(.*)$/.exec(text));
		const args = rest ? rest.split(',').map((a) => a.trim()) : [];
		if (!NAMES.has(name.toUpperCase())) throw new AssemblyError('instruction', line, name);
		if (args.some((a) => !a)) throw new AssemblyError('arguments', line, name.toUpperCase());
		items.push({ line, name: name.toUpperCase(), args, at });
		at += name.toUpperCase() === 'DATA' ? args.length : 1;
	});
	if (at > MEMORY) throw new AssemblyError('memory', items.at(-1)?.line ?? 1);

	/** @type {number[]} */
	const words = [];
	/** @type {number[]} */
	const lines = [];
	/** @type {number[]} */
	const data = [];
	for (const { line, name, args } of items) {
		const register = (/** @type {string} */ a) => {
			const m = /^r([0-3])$/i.exec(a);
			if (!m) throw new AssemblyError('register', line, a);
			return Number(m[1]);
		};
		/** Un número o una etiqueta, entre `min` y `max`. @param {string} a @param {number} min @param {number} max */
		const value = (a, min, max) => {
			const n = number(a) ?? labels.get(a.toLowerCase());
			if (n === undefined) throw new AssemblyError(/^[\p{L}_]/u.test(a) && !/^r\d$/i.test(a) ? 'unknown' : 'number', line, a);
			if (n < min || n > max) throw new AssemblyError('range', line, `${a} (${min}…${max})`);
			return n;
		};
		if (name === 'DATA') {
			if (!args.length) throw new AssemblyError('arguments', line, name);
			for (const a of args) {
				data.push(words.length);
				words.push(value(a, -0x8000, 0xffff) & 0xffff);
				lines.push(line);
			}
			continue;
		}
		const pointer = args.length === 2 && /^\[.*\]$/.test(args[1]);
		const code = INSTRUCTIONS.findIndex(([n, shape]) => n === name && shape.includes('p') === pointer);
		if (code < 0) throw new AssemblyError('arguments', line, name);
		const shape = INSTRUCTIONS[code][1];
		if (args.length !== shape.length) throw new AssemblyError('arguments', line, name);
		let word = code << 12;
		[...shape].forEach((kind, i) => {
			const a = args[i];
			if (kind === 'd') word |= register(a) << 10;
			else if (kind === 's') word |= register(a) << 8;
			else if (kind === 'p') word |= register(a.slice(1, -1).trim()) << 8;
			else if (kind === 'a') word |= value(a, 0, MEMORY - 1);
			else word |= value(a, -128, 127) & 0xff;
		});
		words.push(word);
		lines.push(line);
	}
	return { words, lines, labels: Object.fromEntries(labels), data };
}

/** Los campos de una palabra leída como instrucción. @param {number} word */
export const decode = (word) => ({ code: word >> 12, d: (word >> 10) & 3, s: (word >> 8) & 3, low: word & 0xff, constant: (word & 0x7f) - (word & 0x80) });

/** Una palabra escrita en ensamblador, con la dirección en hexadecimal. @param {number} word */
export function disassemble(word) {
	const { code, d, s, low, constant } = decode(word);
	const [name, shape] = INSTRUCTIONS[code];
	const args = [...shape].map((kind) => ({ d: `R${d}`, s: `R${s}`, p: `[R${s}]`, a: `0x${hex(low, 2)}`, n: String(constant) })[kind]);
	return [name, args.join(', ')].filter(Boolean).join(' ');
}

export const PHASES = /** @type {const} */ (['busqueda', 'descodificacion', 'ejecucion']);

/** El procesador, con un programa en la memoria. */
export class Cpu {
	/** @param {number[]} words */
	constructor(words) {
		this.memory = Array.from({ length: MEMORY }, (_, i) => words[i] ?? 0);
		this.registers = [0, 0, 0, 0];
		this.pc = 0;
		this.ir = 0;
		this.z = 0;
		this.n = 0;
		this.phase = 0;
		this.cycles = 0;
		this.halted = false;
		/** Lo que cambió en el último ciclo, para resaltarlo. @type {string[]} */
		this.changed = [];
	}

	/** Un ciclo de reloj. */
	cycle() {
		if (this.halted) return;
		this.changed = [];
		this.cycles++;
		if (this.phase === 0) {
			this.ir = this.memory[this.pc];
			this.pc = (this.pc + 1) % MEMORY;
			this.changed = ['ir', 'pc'];
		} else if (this.phase === 2) this.execute();
		this.phase = (this.phase + 1) % 3;
	}

	/** Una instrucción entera (o lo que le quede a la que está a medias). */
	step() {
		/** @type {Set<string>} */
		const changed = new Set();
		do {
			this.cycle();
			for (const c of this.changed) changed.add(c);
		} while (this.phase && !this.halted);
		this.changed = [...changed];
	}

	/** Hasta que se pare; como mucho, `limit` instrucciones. ¿Se ha parado? @param {number} [limit] */
	run(limit = 20000) {
		for (let i = 0; i < limit && !this.halted; i++) this.step();
		return this.halted;
	}

	execute() {
		const { code, d, s, low, constant } = decode(this.ir);
		const r = this.registers;
		const write = (/** @type {number} */ value) => {
			r[d] = value & 0xffff;
			this.changed.push(`r${d}`);
		};
		const store = (/** @type {number} */ at) => {
			this.memory[at] = r[d];
			this.changed.push(`m${at}`);
		};
		const jump = (/** @type {unknown} */ yes) => {
			if (!yes) return;
			this.pc = low;
			this.changed.push('pc');
		};
		const alu = (/** @type {number} */ value) => {
			write(value);
			this.z = r[d] === 0 ? 1 : 0;
			this.n = r[d] >> 15;
			this.changed.push('z', 'n');
		};
		switch (code) {
			case 0: this.halted = true; break;
			case 1: write(this.memory[low]); break;
			case 2: store(low); break;
			case 3: write(constant); break;
			case 4: write(r[s]); break;
			case 5: alu(r[d] + r[s]); break;
			case 6: alu(r[d] - r[s]); break;
			case 7: alu(r[d] & r[s]); break;
			case 8: alu(r[d] | r[s]); break;
			case 9: alu(~r[d]); break;
			case 10: alu(signed(r[d]) >> 1); break;
			case 11: write(this.memory[r[s] % MEMORY]); break;
			case 12: store(r[s] % MEMORY); break;
			case 13: jump(true); break;
			case 14: jump(this.z); break;
			default: jump(this.n);
		}
	}
}

/**
 * Corrige un programa: lo ejecuta con los datos de cada caso y mira lo que queda en la memoria.
 * Los datos van por el nombre de su etiqueta; una lista llena posiciones seguidas.
 * @param {string} source
 * @param {{ datos?: Record<string, number | number[]>; espera: Record<string, number | number[]> }[]} cases
 * @param {{ limit?: number; max?: number }} [options] `max`: cuántas instrucciones puede tener el programa como mucho.
 * @returns {{ correct: boolean; score: number; reason?: 'result' | 'endless' | 'long'; case?: number; name?: string; got?: number[]; wanted?: number[]; count?: number }}
 */
export function checkProgram(source, cases, { limit = 20000, max } = {}) {
	const program = assemble(source);
	const at = (/** @type {string} */ name) => {
		const address = program.labels[name.toLowerCase()];
		if (address === undefined) throw new AssemblyError('missing', 0, name);
		return address;
	};
	let passed = 0;
	/** @type {any} */
	let failure = null;
	cases.forEach((example, i) => {
		const words = [...program.words];
		for (const [name, value] of Object.entries(example.datos ?? {})) [value].flat().forEach((v, k) => (words[at(name) + k] = v & 0xffff));
		const cpu = new Cpu(words);
		if (!cpu.run(limit)) return void (failure ??= { reason: 'endless', case: i });
		for (const [name, value] of Object.entries(example.espera)) {
			const wanted = [value].flat();
			const got = wanted.map((_, k) => signed(cpu.memory[at(name) + k]));
			if (got.some((v, k) => v !== wanted[k])) return void (failure ??= { reason: 'result', case: i, name, got, wanted });
		}
		passed++;
	});
	if (failure) return { correct: false, score: passed / cases.length / 2, ...failure };
	const count = program.words.length - program.data.length;
	if (max && count > max) return { correct: false, score: 0.5, reason: 'long', count };
	return { correct: true, score: 1 };
}
