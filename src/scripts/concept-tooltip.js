// @ts-check
// Ventanita de los enlaces a conceptos: nombre, definición corta y fórmula de la ficha.
// - Ratón: aparece al pasar por encima.
// - Teclado: aparece al llegar al enlace con el tabulador; Escape la cierra.
// - Táctil: el primer toque la muestra y el segundo abre la ficha.
// Los datos los pone en cada enlace el plugin de Markdown (data-concept-*): el nombre en texto, y
// la definición y la fórmula ya en HTML (escapado y con las fórmulas de KaTeX), al compilar.

const SELECTOR = 'a.csp-concept[data-concept-definition]';
const SHOW_DELAY = 150;
const HIDE_DELAY = 100;
const GAP = 8;

const HINTS = {
	es: 'Toca otra vez para abrir la ficha.',
	en: 'Tap again to open the card.',
};

/** @type {HTMLDivElement | null} */
let tooltip = null;
/** @type {HTMLAnchorElement | null} */
let current = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let timer;

function getTooltip() {
	if (tooltip) return tooltip;
	tooltip = document.createElement('div');
	tooltip.id = 'csp-concept-tooltip';
	tooltip.className = 'csp-concept-tooltip';
	tooltip.setAttribute('role', 'tooltip');
	tooltip.hidden = true;
	document.body.append(tooltip);
	return tooltip;
}

/**
 * @param {HTMLAnchorElement} link
 * @param {{ touch?: boolean }} [options]
 */
function show(link, { touch = false } = {}) {
	clearTimeout(timer);
	const box = getTooltip();
	const { conceptName, conceptDefinition, conceptFormula } = link.dataset;

	const name = document.createElement('strong');
	name.textContent = conceptName ?? '';
	const definition = document.createElement('p');
	definition.innerHTML = conceptDefinition ?? '';
	box.replaceChildren(name, definition);
	if (conceptFormula) {
		const formula = document.createElement('p');
		formula.className = 'csp-concept-tooltip-formula';
		formula.innerHTML = conceptFormula;
		box.append(formula);
	}
	if (touch) {
		const hint = document.createElement('p');
		hint.className = 'csp-concept-tooltip-hint';
		hint.textContent = document.documentElement.lang.startsWith('en') ? HINTS.en : HINTS.es;
		box.append(hint);
	}

	current?.removeAttribute('aria-describedby');
	current = link;
	link.setAttribute('aria-describedby', box.id);
	box.hidden = false;
	place(link, box);
}

function hide() {
	clearTimeout(timer);
	if (tooltip) tooltip.hidden = true;
	current?.removeAttribute('aria-describedby');
	current = null;
}

/**
 * Debajo del enlace; encima si no cabe. Sin salirse de la pantalla por los lados.
 * @param {HTMLElement} link
 * @param {HTMLElement} box
 */
function place(link, box) {
	const rect = link.getBoundingClientRect();
	const { width, height } = box.getBoundingClientRect();
	const below = rect.bottom + GAP + height <= window.innerHeight;
	const top = below ? rect.bottom + GAP : rect.top - GAP - height;
	const left = Math.min(Math.max(GAP, rect.left), window.innerWidth - width - GAP);
	box.style.top = `${Math.max(GAP, top)}px`;
	box.style.left = `${left}px`;
}

/** @param {EventTarget | null} target */
const linkFrom = (target) =>
	target instanceof Element ? /** @type {HTMLAnchorElement | null} */ (target.closest(SELECTOR)) : null;

document.addEventListener('pointerover', (event) => {
	if (event.pointerType === 'touch') return;
	const link = linkFrom(event.target);
	if (link) {
		clearTimeout(timer);
		timer = setTimeout(() => show(link), SHOW_DELAY);
	} else if (tooltip && event.target instanceof Node && tooltip.contains(event.target)) {
		clearTimeout(timer);
	}
});

document.addEventListener('pointerout', (event) => {
	if (event.pointerType === 'touch') return;
	const from = linkFrom(event.target) ?? (tooltip?.contains(/** @type {Node} */ (event.target)) ? tooltip : null);
	if (!from) return;
	const to = event.relatedTarget;
	if (to instanceof Node && (from.contains(to) || tooltip?.contains(to))) return;
	clearTimeout(timer);
	timer = setTimeout(hide, HIDE_DELAY);
});

document.addEventListener('focusin', (event) => {
	const link = linkFrom(event.target);
	if (link) show(link);
});

document.addEventListener('focusout', (event) => {
	if (linkFrom(event.target)) hide();
});

document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && current) hide();
});

// Táctil: el primer toque enseña la ventanita en lugar de abrir la ficha.
/** @type {string} */
let lastPointer = 'mouse';
document.addEventListener('pointerdown', (event) => {
	lastPointer = event.pointerType;
	if (current && !linkFrom(event.target) && !tooltip?.contains(/** @type {Node} */ (event.target))) hide();
});
document.addEventListener('click', (event) => {
	const link = linkFrom(event.target);
	if (!link || lastPointer !== 'touch' || current === link) return;
	event.preventDefault();
	show(link, { touch: true });
});

window.addEventListener('scroll', () => current && hide(), { passive: true });
