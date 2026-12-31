// @ts-check
// El simulador de x86-64 en la página (`X86.astro`): escribir un programa o una subrutina, ejecutarlo entero o paso a paso, y
// ver los registros, los indicadores, la pila y la memoria.
import { ARGUMENTS, assemble, BUFFERS, FLAGS, prepare, REGISTERS, signed, STACK_TOP, X86Error } from './x86.js';
import { textsOf } from './texts.js';

const LIMIT = 200000;
const hex = (/** @type {bigint} */ value, size = 8) => `0x${(value & ((1n << BigInt(size * 8)) - 1n)).toString(16).toUpperCase().padStart(size * 2, '0')}`;
const short = (/** @type {bigint} */ value) => `0x${value.toString(16).toUpperCase()}`;

/** El mensaje de un error. @param {ReturnType<typeof textsOf>} text @param {{ code: string; line?: number; detail?: string }} error */
export const explain = (text, { code, line, detail = '' }) => `${line ? text('x86.line', { line }) : ''}${text(`x86.error.${code}`, { detail })}`;

export class X86Simulator extends HTMLElement {
	text = textsOf(this);
	/** @type {import('./x86.js').Case[]} */
	cases = JSON.parse(this.dataset.cases ?? '[]');
	/** @type {import('./x86.js').X86 | null} */
	cpu = null;
	/** Donde empieza la pila: lo que hay por debajo es del programa. */
	bottom = 0n;

	/** @param {string} name @returns {HTMLElement} */
	part(name) {
		return /** @type {HTMLElement} */ (this.querySelector(`[data-part="${name}"]`));
	}

