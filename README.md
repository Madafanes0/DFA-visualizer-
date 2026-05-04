# Regex → DFA

Herramienta web para **documentación y enseñanza** en compiladores: a partir de una **expresión regular** construye un **autómata finito determinista (AFD)** equivalente (en el sentido clásico de teoría de lenguajes), lo **visualiza** como grafo y permite **exportar** el diagrama como imagen PNG. Está pensada para acompañar un analizador léxico o material de clases sobre conversión regex → AFN → AFD.

El proyecto es una aplicación **[Next.js](https://nextjs.org)** (App Router, React 19, TypeScript) con interfaz en **[Tailwind CSS](https://tailwindcss.com)** y diagramas con **[React Flow](https://reactflow.dev)** (`@xyflow/react`).

---

## Cómo ejecutarla

```bash
npm install
npm run dev
```

Abre en el navegador la URL que indique la terminal (por defecto [http://localhost:3000](http://localhost:3000)). Para una compilación de producción:

```bash
npm run build
npm start
```

---

## Qué hace el sistema (visión general)

El flujo que sigue el programa, de extremo a extremo, es el siguiente:

1. **Entrada**: el usuario escribe una expresión regular en un campo de texto y pulsa **Generar AFD** (o Enter).
2. **Análisis sintáctico**: la cadena se convierte en un **árbol sintáctico abstracto (AST)** de la regex.
3. **Construcción de Thompson**: el AST se traduce a un **AFN con transiciones ε** (epsilon), siguiendo las reglas clásicas de Thompson para concatenación, alternancia, estrella de Kleene, “más” (`+`), opcional (`?`) y **clases de caracteres** `[...]`.
4. **Construcción por subconjuntos**: el AFN se convierte en un **AFD** sin ε: cada estado del AFD es un **conjunto de estados del AFN** alcanzables de forma consistente; las transiciones se calculan con **ε-cierre** y **move** por cada símbolo del alfabeto que aparece en el AFN.
5. **Ampliación opcional del alfabeto Σ**: antes de completar el autómata, Σ puede ampliarse (ver más abajo) para modelar un **analizador léxico** donde existen caracteres “ilegales” para el token actual.
6. **Completado del AFD**: se asegura que el autómata sea **total**: para cada par *(estado, símbolo ∈ Σ)* existe exactamente una transición. Si faltaba alguna, va al **estado trampa** (error léxico).
7. **Eliminación de estados no alcanzables**: se quitan estados que no se alcanzan desde el estado inicial (por ejemplo, una trampa aislada si no hubiera faltas nunca).
8. **Minimización**: el AFD total y alcanzable se **minimiza** (refinamiento de pares indistinguibles), reduciendo el número de estados sin cambiar el lenguaje reconocido.
9. **Visualización**: el AFD se dibuja como grafo dirigido; el usuario puede **arrastrar nodos** y **descargar PNG**.

En resumen: **regex → AST → AFN-ε → AFD (subconjuntos) → Σ opcional → AFD completo → AFD alcanzable → AFD mínimo → diagrama**.

---

## Detalle por etapa

### 1. Parser y AST (`src/lib/regex-ast.ts`)

La expresión se tokeniza carácter a carácter, con reglas especiales:

- **Metacaracteres** fuera de clases: `|`, `*`, `+`, `?`, `(`, `)` se reconocen como operadores.
- **Escape** con `\`: el siguiente carácter es literal (por ejemplo `\.` es un punto).
- **Clases de caracteres** `[` … `]`:
  - Rangos como `A-Z`, `0-9` (por **código UTF-16** de un solo carácter).
  - `-` al inicio o al final de la clase, o tras un rango, se trata como **guión literal** donde corresponde.
  - Dentro de `[...]`, los símbolos que fuera serían operadores (`+`, `*`, `?`, `(`, `)`, `|`) se interpretan como **literales** (necesario para patrones como `[+-]` en exponentes).
- **Precedencia** habitual: alternancia `|` más débil; concatenación implícita; factores con sufijos `*`, `+`, `?`; paréntesis para agrupar.

El AST incluye nodos de tipo: carácter literal, **clase** (conjunto finito de caracteres), epsilon, concatenación, alternancia, estrella, más y opcional.

### 2. Thompson — AFN-ε (`src/lib/nfa.ts`)

A partir del AST se construye un AFN con:

- Estados numerados y transiciones etiquetadas con **un símbolo** o con **ε** (valor `null` en la lista de transiciones).
- Para una **clase** `[a-z…]`, en lugar de encadenar decenas de alternancias de Thompson (que inflarían innecesariamente el AFN antes del subconjunto), se usa un fragmento con **un solo par inicio–fin** y **varias aristas paralelas** (una por carácter de la clase), lo cual es correcto para el lenguaje “un carácter de este conjunto”.

El operador `+` sobre `R` se modela como **concatenación de dos copias** del AFN de `R` con la segunda parte en estrella de Kleene (equivalente a “uno o más”).

### 3. Subconjuntos — AFD (`src/lib/dfa.ts`, función `nfaToDfa`)

- **ε-cierre** de un conjunto de estados del AFN: todos los alcanzables solo con ε.
- **move(S, a)**: estados alcanzables desde `S` con una transición etiquetada `a`.
- El **estado inicial** del AFD es el ε-cierre del estado inicial del AFN.
- Para cada estado AFD (representado internamente por la clave ordenada de IDs del AFN, por ejemplo `0,1,3`) y cada símbolo `a` del alfabeto del AFN, si `move` no es vacío, se añade una transición al ε-cierre del resultado.

El alfabeto en esta fase es solo el conjunto de símbolos que **aparecen en las transiciones del AFN** (no todo el ASCII).

### 4. Alfabeto para completar el AFD (modo léxico)

En la interfaz hay un control **“Alfabeto Σ para completar el AFD”**:

| Modo | Significado |
|------|-------------|
| **Regex ∪ ASCII imprimible (`0x20`–`0x7E`)** (predeterminado) | Σ incluye todos los caracteres imprimibles ASCII además de los que salgan de la regex. Sirve para ver **transiciones al error** cuando el usuario podría escribir letras, dígitos, puntuación, etc., aunque el token solo admita, por ejemplo, dígitos. |
| **Solo símbolos que aparecen en la regex** | Σ es mínimo: solo lo que la regex “menciona”. Útil para diagramas abstractos donde no se modelan caracteres “fuera” del patrón. |

Sin ampliar Σ, un patrón como `[0-9]+` no tiene aristas para la letra `a` porque `a` no está en el alfabeto del AFN; el completado no añade error para `a`. Con Σ ampliado, **sí** aparece el estado de error para entradas no numéricas.

### 5. Completado y estado trampa

Tras fijar Σ, el algoritmo comprueba cada par *(estado, símbolo)*. Si no hay transición, se añade una al estado **`__trap__`** (identificador interno). Ese estado recibe **autobucles** sobre todo Σ: una vez en error léxico, cualquier carácter siguiente sigue en error.

### 6. Minimización

Sobre el AFD **total** y **alcanzable**, se marca pares de estados **distinguibles** (uno aceptador y otro no, o existe un símbolo que lleva a pares ya distinguibles). Los no distinguibles se fusionan. Los IDs de estados minimizados se forman uniendo los IDs anteriores con **`||`** (no con coma), porque los propios estados del subconjunto ya contienen comas en su representación.

### 7. Etiquetas de aristas hacia el error (`src/lib/dfa-layout.ts`)

En lugar de listar decenas de símbolos hacia el estado trampa, si la arista representa **exactamente** el complemento de “todo lo que desde ese estado va a estados que no son error” respecto a Σ, la etiqueta se muestra como:

**`Σ - {A–Z, _, a–z, …}`**

(con rangos compactos en el conjunto entre llaves). El bucle total del error se etiqueta **`Σ`**. Si no encaja ese patrón, se usa la notación compacta por rangos con truncado para aristas muy largas.

### 8. Interfaz y diagrama (`src/components/`)

- **Nodos**: componente propio (`dfa-state-node.tsx`). **Azul** = estado inicial; **doble anillo verde** = aceptación; **rojo** = error/trampa; combinaciones si aplica.
- **React Flow**: zoom, paneo en el lienzo, controles. Los **nodos son arrastrables**; el estado se mantiene con `useNodesState` / `onNodesChange` hasta que cambia el AFD (firma estable del autómata).
- **PNG**: botón que captura el lienzo con `html-to-image`.

---

## Mapa de archivos relevantes

| Ruta | Rol |
|------|-----|
| `src/app/page.tsx` | Página principal que monta la herramienta. |
| `src/components/regex-dfa-tool.tsx` | Campo de regex, selector de Σ, errores, sección del diagrama. |
| `src/components/dfa-viewer.tsx` | Grafo React Flow, arrastre, exportación PNG, firma del AFD para resetear layout. |
| `src/components/dfa-state-node.tsx` | Apariencia de cada estado (colores, doble círculo aceptador). |
| `src/lib/regex-ast.ts` | Tokenización, parser, AST, clases `[...]`. |
| `src/lib/nfa.ts` | Construcción de Thompson. |
| `src/lib/dfa.ts` | Subconjuntos, completado, trampa, no alcanzables, minimización, modos de alfabeto. |
| `src/lib/dfa-layout.ts` | Orden BFS, posiciones por capas, fusión de aristas, formato de etiquetas `Σ - {…}`. |
| `src/lib/regex-to-dfa.ts` | Orquesta parse → AFN → AFD optimizado. |

---

## Limitaciones y matices teóricos

- El motor implementa un **subconjunto práctico** de regex orientado a **tokens léxicos**, no todas las extensiones de motores POSIX/PCRE (grupos nombrados, lookahead, backreferences, etc.).
- Los rangos en clases usan **orden de código UTF-16**; para texto fuera del BMP habría que extender el modelo.
- La **minimización** y el **completado** asumen un AFD bien formado tras el subconjunto; el trampa solo tiene el rol semántico de “error léxico” en la visualización pedagógica.

---

## Referencias teóricas (lectura complementaria)

- Thompson: construcción de AFN-ε a partir de regex.
- Construcción por **subconjuntos** (powerset) para eliminar no determinismo y ε.
- AFD **completo** y **mínimo** en teoría de autómatas y compiladores (Aho *et al.*, *Dragon Book*, etc.).

---

## Despliegue

Puedes desplegar la app en [Vercel](https://vercel.com) u otro hosting compatible con Next.js; consulta la [documentación de despliegue de Next.js](https://nextjs.org/docs/app/building-your-application/deploying).
