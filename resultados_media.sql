-- CONCLAVE AWARDS · En el Resultado final, las tarjetas usan primero los archivos del "Resultado final" y,
-- si un finalista no tiene, los de la votación (así no quedan sin imagen). Ejecútalo una vez. Es seguro repetirlo.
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
    return query select u.category_id, u.label, u.caption, u.kind, u.path from (
        select m.category_id, m.label, m.caption, m.kind, m.path, 0 as pr, m.sort, m.id from media_resultado_2 m
        union all
        select v.category_id, v.label, v.caption, v.kind, v.path, 1, v.sort, v.id from media_votacion v) u
      order by u.category_id, u.pr, u.sort, u.id;
  end if;
end $$;
grant execute on function get_media to anon, authenticated;
