# Conclave Awards
Premios del conclave: Angular + Supabase, desplegado en GitHub Pages.

1. Tablas: ver `schema.sql` (solo referencia). Ejecuta `functions.sql` en el SQL Editor de Supabase y crea códigos (`gen_code()` y `add_code()`, ver el final del fichero).
2. Ejecuta `media.sql` (tablas y bucket para clips y capturas de los resultados; instrucciones al final del fichero).
   Después ejecuta `votacion_automatica.sql` (publica los ganadores solos cuando todos han votado).
   Y `media_votacion.sql` (imágenes y clips de las tarjetas de la votación final).
   Y `media_admin.sql` (pantalla Medios: subida de archivos desde la web, solo admins).
   Y `resultados_media.sql` (el resultado final reutiliza las imágenes de la votación si no hay otras).
3. En GitHub: Settings → Secrets and variables → Actions → New repository secret. Crea `SUPABASE_URL` (https://xxxx.supabase.co) y `SUPABASE_ANON_KEY`. El despliegue genera `config.ts` con ellos; no hace falta escribirlos en el repo. (Solo para desarrollo local, edita `src/app/config.ts` sin subirlo.)
4. Settings → Pages → Source: **GitHub Actions**. Cada push a `main` publica la web.
5. En local: `npm install && npm start`.
