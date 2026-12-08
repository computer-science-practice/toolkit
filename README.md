# toolkit

Base compartida de **Computer Science Practice**. Cada asignatura es un repositorio propio
que instala este paquete y lo usa para:

- la configuración común (dirección de la web, idiomas y los cinco tipos de contenido mínimos);
- el menú lateral con los cinco tipos: cada uno es un grupo plegable y, en ordenador, un botón
  del encabezado oculta o muestra el menú entero (la preferencia se recuerda);
- el encabezado y el pie comunes; en las asignaturas con fórmulas, el encabezado incluye el
  selector del convenio de prioridad de las conectivas, que se guarda en el navegador
  (`scripts/convention.js`);
- las transiciones comunes (`styles/motion.css`), que respetan «reducir movimiento»;
- abrir y cerrar ventanas emergentes con transición (`scripts/dialog.js`): CSS moderno y, en
  navegadores antiguos, [Motion](https://motion.dev) cargado solo cuando hace falta;
- el despliegue a GitHub Pages;
- la lógica de las fórmulas (`logic/`), sin dependencias:
  - `conventions.js`: convenios de prioridad de las conectivas, de una lista cerrada
    (estricto, que es el predeterminado, habitual y UOC);
  - `formula.js`: lee fórmulas en notación española (`¬ ∧ ∨ → ↔`) o con teclado normal
    (`~ & | -> <->`) según el convenio, y las escribe con los paréntesis justos;
  - `semantics.js`: tablas de verdad, equivalencia, tautologías y contraejemplos.
- el editor de fórmulas (`components/FormulaEditor.astro`): campo con botones de símbolos y de
  los átomos del ejercicio; mientras se escribe, dice cómo se lee la fórmula con el convenio
  elegido o qué falla, y resalta dónde. Expone `formula` y lanza el evento `csp:formula`.

Cada asignatura tiene libertad de estilo, pero estas partes son fijas.

La portada usa los datos del proyecto (`@computer-science-practice/toolkit/project`), las
transiciones comunes y el mismo flujo de despliegue.

## Uso en una asignatura

`package.json`:

```json
"dependencies": {
  "@computer-science-practice/toolkit": "github:computer-science-practice/toolkit"
}
```

`astro.config.mjs`:

```js
import { defineSubject } from '@computer-science-practice/toolkit';

export default defineSubject({
  slug: 'logica',
  name: { es: 'Lógica', en: 'Logic' },
  description: { es: 'Descripción corta…', en: 'Short description…' },
  formulas: true, // opcional: selector del convenio de prioridad en el encabezado
});
```

`.github/workflows/deploy.yml`:

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    uses: computer-science-practice/toolkit/.github/workflows/deploy.yml@main
    secrets: inherit
```

## Despliegue automático

El flujo común activa GitHub Pages en la asignatura la primera vez que se despliega, así que
no hace falta configurar nada a mano en cada repositorio. Para ello usa `PAGES_TOKEN`, un
secreto de la organización: un token de acceso personal *fine-grained* cuyo propietario es
la organización, con acceso a todos los repositorios y permisos de lectura y escritura en
**Administration** y **Pages** (crear el sitio de Pages exige los dos).

## Pruebas

```sh
npm test
```

Usa el ejecutor de pruebas de Node (`node --test`), sin dependencias.
