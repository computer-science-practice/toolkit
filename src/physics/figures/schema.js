// @ts-check
// Cómo se escriben las figuras de física (un YAML por figura, o el campo `figura` de un ejercicio). Los textos van en los dos
// idiomas, "español|inglés"; sin barra, valen para los dos. Llevan subíndices y superíndices: `R_1`, `V_{AB}`, `10^{-3}`. La
// `descripcion` es lo que oye quien no ve el dibujo: casi todas se escriben solas; en `campo` es obligatoria.
import { z } from 'astro/zod';

const place = z.tuple([z.number(), z.number()]);
const side = z.enum(['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no']);
const label = z.union([z.string(), z.number()]);
const common = { descripcion: z.string().optional() };

// `tipo: electrico`: piezas entre dos puntos de una cuadrícula, [columna, fila], con la fila hacia abajo:
//
//   tipo: electrico
//   piezas:
//     - { tipo: bateria, de: [0, 2], a: [0, 0], nombre: V, valor: 9 V }            ← el + queda en `a`
//     - { tipo: resistencia, de: [0, 0], a: [2, 0], nombre: R_1, valor: 100 Ω, corriente: I_1, tension: V_1 }
//     - { tipo: nmos, en: [4, 1], nombre: M_1 }               ← puerta en [3, 1], drenador en [4, 0] y fuente en [4, 2]
//   cables: [[[2, 0], [2, 2], [0, 2]]]                        ← un cable por lista; toca lo que acaba encima de él
//   nudos: [{ en: [2, 0], nombre: A }, { en: [0, 2], tierra: true }]
//   mallas: [{ en: [1, 1], nombre: I_a }]
//
// La `corriente` va de `de` a `a`. La `tension` tiene el + en `de`; en una fuente de tensión, en `a`. `lado` es donde van el
// nombre y el valor; la corriente y la tensión van enfrente.
const electricSchema = z.strictObject({
	tipo: z.literal('electrico'),
	...common,
	escala: z.number().min(40).max(120).optional(),
	piezas: z
		.array(
			z.union([
				z.strictObject({
					tipo: z.enum(['resistencia', 'impedancia', 'bateria', 'fuente', 'fuente-corriente', 'alterna', 'condensador', 'bobina', 'interruptor', 'diodo', 'led', 'fotodiodo', 'bombilla', 'amperimetro', 'voltimetro', 'hueco']),
					de: place,
					a: place,
					nombre: label.optional(),
					valor: label.optional(),
					corriente: label.optional(),
					tension: label.optional(),
					lado: z.enum(['n', 's', 'e', 'o']).optional(),
					separado: z.boolean().optional(),
					zigzag: z.boolean().optional(),
					cerrado: z.boolean().optional(),
					sinSignos: z.boolean().optional(),
					resalta: z.boolean().optional(),
				}),
				z.strictObject({ tipo: z.enum(['nmos', 'pmos']), en: place, nombre: label.optional(), valor: label.optional(), corriente: label.optional(), espejo: z.boolean().optional(), patas: z.boolean().optional(), flecha: z.boolean().optional() }),
				z.strictObject({ tipo: z.literal('transformador'), en: place, alto: z.number().optional(), nombre: label.optional(), vueltas: z.tuple([label, label]).optional() }),
			]),
		)
		.min(1),
	cables: z.array(z.array(place).min(2)).optional(),
	nudos: z.array(z.strictObject({ en: place, nombre: label.optional(), lado: side.optional(), terminal: z.boolean().optional(), tierra: z.boolean().optional(), oculto: z.boolean().optional() })).optional(),
	mallas: z.array(z.strictObject({ en: place, nombre: label, sentido: z.enum(['horario', 'antihorario']).optional(), radio: z.number().optional() })).optional(),
	recuadros: z.array(z.strictObject({ de: place, a: place, nombre: label.optional() })).optional(),
	textos: z.array(z.strictObject({ en: place, texto: label, lado: side.optional() })).optional(),
});