	get editor() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea[data-part="editor"]'));
	}

	connectedCallback() {
		this.addEventListener('click', (event) => {
			const button = /** @type {HTMLElement} */ (event.target).closest?.('button[data-run]');
			if (button instanceof HTMLElement) this.go(button.dataset.run ?? '');
		});
		this.editor.addEventListener('input', () => this.clear());
		this.editor.addEventListener('scroll', () => (this.part('lines').scrollTop = this.editor.scrollTop));
		const examples = this.querySelector('select[data-part="examples"]');
		if (examples instanceof HTMLSelectElement) examples.addEventListener('change', () => this.write(JSON.parse(this.dataset.examples ?? '[]')[Number(examples.value)]));
		this.querySelector('select[data-part="case"]')?.addEventListener('change', () => this.clear());
		this.querySelector('[data-part="input"]')?.addEventListener('input', () => this.clear());
		this.number();
	}

	clear() {
		this.cpu = null;
		this.part('state').hidden = true;
		this.say('');
		this.number();
	}

	/** Cambia el programa. @param {string} source */
	write(source) {
		this.editor.value = source;
		this.editor.dispatchEvent(new Event('input', { bubbles: true }));
	}

	/** Los números de línea; la que toca, marcada. @param {number} [current] */
	number(current = 0) {
		this.part('lines').replaceChildren(
			...this.editor.value.split('\n').map((_, i) => {
				const line = document.createElement('span');
				line.textContent = `${i + 1}\n`;
				if (i + 1 === current) line.dataset.current = '';
				return line;
			}),
		);
		if (current) {
			const height = this.editor.scrollHeight / Math.max(1, this.editor.value.split('\n').length);
			const at = (current - 1) * height;
			if (at < this.editor.scrollTop || at > this.editor.scrollTop + this.editor.clientHeight - 2 * height) this.editor.scrollTop = at - this.editor.clientHeight / 2;
		}
		this.part('lines').scrollTop = this.editor.scrollTop;
	}

	/** @param {string} message @param {boolean} [bad] */
	say(message, bad = false) {
		const box = this.part('message');
		box.textContent = message;
		box.dataset.result = bad ? 'wrong' : '';
	}

	load() {
		const chosen = this.querySelector('select[data-part="case"]');
		const input = this.querySelector('textarea[data-part="input"]');
		const example = this.cases[chosen instanceof HTMLSelectElement ? Number(chosen.value) : 0] ?? { espera: {} };
		const program = assemble(this.editor.value);
		if (!program.code.length) {
			this.clear();
			this.say(this.text('x86.empty'), true);
			return false;
		}
		const { cpu } = prepare(program, input instanceof HTMLTextAreaElement ? { ...example, entrada: input.value } : example, { name: this.dataset.name });
		this.cpu = cpu;
		this.bottom = cpu.registers.rsp + (this.dataset.name ? 8n : 0n);
		return true;
	}

	/** @param {string} action */
	go(action) {
		try {
			if (action === 'reset' || !this.cpu || this.cpu.halted) {
				if (!this.load()) return;
				if (action !== 'run') return this.show('x86.ready');
			}
			const cpu = /** @type {import('./x86.js').X86} */ (this.cpu);
			if (action === 'step') cpu.step();
			else {
				const done = cpu.run(LIMIT);
				cpu.changed = new Set();
				if (!done) {
					this.show('x86.next');
					return this.say(this.text('x86.endless', { steps: cpu.steps }), true);
				}
			}
			this.show('x86.next');
		} catch (error) {
			if (!(error instanceof X86Error)) throw error;
			if (this.cpu) this.show('x86.next');
			else this.part('state').hidden = true;
			this.cpu = null;
			this.number(error.line);
			this.say(explain(this.text, error), true);
		}
	}

	/** @param {string} key el mensaje, si no ha acabado */
	show(key) {
		const cpu = /** @type {import('./x86.js').X86} */ (this.cpu);
		const next = cpu.halted ? undefined : cpu.current;
		const exits = cpu.halted && cpu.program.labels.has('_start') && !this.dataset.name;
		if (cpu.halted) this.say(this.text(exits ? 'x86.exit' : 'x86.halted', { steps: cpu.steps, code: cpu.exit }));
		else if (next) this.say(this.text(key, { steps: cpu.steps, line: next.line, text: next.text.replace(/\s+/g, ' ') }));
		this.number(next?.line);
		this.part('state').hidden = false;
		/** @param {(string | number)[]} cells @param {boolean} [changed] */
		const row = (cells, changed) => {
			const tr = document.createElement('tr');
			if (changed) tr.dataset.changed = '';
			cells.forEach((cell, i) => {
				const td = document.createElement(i ? 'td' : 'th');
				if (!i) td.setAttribute('scope', 'row');
				td.textContent = String(cell);
				tr.append(td);
			});
			return tr;
		};
		const { registers, changed, program } = cpu;
		this.part('registers').replaceChildren(...REGISTERS.map((name) => row([name, hex(registers[name]), String(signed(registers[name]))], changed.has(name))));
		this.part('flags').replaceChildren(...FLAGS.map((name) => row([name.toUpperCase(), cpu.undefinedFlags.has(name) ? '?' : cpu.flags[name]], changed.has(name))));

		const named = (/** @type {bigint} */ at) => ['rsp', 'rbp'].filter((r) => registers[r] === at).join(', ');
		/** @type {HTMLElement[]} */
		const stack = [];
		const from = registers.rsp & ~7n;
		for (let at = from; at < this.bottom && at + 8n <= STACK_TOP && stack.length < 64; at += 8n) stack.push(row([short(at), named(at), hex(cpu.load(at, 8)), String(signed(cpu.load(at, 8)))], changed.has(`m${at}`)));
		this.part('stack').replaceChildren(...stack);
		/** @type {HTMLElement | null} */ (this.part('stack').closest('table')).hidden = !stack.length;

		/** @type {HTMLElement[]} */
		const memory = [];
		const places = [...changed].flatMap((name) => (/^m\d/.test(name) ? [BigInt(name.slice(1))] : []));
		const touched = (/** @type {bigint} */ at, /** @type {number} */ size) => places.some((p) => p >= at && p < at + BigInt(size));
		const line = (/** @type {string} */ name, /** @type {bigint} */ at, /** @type {number} */ size, /** @type {number} */ count) => {
			// De ocho en ocho bytes si son letras; si no, un valor por fila.
			const each = size === 1 ? 8 : 1;
			for (let i = 0; i < count && memory.length < 200; i += each) {
				const here = at + BigInt(i * size);
				const values = Array.from({ length: Math.min(each, count - i) }, (_, k) => cpu.load(here + BigInt(k * size), size));
				const letters = values.map((v) => (v >= 32n && v < 127n ? String.fromCharCode(Number(v)) : '·')).join('');
				memory.push(row([short(here), i ? '' : name, size === 1 ? values.map((v) => v.toString(16).toUpperCase().padStart(2, '0')).join(' ') : hex(values[0], size), size === 1 ? letters : String(signed(values[0], size))], touched(here, size * values.length)));
			}
		};
		for (const { name, at, size, count } of program.places) line(name, at, size, count);
		const example = this.cases[Number(/** @type {HTMLSelectElement | null} */ (this.querySelector('select[data-part="case"]'))?.value ?? 0)];
		for (const { name, at, size, count } of buffersOf(example)) line(name, at, size, count);
		this.part('memory').replaceChildren(...memory);
		this.part('memory-box').hidden = !memory.length;
		const output = this.part('output');
		output.textContent = cpu.output;
		/** @type {HTMLElement} */ (output.parentElement).hidden = !cpu.output;
		const focus = this.part('memory').querySelector('[data-changed]');
		const frame = this.part('memory-box');
		if (focus instanceof HTMLElement && (focus.offsetTop < frame.scrollTop + 30 || focus.offsetTop > frame.scrollTop + frame.clientHeight - 30)) frame.scrollTop = focus.offsetTop - frame.clientHeight / 2;
	}
}

/** Dónde quedan los datos que recibe una subrutina, con el registro que apunta a ellos. @param {import('./x86.js').Case} [example] */
function buffersOf(example) {
	let at = BUFFERS;
	const size = { db: 1, dw: 2, dd: 4, dq: 8, txt: 1 };
	return (example?.args ?? []).flatMap((arg, i) => {
		if (typeof arg !== 'object' || 'int' in arg) return [];
		const [[kind, list]] = Object.entries(arg);
		const unit = size[/** @type {keyof typeof size} */ (kind)];
		const count = kind === 'txt' ? new TextEncoder().encode(list).length + 1 : list.length;
		const place = { name: `(${ARGUMENTS[i] ?? i})`, at, size: unit, count };
		at += BigInt(((unit * count + 7) & ~7) + 16);
		return [place];
	});
}
