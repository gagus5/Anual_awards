-- CONCLAVE AWARDS · PUBLICACIÓN AUTOMÁTICA DE GANADORES. Ejecútalo una vez en el SQL Editor (después de functions.sql y media.sql).
-- Regla: cuando TODAS las personas de access_codes han votado en TODAS las categorías que tienen finalistas,
-- los resultados finales se publican solos (además del interruptor manual 'resultado_2'). Es seguro repetirlo.

create or replace function voters_done() returns int language sql stable security definer set search_path=public as $$
  with cats as (select distinct category_id from finalists)
  select count(*)::int from (
    select v.user_id from votes v join cats c on c.category_id = v.category_id
    group by v.user_id having count(*) = (select count(*) from cats)) t $$;

create or replace function all_voted() returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from finalists) and voters_done() = (select count(*) from access_codes) $$;

create or replace function res2_open() returns boolean language sql stable security definer set search_path=public as $$
  select page_on('resultado_2') or all_voted() $$;

create or replace function vote_progress(p_code text) returns json language plpgsql stable security definer set search_path=public as $$
declare r access_codes := who(p_code);
begin
  return json_build_object('done', voters_done(), 'total', (select count(*) from access_codes), 'open', res2_open());
end $$;

-- El login informa de si 'resultado_2' está abierto (manualmente o por votación completa)
create or replace function bootstrap(p_code text) returns json language plpgsql stable security definer set search_path=public as $$
declare r access_codes := who(p_code);
begin
  return json_build_object('name', r.name, 'role', r.role,
    'pages', (select json_object_agg(name, case when name = 'resultado_2' then enabled or res2_open() else enabled end) from pages),
    'cats', (select coalesce(json_agg(c order by sort, id), '[]'::json) from categories c));
end $$;

-- Con los resultados publicados ya no se puede cambiar el voto
create or replace function cast_vote(p_code text, cat int, fin int) returns void
language plpgsql security definer set search_path=public as $$
declare uid uuid := (who(p_code)).id;
begin
  if not page_on('votacion_2') then raise exception 'Votación cerrada'; end if;
  if res2_open() then raise exception 'Los resultados ya están publicados'; end if;
  if not exists(select 1 from finalists where id=fin and category_id=cat) then raise exception 'Finalista no válido'; end if;
  insert into votes(user_id, category_id, finalist_id) values (uid, cat, fin)
  on conflict (user_id, category_id) do update set finalist_id = excluded.finalist_id;
end $$;

create or replace function results_2(p_code text) returns table(category_id int, name text, votes bigint)
language sql stable security definer set search_path=public as $$
  select f.category_id, f.name, count(v.user_id) from finalists f left join votes v on v.finalist_id = f.id
  where (who(p_code)).id is not null and res2_open() group by f.id order by f.category_id, 3 desc, f.name $$;

create or replace function get_media(p_code text, p_result int)
returns table(category_id int, label text, caption text, kind text, path text)
language plpgsql stable security definer set search_path=public as $$
begin
  perform who(p_code);
  if p_result = 1 and page_on('resultado_1') then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_1 m order by m.category_id, m.sort, m.id;
  elsif p_result = 2 and res2_open() then
    return query select m.category_id, m.label, m.caption, m.kind, m.path from media_resultado_2 m order by m.category_id, m.sort, m.id;
  end if;
end $$;

revoke execute on function voters_done, all_voted, res2_open, vote_progress from public, anon, authenticated;
grant execute on function vote_progress to anon, authenticated;
