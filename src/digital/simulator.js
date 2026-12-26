// @ts-check
// El simulador de Brote en la página (`Simulator.astro`): escribir un programa, ejecutarlo entero, por instrucciones o por
// ciclos, y ver los registros y la memoria.
import { AssemblyError, assemble, Cpu, disassemble, hex, signed } from './cpu.js';
import { textsOf } from './texts.js';

const LIMIT = 20000;

export class Simulator extends HTMLElement {
	text = textsOf(this);
	/** @type {Cpu | null} */
	cpu = null;
	/** @type {ReturnType<typeof assemble> | null} */
	program = null;
	steps = 0;

	/** @param {string} name @returns {HTMLElement} */
	part(name) {
		return /** @type {HTMLElement} */ (this.querySelector(`[data-part="${name}"]`));
	}

	get editor() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea'));
	}

	connectedCallback() {
		this.addEventListener('click', (event) => {
			const button = /** @type {HTMLElement} */ (event.target).closest?.('button[data-run]');
			if (button instanceof HTMLElement) this.go(button.dataset.run ?? '');
		});
		this.editor.addEventListener('input', () => {
			this.cpu = null;
			this.part('state').hidden = true;
			this.say('');
			this.number();
		});
		this.editor.addEventListener('scroll', () => (this.part('lines').scrollTop = this.editor.scrollTop));
		const examples = this.querySelector('select');
		examples?.addEventListener('change', () => this.write(JSON.parse(this.dataset.examples ?? '[]')[Number(examples.value)]));
		this.number();
	}

	/** Cambia el programa. @param {string} source */
	write(source) {
		this.editor.value = source;
		this.editor.dispatchEvent(new Event('input', { bubbles: true }));
	}

	/** Los números de línea, para encontrar la de un error. */
	number() {
		this.part('lines').textContent = this.editor.value.split('\n').map((_, i) => i + 1).join('\n');
	}

	/** @param {string} message @param {boolean} [bad] */
	say(message, bad = false) {
		const box = this.part('message');
		box.textContent = message;
		box.dataset.result = bad ? 'wrong' : '';
	}

	/** El mensaje de un error del ensamblador. @param {AssemblyError} error */
	explain(error) {
		return `${error.line ? this.text('cpu.line', { line: error.line }) : ''}${this.text(`cpu.error.${error.code}`, { detail: error.detail })}`;
	}

	load() {
		try {
			this.program = assemble(this.editor.value);
		} catch (error) {
			if (!(error instanceof AssemblyError)) throw error;
			this.cpu = null;
			this.part('state').hidden = true;
			this.say(this.explain(error), true);
			return false;
		}
		this.cpu = new Cpu(this.program.words);
		this.steps = 0;
		this.say(this.text('cpu.ready', { count: this.program.words.length }));
		return true;
	}

	/** @param {string} action */
	go(action) {
		if (action === 'reset' || !this.cpu || this.cpu.halted) {
			if (!this.load() || action === 'reset') return this.show();
		}
		const cpu = /** @type {Cpu} */ (this.cpu);
		if (action === 'cycle') {
			cpu.cycle();
			if (!cpu.phase || cpu.halted) this.steps++;
		} else if (action === 'step') {
			cpu.step();
			this.steps++;
		} else {
			let left = LIMIT;
			while (!cpu.halted && left--) {
				cpu.step();
				this.steps++;
			}
			cpu.changed = [];
			if (!cpu.halted) {
				this.say(this.text('cpu.endless', { steps: this.steps }), true);
				return this.show();
			}
		}
		this.say(cpu.halted ? this.text('cpu.halted', { steps: this.steps, cycles: cpu.cycles }) : this.text(`cpu.phase.${cpu.phase}`, { cycles: cpu.cycles, ir: disassemble(cpu.ir) }));
		this.show();
	}

	show() {
		const { cpu, program } = this;
		this.part('state').hidden = !cpu;
		if (!cpu || !program) return;
		/** @param {(string | number)[]} cells @param {{ changed?: boolean; current?: boolean }} [marks] */
		const row = (cells, { changed, current } = {}) => {
			const tr = document.createElement('tr');
			if (changed) tr.dataset.changed = '';
			if (current) tr.setAttribute('aria-current', 'step');
			cells.forEach((cell, i) => {
				const td = document.createElement(i ? 'td' : 'th');
				if (!i) td.setAttribute('scope', 'row');
				td.textContent = String(cell);
				tr.append(td);
			});
			return tr;
		};
		const is = (/** @type {string} */ name) => cpu.changed.includes(name);
		this.part('registers').replaceChildren(
			...cpu.registers.map((value, i) => row([`R${i}`, hex(value), signed(value)], { changed: is(`r${i}`) })),
			row(['PC', hex(cpu.pc, 2), cpu.pc], { changed: is('pc') }),
			row(['IR', hex(cpu.ir), cpu.cycles ? disassemble(cpu.ir) : ''], { changed: is('ir') }),
			row(['Z', '', cpu.z], { changed: is('z') }),
			row(['N', '', cpu.n], { changed: is('n') }),
		);
		const names = new Map(Object.entries(program.labels).map(([name, at]) => [at, name]));
		// Lo que ocupa el programa y, fuera de él, lo que haya cambiado.
		const used = cpu.memory.flatMap((value, at) => (at < program.words.length || value ? [at] : []));
		const memory = this.part('memory');
		memory.replaceChildren(
			...used.map((at) => {
				const word = cpu.memory[at];
				const code = at < program.words.length && !program.data.includes(at);
				return row([hex(at, 2), names.get(at) ?? '', hex(word), code ? disassemble(word) : signed(word)], { changed: is(`m${at}`), current: at === cpu.pc && !cpu.halted && cpu.phase === 0 });
			}),
		);
		const focus = memory.querySelector('[data-changed]') ?? memory.querySelector('[aria-current]');
		if (focus instanceof HTMLElement && memory.parentElement?.parentElement) {
			const box = memory.parentElement.parentElement;
			if (focus.offsetTop < box.scrollTop + 30 || focus.offsetTop > box.scrollTop + box.clientHeight - 30) box.scrollTop = focus.offsetTop - box.clientHeight / 2;
		}
	}
}
