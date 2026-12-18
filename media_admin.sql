-- CONCLAVE AWARDS · SUBIDA DE ARCHIVOS DESDE LA WEB (solo admins). Ejecútalo una vez en el SQL Editor,
-- después de media.sql, votacion_automatica.sql y media_votacion.sql. Es seguro repetirlo.
--
-- Cómo se mantiene seguro sin cuentas: el admin pide un "ticket" de subida (la función comprueba su código y rol).
-- El ticket reserva un nombre de archivo aleatorio y caduca a los 15 min. Storage SOLO acepta subidas a un nombre
-- con ticket vigente, y después el admin confirma para registrar el archivo. Sin ticket, nadie puede subir nada.

create table if not exists upload_tickets (
  path text primary key,
  target int not null check (target in (0, 2)),              -- 0 = tarjetas de votación, 2 = resultado final
  category_id int not null references categories(id) on delete cascade,
  label text not null,
  kind text not null check (kind in ('imagen','video')),
  used boolean not null default false,
  expires_at timestamptz not null);
alter table upload_tickets enable row level security;
revoke all on upload_tickets from anon, authenticated;

create or replace function upload_allowed(n text) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from upload_tickets where path = n and not used and expires_at > now()) $$;

drop policy if exists conclave_ticket_upload on storage.objects;
create policy conclave_ticket_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'resultados' and public.upload_allowed(name));

create or replace function admin_request_upload(p_code text, p_target int, p_cat int, p_label text, p_ext text) returns text
language plpgsql security definer set search_path=public as $$
declare e text := lower(p_ext); k text; p text; nm text;
begin
  perform need_admin(p_code);
  if p_target not in (0, 2) then raise exception 'Destino no válido'; end if;
  if e not in ('png','jpg','jpeg','webp','gif','mp4','webm') then raise exception 'Formato no permitido'; end if;
  if e = 'jpeg' then e := 'jpg'; end if;
  select name into nm from finalists where category_id = p_cat and lower(name) = lower(btrim(p_label));
  if nm is null then raise exception 'Ese finalista no existe en la categoría'; end if;
  k := case when e in ('mp4','webm') then 'video' else 'imagen' end;
  delete from upload_tickets where expires_at < now() - interval '1 day';
  p := gen_random_uuid()::text || '.' || e;
  insert into upload_tickets(path, target, category_id, label, kind, expires_at) values (p, p_target, p_cat, nm, k, now() + interval '15 minutes');
  return p;
end $$;

create or replace function admin_finish_upload(p_code text, p_path text) returns void
language plpgsql security definer set search_path=public as $$
declare t upload_tickets;
begin
  perform need_admin(p_code);
  select * into t from upload_tickets where path = p_path and not used;
  if t.path is null then raise exception 'Subida no autorizada o ya registrada'; end if;
  if not exists(select 1 from storage.objects where bucket_id = 'resultados' and name = p_path) then
    raise exception 'El archivo no llegó a subirse'; end if;
  if t.target = 0 then
    insert into media_votacion(category_id, label, path, kind, sort)
    values (t.category_id, t.label, t.path, t.kind, (select coalesce(max(sort),0)+1 from media_votacion where category_id = t.category_id and lower(label) = lower(t.label)));
  else
    insert into media_resultado_2(category_id, label, path, kind, sort)
    values (t.category_id, t.label, t.path, t.kind, (select coalesce(max(sort),0)+1 from media_resultado_2 where category_id = t.category_id and lower(label) = lower(t.label)));
  end if;
  update upload_tickets set used = true where path = p_path;
end $$;

create or replace function admin_media(p_code text, p_target int)
returns table(id int, category_id int, label text, caption text, kind text, path text, sort int)
language plpgsql stable security definer set search_path=public as $$
begin
  perform need_admin(p_code);
  if p_target = 0 then
    return query select m.id, m.category_id, m.label, m.caption, m.kind, m.path, m.sort from media_votacion m order by m.category_id, m.sort, m.id;
  else
    return query select m.id, m.category_id, m.label, m.caption, m.kind, m.path, m.sort from media_resultado_2 m order by m.category_id, m.sort, m.id;
  end if;
end $$;

-- Quita el archivo de la web (la fila). El archivo físico queda sin enlace; puedes borrarlo luego en Storage.
create or replace function admin_delete_media(p_code text, p_target int, p_id int) returns void
language plpgsql security definer set search_path=public as $$
begin
  perform need_admin(p_code);
  if p_target = 0 then delete from media_votacion where id = p_id; else delete from media_resultado_2 where id = p_id; end if;
end $$;

revoke execute on function upload_allowed, admin_request_upload, admin_finish_upload, admin_media, admin_delete_media from public, anon, authenticated;
grant execute on function upload_allowed, admin_request_upload, admin_finish_upload, admin_media, admin_delete_media to anon, authenticated;
