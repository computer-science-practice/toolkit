// @ts-check
// Tipos de ejercicio de física (opción `physics` de `defineSubject`). En `src/content.config.ts`:
//
//   import { physicsExercises } from '@computer-science-practice/toolkit/physics';
//   ejercicios: defineCollection({ loader: exercisesLoader(), schema: exerciseSchema(physicsExercises) }),
import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/schema.js';
import { parseQuantity, parseUnit } from './units.js';

const answer = {
	/** La cantidad, como la escribiría un estudiante: `3,2 mA`. Sin unidad, un número a secas. */
	respuesta: z.string().refine((t) => !('error' in parseQuantity(t)), 'La respuesta no se entiende como una cantidad con su unidad.'),
	/** Diferencia que se admite por el redondeo: 0,01 es un 1 %. */
	tolerancia: z.number().positive().max(0.2).default(0.01),
	/** Solo si el enunciado la exige: la unidad exacta en la que hay que responder. */
	pide: z.string().refine((t) => parseUnit(t) !== null, 'La unidad que se pide no existe.').optional(),
};

/** Escribir una cantidad: el número y la unidad juntos. `etiqueta`: lo que va delante del campo (`$I =$`). */
export const quantityExercise = z.object({ tipo: z.literal('magnitud'), ...exerciseFields, etiqueta: text.optional(), ...answer }).strict();

/** Varias cantidades a la vez: resolver un circuito dibujado (su `figura`), con una casilla por corriente o tensión. */
export const circuitExercise = z
	.object({ tipo: z.literal('circuito'), ...exerciseFields, casillas: z.array(z.object({ nombre: text, ...answer }).strict()).min(2).max(8) })
	.strict();

export const physicsExercises = [quantityExercise, circuitExercise];
export { physicsFigureSchema } from './figures/schema.js';
