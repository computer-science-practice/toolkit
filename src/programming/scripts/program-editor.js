// @ts-check
// Lo que hace `Programa.astro` en la página: escribir, ejecutar y el paso a paso.
import { drawMemory } from '../figures/memory.js';
import { splitFiles } from '../language/files.js';
import { highlightLines } from '../language/highlight.js';
import { analyze, describe, execute } from '../language/index.js';
import { loadTexts } from './texts.js';

/** @typedef {'pseudocode' | 'c'} Language */

/** Cuántos pasos se guardan para verlos. */
const MAX_STEPS = 1000;

export class ProgramEditor extends HTMLElement {
	/** @type {Record<Language, string>} */
	sources = JSON.parse(this.dataset.sources ?? '{}');
	/** Lo escrito en cada lenguaje: al cambiar de uno a otro no se pierde. */
	written = { ...this.sources };
	language = /** @type {Language} */ (this.dataset.language);
	/** @type {Record<string, string>} */
	texts = {};
	/** La ejecución que se ve paso a paso. @type {import('../language/run.js').Result | null} */
	trace = null;
	step = 0;

	/** @template {Element} [T=HTMLElement] @param {string} selector @returns {T} */
	find(selector) {
		return /** @type {T} */ (/** @type {unknown} */ (this.querySelector(selector)));
	}

	connectedCallback() {
		this.editor = /** @type {HTMLTextAreaElement} */ (this.find('.programa-editor'));
		this.input = /** @type {HTMLTextAreaElement} */ (this.find('.programa-entrada textarea'));
		this.range = /** @type {HTMLInputElement} */ (this.find('input[type="range"]'));

		this.editor.addEventListener('input', () => this.changed());
		this.editor.addEventListener('keydown', (event) => this.key(event));
		this.input.addEventListener('input', () => this.clear());
		this.querySelectorAll('input[type="radio"]').forEach((radio) => radio.addEventListener('change', () => this.change(/** @type {Language} */ (/** @type {HTMLInputElement} */ (radio).value))));
		this.find('.programa-original').addEventListener('click', () => {
			this.editor.value = this.sources[this.language];
			this.changed();
			this.editor.focus();
		});
		this.find('.programa-ejecutar').addEventListener('click', () => this.run(false));
		this.find('.programa-pasos').addEventListener('click', () => this.run(true));
		this.find('.programa-cerrar').addEventListener('click', () => {
			this.clear();
			this.find('.programa-pasos').focus();
		});
		this.range.addEventListener('input', () => this.show(Number(this.range.value) - 1));
		this.querySelectorAll('[data-go]').forEach((button) =>
			button.addEventListener('click', () => {
				const last = (this.trace?.steps.length ?? 1) - 1;
				const go = /** @type {HTMLElement} */ (button).dataset.go;
				this.show(go === 'first' ? 0 : go === 'last' ? last : this.step + (go === 'next' ? 1 : -1));
			}),
		);
		this.querySelectorAll('[data-file]').forEach((button) =>
			button.addEventListener('click', () => {
				const file = splitFiles(this.editor.value)?.find(({ name }) => name === /** @type {HTMLElement} */ (button).dataset.file);
				if (!file) return;
				this.find('.programa-codigo').scrollTop = this.find('.programa-numeros').children[file.line - 1].offsetTop;
			}),
		);
		// El navegador puede haber guardado lo escrito al recargar la página.
		const chosen = /** @type {HTMLInputElement | null} */ (this.querySelector('input[type="radio"]:checked'));
		if (chosen && chosen.value !== this.language) this.change(/** @type {Language} */ (chosen.value));
		else this.changed();
	}

	/** Un texto de la interfaz, con sus huecos. @param {string} key @param {Record<string, string | number>} [details] */
	text(key, details = {}) {
		return (this.texts[`programacion.editor.${key}`] ?? '').replace(/\{(\w+)\}/g, (_, name) => String(details[name]));
	}

	// ── Escribir ──────────────────────────────────────────────────────────────────────────────────

	/** @param {Language} language */
	async change(language) {
		this.written[this.language] = this.editor.value;
		this.language = language;
		this.editor.value = this.written[language];
		this.changed();
		this.texts = await loadTexts();
		this.editor.setAttribute('aria-label', `${this.text('code')}: ${this.text(language)}`);
	}

