// @ts-check
// En el navegador: la terminal de la página (`Terminal.astro`), el ejercicio de escribir una orden (`Command.astro`) y el de
// decir qué se muestra (`Output.astro`).
import { textsOf } from '../digital/texts.js';
import { HOME, newFiles } from './files.js';
import { checkOrder, runOrder, sameText } from './order.js';
import { Shell, ShellError } from './shell.js';

/** Lo que la terminal no entiende, explicado. @param {ReturnType<typeof textsOf>} text @param {unknown} error */
export function explain(text, error) {
	if (!(error instanceof ShellError)) throw error;
	return text(`error.${error.code}`, { detail: error.detail === 'end' ? text('error.end') : error.detail });
}

/** El campo crece con lo que se escribe. @param {HTMLTextAreaElement} field @param {number} least */
const fit = (field, least = 1) => (field.rows = Math.max(least, field.value.split('\n').length));

export class Terminal extends HTMLElement {
	text = textsOf(this);
	/** @type {string[]} */
	history = [];
	at = 0;
	shell = new Shell();

	/** @param {string} name */
	part(name) {
		return /** @type {HTMLElement} */ (this.querySelector(`[data-part="${name}"]`));
	}
	get field() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea'));
	}

	connectedCallback() {
		this.reset();
		this.field.addEventListener('input', () => fit(this.field));
		this.field.addEventListener('keydown', (event) => {
			if (event.isComposing) return;
			const several = this.field.value.includes('\n');
			if (event.key === 'Enter' && !event.shiftKey) this.go();
			else if (event.key === 'ArrowUp' && !several) this.recall(-1);
			else if (event.key === 'ArrowDown' && !several) this.recall(1);
			else if (event.key.toLowerCase() === 'l' && event.ctrlKey) this.part('log').replaceChildren();
			else return;
			event.preventDefault();
		});
		this.querySelector('[data-do="run"]')?.addEventListener('click', () => {
			this.go();
			this.field.focus();
		});
		this.querySelector('[data-do="reset"]')?.addEventListener('click', () => {
			this.reset();
			this.field.focus();
		});
	}

	reset() {
		this.shell = new Shell(newFiles(JSON.parse(this.dataset.files ?? '{}')));
		this.part('log').replaceChildren();
		this.prompt();
	}

	get where() {
		const { cwd } = this.shell;
		return `${cwd === HOME || cwd.startsWith(`${HOME}/`) ? `~${cwd.slice(HOME.length)}` : cwd}$`;
	}
	prompt() {
		this.part('prompt').textContent = this.where;
	}

	/** @param {number} step */
	recall(step) {
		this.at = Math.min(this.history.length, Math.max(0, this.at + step));
		this.field.value = this.history[this.at] ?? '';
		fit(this.field);
	}

	/** @param {string} text @param {string} [kind] */
	add(text, kind = '') {
		if (!text) return;
		const block = document.createElement('pre');
		block.textContent = text.replace(/\n$/, '');
		if (kind) block.className = kind;
		this.part('log').append(block);
	}

	go() {
		const source = this.field.value.trimEnd();
		if (!source.trim()) return;
		this.add(`${this.where} ${source}`, 'sis-escrito');
		if (this.history.at(-1) !== source) this.history.push(source);
		this.at = this.history.length;
		try {
			const { screen, exit } = this.shell.run(source);
			const cut = screen.lastIndexOf('\x1b[3J');
			if (cut >= 0) this.part('log').replaceChildren();
			this.add(cut < 0 ? screen : screen.slice(cut + 4));
			if (exit) this.add(this.text('terminal.exit'), 'sis-aviso');
		} catch (error) {
			this.add(explain(this.text, error), 'sis-aviso');
		}
		this.field.value = '';
		fit(this.field);
		this.prompt();
		this.part('log').scrollTop = this.part('log').scrollHeight;
	}
}

export class CommandAnswer extends HTMLElement {
	exercise = JSON.parse(this.dataset.exercise ?? '{}');
	text = textsOf(this);
	get field() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea'));
	}
	/** @param {string} name */
	part(name) {
		return /** @type {HTMLElement} */ (this.querySelector(`[data-part="${name}"]`));
	}

	connectedCallback() {
		const least = this.field.rows;
		this.field.addEventListener('input', () => {
			fit(this.field, least);
			this.part('screen').hidden = true;
			this.part('message').textContent = '';
		});
		this.querySelector('[data-try]')?.addEventListener('click', () => this.try());
		// En una orden, Intro la prueba; en un guion, cambia de línea.
		if (!this.exercise.order.guion) this.field.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
			event.preventDefault();
			this.try();
		});
	}

	try() {
		const source = this.field.value;
		if (!source.trim()) return;
		const screen = this.part('screen');
		try {
			const { runs } = runOrder(source, this.exercise.order);
			const text = runs.map((run) => (this.exercise.order.guion ? `$ ${run.line}\n${run.screen}` : run.screen)).map((t) => (t && !t.endsWith('\n') ? `${t}\n` : t)).join('');
			screen.textContent = text.replaceAll('\x1b[H\x1b[2J\x1b[3J', '');
			screen.hidden = !text;
			this.part('message').textContent = this.text(text ? 'command.done' : 'command.silent');
		} catch (error) {
			screen.hidden = true;
			this.part('message').textContent = explain(this.text, error);
		}
	}

	check() {
		const source = this.field.value;
		const { start, solution, order } = this.exercise;
		if (!source.trim() || source.trimEnd() === start) return null;
		try {
			const { correct, score, reason, detail, hidden } = checkOrder(source, solution, order);
			if (!reason) return { correct, score };
			const message = this.text(`command.${reason}${reason === 'output' && detail ? '.script' : ''}`, { detail: detail ?? '' });
			return { correct, score, message: hidden ? `${this.text('command.hidden')} ${message}` : message };
		} catch (error) {
			return { correct: false, score: 0, message: explain(this.text, error) };
		}
	}

	reveal() {
		this.field.value = this.exercise.solution;
		this.field.dispatchEvent(new Event('input', { bubbles: true }));
		this.try();
	}
}

export class ShownAnswer extends HTMLElement {
	get field() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea'));
	}
	check() {
		if (!this.field.value.trim()) return null;
		const correct = sameText(this.field.value, this.dataset.answer ?? '');
		return { correct, score: correct ? 1 : 0 };
	}
	reveal() {
		this.field.value = this.dataset.answer ?? '';
	}
}
