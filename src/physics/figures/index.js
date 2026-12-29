// @ts-check
// Figuras de física dibujadas al compilar, por el mismo camino que los diagramas de UML (`<Diagrama>`, la colección `diagramas`
// y `figura: { diagrama: … }`). Los colores, en `styles/physics.css`.
import { drawElectric } from './electric.js';
import { drawField } from './field.js';
import { drawFibre, drawRays, drawSlits, drawSpectrum } from './light.js';
import { drawBands, drawCrystal, drawJunction, drawLevels, drawMosfet } from './solid.js';

const DRAW = /** @type {Record<string, (diagram: any, lang: 'es' | 'en') => { svg: string; text: string; width: number; height: number }>} */ ({
	electrico: drawElectric,
	campo: drawField,
	rayos: drawRays,
	fibra: drawFibre,
	rendijas: drawSlits,
	espectro: drawSpectrum,
	niveles: drawLevels,
	bandas: drawBands,
	cristal: drawCrystal,
	union: drawJunction,
	mosfet: drawMosfet,
});

export const PHYSICS_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {'es' | 'en'} lang */
export const drawPhysicsFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
