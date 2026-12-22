// @ts-check
// Buscador de conceptos del encabezado (ConceptSearch.astro).
// - La lista de conceptos se descarga la primera vez que se usa la caja.
// - Al escribir, se abre debajo la lista de los que coinciden, con un enlace a todos los resultados.
// - Teclado: flechas para elegir uno; Enter abre el elegido o, si no se ha elegido ninguno, la
//   página de resultados; Escape cierra.
// - En pantallas estrechas, la lupa abre la caja encima del encabezado.
// - Al volver a una página con "Atrás", la caja está vacía y la lista, cerrada.
import { search } from '../concepts/search.js';
import { loadIndex, resultLink } from './concept-index.js';

class ConceptSearch extends HTMLElement {
	/** @type {import('./concept-index.js').LoadedIndex | null} */
	index = null;
	failed = false;
	/** @type {import('../concepts/search.js').SearchResult[]} */
	results = [];
	active = -1;

	connectedCallback() {
		this.lang = /** @type {'es' | 'en'} */ (this.dataset.lang === 'en' ? 'en' : 'es');
		this.source = this.dataset.source ?? '';
		this.page = this.dataset.page ?? '';
		this.showSubject = this.dataset.showSubject !== undefined;
		/** @type {Record<string, string>} */
		this.texts = JSON.parse(this.dataset.texts ?? '{}');
		this.input = /** @type {HTMLInputElement} */ (this.querySelector('input'));
		this.list = /** @type {HTMLUListElement} */ (this.querySelector('[role="listbox"]'));
		this.popup = /** @type {HTMLElement} */ (this.querySelector('.csp-search-popup'));
		this.message = /** @type {HTMLElement} */ (this.querySelector('.csp-search-message'));
		this.all = /** @type {HTMLAnchorElement} */ (this.querySelector('.csp-search-all'));
		this.status = /** @type {HTMLElement} */ (this.querySelector('[role="status"]'));
		this.openButton = /** @type {HTMLButtonElement} */ (this.querySelector('.csp-search-open'));
		const closeButton = /** @type {HTMLButtonElement} */ (this.querySelector('.csp-search-close'));

		this.input.addEventListener('focus', () => {
			this.load();
			if (this.input.value.trim()) this.update();
		});
		this.input.addEventListener('input', () => this.update());
		this.input.addEventListener('keydown', (event) => this.onKey(event));
		this.querySelector('form')?.addEventListener('submit', (event) => {
			event.preventDefault();
			if (this.active >= 0) this.go(this.active);
			else if (this.input.value.trim()) location.href = this.pageFor(this.input.value.trim());
		});
		this.list.addEventListener('mousedown', (event) => event.preventDefault());
		this.openButton.addEventListener('click', () => this.openPanel());
		closeButton.addEventListener('click', () => this.closePanel());
		document.addEventListener('click', (event) => {
			if (!this.contains(/** @type {Node} */ (event.target))) this.closeList();
		});
		this.addEventListener('focusout', (event) => {
			if (!this.contains(/** @type {Node | null} */ (event.relatedTarget))) this.closeList();
		});
		// Al volver con "Atrás", el navegador puede devolver la página tal como estaba, con la lista
		// abierta: se vacía la caja y se cierra la lista.
		addEventListener('pageshow', (event) => {
			if (!event.persisted) return;
			this.input.value = '';
			this.closeList();
			this.removeAttribute('data-open');
			this.openButton.setAttribute('aria-expanded', 'false');
		});
	}

	/** @param {string} query */
	pageFor(query) {
		return `${this.page}?q=${encodeURIComponent(query)}`;
	}

	/** Descarga la lista de conceptos una vez. */
	load() {
		loadIndex(this.source, this.lang)
			.then((index) => {
				this.index = index;
				this.failed = false;
			})
			.catch(() => {
				this.failed = true;
			})
			.finally(() => {
				if (this.input.value.trim() && document.activeElement === this.input) this.update();
			});
	}

	/** Busca lo escrito y pinta la lista. */
	update() {
		const query = this.input.value.trim();
		if (!query) return this.closeList();
		if (!this.index) {
			if (this.failed) {
				this.failed = false;
				this.load();
				this.show([], this.texts.error);
			} else {
				this.show([], this.texts.loading);
			}
			return;
		}
		const results = search(this.index.prepared, query, this.lang);
		const count = results.length === 1 ? this.texts.one : this.texts.many.replace('{count}', String(results.length));
		this.show(results, results.length === 0 ? this.texts.none : '', results.length === 0 ? this.texts.none : count);
	}

	/**
	 * @param {import('../concepts/search.js').SearchResult[]} results
	 * @param {string} message Texto que se ve debajo de la lista (vacío si no hace falta).
	 * @param {string} [announcement] Lo que se anuncia al lector de pantalla.
	 */
	show(results, message, announcement = message) {
		this.results = results;
		this.active = -1;
		this.list.replaceChildren(
			...results.map((result, i) => {
				const option = document.createElement('li');
				option.id = `csp-search-option-${i}`;
				option.setAttribute('role', 'option');
				option.setAttribute('aria-selected', 'false');
				const subject = this.showSubject ? this.index?.subjectNames.get(result.subject) : undefined;
				const link = resultLink(result, this.lang, subject);
				link.tabIndex = -1;
				option.append(link);
				return option;
			}),
		);
		this.message.textContent = message;
		this.all.hidden = results.length === 0;
		this.all.href = this.pageFor(this.input.value.trim());
		this.status.textContent = announcement;
		this.popup.hidden = false;
		this.input.setAttribute('aria-expanded', String(results.length > 0));
		this.input.removeAttribute('aria-activedescendant');
	}

	closeList() {
		this.popup.hidden = true;
		this.active = -1;
		this.input.setAttribute('aria-expanded', 'false');
		this.input.removeAttribute('aria-activedescendant');
	}

	/** @param {number} index */
	select(index) {
		const options = this.list.children;
		if (this.active >= 0) options[this.active]?.setAttribute('aria-selected', 'false');
		this.active = index;
		const option = options[index];
		option.setAttribute('aria-selected', 'true');
		option.scrollIntoView({ block: 'nearest' });
		this.input.setAttribute('aria-activedescendant', option.id);
	}

	/** @param {number} index */
	go(index) {
		const link = this.list.children[index]?.querySelector('a');
		if (link) location.href = link.href;
	}

	/** @param {KeyboardEvent} event */
	onKey(event) {
		const count = this.results.length;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			if (count === 0) return;
			event.preventDefault();
			if (this.popup.hidden) this.update();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			this.select(this.active < 0 ? (step === 1 ? 0 : count - 1) : (this.active + step + count) % count);
		} else if (event.key === 'Escape') {
			if (!this.popup.hidden) {
				event.preventDefault();
				this.closeList();
			} else if (this.hasAttribute('data-open')) {
				event.preventDefault();
				this.closePanel();
			}
		}
	}

	/** Pantallas estrechas: abre la caja encima del encabezado. */
	openPanel() {
		this.setAttribute('data-open', '');
		this.openButton.setAttribute('aria-expanded', 'true');
		this.input.focus();
	}

	closePanel() {
		this.closeList();
		this.removeAttribute('data-open');
		this.openButton.setAttribute('aria-expanded', 'false');
		this.openButton.focus();
	}
}

customElements.define('csp-concept-search', ConceptSearch);
