// @ts-check
// Figuras de Interacción Persona-Ordenador dibujadas al compilar, por el mismo camino que los diagramas de UML (`<Diagrama>`, la colección
// `diagramas` y `figura: { diagrama: … }`). Cómo se escriben, en `schema.js`; los colores, en `styles/hci.css`.
//
// En los ejercicios caben 560 px de ancho: una pantalla de ordenador o una de móvil.
import { drawJourney } from './journey.js';
import { drawScreen, drawScreens } from './screen.js';

const DRAW = /** @type {Record<string, (d: any, lang: 'es' | 'en') => { svg: string; text: string; width: number; height: number }>} */ ({ pantalla: drawScreen, pantallas: drawScreens, 'recorrido-persona': drawJourney });

export const HCI_TYPES = Object.keys(DRAW);

/** @param {any} diagram @param {'es' | 'en'} lang */
export const drawHciFigure = (diagram, lang) => DRAW[diagram.tipo](diagram, lang);