// `tipo: campo`: en unos ejes normales (la y, hacia arriba), entre `x` e `y`. `lineas`: cuántas salen de cada unidad de carga.
//
//   tipo: campo
//   descripcion: Líneas de campo de una carga positiva y una negativa|Field lines of a positive and a negative charge
//   x: [-4, 4]
//   y: [-3, 3]
//   cargas: [{ en: [-1.5, 0], q: 1, nombre: q_1 }, { en: [1.5, 0], q: -1, nombre: q_2 }]
//   lineas: 12
const fieldSchema = z.strictObject({
	tipo: z.literal('campo'),
	descripcion: z.string(),
	x: place,
	y: place,
	escala: z.number().optional(),
	cargas: z.array(z.strictObject({ en: place, q: z.number(), nombre: label.optional(), lado: side.optional(), radio: z.number().optional(), sinSigno: z.boolean().optional() })).optional(),
	lineas: z.number().optional(),
	/** Valores de la suma de q/r en los que se dibuja la curva. */
	equipotenciales: z.array(z.number()).optional(),
	/** Un campo uniforme: con `angulo`, flechas; con `sentido`, perpendicular al papel. */
	uniforme: z.strictObject({ angulo: z.number().optional(), sentido: z.enum(['entra', 'sale']).optional(), region: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(), separacion: z.number().optional(), nombre: label.optional(), rotulo: place.optional(), borde: z.boolean().optional() }).optional(),
	placas: z.array(z.strictObject({ de: place, a: place, signo: z.enum(['+', '-']).optional(), fuera: z.number().optional(), nombre: label.optional(), lado: side.optional() })).optional(),
	/** `hueco`: en una bola, el radio del hueco; en una caja, el grosor de la pared. */
	conductores: z.array(z.strictObject({ centro: place.optional(), radio: z.number().optional(), hueco: z.number().optional(), de: place.optional(), a: place.optional(), dielectrico: z.boolean().optional(), nombre: label.optional(), rotulo: place.optional() })).optional(),
	/** Superficies cerradas imaginarias (Gauss) o caminos (Ampère), con línea discontinua. */
	superficies: z.array(z.strictObject({ centro: place.optional(), radio: z.number().optional(), de: place.optional(), a: place.optional(), nombre: label.optional(), rotulo: place.optional() })).optional(),
	imanes: z.array(z.strictObject({ en: place, angulo: z.number().optional(), largo: z.number().optional(), ancho: z.number().optional(), lineas: z.number().optional() })).optional(),
	/** Cables perpendiculares al papel; `circulos`, los radios de las líneas de campo que se dibujan. */
	hilos: z.array(z.strictObject({ en: place, sentido: z.enum(['entra', 'sale']).optional(), nombre: label.optional(), lado: side.optional(), circulos: z.array(z.number()).optional() })).optional(),
	/** Una bobina vista de lado; `corriente`: hacia dónde va por delante. */
	solenoides: z.array(z.strictObject({ de: place, largo: z.number(), radio: z.number(), vueltas: z.number().int().optional(), corriente: z.enum(['arriba', 'abajo']).optional(), nucleo: z.boolean().optional() })).optional(),
	espiras: z.array(z.strictObject({ de: place, a: place, corriente: z.enum(['horario', 'antihorario']).optional(), nombre: label.optional() })).optional(),
	circulos: z.array(z.strictObject({ centro: place, radio: z.number(), desde: z.number().optional(), hasta: z.number().optional(), sentido: z.enum(['horario', 'antihorario']).optional(), clase: z.enum(['cable', 'campo', 'trayectoria']).optional() })).optional(),
	vectores: z.array(z.strictObject({ en: place, v: place, nombre: label.optional(), lado: side.optional(), color: z.enum(['a', 'b', 'c', 'd', 'gris']).optional(), discontinuo: z.boolean().optional() })).optional(),
	segmentos: z.array(z.strictObject({ de: place, a: place, nombre: label.optional(), lado: side.optional(), clase: z.enum(['guia', 'linea', 'cable', 'barra']).optional(), corriente: label.optional() })).optional(),
	cotas: z.array(z.strictObject({ de: place, a: place, nombre: label, lado: side.optional() })).optional(),
	puntos: z.array(z.strictObject({ en: place, nombre: label.optional(), lado: side.optional() })).optional(),
	angulos: z.array(z.strictObject({ centro: place, desde: z.number(), hasta: z.number(), radio: z.number().optional(), nombre: label })).optional(),
	textos: z.array(z.strictObject({ en: place, texto: label, lado: side.optional() })).optional(),
	ejes: z.strictObject({ en: place.optional() }).optional(),
});