	/** El programa ha cambiado: se vuelve a colorear, y lo que se veía de la ejecución ya no vale. */
	changed() {
		const source = this.editor.value;
		const lines = highlightLines(source, this.language);
		this.find('.programa-hoja code').innerHTML = lines.map((line) => `<span class="programa-linea">${line || ' '}</span>`).join('');
		this.find('.programa-numeros').replaceChildren(
			...lines.map((_, index) => {
				const number = document.createElement('span');
				number.textContent = String(index + 1);
				return number;
			}),
		);
		this.find('.programa-original').hidden = source === this.sources[this.language];
		this.find('.programa-teclado').hidden = this.language !== 'pseudocode';
		this.find('.programa-entrada').hidden = !/\b(read[A-Z]|scanf)/.test(source);
		this.clear();
	}

	/** Intro mantiene el sangrado de la línea. El tabulador no se toca: sirve para salir del editor con el teclado. @param {KeyboardEvent} event */
	key(event) {
		if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			this.run(false);
			return;
		}
		if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.isComposing) return;
		const { value, selectionStart, selectionEnd } = this.editor;
		const line = value.slice(value.lastIndexOf('\n', selectionStart - 1) + 1, selectionStart);
		const opens = this.language === 'c' ? /\{\s*$/ : /\b(then|do|else|record)\s*$|^\s*((algorithm|function|action)\b.*|var|const|type)\s*$/;
		const indent = /** @type {RegExpMatchArray} */ (line.match(/^[ \t]*/))[0] + (opens.test(line) ? '  ' : '');
		event.preventDefault();
		// `execCommand` es lo único que respeta el historial de deshacer.
		if (!document.execCommand('insertText', false, `\n${indent}`)) {
			this.editor.setRangeText(`\n${indent}`, selectionStart, selectionEnd, 'end');
			this.changed();
		}
	}

	// ── Ejecutar ──────────────────────────────────────────────────────────────────────────────────

	/** Quita lo que se ve de la última ejecución. */
	clear() {
		this.trace = null;
		this.classList.remove('programa-en-pasos');
		this.find('.programa-seguimiento').hidden = true;
		this.find('.programa-resultado').hidden = true;
		this.find('.programa-avisos').replaceChildren();
		this.querySelectorAll('[data-mark]').forEach((line) => line.removeAttribute('data-mark'));
	}

	/** Deja a la vista una línea del código, moviendo solo el código y no la página. @param {number} line */
	reveal(line) {
		const box = this.find('.programa-codigo');
		const target = /** @type {HTMLElement | undefined} */ (this.find('.programa-numeros').children[line - 1]);
		if (!target) return;
		const { offsetTop, offsetHeight } = target;
		const margin = offsetHeight * 2;
		if (offsetTop - margin < box.scrollTop) box.scrollTop = offsetTop - margin;
		else if (offsetTop + offsetHeight + margin > box.scrollTop + box.clientHeight) box.scrollTop = offsetTop + offsetHeight + margin - box.clientHeight;
	}

	/** Marca una línea en el número y en el código. @param {number} line @param {'error' | 'warning' | 'step'} mark */
	mark(line, mark) {
		for (const column of ['.programa-numeros', '.programa-hoja code']) this.find(column).children[line - 1]?.setAttribute('data-mark', mark);
	}

	/** @param {boolean} steps */
	async run(steps) {
		this.texts = await loadTexts();
		this.clear();
		const { program, errors, warnings } = analyze(this.editor.value, this.language);
		for (const warning of warnings) this.notice('warning', warning);
		for (const error of errors) this.notice('error', error);
		if (!program) return;
		const result = execute(program, { input: this.input.value, record: steps ? MAX_STEPS : 0 });
		if (steps && result.steps.length > 0) {
			this.trace = result;
			// Se esconde lo que no hace falta, para ver a la vez el código y las variables.
			this.classList.add('programa-en-pasos');
			this.range.max = String(result.steps.length);
			this.find('.programa-seguimiento').hidden = false;
			this.find('.programa-cortado').textContent = result.cut ? this.text('cut', { total: result.steps.length }) : '';
			this.show(0);
			return;
		}
		this.write(result.output);
		if (result.error) this.notice('error', result.error);
		for (const warning of result.warnings) this.notice('warning', warning);
	}

	/** @param {string} output @param {boolean} [partial] */
	write(output, partial = false) {
		const box = this.find('.programa-salida');
		this.find('.programa-resultado').hidden = false;
		box.textContent = output || (partial ? '' : this.text('output.empty'));
		box.classList.toggle('programa-vacia', output === '' && !partial);
	}

	/** @param {'error' | 'warning'} kind @param {import('../language/index.js').ProgramError} error @param {string} [extra] */
	notice(kind, error, extra = '') {
		this.mark(error.line, kind);
		const item = document.createElement('li');
		item.className = `programa-${kind} ${extra}`.trim();
		const title = document.createElement('button');
		title.type = 'button';
		title.textContent = this.text(kind, { line: error.line });
		title.addEventListener('click', () => this.goTo(error.line, error.column));
		const text = document.createElement('span');
		text.textContent = describe(error, (key) => this.texts[key]);
		item.append(title, ' ', text);
		this.find('.programa-avisos').append(item);
	}

	/** Pone el cursor donde está el problema. @param {number} line @param {number} column */
	goTo(line, column) {
		const before = this.editor.value.split('\n').slice(0, line - 1);
		const at = before.reduce((total, text) => total + text.length + 1, 0) + column - 1;
		this.editor.focus();
		this.editor.setSelectionRange(at, at);
	}

	// ── Paso a paso ───────────────────────────────────────────────────────────────────────────────

	/** @param {number} index */
	show(index) {
		if (!this.trace) return;
		const { steps, output, error, cut } = this.trace;
		const last = steps.length - 1;
		this.step = Math.min(Math.max(index, 0), last);
		const current = steps[this.step];
		const atEnd = this.step === last && !cut;
		const failed = atEnd ? error : null;

		this.range.value = String(this.step + 1);
		const position = this.text('position', { step: this.step + 1, total: steps.length });
		this.range.setAttribute('aria-valuetext', position);
		this.find('.programa-posicion').textContent = position;
		for (const [go, disabled] of /** @type {const} */ ([['first', this.step === 0], ['previous', this.step === 0], ['next', this.step === last], ['last', this.step === last]])) {
			const button = /** @type {HTMLButtonElement} */ (this.find(`[data-go="${go}"]`));
			// `aria-disabled` y no `disabled`: así el foco no se pierde al llegar a un extremo.
			button.setAttribute('aria-disabled', String(disabled));
		}

		this.querySelectorAll('[data-mark="step"], [data-mark="error"]').forEach((line) => line.removeAttribute('data-mark'));
		this.find('.programa-avisos').querySelectorAll('.programa-error').forEach((item) => item.remove());
		const line = failed ? failed.line : current.line;
		if (failed) this.notice('error', failed);
		else if (current.kind !== 'end') this.mark(line, 'step');
		// La memoria sin liberar solo se sabe al terminar.
		this.find('.programa-avisos').querySelectorAll('.programa-final').forEach((item) => item.remove());
		if (atEnd && !failed) for (const warning of this.trace.warnings) this.notice('warning', warning, 'programa-final');
		this.reveal(line);
		const state = failed ? 'failed' : current.kind === 'end' ? 'end' : current.kind === 'test' ? String(current.result) : 'at';
		this.find('.programa-estado').textContent = this.text(state, { line });

		const { memory } = current;
		const drawing = this.find('.programa-memoria');
		drawing.hidden = !memory;
		if (memory) {
			drawing.innerHTML = drawMemory(memory, document.documentElement.lang === 'en' ? 'en' : 'es', steps[this.step - 1]?.memory ?? null);
			this.find('table').hidden = true;
			this.find('.programa-sin-variables').hidden = true;
		} else {
			this.table(current.variables, steps[this.step - 1]?.variables ?? null);
		}
		// Si el programa se para a mitad de una línea, lo que haya escrito en ella también se ve.
		this.write(failed ? output : output.slice(0, current.output), true);
	}

	/** @param {import('../language/run.js').Step['variables']} variables @param {import('../language/run.js').Step['variables'] | null} before */
	table(variables, before) {
		const rows = variables.map(({ name, type, value }) => {
			const old = before?.find((variable) => variable.name === name);
			const changed = before !== null && value !== null && old?.value !== value;
			const row = document.createElement('tr');
			const header = document.createElement('th');
			header.scope = 'row';
			header.textContent = name;
			const typeCell = document.createElement('td');
			typeCell.textContent = type;
			const valueCell = document.createElement('td');
			valueCell.textContent = value ?? this.text('novalue');
			if (value === null) valueCell.className = 'programa-sin-valor';
			if (changed) {
				row.className = 'programa-cambia';
				const note = document.createElement('span');
				note.className = 'programa-nota';
				note.textContent = this.text('changed');
				valueCell.append(' ', note);
			}
			row.append(header, typeCell, valueCell);
			return row;
		});
		this.find('tbody').replaceChildren(...rows);
		this.find('table').hidden = rows.length === 0;
		this.find('.programa-sin-variables').hidden = rows.length > 0;
	}
}
