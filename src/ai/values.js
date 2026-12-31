// @ts-check
// El tipo `calculo`, que comparten Inteligencia Artificial y las asignaturas de computadores (opción `digital`).
import { z } from 'astro/zod';
import { exerciseFields, text } from '../exercises/schema.js';

/** Escribir uno o varios números: un coste, una probabilidad, la salida de una neurona. Un entero, exacto; lo demás, con un 1 % de margen. */
export const valuesExercise = z
	.object({
		tipo: z.literal('calculo'),
		...exerciseFields,
		casillas: z.array(z.object({ nombre: text.optional(), respuesta: z.number(), tolerancia: z.number().positive().max(0.2).default(0.01) }).strict()).min(1).max(8),
	})
	.strict()
	.refine((e) => e.casillas.length === 1 || e.casillas.every((c) => c.nombre), 'Con varias casillas, todas llevan nombre.');