// `tipo: rayos`: los `medios`, en el orden en que los recorre el rayo; con uno solo, un espejo. `angulos`: lo que se escribe en
// cada ángulo, en orden (incidencia, reflexión si la hay, refracción…); "=" pone el valor calculado y "" no pone nada.
//
//   { tipo: rayos, medios: [{ nombre: aire|air, n: 1 }, { nombre: agua|water, n: 1.33 }], angulo: 50, angulos: ['=', 'θ_2'] }
const raysSchema = z.strictObject({
	tipo: z.literal('rayos'),
	...common,
	medios: z.array(z.strictObject({ nombre: label.optional(), n: z.number().min(1), sinIndice: z.boolean().optional() })).min(1).max(4),
	angulo: z.number().min(0).max(89),
	angulos: z.array(z.string()).optional(),
	reflejado: z.boolean().optional(),
	haciaArriba: z.boolean().optional(),
	alto: z.number().optional(),
	ancho: z.number().optional(),
	x: z.number().optional(),
});

/** `tipo: fibra`: los índices del núcleo y del revestimiento, y el ángulo con que entra el rayo respecto al eje. */
const fibreSchema = z.strictObject({ tipo: z.literal('fibra'), ...common, nucleo: z.number(), revestimiento: z.number(), fuera: z.number().optional(), angulo: z.number().min(1).max(85), angulos: z.array(z.string()).max(2).optional(), indices: z.boolean().optional(), largo: z.number().optional() });

/** `tipo: rendijas`: `interfranja` y `envolvente` van en unidades del dibujo (la pantalla mide 240); `punto`, la altura de P. */
const slitsSchema = z.strictObject({
	tipo: z.literal('rendijas'),
	...common,
	rendijas: z.number().int().min(1).max(8).optional(),
	separacion: z.number().optional(),
	interfranja: z.number().optional(),
	envolvente: z.number().optional(),
	punto: z.number().optional(),
	angulo: label.optional(),
	cotaD: label.optional(),
	cotaL: label.optional(),
	cotaY: label.optional(),
	ordenes: z.array(z.number().int()).optional(),
});

/** `tipo: espectro`; `marcas`: longitudes de onda, en metros, con su nombre. */
const spectrumSchema = z.strictObject({ tipo: z.literal('espectro'), ...common, marcas: z.array(z.strictObject({ onda: z.number(), nombre: label })).optional() });

/** `tipo: niveles`; con `iguales`, repartidos por igual, sin respetar la escala. */
const levelsSchema = z.strictObject({
	tipo: z.literal('niveles'),
	...common,
	niveles: z.array(z.strictObject({ id: z.string().optional(), energia: z.number(), nombre: label.optional(), valor: label.optional(), electrones: z.number().int().optional() })).min(2),
	transiciones: z.array(z.strictObject({ de: z.string(), a: z.string(), nombre: label.optional() })).optional(),
	iguales: z.boolean().optional(),
	alto: z.number().optional(),
});

/** `tipo: bandas`: una columna por material. Sin `gap` (en eV), un metal. `fermi`: de 0 (valencia) a 1 (conducción). */
const bandsSchema = z.strictObject({
	tipo: z.literal('bandas'),
	...common,
	columnas: z.array(z.strictObject({ nombre: label.optional(), gap: z.number().optional(), rotulo: label.optional(), donador: z.boolean().optional(), aceptor: z.boolean().optional(), fermi: z.number().optional(), electrones: z.number().int().optional(), huecos: z.number().int().optional() })).min(1).max(3),
});

const crystalSchema = z.strictObject({ tipo: z.literal('cristal'), ...common, dopante: z.enum(['P', 'As', 'B', 'Ga', 'Al']).optional(), electron: z.boolean().optional(), hueco: z.boolean().optional() });
const junctionSchema = z.strictObject({ tipo: z.literal('union'), ...common, polarizacion: z.enum(['ninguna', 'directa', 'inversa']).optional(), campo: z.boolean().optional(), rotulo: z.boolean().optional() });
const mosfetSchema = z.strictObject({ tipo: z.literal('mosfet'), ...common, canal: z.enum(['n', 'p']).optional(), formado: z.boolean().optional(), flotante: z.boolean().optional(), cargaFlotante: z.number().int().max(8).optional() });

export const physicsFigureSchema = z.union([electricSchema, fieldSchema, raysSchema, fibreSchema, slitsSchema, spectrumSchema, levelsSchema, bandsSchema, crystalSchema, junctionSchema, mosfetSchema]);
