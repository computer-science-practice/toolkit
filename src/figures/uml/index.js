// @ts-check
// Diagramas de clases de UML dibujados al compilar: cómo se escriben (`schema.js`), cómo se dibujan
// (`draw.js`) y cómo se reparten solos por la cuadrícula si no llevan sitio (`layout.js`). Los
// colores están en `styles/uml.css`.
export { drawDiagram } from './draw.js';
export { colocar } from './layout.js';
export { diagramSchema } from './schema.js';
export { escape, pick, textWidth } from './text.js';
