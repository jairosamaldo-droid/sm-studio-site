# SM Studio

Sitio del estudio. HTML, CSS y JavaScript estáticos — sin build, sin dependencias,
sin framework. Se despliega en Vercel en cada push.

## Estructura

```
index.html        Home
servicios.html    Servicios (8)
planes.html       Planes y precios
portafolio.html   Portafolio
contacto.html     Contacto
assets/site.css   Estilos y paleta
assets/i18n.js    Textos (es/pt/en), monedas, precios y mapas de país
assets/site.js    Idioma, moneda, navegación e interacciones
api/geo.js        Devuelve el país del visitante (headers de Vercel)
vercel.json       URLs limpias y cabeceras
```

## Idioma y moneda

Se eligen solos, en este orden:

1. Lo que el visitante haya elegido antes (`localStorage`)
2. `?lang=es` / `?cur=EUR` en la URL
3. Zona horaria del navegador → país (instantáneo, sin red)
4. `navigator.language`
5. `/api/geo` → país real por IP, corrige el paso 3 si difiere

Idiomas: **es**, **pt**, **en**. Monedas: **USD EUR GBP AUD CAD MXN COP BRL CLP PEN**
(cualquier otro país cae en USD).

Para probar un caso concreto: `/planes?lang=pt&cur=BRL`.

## Cambiar precios

En `assets/i18n.js`, objeto `PRICES`. Son **precios locales curados**, no
conversiones automáticas — así los números quedan redondos en cada mercado.
Si cambias uno, revisa que el resto de esa moneda siga siendo coherente.

```js
COP: { essential: 2750000, professional: 5950000, growth: 11500000, care: 320000 },
```

## Cambiar textos

En `assets/i18n.js`, objetos `ES`, `PT` y `EN`. **Los tres deben tener exactamente
las mismas claves.** En el HTML:

- `data-i18n="clave"` → reemplaza el texto
- `data-i18n-html="clave"` → permite etiquetas (`<b>`)
- `data-i18n-attr="placeholder:clave"` → reemplaza un atributo

## Pendientes antes de salir a producción

- `hello@smstudio.co` y `https://wa.me/610000000` son datos de ejemplo:
  reemplázalos en los 5 HTML.
- El formulario de contacto abre el cliente de correo del visitante. Para
  recibirlo en el servidor, apunta `action` a Formspree o a una función de
  Vercel y quita el `preventDefault()` en `initForm()` (`assets/site.js`).
- Los proyectos del portafolio son ejemplos representativos, no clientes reales.
