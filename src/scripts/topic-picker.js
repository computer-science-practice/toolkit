// @ts-check
// Menú de temas (<csp-topic-picker>, components/TopicPicker.astro). La elección se recuerda en el
// navegador. Cada cambio lanza `csp:topics` (con burbuja); los temas marcados están en `selected`.

export class TopicPicker extends HTMLElement {
	storageKey = this.dataset.storage ?? '';
	/** Título de cada tema, por número. @type {Record<string, string>} */
	titles = JSON.parse(this.dataset.titles ?? '{}');
	/** @type {HTMLInputElement[]} */
	checkboxes = [...this.querySelectorAll('input')];

	connectedCallback() {
		this.restore();
		this.addEventListener('change', () => this.changed());
		this.querySelectorAll('button').forEach((button) =>
			button.addEventListener('click', () => {
				const wanted = (button.dataset.select ?? '').split(',');
				for (const box of this.checkboxes) box.checked = wanted.includes(box.value);
				this.changed();
			}),
		);
	}

	/** Números de los temas marcados. */
	get selected() {
		return this.checkboxes.filter((box) => box.checked).map((box) => Number(box.value));
	}

	restore() {
		/** @type {unknown} */
		let saved;
		try {
			saved = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
		} catch {}
		if (Array.isArray(saved) && saved.some((n) => this.checkboxes.some((box) => box.value === String(n)))) {
			for (const box of this.checkboxes) box.checked = saved.includes(Number(box.value));
		}
		this.changed(false);
	}

	/** Sin temas marcados, lo avisa; la elección se guarda para la próxima vez. */
	changed(save = true) {
		const { selected } = this;
		/** @type {HTMLElement} */ (this.querySelector('.csp-topics-empty')).hidden = selected.length > 0;
		if (save) {
			try {
				localStorage.setItem(this.storageKey, JSON.stringify(selected));
			} catch {}
		}
		this.dispatchEvent(new CustomEvent('csp:topics', { bubbles: true }));
	}
}

if (!customElements.get('csp-topic-picker')) customElements.define('csp-topic-picker', TopicPicker);
