// @ts-check
// Respuestas de los ejercicios con programas: los elementos que pide la tarjeta de toolkit, con `check()` y
// `reveal()`. El mensaje sale un momento después, cuando llegan los textos.
import { checkGaps, checkOutput, checkProgram, run, visible } from '../exercises/check.js';
import { describe } from '../language/index.js';
import { loadTexts } from './texts.js';

/** @typedef {import('../exercises/check.js').Language} Language */

class ProgramAnswer extends HTMLElement {
	language = /** @type {Language} */ (this.dataset.language);
	source = this.dataset.source ?? '';
	/** Cuenta los mensajes: uno que llega tarde ya no se enseña. */
	turn = 0;

	connectedCallback() {
		loadTexts();
		this.addEventListener('input', () => this.say(null));
	}

	/** @param {((t: (key: string) => string) => string) | null} message */
	async say(message) {
		const turn = ++this.turn;
		const place = /** @type {HTMLElement} */ (this.querySelector('.ejercicio-mensaje'));
		place.textContent = '';
		if (!message) return;
		const texts = await loadTexts();
		if (turn === this.turn) place.textContent = message((key) => texts[key] ?? key);
	}
}

export class OutputAnswer extends ProgramAnswer {
	output = run(this.source, this.language, this.dataset.input).output;
	field = /** @type {HTMLTextAreaElement} */ (this.querySelector('textarea'));

	check() {
		if (!visible(this.field.value)) return null;
		const { correct, near, line } = checkOutput(this.field.value, this.output);
		this.say(correct ? null : (t) => (near ? t('programacion.exercise.near') : t('programacion.exercise.line').replace('{line}', String(line))));
		return { correct, score: correct ? 1 : 0 };
	}

	reveal() {
		this.say(null);
		this.field.value = visible(this.output);
		this.field.rows = Math.max(4, this.field.value.split('\n').length);
	}
}

export class GapsAnswer extends ProgramAnswer {
	/** @type {string[]} */
	solution = JSON.parse(this.dataset.solution ?? '[]');
	/** @type {string[]} */
	inputs = JSON.parse(this.dataset.inputs ?? '[""]');
	fields = [...this.querySelectorAll('input')];
	written = /** @type {HTMLElement} */ (this.querySelector('.ejercicio-salida'));

	connectedCallback() {
		super.connectedCallback();
		this.addEventListener('input', () => {
			this.written.hidden = true;
			this.fit();
		});
		this.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter') return;
			event.preventDefault();
			// Solo si "Comprobar" está a la vista: en un examen está oculto y no se corrige hasta entregar.
			const check = /** @type {HTMLButtonElement | null | undefined} */ (this.closest('csp-exercise')?.querySelector('[data-action="check"]'));
			if (check && check.offsetParent !== null) check.click();
		});
	}

	/** Cada hueco crece con lo que se escribe. */
	fit() {
		for (const field of this.fields) field.size = Math.max(8, field.value.length + 1);
	}

	check() {
		const answers = this.fields.map((field) => field.value.trim());
		if (answers.every((answer) => !answer)) return null;
		const { correct, error, output } = checkGaps({ source: this.source, language: this.language, answers, solution: this.solution, inputs: this.inputs });
		this.say(
			correct
				? null
				: (t) => (error ? t('programacion.exercise.error').replace('{line}', String(error.line)).replace('{message}', () => describe(error, t)) : t(`programacion.exercise.${output ? 'writes' : 'nothing'}`)),
		);
		this.written.hidden = !output;
		this.written.textContent = output ?? '';
		return { correct, score: correct ? 1 : 0 };
	}

	reveal() {
		this.say(null);
		this.written.hidden = true;
		this.fields.forEach((field, index) => (field.value = this.solution[index]));
		this.fit();
	}
}

/** El archivo que se descarga: el enunciado, los casos y lo escrito. @param {{ statement: string; code: string; cases: { input: string; output: string }[]; t: (key: string) => string }} data */
export function downloadable({ statement, code, cases, t }) {
	const clean = (/** @type {string} */ text) => text.replace(/\*\//g, '* /').replace(/`/g, '');
	const block = (/** @type {string} */ text) => (text.trim() ? text.trimEnd().split('\n') : ['-']).map((line) => `       ${line}`);
	const lines = [
		...clean(statement).split('\n'),
		'',
		...cases.flatMap(({ input, output }, index) => [`${t('download.case')} ${index + 1}`, `  ${t('case.input')}`, ...block(clean(input)), `  ${t('case.expected')}`, ...block(clean(output)), '']),
	];
	return `/*\n${lines.map((line) => ` * ${line}`.trimEnd()).join('\n')}\n */\n\n${code.trimEnd()}\n`;
}

export class ProgramFix extends ProgramAnswer {
	solution = this.dataset.solution ?? '';
	/** @type {string[]} */
	inputs = JSON.parse(this.dataset.inputs ?? '[""]');
	comparison = /** @type {HTMLElement} */ (this.querySelector('.ejercicio-comparacion'));

	get editor() {
		return /** @type {HTMLTextAreaElement} */ (this.querySelector('.programa-editor'));
	}

	connectedCallback() {
		super.connectedCallback();
		this.addEventListener('input', () => (this.comparison.hidden = true));
		this.querySelector('.ejercicio-descargar')?.addEventListener('click', () => this.download());
	}

	check() {
		const source = this.editor.value;
		// Sin tocar nada no hay respuesta.
		if (source.trim() === this.source.trim()) return null;
		const { correct, error, output, expected, input = '' } = checkProgram({ source, language: this.language, solution: this.solution, inputs: this.inputs });
		this.say(
			correct
				? null
				: (t) => (error ? t('programacion.exercise.error').replace('{line}', String(error.line)).replace('{message}', () => describe(error, t)) : t('programacion.exercise.case')),
		);
		this.comparison.hidden = correct || (Boolean(error) && !input.trim());
		const [given, mine, good] = this.comparison.querySelectorAll('pre');
		given.textContent = input.trimEnd();
		mine.textContent = output ?? '';
		good.textContent = expected ?? '';
		/** @type {HTMLElement} */ (given.parentElement).hidden = !input.trim();
		for (const place of [mine, good]) /** @type {HTMLElement} */ (place.parentElement).hidden = Boolean(error);
		return { correct, score: correct ? 1 : 0 };
	}

	reveal() {
		this.editor.value = this.solution;
		// El editor se vuelve a colorear con su propio aviso de cambio.
		this.editor.dispatchEvent(new Event('input', { bubbles: true }));
	}

	async download() {
		const texts = await loadTexts();
		const t = (/** @type {string} */ key) => texts[`programacion.exercise.${key}`];
		const cases = this.inputs.map((input) => ({ input, output: visible(run(this.solution, this.language, input).output) }));
		const text = downloadable({ statement: this.dataset.statement ?? '', code: this.editor.value, cases, t });
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([text], { type: 'text/x-csrc' }));
		link.download = `${(this.closest('csp-exercise')?.id ?? 'programa').replace(/^(ejercicio|pregunta)-/, '')}.c`;
		link.click();
		URL.revokeObjectURL(link.href);
	}
}
