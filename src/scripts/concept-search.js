// @ts-check
// Buscador de conceptos del encabezado (ConceptSearch.astro).
// - La lista de conceptos se descarga la primera vez que se usa la caja.
// - Al escribir, se abre debajo la lista de los que coinciden.
// - Teclado: flechas para moverse, Enter para abrir la ficha y Escape para cerrar.
// - En pantallas estrechas, la lupa abre la caja encima del encabezado.
import { conceptPath, prepare, search } from '../concepts/search.js';

class ConceptSearch extends HTMLElement {
	/** @type {ReturnType<typeof prepare> | null} */
	prepared = null;
	/** @type {Promise<void> | null} */
	loading = null;
	failed = false;
	/** @type {Map<string, string>} */
	subjectNames = new Map();
	/** @type {import('../concepts/search.js').SearchResult[]} */
	results = [];
	active = -1;

	connectedCallback() {
		this.lang = /** @type {'es' | 'en'} */ (this.dataset.lang === 'en' ? 'en' : 'es');
		this.showSubject = this.dataset.showSubject !== undefined;
		/** @type {Record<string, string>} */
		this.texts = JSON.parse(this.dataset.texts ?? '{}');
		this.input = /** @type {HTMLInputElement} */ (this.querySelector('input'));
		this.list = /** @type {HTMLUListElement} */ (this.querySelector('[role="listbox"]'));
		this.popup = /** @type {HTMLElement} */ (this.querySelector('.csp-search-popup'));
		this.message = /** @type {HTMLElement} */ (this.querySelector('.csp-search-message'));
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
			this.go(this.active >= 0 ? this.active : 0);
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
	}

	/** Descarga la lista de conceptos una vez. */
	load() {
		this.loading ??= fetch(this.dataset.source ?? '')
			.then((response) => {
				if (!response.ok) throw new Error(`${response.status}`);
				return response.json();
			})
			.then((data) => {
				/** @type {import('../concepts/search.js').ConceptIndex[]} */
				const indexes = Array.isArray(data) ? data : [data];
				this.subjectNames = new Map(indexes.map(({ slug, name }) => [slug, name[this.lang]]));
				this.prepared = prepare(indexes, this.lang);
			})
			.catch(() => {
				this.failed = true;
				// Otro intento la próxima vez que se use la caja.
				this.loading = null;
			})
			.finally(() => {
				if (this.input.value.trim()) this.update();
			});
		return this.loading;
	}

	/** Busca lo escrito y pinta la lista. */
	update() {
		const query = this.input.value;
		if (!query.trim()) return this.closeList();
		if (!this.prepared) {
			if (this.failed && !this.loading) {
				this.failed = false;
				this.load();
			}
			this.show([], this.failed ? this.texts.error : this.texts.loading);
			return;
		}
		const results = search(this.prepared, query, this.lang);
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
				const link = document.createElement('a');
				link.href = conceptPath(result.subject, result.id, this.lang);
				link.tabIndex = -1;
				const name = document.createElement('span');
				name.className = 'csp-search-name';
				name.textContent = result.name;
				link.append(name);
				const details = [result.alias, this.showSubject ? this.subjectNames.get(result.subject) : undefined].filter(Boolean);
				if (details.length > 0) {
					const detail = document.createElement('span');
					detail.className = 'csp-search-detail';
					detail.textContent = details.join(' · ');
					link.append(detail);
				}
				option.append(link);
				return option;
			}),
		);
		this.message.textContent = message;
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
