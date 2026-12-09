-- STEP 14 · RISORSE USATE E RIMANENTI (piano gratuito Supabase)
-- Cosa fa: aggiunge la funzione uso_risorse() che il riquadro «📊 Risorse» (Team) usa per mostrare
--  spazio del database, spazio dei file (vocali), utenti e cosa occupa più spazio.
--  Solo Proprietario e Admin possono leggerla. Non modifica nessun dato. Si può eseguire più volte.
create or replace function public.uso_risorse() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.my_role(), '') not in ('admin', 'super') then
    raise exception 'Solo Proprietario e Admin possono vedere le risorse';
  end if;
  return jsonb_build_object(
    'db', pg_database_size(current_database()),
    'file', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o),
    'nfile', (select count(*) from storage.objects),
    'vocali', (select count(*) from storage.objects o where o.bucket_id = 'ticket-audio'),
    'utenti', (select count(*) from public.profiles),
    'attivi', (select count(*) from public.profiles p where p.active),
    'mese', (select count(*) from auth.users u where u.last_sign_in_at >= date_trunc('month', now())),
    'tabelle', (select coalesce(jsonb_agg(jsonb_build_object('t', t.relname, 'b', t.b) order by t.b desc), '[]'::jsonb)
                from (select c.relname, pg_total_relation_size(c.oid) as b from pg_class c
                      join pg_namespace n on n.oid = c.relnamespace
                      where n.nspname = 'public' and c.relkind = 'r'
                      order by b desc limit 6) t));
end $$;
revoke execute on function public.uso_risorse() from public, anon;
grant execute on function public.uso_risorse() to authenticated;
