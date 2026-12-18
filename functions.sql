-- CONCLAVE AWARDS · FUNCIONES Y SEGURIDAD. Ejecútalo en el SQL Editor SOBRE TU BASE DE DATOS YA CREADA (no crea ni modifica tablas).
-- Es seguro repetirlo: usa "create or replace".

-- Las tablas quedan CERRADAS al público: RLS activado sin políticas y sin permisos. Todo pasa por funciones que validan el código.
alter table access_codes enable row level security; alter table categories enable row level security;
alter table pages enable row level security;        alter table nominations enable row level security;
alter table finalists enable row level security;    alter table votes enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

create or replace function page_on(n text) returns boolean language sql stable security definer set search_path=public
 as $$ select coalesce((select enabled from pages where name=n),false) $$;

create or replace function who(p_code text) returns access_codes language plpgsql stable security definer set search_path=public as $$
declare r access_codes;
begin
  select * into r from access_codes where code_hash = sha256(convert_to(coalesce(p_code,''),'utf8'));
  if r.id is null then raise exception 'Código no válido'; end if;
  return r;
end $$;
create or replace function need_admin(p_code text) returns uuid language plpgsql stable security definer set search_path=public as $$
declare r access_codes := who(p_code);
begin if r.role <> 'admin' then raise exception 'Solo admins'; end if; return r.id; end $$;

create or replace function bootstrap(p_code text) returns json language plpgsql stable security definer set search_path=public as $$
declare r access_codes := who(p_code);
begin
  return json_build_object('name', r.name, 'role', r.role,
    'pages', (select json_object_agg(name, enabled) from pages),
    'cats', (select coalesce(json_agg(c order by sort, id), '[]'::json) from categories c));
end $$;

create or replace function my_nominations(p_code text) returns table(category_id int, nominee text)
language sql stable security definer set search_path=public as $$
  select n.category_id, n.nominee from nominations n where n.user_id = (who(p_code)).id order by n.id $$;

create or replace function submit_nominations(p_code text, cat int, names text[]) returns void
language plpgsql security definer set search_path=public as $$
declare uid uuid := (who(p_code)).id; clean text[];
begin
  if not page_on('votacion_1') then raise exception 'Nominaciones cerradas'; end if;
  select coalesce(array_agg(n), '{}') into clean from (
    select (array_agg(btrim(x)))[1] n from unnest(names) x where btrim(x) <> '' group by lower(btrim(x)) limit 4) s;
  if array_length(clean,1) is null then raise exception 'Nomina al menos a uno'; end if;
  delete from nominations where user_id=uid and category_id=cat;
  insert into nominations(user_id, category_id, nominee) select uid, cat, unnest(clean);
end $$;

create or replace function get_finalists(p_code text) returns table(id int, category_id int, name text)
language sql stable security definer set search_path=public as $$
  select f.id, f.category_id, f.name from finalists f
  where (who(p_code)).id is not null and (page_on('votacion_2') or (who(p_code)).role='admin') order by f.id $$;

create or replace function my_votes(p_code text) returns table(category_id int, finalist_id int)
language sql stable security definer set search_path=public as $$
  select v.category_id, v.finalist_id from votes v where v.user_id = (who(p_code)).id $$;

create or replace function cast_vote(p_code text, cat int, fin int) returns void
language plpgsql security definer set search_path=public as $$
declare uid uuid := (who(p_code)).id;
begin
  if not page_on('votacion_2') then raise exception 'Votación cerrada'; end if;
  if not exists(select 1 from finalists where id=fin and category_id=cat) then raise exception 'Finalista no válido'; end if;
  insert into votes(user_id, category_id, finalist_id) values (uid, cat, fin)
  on conflict (user_id, category_id) do update set finalist_id = excluded.finalist_id;
end $$;

-- Resultado 1: los 4 más nominados por categoría, sin votantes ni recuentos
create or replace function results_1(p_code text) returns table(category_id int, nominee text)
language sql stable security definer set search_path=public as $$
  select category_id, nominee from (
    select category_id, min(nominee) nominee,
      row_number() over (partition by category_id order by count(*) desc, min(nominee)) rn
    from nominations group by category_id, lower(btrim(nominee))) t
  where rn <= 4 and (who(p_code)).id is not null and page_on('resultado_1') order by category_id, rn $$;

-- Resultado 2: finalistas con votos, sin votantes
create or replace function results_2(p_code text) returns table(category_id int, name text, votes bigint)
language sql stable security definer set search_path=public as $$
  select f.category_id, f.name, count(v.user_id) from finalists f left join votes v on v.finalist_id = f.id
  where (who(p_code)).id is not null and page_on('resultado_2') group by f.id order by f.category_id, 3 desc, f.name $$;

create or replace function admin_candidates(p_code text) returns table(category_id int, nominee text, n bigint)
language sql stable security definer set search_path=public as $$
  select category_id, min(nominee), count(*) from nominations
  where need_admin(p_code) is not null group by category_id, lower(btrim(nominee)) order by category_id, 3 desc $$;

create or replace function admin_set_finalists(p_code text, cat int, names text[]) returns void
language plpgsql security definer set search_path=public as $$
declare clean text[];
begin
  perform need_admin(p_code);
  select coalesce(array_agg(n), '{}') into clean from (
    select (array_agg(btrim(x)))[1] n from unnest(names) x where btrim(x) <> '' group by lower(btrim(x)) limit 4) s;
  delete from votes where category_id=cat and finalist_id in
    (select id from finalists where category_id=cat and lower(name) <> all (select lower(unnest(clean))));
  delete from finalists where category_id=cat and lower(name) <> all (select lower(unnest(clean)));
  insert into finalists(category_id, name) select cat, n from unnest(clean) n
    where not exists (select 1 from finalists f where f.category_id=cat and lower(f.name)=lower(n));
end $$;

create or replace function admin_set_page(p_code text, p_name text, p_on boolean) returns void
language plpgsql security definer set search_path=public as $$
begin perform need_admin(p_code); update pages set enabled=p_on where name=p_name; end $$;

-- Herramientas SOLO para ti (SQL Editor). Nadie más puede ejecutarlas.
create or replace function gen_code() returns text language sql volatile set search_path=public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@^_~',
    (get_byte(b, i) % 70) + 1, 1), '')
  from (select gen_random_bytes(32) b) x, generate_series(0, 31) i $$;
create or replace function add_code(p_code text, p_name text, p_role text) returns void language sql set search_path=public as $$
  insert into access_codes(code_hash, name, role) values (sha256(convert_to(p_code,'utf8')), p_name, p_role) $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function bootstrap, my_nominations, submit_nominations, get_finalists, my_votes, cast_vote,
  results_1, results_2, admin_candidates, admin_set_finalists, admin_set_page to anon, authenticated;

create or replace function revoke_code(p_name text) returns void language plpgsql set search_path=public as $$
begin  -- quita el acceso de alguien y borra sus nominaciones y votos
  delete from votes where user_id in (select id from access_codes where name=p_name);
  delete from nominations where user_id in (select id from access_codes where name=p_name);
  delete from access_codes where name=p_name;
end $$;
revoke execute on function gen_code, add_code, revoke_code from public, anon, authenticated;

-- CÓMO CREAR UN CÓDIGO (uno por persona):
--   1) select gen_code();                       -- copia el resultado de 32 caracteres y entrégaselo a esa persona
--   2) select add_code('EL_CODIGO', 'Nombre', 'votante');   -- o 'admin'
-- Para revocar a alguien:  select revoke_code('Nombre');
