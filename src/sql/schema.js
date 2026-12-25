// @ts-check
// Ejercicio de escribir SQL (`tipo: sql`): se ejecuta de verdad, con PostgreSQL en el navegador, y se
// compara con la solución. Lo corrige `run.js`.
import { z } from 'astro/zod';
import { exerciseFields } from '../exercises/schema.js';

const texto = z.object({ es: z.string().min(1), en: z.string().min(1) }).strict();

export const sql = z
	.object({
		tipo: z.literal('sql'),
		...exerciseFields,
		/** Las tablas de partida, con sus filas. El alumno las puede ver. */
		datos: texto.optional(),
		solucion: texto,
		/** Instrucciones que se ejecutan después, y que tienen que dar lo mismo que con la solución. Sin ellas, se compara la última consulta. */
		comprueba: z.array(texto).min(1).optional(),
		/** Importa el orden de las filas. */
		orden: z.boolean().optional(),
		/** La consulta tiene que poder usar un índice. */
		usaIndice: z.boolean().optional(),
	})
	.strict();
