// @ts-check
// Cómo se escribe un diagrama de clases de UML (un YAML por diagrama). Los textos van en los dos
// idiomas, "español|inglés"; sin barra, valen para los dos.
//
//   entidades:
//     cliente: { nombre: Cliente|Customer, en: [0, 0], atributos: [id {id}, nombre|name] }
//     bici: { nombre: Bici|Bike, en: [1, 0] }
//   relaciones:
//     - { de: cliente, a: bici, m: ['1', '0..*'], nombre: tiene ▸|owns ▸ }
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);

export const diagramSchema = z.strictObject({
	// Cada entidad, con su sitio en la cuadrícula: [columna, fila].
	entidades: z.record(z.string(), z.strictObject({ nombre: z.string(), en: place, atributos: z.array(z.string()).optional(), abstracta: z.boolean().optional() })),
	relaciones: z
		.array(
			z.union([
				// De dos entidades, o de una consigo misma. `m`: las multiplicidades, en el orden de `de` y `a`.
				z.strictObject({ de: z.string(), a: z.string(), m: z.tuple([z.string(), z.string()]), nombre: z.string().optional(), roles: z.tuple([z.string(), z.string()]).optional(), tipo: z.enum(['composicion', 'agregacion']).optional(), asociativa: z.string().optional(), codo: z.literal('v').optional() }),
				// De tres o más, con un rombo en `en`.
				z.strictObject({ entre: z.array(z.strictObject({ entidad: z.string(), m: z.string(), rol: z.string().optional(), codo: z.literal('v').optional() })), en: place, nombre: z.string().optional(), asociativa: z.string().optional() }),
			]),
		)
		.optional(),
	jerarquias: z.array(z.strictObject({ general: z.string(), especificas: z.array(z.string()), restriccion: z.string().optional(), desvio: z.number().optional() })).optional(),
	// Restricción entre dos relaciones, por su posición en la lista.
	vinculos: z.array(z.strictObject({ entre: z.tuple([z.number(), z.number()]), texto: z.string(), flecha: z.boolean().optional() })).optional(),
	notas: z.array(z.strictObject({ texto: z.string(), en: place, a: z.string().optional() })).optional(),
});
