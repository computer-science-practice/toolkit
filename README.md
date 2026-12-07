# toolkit

Base compartida de **Computer Science Practice**. Cada asignatura es un repositorio propio
que instala este paquete y lo usa para:

- la configuración común (dirección de la web, idiomas, secciones);
- el encabezado y el pie comunes;
- las transiciones comunes (`styles/motion.css`), que respetan «reducir movimiento»;
- abrir y cerrar ventanas emergentes con transición (`scripts/dialog.js`): CSS moderno y, en
  navegadores antiguos, [Motion](https://motion.dev) cargado solo cuando hace falta;
- el despliegue a GitHub Pages.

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
