// @ts-check
// Tipos de ejercicio de las asignaturas de programación:
//
// - `salida` ("¿Qué muestra?"): un programa; se contesta lo que aparece en la pantalla.
// - `completar`: un programa con huecos, `____`; se corrige ejecutándolo con cada caso.
// - `corregir` ("Encontrar el error"): un programa que falla, para arreglarlo.
// - `escribir`: un programa desde cero, o desde un punto de partida.
//
// En los dos últimos se compara lo que escribe con lo que escribe la solución, en todos los casos.
//
// Al compilar se ejecuta cada programa en los dos idiomas: uno que no funciona detiene la compilación.
import { z } from 'astro/zod';
import { exerciseFields } from '../../exercises/index.js';
import { checkGaps, checkProgram, gaps, run, fill, visible } from './check.js';

const texts = z.object({ es: z.string().min(1), en: z.string().min(1) }).strict();
const answers = z.array(z.string().min(1)).min(1);

/** @typedef {import('./check.js').Language} Language */

/** @param {{ lenguaje: Language; programa: { es: string; en: string }; entrada: string; avisos?: string[] }} exercise @returns {string | null} */
export function outputProblem({ lenguaje, programa, entrada, avisos = [] }) {
	for (const source of Object.values(programa)) {
		const { output, error, warnings } = run(source, lenguaje, entrada);
		const unexpected = error ?? warnings.find(({ code }) => !avisos.includes(code));
		if (unexpected) return `El programa no funciona: ${unexpected.message}`;
		const missing = avisos.find((code) => !warnings.some((warning) => warning.code === code));
		if (missing) return `El programa no da el aviso "${missing}".`;
		if (!visible(output)) return 'El programa no escribe nada.';
		if (/\t/.test(output)) return 'La salida tiene tabuladores, que no se pueden escribir en la respuesta.';
		if (/[ ]+(\n|$)/.test(output)) return 'La salida tiene espacios al final de una línea, que no se ven.';
	}
	return null;
}

/** @param {{ lenguaje: Language; programa: { es: string; en: string }; huecos: { es: string[]; en: string[] }; casos: string[] }} exercise @returns {string | null} */
export function gapsProblem({ lenguaje, programa, huecos, casos }) {
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		const source = programa[lang];
		const solution = huecos[lang];
		if (gaps(source) !== solution.length) return `El programa en "${lang}" tiene ${gaps(source)} huecos y hay ${solution.length} respuestas.`;
		for (const input of casos) {
			const { error, warnings } = run(fill(source, solution), lenguaje, input);
			if (error ?? warnings[0]) return `Con la solución, el programa no funciona: ${(error ?? warnings[0]).message}`;
		}
		const empty = solution.map(() => '');
		if (checkGaps({ source, language: lenguaje, answers: empty, solution, inputs: casos }).correct) return 'Con los huecos vacíos sale lo mismo: el ejercicio no comprueba nada.';
	}
	return null;
}

export const outputExercise = z
	.object({
		tipo: z.literal('salida'),
		...exerciseFields,
		lenguaje: z.enum(['pseudocodigo', 'c']),
		programa: texts,
		/** Lo que lee el programa. */
		entrada: z.string().default(''),
		/** Avisos del intérprete que da a propósito: la trampa del ejercicio (p. ej. `missing-braces`). */
		avisos: z.array(z.string()).min(1).optional(),
	})
	.strict()
	.superRefine((exercise, context) => {
		const message = outputProblem(exercise);
		if (message) context.addIssue({ code: 'custom', path: ['programa'], message });
	});

export const gapsExercise = z
	.object({
		tipo: z.literal('completar'),
		...exerciseFields,
		lenguaje: z.enum(['pseudocodigo', 'c']),
		/** El programa, con `____` en cada hueco. */
		programa: texts,
		/** Una solución: lo que va en cada hueco, en orden. Vale cualquier otra con la que salga lo mismo. */
		huecos: z.object({ es: answers, en: answers }).strict(),
		/** Lo que lee el programa en cada prueba; sin casos, se ejecuta una vez sin datos. */
		casos: z.array(z.string()).min(1).default(['']),
	})
	.strict()
	.superRefine((exercise, context) => {
		const message = gapsProblem(exercise);
		if (message) context.addIssue({ code: 'custom', path: ['huecos'], message });
	});

/** @param {{ lenguaje: Language; programa: { es: string; en: string }; solucion: { es: string; en: string }; casos: string[] }} exercise @returns {string | null} */
export function solutionProblem({ lenguaje, programa, solucion, casos }) {
	for (const lang of /** @type {const} */ (['es', 'en'])) {
		for (const input of casos) {
			const { error, warnings } = run(solucion[lang], lenguaje, input);
			if (error ?? warnings[0]) return `La solución no funciona: ${(error ?? warnings[0]).message}`;
		}
		if (checkProgram({ source: programa[lang], language: lenguaje, solution: solucion[lang], inputs: casos }).correct) return `El programa de partida en "${lang}" ya está bien en todos los casos.`;
	}
	return null;
}

/** @template {string} T @param {T} tipo */
const withSolution = (tipo) =>
	z
		.object({
			tipo: z.literal(tipo),
			...exerciseFields,
			lenguaje: z.enum(['pseudocodigo', 'c']),
			/** El programa que falla, o el punto de partida. */
			programa: texts,
			solucion: texts,
			/** Lo que lee el programa en cada prueba; sin casos, se ejecuta una vez sin datos. */
			casos: z.array(z.string()).min(1).default(['']),
		})
		.strict()
		.superRefine((exercise, context) => {
			const message = solutionProblem(/** @type {any} */ (exercise));
			if (message) context.addIssue({ code: 'custom', path: ['solucion'], message });
		});

export const fixExercise = withSolution('corregir');
export const writeExercise = withSolution('escribir');
