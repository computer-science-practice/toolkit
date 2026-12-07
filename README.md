# toolkit

Base compartida de las asignaturas de **Computer Science Practice**. Cada asignatura es un
repositorio propio que instala este paquete y lo usa para:

- la configuración común (dirección de la web, idiomas, secciones);
- el encabezado y el pie comunes;
- el despliegue a GitHub Pages.

Cada asignatura tiene libertad de estilo, pero estas partes son fijas.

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
  authors: ['Nombre Apellido'],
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
    uses: computer-science-practice/toolkit/.github/workflows/deploy-subject.yml@main
```
