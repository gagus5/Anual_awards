-- Si ya existían las tablas, comprueba antes sus columnas con:
--   select table_name, column_name, data_type from information_schema.columns where table_name like 'media_resultado_%' order by 1, ordinal_position;
-- Deben ser: id, category_id, label, caption, path, kind, sort, created_at.

-- CONCLAVE AWARDS · ARCHIVOS (clips y capturas) para los resultados. Ejecútalo una vez en el SQL Editor, después de functions.sql.

-- 1) Bucket de Storage. Público para poder verse en la web, pero SIN listado y con nombres de archivo imposibles de adivinar.
--    Nadie puede subir ni borrar desde la web: solo tú, desde el panel de Supabase.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resultados', 'resultados', true, 52428800,   -- 50 MB por archivo (límite del plan gratuito)
        array['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2) Una tabla de archivos por cada resultado (se puede repetir sin problema: si ya existen, las respeta y completa columnas)
create table if not exists media_resultado_1 (
  id serial primary key,
  category_id int not null references categories(id) on delete cascade,
  label text check (char_length(label) <= 80),      -- nominado al que acompaña (opcional)
  caption text check (char_length(caption) <= 200), -- pie de foto/clip (opcional)
  path text not null unique check (path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$'),
  kind text not null check (kind in ('imagen','video')),
  sort int not null default 0,
  created_at timestamptz default now());
create table if not exists media_resultado_2 (
  id serial primary key,
  category_id int not null references categories(id) on delete cascade,
  label text check (char_length(label) <= 80),
  caption text check (char_length(caption) <= 200),
  path text not null unique check (path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$'),
  kind text not null check (kind in ('imagen','video')),
  sort int not null default 0,
  created_at timestamptz default now());

alter table media_resultado_1 add column if not exists label text check (char_length(label) <= 80);
alter table media_resultado_1 add column if not exists caption text check (char_length(caption) <= 200);
alter table media_resultado_1 add column if not exists sort int not null default 0;
alter table media_resultado_1 add column if not exists kind text;
alter table media_resultado_1 enable row level security;
alter table media_resultado_2 add column if not exists label text check (char_length(label) <= 80);
alter table media_resultado_2 add column if not exists caption text check (char_length(caption) <= 200);
alter table media_resultado_2 add column if not exists sort int not null default 0;
alter table media_resultado_2 add column if not exists kind text;
alter table media_resultado_2 enable row level security;
revoke all on media_resultado_1, media_resultado_2 from anon, authenticated;
revoke all on sequence media_resultado_1_id_seq, media_resultado_2_id_seq from anon, authenticated;

-- 3) La web solo recibe los archivos cuando el resultado correspondiente está activado
create or replace function get_media(p_code text, p_result int)
returns table(category_id int, label text, caption text, kind text, path text)
language plpgsql stable security definer set search_path=public as $$
begin
  perform who(p_code);
  if p_result = 1 and page_on('resultado_1') then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_1 m order by m.category_id, m.sort, m.id;
  elsif p_result = 2 and page_on('resultado_2') then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_2 m order by m.category_id, m.sort, m.id;
  end if;
end $$;

-- 4) Herramientas SOLO para ti
create or replace function new_media_name(ext text) returns text language sql as $$ select gen_random_uuid()::text || '.' || lower(ext) $$;
create or replace function add_media(p_result int, p_category int, p_path text, p_label text default null, p_caption text default null, p_sort int default 0)
returns void language plpgsql set search_path=public as $$
declare k text := case when lower(p_path) ~ '\.(mp4|webm)$' then 'video' else 'imagen' end;
begin
  if p_result = 1 then insert into media_resultado_1(category_id,label,caption,path,kind,sort) values (p_category,p_label,p_caption,p_path,k,p_sort);
  elsif p_result = 2 then insert into media_resultado_2(category_id,label,caption,path,kind,sort) values (p_category,p_label,p_caption,p_path,k,p_sort);
  else raise exception 'p_result debe ser 1 o 2'; end if;
end $$;

revoke execute on function get_media, new_media_name, add_media from public, anon, authenticated;
grant execute on function get_media to anon, authenticated;

-- CÓMO SUBIR UN CLIP O CAPTURA (ejemplo: un clip para el resultado 2, categoría 1):
--   1) select new_media_name('mp4');                 -- devuelve p. ej. 3f2c...e1.mp4  (el nombre que debe tener el archivo)
--   2) Storage → bucket "resultados" → Upload file: sube el archivo renombrado con ESE nombre exacto.
--   3) select add_media(2, 1, '3f2c...e1.mp4', 'Nombre del finalista', 'Pie opcional', 0);
-- Para quitar uno: borra el archivo en Storage y la fila en la tabla media_resultado_X (Table Editor).
