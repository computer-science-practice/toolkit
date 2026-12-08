// @ts-check
// Convenio de prioridad elegido por el usuario, guardado en el navegador. Lo usan el botón
// del encabezado y los componentes que leen o muestran fórmulas.

import { CONVENTIONS, DEFAULT_CONVENTION } from '../logic/conventions.js';

/** Clave en `localStorage`. */
export const STORAGE_KEY = 'csp-convencion';

/** Evento que se lanza en `window` cuando cambia el convenio; `detail` es el nuevo id. */
export const CHANGE_EVENT = 'csp:convencion';

/**
 * Un id de convenio válido: cualquier otro valor pasa a ser el predeterminado.
 * @param {unknown} value
 * @returns {keyof typeof CONVENTIONS}
 */
export function parseConvention(value) {
	return typeof value === 'string' && Object.hasOwn(CONVENTIONS, value)
		? /** @type {keyof typeof CONVENTIONS} */ (value)
		: DEFAULT_CONVENTION;
}

/** Convenio guardado, o el predeterminado. */
export function loadConvention() {
	try {
		return parseConvention(localStorage.getItem(STORAGE_KEY));
	} catch {
		return DEFAULT_CONVENTION;
	}
}

/**
 * Guarda el convenio y avisa a los componentes de la página.
 * @param {unknown} value
 */
export function setConvention(value) {
	const id = parseConvention(value);
	try {
		localStorage.setItem(STORAGE_KEY, id);
	} catch {
		// Sin almacenamiento (modo privado estricto): el cambio vale solo para esta página.
	}
	window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: id }));
	return id;
}

/**
 * Llama a `callback` con el convenio actual y cada vez que cambie, también desde otra pestaña.
 * Devuelve una función para dejar de escuchar.
 * @param {(id: keyof typeof CONVENTIONS) => void} callback
 */
export function onConventionChange(callback) {
	/** @param {Event} event */
	const onLocal = (event) => callback(parseConvention(/** @type {CustomEvent} */ (event).detail));
	/** @param {StorageEvent} event */
	const onStorage = (event) => {
		if (event.key === STORAGE_KEY) callback(parseConvention(event.newValue));
	};
	window.addEventListener(CHANGE_EVENT, onLocal);
	window.addEventListener('storage', onStorage);
	callback(loadConvention());
	return () => {
		window.removeEventListener(CHANGE_EVENT, onLocal);
		window.removeEventListener('storage', onStorage);
	};
}
