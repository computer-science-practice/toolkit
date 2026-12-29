// @ts-check
// Lee la descripción de un grafo. La comparten el dibujo (`dibujo.js`) y las pruebas.
//
//   { vertices: { A: [0, 0], B: [1, 0] }, aristas: 'A-B:4 B-B', dirigido: false }
//
// - `vertices`: cada vértice con su posición [columna, fila]; la fila crece hacia abajo.
// - `aristas`: separadas por espacios, `A-B` o `A-B:peso`. En un grafo dirigido, `A-B` va de A a B.
//   Se admiten lazos (`A-A`) y aristas repetidas.

/** @typedef {{ de: string; a: string; peso?: number }} Arista */
/** @typedef {{ vertices: Record<string, [number, number]>; aristas?: string; dirigido?: boolean }} Descripcion */

/** @param {string} texto @returns {Arista[]} */
export function leerAristas(texto = '') {
	return texto.split(/\s+/).filter(Boolean).map((trozo) => {
		const partes = /^([^-:\s]+)-([^-:\s]+)(?::(-?\d+(?:\.\d+)?))?$/.exec(trozo);
		if (!partes) throw new Error(`arista mal escrita: "${trozo}"`);
		const [, de, a, peso] = partes;
		return peso === undefined ? { de, a } : { de, a, peso: Number(peso) };
	});
}

/** @param {Descripcion} grafo */
export function leerGrafo({ vertices, aristas, dirigido = false }) {
	const nombres = Object.keys(vertices);
	const lista = leerAristas(aristas);
	for (const { de, a } of lista) {
		for (const nombre of [de, a]) {
			if (!nombres.includes(nombre)) throw new Error(`el vértice "${nombre}" no existe`);
		}
	}
	return { vertices: nombres, aristas: lista, dirigido };
}
