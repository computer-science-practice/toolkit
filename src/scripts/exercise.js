// @ts-check
// Tarjeta de ejercicio (<csp-exercise>): comprobar, pistas una a una y solución.
//
// La respuesta es el elemento con `data-csp-answer`, que según el tipo ofrece:
//   check()  → null si aún no hay respuesta; si no, { correct, score } con score de 0 a 1 y, si quiere
//              decir qué falla, su propio `message`;
//   reveal() → muestra la respuesta correcta;
//   graded() → si lo tiene, lo que enseña al corregir un examen (lo que faltaba, por ejemplo).
// Cada comprobación lanza `csp:exercise` (con burbuja) con { correct, score, revealed }; el
// examen la usa para poner la nota.

/** @typedef {{ check(): { correct: boolean; score: number; message?: string } | null; reveal(): void; graded?(): void }} Answer */

class Exercise extends HTMLElement {
	/** @type {Record<string, string>} */
	messages = JSON.parse(this.dataset.messages ?? '{}');
	shownHints = 0;
	revealed = false;

	connectedCallback() {
		this.addEventListener('click', (event) => {
			const button = /** @type {HTMLElement} */ (event.target).closest?.('button[data-action]');
			if (!(button instanceof HTMLButtonElement) || !this.contains(button)) return;
			const action = button.dataset.action;
			if (action === 'check') this.check();
			else if (action === 'hint') this.hint(button);
			else if (action === 'solution') this.solution();
		});
		// Al cambiar la respuesta, el mensaje anterior ya no vale.
		this.addEventListener('input', () => this.say('', ''));
		this.updateHintButton();
	}

	/** @returns {Answer} */
	get answer() {
		return /** @type {any} */ (this.querySelector('[data-csp-answer]'));
	}

	check() {
		const result = this.answer.check();
		if (!result) return this.say(this.messages.empty, 'empty');
		this.say(result.correct ? this.messages.correct : (result.message ?? this.messages.incorrect), result.correct ? 'correct' : 'incorrect');
		if (result.correct) this.showExplanation();
		this.report({ correct: result.correct, score: result.score, revealed: this.revealed });
	}

	/** @param {HTMLButtonElement} button */
	hint(button) {
		const hints = [...this.querySelectorAll('.csp-exercise-hints > li')];
		const next = /** @type {HTMLElement | undefined} */ (hints[this.shownHints]);
		if (!next) return;
		next.hidden = false;
		this.shownHints += 1;
		this.updateHintButton();
		if (this.shownHints === hints.length) button.disabled = true;
	}

	updateHintButton() {
		const button = this.querySelector('button[data-action="hint"]');
		const total = this.querySelectorAll('.csp-exercise-hints > li').length;
		if (!button || total === 0) return;
		const next = Math.min(this.shownHints + 1, total);
		button.textContent = this.messages.hintCount.replace('{current}', String(next)).replace('{total}', String(total));
	}

	/**
	 * Corrección de examen: comprueba la respuesta (sin responder cuenta 0), dice el resultado,
	 * muestra la explicación y bloquea la respuesta. Devuelve la nota de 0 a 1.
	 */
	grade() {
		const result = this.answer.check();
		const score = result ? result.score : 0;
		if (!result) this.say(this.messages.unanswered, 'incorrect');
		else if (result.correct) this.say(this.messages.correct, 'correct');
		else if (score > 0) {
			this.say(this.messages.partial.replace('{percent}', String(Math.round(score * 100))), 'partial');
		} else this.say(this.messages.graded, 'incorrect');
		if (result?.message && !result.correct) this.say(`${this.querySelector('.csp-exercise-feedback')?.textContent} ${result.message}`, score > 0 ? 'partial' : 'incorrect');
		this.answer.graded?.();
		this.showExplanation();
		/** @type {HTMLElement} */ (/** @type {unknown} */ (this.answer)).inert = true;
		return score;
	}

	/** Los de escribir, al entregar un examen: enseñan el ejemplo y se quedan abiertos, para poder copiar la respuesta. */
	showExample() {
		this.answer.reveal();
		this.say(this.messages.revealed, 'revealed');
		this.showExplanation();
	}

	solution() {
		this.revealed = true;
		this.answer.reveal();
		this.say(this.messages.revealed, 'revealed');
		this.showExplanation();
		this.report({ correct: false, score: 0, revealed: true });
	}

	/** La explicación y los conceptos que practica: solo después de resolverlo. */
	showExplanation() {
		for (const selector of ['.csp-exercise-explanation', '.csp-exercise-concepts']) {
			const element = /** @type {HTMLElement | null} */ (this.querySelector(selector));
			if (element) element.hidden = false;
		}
	}

	/**
	 * @param {string} message
	 * @param {string} result
	 */
	say(message, result) {
		const feedback = /** @type {HTMLElement} */ (this.querySelector('.csp-exercise-feedback'));
		feedback.textContent = message;
		feedback.dataset.result = result;
	}

	/** @param {{ correct: boolean; score: number; revealed: boolean }} detail */
	report(detail) {
		this.dispatchEvent(new CustomEvent('csp:exercise', { bubbles: true, detail }));
	}
}

if (!customElements.get('csp-exercise')) customElements.define('csp-exercise', Exercise);
