// Genera src/app/config.ts a partir de variables de entorno (secretos de GitHub Actions).
import { mkdirSync, writeFileSync } from 'node:fs';

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_ANON_KEY?.trim();
if (!url || !key) { console.error('Faltan los secretos SUPABASE_URL y/o SUPABASE_ANON_KEY.'); process.exit(1); }
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) { console.error('SUPABASE_URL debe tener la forma https://xxxx.supabase.co'); process.exit(1); }

mkdirSync('src/app', { recursive: true });
writeFileSync('src/app/config.ts',
  `export const SUPABASE_URL = ${JSON.stringify(url.replace(/\/$/, ''))};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(key)};\n`);
console.log('config.ts generado desde los secretos.');
