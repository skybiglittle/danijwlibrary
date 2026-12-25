# Mi cuaderno de JW Library

Importas tu copia `.jwlibrary` una vez y tus notas, subrayados e imágenes quedan guardados en Neon (Postgres). La web, alojada en Render, los muestra protegidos con contraseña.

## 1. Base de datos en Neon
1. Crea un proyecto en https://neon.tech (el plan gratuito basta).
2. En el panel pulsa **Connect** y copia la cadena de conexión (`postgresql://...?sslmode=require`).
3. No hace falta crear tablas: el servidor las crea solo.

## 2. Subir el código a GitHub
Crea un repositorio privado y sube el contenido de esta carpeta (sin `node_modules`).

## 3. Web en Render
1. En https://render.com elige **New → Blueprint** y selecciona tu repositorio (usa `render.yaml`).
   También vale **New → Web Service** con: Build `npm install`, Start `node server.js`.
2. Añade estas variables de entorno:
   - `DATABASE_URL`: la cadena de Neon.
   - `APP_PASSWORD`: la contraseña que quieras para entrar.
3. Cuando termine el despliegue, abre la URL, escribe cualquier usuario y tu contraseña, y arrastra tu `.jwlibrary`.

## Probarlo en tu ordenador
```
npm install
DATABASE_URL="postgresql://..." APP_PASSWORD="tu-clave" npm start
```
Abre http://localhost:3000

## Notas
- Importar otra copia **sustituye** los datos anteriores.
- Se guarda también el archivo `.jwlibrary` original, tal cual, y puedes bajarlo con el botón «Descargar sin notas». Se conservan las 3 últimas copias importadas (botón «Copias anteriores»).
- Las imágenes y el archivo original se guardan en la propia base de datos (bytea); con tu copia actual ocupa unos 13 MB de los 500 MB del plan gratuito de Neon.
- En el plan gratuito de Render la web se duerme tras un rato sin uso y tarda unos segundos en despertar.
- Sin `APP_PASSWORD` el servidor no arranca, para que tus notas nunca queden públicas.

## Vistas de las notas
- **Compacta** (por defecto): tarjetas pequeñas con la cita, el comienzo de la nota y las etiquetas. Al tocar una se agranda en el sitio.
- **Completa**: las notas enteras en columnas.
- **Una a una**: una tarjeta grande y, debajo, los números para ir cambiando (también con flechas del teclado o deslizando en el móvil).
- Las imágenes tienen vista **Cuadrícula** y **Una a una**. La vista elegida se recuerda en cada dispositivo.
