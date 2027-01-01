// @ts-check
// Un diagrama de UML de cualquier tipo: elige el dibujo por su `tipo` (sin él, de clases). Las figuras de
// redes (`figures/redes`), las de empresa (`figures/empresa`), las de circuitos (`digital/figures`), las de física (`physics/figures`), las de inteligencia artificial (`ai/figures`), las de arquitectura (`architecture/figures`), las de sistemas operativos (`system/figures`) y las pantallas (`hci/figures`) van por el mismo camino.
import { AI_TYPES, drawAiFigure } from '../../ai/figures/index.js';
import { ARCHITECTURE_TYPES, drawArchitectureFigure } from '../../architecture/figures/index.js';
import { drawHciFigure, HCI_TYPES } from '../../hci/figures/index.js';
import { DIGITAL_TYPES, drawDigitalFigure } from '../../digital/figures/index.js';
import { drawPhysicsFigure, PHYSICS_TYPES } from '../../physics/figures/index.js';
import { drawSystemFigure, SYSTEM_TYPES } from '../../system/figures/index.js';
import { drawActivities } from './activities.js';
import { drawDiagram as drawClasses } from './classes.js';
import { drawSequence } from './sequence.js';
import { drawUseCases } from './usecases.js';
import { drawNetworkFigure, NETWORK_TYPES } from '../redes/index.js';
import { BUSINESS_TYPES, drawBusinessFigure } from '../empresa/index.js';

/**
 * @param {any} diagram
 * @param {'es' | 'en'} lang
 * @returns {{ svg: string; text: string; width: number; height: number }}
 */
export function drawDiagram(diagram, lang) {
	if (DIGITAL_TYPES.includes(diagram.tipo)) return drawDigitalFigure(diagram, lang);
	if (PHYSICS_TYPES.includes(diagram.tipo)) return drawPhysicsFigure(diagram, lang);
	if (AI_TYPES.includes(diagram.tipo)) return drawAiFigure(diagram, lang);
	if (ARCHITECTURE_TYPES.includes(diagram.tipo)) return drawArchitectureFigure(diagram, lang);
	if (HCI_TYPES.includes(diagram.tipo)) return drawHciFigure(diagram, lang);
	if (SYSTEM_TYPES.includes(diagram.tipo)) return drawSystemFigure(diagram, lang);
	if (NETWORK_TYPES.includes(diagram.tipo)) return drawNetworkFigure(diagram, lang);
	if (BUSINESS_TYPES.includes(diagram.tipo)) return drawBusinessFigure(diagram, lang);
	if (diagram.tipo === 'casos-de-uso') return drawUseCases(diagram, lang);
	if (diagram.tipo === 'secuencia') return drawSequence(diagram, lang);
	if (diagram.tipo === 'actividades' || diagram.tipo === 'estados' || diagram.tipo === 'asm') return drawActivities(diagram, lang);
	return drawClasses(diagram, lang);
}
