// @ts-check
// Trae la tarjeta de un ejercicio de su página suelta (routes/exercise.astro). Lo usan los
// exámenes, la práctica rápida y las páginas de ejercicios.

/**
 * @param {string} fragments Dirección de la carpeta de los ejercicios sueltos, con barra final.
 * @param {string} id Ejercicio: `<tema>/<nombre>`.
 * @param {string} [anchor] Ancla de la tarjeta, si no es la del examen (`pregunta-<tema>-<nombre>`).
 * @returns {Promise<HTMLElement>}
 */
export async function fetchExercise(fragments, id, anchor) {
	const response = await fetch(`${fragments}${id}/`);
	if (!response.ok) throw new Error(`${response.status} ${id}`);
	let html = await response.text();
	if (anchor) html = html.replaceAll(`pregunta-${id.replace('/', '-')}`, anchor);
	const card = /** @type {HTMLElement | null} */ (
		new DOMParser().parseFromString(html, 'text/html').querySelector('csp-exercise')
	);
	if (!card) throw new Error(`sin ejercicio: ${id}`);
	// Los scripts ya están en la página que lo pide; los de la página suelta sobran.
	card.querySelectorAll('script').forEach((script) => script.remove());
	return document.adoptNode(card);
}
