// @ts-check
// Los textos de la interfaz que usan los guiones del navegador: el componente los deja en `data-texts`.

/** @param {HTMLElement} element @returns {(key: string, details?: Record<string, string | number>) => string} */
export function textsOf(element) {
	const texts = JSON.parse(element.dataset.texts ?? '{}');
	return (key, details = {}) => (texts[key] ?? key).replace(/\{(\w+)\}/g, (/** @type {string} */ _, /** @type {string} */ name) => String(details[name] ?? ''));
}

/** Los textos de unas claves, para `data-texts`. @param {(key: any) => any} t @param {string[]} keys @param {string} [area] */
export const pickTexts = (t, keys, area = 'digital') => JSON.stringify(Object.fromEntries(keys.map((key) => [key, t(`csp.${area}.${key}`)])));

/** Intro comprueba, si el botón está a la vista (en un examen no se corrige hasta entregar). @param {HTMLElement} field */
export function checkOnEnter(field) {
	field.addEventListener('keydown', (event) => {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		const check = /** @type {HTMLButtonElement | null | undefined} */ (field.closest('csp-exercise')?.querySelector('[data-action="check"]'));
		if (check && check.offsetParent !== null) check.click();
	});
}
