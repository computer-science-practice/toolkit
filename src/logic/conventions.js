// @ts-check
// Convenios de prioridad de las conectivas. La lista es cerrada: solo entran convenios que
// existen de verdad y llevan su fuente. Todos comparten el orden ¬ > (∧, ∨) > → > ↔; se
// diferencian en si ∧ va antes que ∨ y en cómo se agrupan las conectivas encadenadas.

/** @typedef {'and' | 'or' | 'imp' | 'iff'} BinaryOperator */
/** @typedef {'left' | 'right' | 'none'} Associativity */

/**
 * Un nivel de prioridad. Los niveles van de menor a mayor prioridad.
 * @typedef {object} Level
 * @property {BinaryOperator[]} ops Conectivas del nivel.
 * @property {Associativity} assoc Cómo se agrupa una conectiva encadenada consigo misma
 *   (`none`: hacen falta paréntesis).
 * @property {boolean} mix Si se pueden mezclar conectivas distintas del nivel sin paréntesis
 *   (se agrupan según `assoc`).
 */

/**
 * @typedef {object} Convention
 * @property {string} id
 * @property {Level[]} levels
 * @property {string} source De dónde sale el convenio.
 */

/** @type {Record<'estricto' | 'habitual' | 'uoc', Convention>} */
export const CONVENTIONS = {
	estricto: {
		id: 'estricto',
		levels: [
			{ ops: ['iff'], assoc: 'none', mix: false },
			{ ops: ['imp'], assoc: 'none', mix: false },
			{ ops: ['and', 'or'], assoc: 'left', mix: false },
		],
		source: 'Lo que comparten todos los convenios: paréntesis obligatorios donde difieren.',
	},
	habitual: {
		id: 'habitual',
		levels: [
			{ ops: ['iff'], assoc: 'none', mix: false },
			{ ops: ['imp'], assoc: 'right', mix: false },
			{ ops: ['or'], assoc: 'left', mix: false },
			{ ops: ['and'], assoc: 'left', mix: false },
		],
		source: 'Convenio de la mayoría de manuales de lógica: ∧ antes que ∨ y → por la derecha.',
	},
	uoc: {
		id: 'uoc',
		levels: [
			{ ops: ['iff'], assoc: 'left', mix: false },
			{ ops: ['imp'], assoc: 'left', mix: false },
			{ ops: ['and', 'or'], assoc: 'left', mix: true },
		],
		source:
			'UOC, «Lógica de enunciados» (PID_00265957), apartado 1.4: ∧ y ∨ con la misma prioridad ' +
			'y todo de izquierda a derecha. ↔ no aparece en ese convenio; se le da la prioridad más baja.',
	},
};

/** Convenio por defecto: no depende de lo que haya aprendido cada alumno. */
export const DEFAULT_CONVENTION = 'estricto';

/**
 * @param {string | undefined | null} id
 * @returns {Convention}
 */
export function getConvention(id) {
	return CONVENTIONS[/** @type {keyof typeof CONVENTIONS} */ (id)] ?? CONVENTIONS[DEFAULT_CONVENTION];
}

/**
 * Índice del nivel de una conectiva (mayor = más prioridad).
 * @param {Convention} convention
 * @param {BinaryOperator} op
 */
export function levelOf(convention, op) {
	const index = convention.levels.findIndex((level) => level.ops.includes(op));
	if (index === -1) throw new Error(`Conectiva sin nivel en el convenio ${convention.id}: ${op}`);
	return index;
}
