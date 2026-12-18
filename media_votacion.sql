-- CONCLAVE AWARDS · IMÁGENES Y CLIPS PARA LAS TARJETAS DE LA VOTACIÓN FINAL.
-- Ejecútalo una vez en el SQL Editor (después de media.sql y votacion_automatica.sql). Es seguro repetirlo.

create table if not exists media_votacion (
  id serial primary key,
  category_id int not null references categories(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),   -- nombre del finalista (igual que en finalists.name; no distingue mayúsculas)
  caption text check (char_length(caption) <= 200),
  path text not null unique check (path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$'),
  kind text not null check (kind in ('imagen','video')),
  sort int not null default 0,
  created_at timestamptz default now());
alter table media_votacion enable row level security;
revoke all on media_votacion from anon, authenticated;
revoke all on sequence media_votacion_id_seq from anon, authenticated;

-- p_result: 0 = votación final (solo mientras está abierta), 1 = resultado 1, 2 = resultado 2
create or replace function get_media(p_code text, p_result int)
returns table(category_id int, label text, caption text, kind text, path text)
language plpgsql stable security definer set search_path=public as $$
begin
  perform who(p_code);
  if p_result = 0 and page_on('votacion_2') and not res2_open() then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_votacion m order by m.category_id, m.sort, m.id;
  elsif p_result = 1 and page_on('resultado_1') then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_1 m order by m.category_id, m.sort, m.id;
  elsif p_result = 2 and res2_open() then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_2 m order by m.category_id, m.sort, m.id;
  end if;
end $$;

create or replace function add_media(p_result int, p_category int, p_path text, p_label text default null, p_caption text default null, p_sort int default 0)
returns void language plpgsql set search_path=public as $$
declare k text := case when lower(p_path) ~ '\.(mp4|webm)$' then 'video' else 'imagen' end;
begin
  if p_result = 0 then
    if coalesce(btrim(p_label),'') = '' then raise exception 'Para la votación hay que indicar el nombre del finalista en p_label'; end if;
    insert into media_votacion(category_id,label,caption,path,kind,sort) values (p_category,p_label,p_caption,p_path,k,p_sort);
  elsif p_result = 1 then insert into media_resultado_1(category_id,label,caption,path,kind,sort) values (p_category,p_label,p_caption,p_path,k,p_sort);
  elsif p_result = 2 then insert into media_resultado_2(category_id,label,caption,path,kind,sort) values (p_category,p_label,p_caption,p_path,k,p_sort);
  else raise exception 'p_result debe ser 0, 1 o 2'; end if;
end $$;
revoke execute on function add_media from public, anon, authenticated;
grant execute on function get_media to anon, authenticated;

-- CÓMO AÑADIR LA IMAGEN O EL CLIP DE UN FINALISTA:
--   1) select new_media_name('jpg');        -- o 'png', 'webp', 'mp4', 'webm'
--   2) Storage → bucket "resultados" → sube el archivo con ESE nombre exacto.
--   3) select add_media(0, <id categoría>, '<nombre>.jpg', 'Nombre del finalista', null, 0);
-- Por finalista: la primera imagen (sort más bajo) es la portada de la tarjeta; el primer vídeo se reproduce al pasar el ratón.
-- Una imagen vertical (proporción 3:4) queda mejor. Se pueden añadir varias y se navega entre ellas a pantalla completa.
