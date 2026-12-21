-- Timbra: aggiornamento del 21/12/2026
-- Un permesso a ore (per esempio dalle 14) non ferma più il promemoria di entrata del mattino.
-- Incolla tutto nell'SQL Editor di Supabase e premi «Run». Si può eseguire più volte.

create or replace function public.push_due(p_now timestamptz default now())
returns table(user_id uuid, title text, body text, tag text)
language plpgsql security definer set search_path = public as $$
declare cfg jsonb; tz text; l timestamp; d date; m int; tin int; tout int; dow int; fest boolean;
        r record; t record; day jsonb; sc jsonb; cov boolean; n int; due timestamptz; rem int; who uuid; hp jsonb; o2 text; t2 int; sd text;
begin
  select data into cfg from docs where coll = 'settings' and id = 'company';
  select coalesce(data->>'out2', '') into o2 from docs where coll = 'settings' and id = 'rules';
  o2 := coalesce(o2, '');
  tz := coalesce(nullif(cfg->>'tz', ''), 'Europe/Rome');
  l := p_now at time zone tz; d := l::date; m := extract(hour from l)::int * 60 + extract(minute from l)::int;
  dow := extract(dow from l)::int;
  fest := public.is_holiday(d);

  if not fest then
    for r in select p.id, p.hr from profiles p where p.active and p.can_punch and exists (select 1 from push_subs s where s.user_id = p.id) loop
      if jsonb_typeof(r.hr->'wk') = 'object' then
        sc := r.hr->'wk'->(dow::text);
      elsif dow between 1 and 5 then
        sc := jsonb_build_object('in', cfg->>'in', 'out', cfg->>'out');
      else
        sc := null;
      end if;
      if sc is null or jsonb_typeof(sc) <> 'object' or coalesce(sc->>'in', '') = '' or coalesce(sc->>'out', '') = '' then continue; end if;
      tin := public.hhmm_min(sc->>'in', 540); tout := public.hhmm_min(sc->>'out', 1080);

      select data into day from docs where coll = 'days' and id = r.id::text || '_' || d::text;
      select exists (select 1 from docs q where q.coll = 'reqs' and q.data->>'uid' = r.id::text and q.data->>'status' in ('approved', 'pending')
                       and coalesce(q.data->>'type', '') <> 'modifica' and q.data->>'from' <= d::text
                       and coalesce(q.data->>'to', q.data->>'from') >= d::text
                       -- un permesso non di giornata intera (anche se segna solo le ore, senza orario) non ferma i promemoria
                       and not (coalesce(q.data->>'type', '') = 'permesso' and coalesce(q.data->>'full', '') <> 'true')) into cov;
      if cov then continue; end if;
      -- permesso a ore approvato oggi: sposta l'entrata (permesso a inizio giornata) o l'uscita (a fine giornata)
      select q.data into hp from docs q where q.coll = 'reqs' and q.data->>'uid' = r.id::text and q.data->>'status' = 'approved'
         and public.req_hourly(q.data) and q.data->>'from' <= d::text and coalesce(q.data->>'to', q.data->>'from') >= d::text limit 1;
      if hp is not null then
        if public.hhmm_min(hp->>'hin', 0) <= tin then tin := public.hhmm_min(hp->>'hout', tin);
        elsif public.hhmm_min(hp->>'hout', 1440) >= tout then tout := public.hhmm_min(hp->>'hin', tout);
        end if;
      end if;
      if m >= tin - 5 and m < tout and coalesce(day->>'in', '') = '' and coalesce(day->>'off', '') in ('', 'false') then
        insert into push_log(key) values ('in:' || r.id || ':' || d) on conflict do nothing;
        get diagnostics n = row_count;
        if n = 1 then user_id := r.id; title := 'Timbra l''entrata'; body := case when m < tin then 'Alle ' || to_char(make_time(tin / 60, tin % 60, 0), 'HH24:MI') || ' inizia il tuo orario: ricordati di timbrare l''entrata.' else 'Non hai ancora timbrato l''entrata (orario ' || to_char(make_time(tin / 60, tin % 60, 0), 'HH24:MI') || ').' end; tag := 'in'; return next; end if;
      end if;
      if m >= tout + 5 and coalesce(day->>'in', '') <> '' and coalesce(day->>'out', '') = '' then
        insert into push_log(key) values ('out:' || r.id || ':' || d) on conflict do nothing;
        get diagnostics n = row_count;
        if n = 1 then user_id := r.id; title := 'Timbra l''uscita'; body := 'Il tuo orario è finito alle ' || to_char(make_time(tout / 60, tout % 60, 0), 'HH24:MI') || ': ricordati di timbrare l''uscita.' || case when hp is not null then ' Oggi sei in permesso dalle ' || (hp->>'hin') || ' alle ' || (hp->>'hout') || '.' else '' end; tag := 'out'; return next; end if;
      end if;
      -- secondo avviso: all'ora scelta in Impostazioni (settings/rules.out2, es. '19:00'; 'off' = spento),
      -- se non è scelta un'ora e mezza dopo la fine dell'orario; solo se l'uscita non è ancora timbrata
      -- e il primo è partito da almeno 30 minuti, così non arrivano due avvisi insieme
      t2 := case when o2 = 'off' then 100000 when o2 ~ '^\d{1,2}:\d{2}$' then greatest(public.hhmm_min(o2, 0), tout + 30) else tout + 90 end;
      if m >= t2 and coalesce(day->>'in', '') <> '' and coalesce(day->>'out', '') = ''
         and exists (select 1 from push_log g where g.key = 'out:' || r.id || ':' || d and g.at <= p_now - interval '30 minutes') then
        insert into push_log(key) values ('out2:' || r.id || ':' || d) on conflict do nothing;
        get diagnostics n = row_count;
        if n = 1 then user_id := r.id; title := 'Uscita non ancora timbrata'; body := 'Sei ancora al lavoro? Il tuo orario è finito alle ' || to_char(make_time(tout / 60, tout % 60, 0), 'HH24:MI') || ' e l''uscita non risulta. Se hai finito, apri l''app e timbra l''uscita.'; tag := 'out'; return next; end if;
      end if;
    end loop;
  end if;

  -- promemoria dei ticket con data, ora e "promemoria" impostati (anche nei festivi);
  -- per i lavori su più giorni il promemoria è per il primo giorno (dal), la scadenza resta l'ultimo (due)
  for t in select x.id, x.data from docs x where x.coll = 'tix' and coalesce(x.data->>'status', 'Fare') <> 'Fatto'
             and x.data->>'due' ~ '^\d{4}-\d{2}-\d{2}$' and x.data->>'time' ~ '^\d{1,2}:\d{2}$' and x.data->>'rem' ~ '^\d+$' loop
    rem := (t.data->>'rem')::int;
    if rem <= 0 then continue; end if;
    sd := case when t.data->>'dal' ~ '^\d{4}-\d{2}-\d{2}$' and t.data->>'dal' < t.data->>'due' then t.data->>'dal' else t.data->>'due' end;
    due := (sd || ' ' || (t.data->>'time'))::timestamp at time zone tz;
    if p_now >= due - rem * interval '1 minute' and p_now < due + interval '30 minutes' then
      insert into push_log(key) values ('tix:' || t.id || ':' || sd || ':' || rem) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 1 then
        for who in select distinct v::uuid from (select t.data->>'uid' as v union select jsonb_array_elements_text(case when jsonb_typeof(t.data->'assignees') = 'array' then t.data->'assignees' else '[]'::jsonb end)) z
                    where v ~ '^[0-9a-f-]{36}$' loop
          user_id := who; title := 'Ticket in scadenza'; body := coalesce(t.data->>'title', '') || ' · ' || sd || ' ' || (t.data->>'time'); tag := 'tix' || t.id; return next;
        end loop;
      end if;
    end if;
  end loop;

  -- ticket scaduto (non segnato «Fatto»): scade a fine giornata (orario di uscita della ditta)
  -- o alla fine dell'intervento se finisce più tardi; un avviso solo, entro un giorno dalla scadenza,
  -- a chi l'ha inserito e agli assegnati. Nell'app si sceglie se ripianificarlo, cambiarlo o cancellarlo.
  for t in select x.id, x.data from docs x where x.coll = 'tix' and coalesce(x.data->>'status', 'Fare') <> 'Fatto'
             and x.data->>'due' ~ '^\d{4}-\d{2}-\d{2}$' loop
    tout := public.hhmm_min(cfg->>'out', 1080);
    if t.data->>'time' ~ '^\d{1,2}:\d{2}$' then
      tout := greatest(tout, least(1439, public.hhmm_min(t.data->>'time', 0) + case when t.data->>'dur' ~ '^\d{1,4}(\.\d+)?$' then (t.data->>'dur')::numeric::int else 60 end));
    end if;
    due := (t.data->>'due')::date::timestamp at time zone tz + tout * interval '1 minute';
    if p_now >= due and p_now < due + interval '1 day' then
      insert into push_log(key) values ('late:' || t.id || ':' || (t.data->>'due')) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 1 then
        for who in select distinct v::uuid from (select t.data->>'uid' as v union select jsonb_array_elements_text(case when jsonb_typeof(t.data->'assignees') = 'array' then t.data->'assignees' else '[]'::jsonb end)) z
                    where v ~ '^[0-9a-f-]{36}$' loop
          user_id := who; title := 'Ticket scaduto'; body := coalesce(t.data->>'title', '') || ' non è stato segnato come fatto entro il ' || to_char((t.data->>'due')::date, 'DD/MM') || '. Apri l''app per ripianificarlo, modificarlo o cancellarlo.'; tag := 'late' || t.id; return next;
        end loop;
      end if;
    end if;
  end loop;
end $$;
revoke execute on function public.push_due(timestamptz) from public, anon, authenticated;
