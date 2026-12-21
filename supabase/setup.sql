-- Presenze & Ticket Pro (Timbra): installazione completa del database
--
-- Supabase > SQL Editor > New query > incolla TUTTO > Run.
-- Serve per una ditta nuova. Si può anche rieseguire senza perdere dati (non cancella timbrature,
-- richieste, ticket, preventivi o utenti), quindi va bene anche su un database già installato.
-- Fuso orario per "oggi": Europe/Rome (cambialo in can_write_doc e days_stamp se serve).
--
-- Ogni funzione e ogni regola compare UNA volta sola, nella sua versione attuale.
-- Prima di cambiare questo file: i controlli automatici su GitHub lo installano su un database vuoto,
-- lo rieseguono una seconda volta e provano le regole principali (cartella tests/db).
--
-- Indice
--   1) Estensioni
--   2) Tabelle
--   3) Funzioni di supporto (ruoli, permessi, festività, colleghi)
--   4) Regole di accesso (chi vede e chi modifica cosa)
--   5) Protezioni (cosa un utente non può cambiare da solo)
--   6) Timbrature: ora del server e storico modifiche
--  6c) Lavori per cliente o reseller (Home): ora del server, nomi clienti per tutti, cliente nuovo al volo
--   7) Notifiche nell'app e sul telefono (push)
--   8) Preventivi: storico delle modifiche
--  8b) Ticket: storico delle modifiche
--   9) Nuovi utenti e primo accesso
--  10) Aggiornamenti in tempo reale e archivio vocali
--  11) Pulizia di versioni molto vecchie

-- 1) ESTENSIONI (chiamate alla funzione send-push e promemoria ogni minuto)
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- 2) TABELLE

-- profili: uno per utente, collegato all'accesso di Supabase
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'user' check (role in ('user','admin','super')),
  can_punch boolean not null default true,        -- abilitato alla timbratura
  can_edit_past boolean not null default false,   -- può modificare le timbrature passate
  can_request boolean not null default true,      -- può richiedere ferie/permessi
  active boolean not null default true,
  joined boolean not null default false,          -- ha già fatto il primo accesso
  cal_email text,
  cal_sync boolean,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  hr jsonb                                        -- orario settimanale e ore di ferie/permessi spettanti
);
alter table public.profiles enable row level security;
alter table public.profiles add column if not exists hr jsonb;   -- database installati prima di novembre 2026
-- chi ha invitato un utente può essere eliminato senza bloccare nulla (database installati prima)
do $$ declare n text; begin
  select conname into n from pg_constraint
   where conrelid = 'public.profiles'::regclass and contype = 'f'
     and confrelid = 'auth.users'::regclass
     and conkey = array[(select attnum from pg_attribute where attrelid = 'public.profiles'::regclass and attname = 'invited_by')];
  if n is not null then execute format('alter table public.profiles drop constraint %I', n); end if;
  alter table public.profiles add constraint profiles_invited_by_fkey foreign key (invited_by) references auth.users(id) on delete set null;
end $$;

-- dati: timbrature (days), richieste (reqs), ticket (tix), gruppi (groups), impostazioni (settings), preventivi (prev, prevq)
create table if not exists public.docs (
  coll text not null,
  id   text not null,
  data jsonb not null default '{}'::jsonb,
  primary key (coll, id)
);
alter table public.docs enable row level security;

-- notifiche nell'app: create dal database, non falsificabili dal browser
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,                 -- req | decision
  ref text,                           -- id della richiesta
  from_user uuid references auth.users(id) on delete cascade,
  to_user uuid references auth.users(id) on delete cascade,   -- null = per Proprietario e Admin
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;

-- dispositivi che hanno attivato le notifiche sul telefono
create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text,
  created timestamptz not null default now()
);
alter table public.push_subs enable row level security;
-- chiavi e indirizzo della funzione send-push: leggibili solo dal server (nessuna regola di accesso)
create table if not exists public.push_config (k text primary key, v text not null);
alter table public.push_config enable row level security;
create table if not exists public.push_log (key text primary key, at timestamptz not null default now());
alter table public.push_log enable row level security;
revoke all on public.push_config, public.push_log from anon, authenticated;
-- notifica di prova chiesta da un utente
create table if not exists public.push_test (user_id uuid primary key references auth.users(id) on delete cascade, due timestamptz not null);
alter table public.push_test enable row level security;
revoke all on public.push_test from anon, authenticated;

-- storico delle timbrature: leggibile solo da Proprietario e Admin, nessuno lo può modificare dall'app
create table if not exists public.days_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  day_id text not null,          -- <id utente>_<data>
  emp uuid,                      -- dipendente della giornata
  by_user uuid,                  -- chi ha fatto la modifica (vuoto = sistema / pannello Supabase)
  action text not null check (action in ('insert','update','delete')),
  before jsonb,
  after jsonb
);
create index if not exists days_log_day on public.days_log (day_id, at);
alter table public.days_log enable row level security;

-- storico dei preventivi, del listino, dei clienti e dei dati azienda (solo le differenze, senza immagini)
create table if not exists public.prev_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  coll text not null,            -- prevq = preventivo, prev = listino / clienti / azienda
  doc_id text not null,
  by_user uuid,                  -- chi ha fatto la modifica (vuoto = sistema / pannello Supabase)
  action text not null check (action in ('insert','update','delete')),
  info jsonb,                    -- numero, cliente e oggetto del preventivo (per mostrarlo anche se poi viene cancellato)
  changes jsonb                  -- solo ciò che è cambiato
);
create index if not exists prev_log_doc on public.prev_log (coll, doc_id, at desc);
create index if not exists prev_log_at on public.prev_log (at desc);
alter table public.prev_log enable row level security;

-- storico dei ticket: chi, quando, quali campi (prima e dopo), senza le foto
create table if not exists public.tix_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  tix_id text not null,
  by_user uuid,                  -- chi ha fatto la modifica (vuoto = sistema / pannello Supabase)
  action text not null check (action in ('insert','update','delete')),
  title text,                    -- titolo del ticket (per riconoscerlo anche se poi viene cancellato)
  changes jsonb                  -- modifica: {campo: [prima, dopo]}; creazione / cancellazione: copia del ticket
);
create index if not exists tix_log_tix on public.tix_log (tix_id, at desc);
create index if not exists tix_log_at on public.tix_log (at desc);
alter table public.tix_log enable row level security;

-- 3) FUNZIONI DI SUPPORTO
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function public.my_can(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select case when role in ('admin','super') then true
    else case p when 'punch' then can_punch when 'edit_past' then can_edit_past when 'request' then can_request else false end end
    from profiles where id = auth.uid() and active), false)
$$;

create or replace function public.can_write_doc(c text, d jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role()
    when 'super' then true
    when 'admin' then c <> 'settings'
    when 'user' then (d->>'uid') = auth.uid()::text and (
         (c = 'days' and public.my_can('punch')
            and ((d->>'date')::date = (now() at time zone 'Europe/Rome')::date or public.my_can('edit_past')))
      or (c = 'reqs' and (public.my_can('request') or d->>'type' in ('malattia','modifica')))
      or c = 'tix'
      or c = 'work')
    else false end
$$;

-- elenco colleghi (solo nome, niente email) per scegliere a chi assegnare
create or replace function public.team_list() returns table(id uuid, name text, active boolean)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(nullif(p.name, ''), split_part(p.email, '@', 1)), (p.active and p.joined)
  from profiles p where public.my_role() is not null
$$;
revoke execute on function public.team_list() from public, anon;
grant execute on function public.team_list() to authenticated;

-- gruppi (nome e membri) leggibili da tutti gli utenti attivi
create or replace function public.team_groups() returns table(id text, data jsonb)
language sql stable security definer set search_path = public as $$
  select d.id, d.data from docs d where d.coll = 'groups' and public.my_role() is not null
$$;
revoke execute on function public.team_groups() from public, anon;
grant execute on function public.team_groups() to authenticated;

-- data di Pasqua (calendario gregoriano)
create or replace function public.easter_date(y int) returns date
language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int; x int;
begin
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451; x := h + l - 7 * m + 114;
  return make_date(y, x / 31, x % 31 + 1);
end $$;

-- festività nazionali + giorni in più delle Impostazioni ditta ("MM-GG" ogni anno oppure "AAAA-MM-GG")
create or replace function public.is_holiday(p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select to_char(p_day, 'MM-DD') in ('01-01','01-06','04-25','05-01','06-02','08-15','11-01','12-08','12-25','12-26')
      or p_day in (public.easter_date(extract(year from p_day)::int), public.easter_date(extract(year from p_day)::int) + 1)
      or exists (select 1 from docs s,
                   jsonb_array_elements(case when jsonb_typeof(s.data->'hol') = 'array' then s.data->'hol' else '[]'::jsonb end) h
                 where s.coll = 'settings' and s.id = 'company'
                   and h->>'d' in (to_char(p_day, 'YYYY-MM-DD'), to_char(p_day, 'MM-DD')))
$$;

create or replace function public.hhmm_min(t text, def int) returns int
language sql immutable as $$
  select case when t ~ '^\d{1,2}:\d{2}$' then split_part(t, ':', 1)::int * 60 + split_part(t, ':', 2)::int else def end
$$;

-- 4) REGOLE DI ACCESSO
-- profili: ognuno vede il proprio, Proprietario e Admin vedono tutti (nessun insert/delete: i profili nascono con l'invito)
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('admin','super'));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.my_role() in ('admin','super'))
  with check (id = auth.uid() or public.my_role() in ('admin','super'));

-- dati: l'utente vede solo i propri e i ticket assegnati a lui; Admin e Proprietario tutto; le impostazioni le leggono tutti
drop policy if exists docs_read on public.docs;
create policy docs_read on public.docs for select to authenticated
  using (public.my_role() in ('admin','super') or coll = 'settings'
         or (coll in ('days','reqs','tix','work') and data->>'uid' = auth.uid()::text)
         or (coll = 'tix' and coalesce(data->'assignees' ? auth.uid()::text, false)));
drop policy if exists docs_ins on public.docs;
create policy docs_ins on public.docs for insert to authenticated with check (public.can_write_doc(coll, data));
drop policy if exists docs_upd on public.docs;
create policy docs_upd on public.docs for update to authenticated
  using (public.can_write_doc(coll, data)) with check (public.can_write_doc(coll, data));
drop policy if exists docs_del on public.docs;
create policy docs_del on public.docs for delete to authenticated using (public.can_write_doc(coll, data));
-- chi riceve un ticket può aggiornarlo (il trigger sotto lascia cambiare solo lo stato)
drop policy if exists docs_upd_assigned on public.docs;
create policy docs_upd_assigned on public.docs for update to authenticated
  using (coll = 'tix' and public.my_role() is not null and coalesce(data->'assignees' ? auth.uid()::text, false))
  with check (coll = 'tix' and public.my_role() is not null and coalesce(data->'assignees' ? auth.uid()::text, false));

-- regole di arrotondamento e tipi di permesso (settings/rules): le salvano anche gli Admin
drop policy if exists docs_rules_ins on public.docs;
create policy docs_rules_ins on public.docs for insert to authenticated
  with check (coll = 'settings' and id = 'rules' and public.my_role() in ('admin','super'));
drop policy if exists docs_rules_upd on public.docs;
create policy docs_rules_upd on public.docs for update to authenticated
  using (coll = 'settings' and id = 'rules' and public.my_role() in ('admin','super'))
  with check (coll = 'settings' and id = 'rules' and public.my_role() in ('admin','super'));

-- notifiche: Proprietario/Admin leggono quelle per loro, ognuno le proprie
drop policy if exists notif_read on public.notifications;
create policy notif_read on public.notifications for select to authenticated
  using ((to_user is null and public.my_role() in ('admin','super')) or to_user = auth.uid());
drop policy if exists notif_upd on public.notifications;
create policy notif_upd on public.notifications for update to authenticated
  using ((to_user is null and public.my_role() in ('admin','super')) or to_user = auth.uid())
  with check ((to_user is null and public.my_role() in ('admin','super')) or to_user = auth.uid());
-- dispositivi per le notifiche: ognuno solo i propri
drop policy if exists push_subs_own on public.push_subs;
create policy push_subs_own on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- storici: solo lettura per Proprietario e Admin
drop policy if exists days_log_read on public.days_log;
create policy days_log_read on public.days_log for select to authenticated
  using (public.my_role() in ('admin','super'));
drop policy if exists prev_log_read on public.prev_log;
create policy prev_log_read on public.prev_log for select to authenticated
  using (public.my_role() in ('admin','super'));
-- storico dei ticket: chi vede il ticket ne vede lo storico; Proprietario e Admin anche quello dei ticket cancellati
drop policy if exists tix_log_read on public.tix_log;
create policy tix_log_read on public.tix_log for select to authenticated
  using (public.my_role() in ('admin','super')
         or (public.my_role() is not null and exists (select 1 from public.docs d where d.coll = 'tix' and d.id = tix_log.tix_id)));
-- vocali dei ticket: archivio privato
drop policy if exists ticket_audio_ins on storage.objects;
create policy ticket_audio_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'ticket-audio' and public.my_role() is not null);
drop policy if exists ticket_audio_sel on storage.objects;
create policy ticket_audio_sel on storage.objects for select to authenticated
  using (bucket_id = 'ticket-audio' and public.my_role() is not null);
drop policy if exists ticket_audio_del on storage.objects;
create policy ticket_audio_del on storage.objects for delete to authenticated
  using (bucket_id = 'ticket-audio' and (owner_id = auth.uid()::text or public.my_role() in ('admin','super')));
-- 5) PROTEZIONI
-- il dipendente non può cambiarsi da solo ruolo, permessi, orario e saldo ferie
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := public.my_role();
begin
  if auth.uid() is null then return new; end if;            -- funzione inviti / dashboard
  new.id := old.id; new.email := old.email; new.invited_by := old.invited_by;
  new.created_at := old.created_at; new.joined := old.joined;
  if r = 'super' then
    if old.role = 'super' then new.role := 'super'; new.active := true; end if;   -- il Proprietario non si declassa
    if new.role = 'super' and old.role <> 'super' then new.role := old.role; end if;
  elsif r = 'admin' and old.id <> auth.uid() and old.role = 'user' then
    new.role := old.role;                                   -- i ruoli li cambia solo il Proprietario
  else
    if r = 'admin' and old.id <> auth.uid() then raise exception 'Permesso negato'; end if;
    new.role := old.role; new.can_punch := old.can_punch; new.can_edit_past := old.can_edit_past;
    new.can_request := old.can_request; new.active := old.active;
    new.hr := old.hr;                                       -- orario e ferie: li imposta chi gestisce il team
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

-- richieste: l'utente non si approva da solo; ticket: sul proprio sceglie gli assegnatari (solo utenti attivi),
-- su un ticket assegnato da altri cambia solo lo stato (più materiale e ore di lavoro al completamento e il proprio cronometro)
create or replace function public.docs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if tg_op = 'DELETE' then c := old.coll; else c := new.coll; end if;
  -- lavoro in squadra: le funzioni lavoro_squadra / lavoro_azione / lavoro_inizio (controllate) aggiornano i ticket dei colleghi
  if auth.uid() is null or coalesce(public.my_role(), '') <> 'user' or c not in ('reqs','tix')
     or current_setting('timbra.sq', true) = '1' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if c = 'tix' then
    if tg_op = 'DELETE' then return old; end if;
    if tg_op = 'INSERT' or old.data->>'uid' = auth.uid()::text then
      if jsonb_typeof(new.data->'assignees') = 'array' then
        new.data := jsonb_set(new.data, '{assignees}', coalesce((
          select jsonb_agg(v) from jsonb_array_elements_text(new.data->'assignees') v
           where v ~ '^[0-9a-f-]{36}$' and exists (select 1 from profiles p where p.id = v::uuid and p.active)), '[]'::jsonb));
      end if;
      return new;
    else
      new.data := old.data || jsonb_build_object('status',
        case when new.data->>'status' in ('Fare','Attesa','Fatto') then new.data->>'status' else old.data->>'status' end)
        -- al completamento può scrivere anche materiale usato, ore di lavoro e pagina OneNote (rep) e la data di chiusura
        || case when jsonb_typeof(new.data->'rep') = 'object' then jsonb_build_object('rep', new.data->'rep') else '{}'::jsonb end
        || case when jsonb_typeof(new.data->'doneAt') = 'number' then jsonb_build_object('doneAt', new.data->'doneAt') else '{}'::jsonb end
        -- e può usare il proprio cronometro del lavoro (Avvio / Pausa / Fine: lo calcola il trigger tix_clock)
        || case when new.data->>'clk_do' in ('start','pause','stop') then jsonb_build_object('clk_do', new.data->'clk_do') else '{}'::jsonb end
        -- e se il ticket è scaduto può ripianificarlo: solo la data di scadenza (resta nello storico)
        || case when new.data->>'due' ~ '^\d{4}-\d{2}-\d{2}$' then jsonb_build_object('due', new.data->'due') else '{}'::jsonb end
        -- e, per i lavori su più giorni, il primo giorno (dal) quando lo sposta o lo estende ('' = un giorno solo)
        || case when new.data->>'dal' ~ '^(\d{4}-\d{2}-\d{2})?$' then jsonb_build_object('dal', new.data->'dal') else '{}'::jsonb end
        -- e può aggiungere o togliere le foto del lavoro (salvate su Google Drive: qui c'è solo l'elenco)
        || case when jsonb_typeof(new.data->'foto') = 'array' then jsonb_build_object('foto', new.data->'foto') else '{}'::jsonb end
        -- e può spuntare le parti di un ticket unito (chk: una spunta per ogni ticket unito)
        || case when jsonb_typeof(new.data->'chk') = 'array' then jsonb_build_object('chk', new.data->'chk') else '{}'::jsonb end;
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.data := jsonb_set(new.data, '{status}', to_jsonb(case when new.data->>'type' = 'malattia' then 'approved' else 'pending' end));
    return new;
  end if;
  if old.data->>'status' <> 'pending' then raise exception 'Richiesta già gestita'; end if;
  if tg_op = 'UPDATE' then
    new.data := jsonb_set(new.data, '{status}', '"pending"'::jsonb);
    return new;
  end if;
  return old;
end $$;
drop trigger if exists docs_guard on public.docs;
create trigger docs_guard before insert or update or delete on public.docs for each row execute function public.docs_guard();

-- listino per i ticket: i dipendenti scelgono il materiale usato dal listino dei preventivi,
-- ma vedono solo codice, nome e unità (niente prezzi né costi). Manodopera esclusa.
create or replace function public.listino_voci()
returns table (id text, codice text, titolo text, descr text, um text)
language sql stable security definer set search_path = public as $$
  select e->>'id', coalesce(e->>'codice', ''), coalesce(e->>'titolo', ''),
         left(split_part(coalesce(e->>'descr', ''), E'\n', 1), 200), coalesce(e->>'um', '')
    from public.docs d,
         jsonb_array_elements(case when jsonb_typeof(d.data->'v') = 'array' then d.data->'v' else '[]'::jsonb end) e
   where d.coll = 'prev' and d.id = 'listino' and public.my_role() is not null
     and jsonb_typeof(e) = 'object' and coalesce(e->>'cat', '') <> 'man'
$$;
revoke all on function public.listino_voci() from public, anon;
grant execute on function public.listino_voci() to authenticated;

create or replace function public.notif_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  new.id := old.id; new.kind := old.kind; new.ref := old.ref; new.from_user := old.from_user;
  new.to_user := old.to_user; new.message := old.message; new.created_at := old.created_at;   -- si può cambiare solo "read"
  return new;
end $$;
drop trigger if exists notif_guard on public.notifications;
create trigger notif_guard before update on public.notifications for each row execute function public.notif_guard();

-- 6) TIMBRATURE: ORA DEL SERVER E STORICO MODIFICHE
-- Cosa fa:
--  a) Quando si preme "Timbra entrata" / "Timbra uscita" l'app manda punch = 'in' / 'out':
--     l'orario lo scrive il server (fuso Europe/Rome), non il telefono.
--  b) Ogni orario scritto a mano (dipendente o admin) viene marcato in_src/out_src = 'manual',
--     con quando (in_at/out_at) e chi (in_by/out_by) l'ha inserito. Il browser non può falsificare questi campi.
--  c) Ogni creazione, modifica o cancellazione di una giornata finisce in public.days_log,
--     leggibile solo da Proprietario e Admin e non modificabile da nessuno dall'app.

create or replace function public.days_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p text := new.data->>'punch';
  hhmm text := to_char(now() at time zone 'Europe/Rome', 'HH24:MI');
  oggi text := to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD');
  o jsonb := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  d jsonb := new.data - 'punch';
  k text;
begin
  if new.coll <> 'days' then return new; end if;
  foreach k in array array['in', 'out'] loop
    d := d - (k || '_src') - (k || '_at') - (k || '_by');          -- i dati di controllo li scrive solo il server
    if p = k and d->>'date' = oggi then
      d := d || jsonb_build_object(k, hhmm, k || '_src', 'server', k || '_at', now(), k || '_by', auth.uid());
    elsif coalesce(d->>k, '') = '' then
      null;                                                          -- orario vuoto: niente da segnare
    elsif d->>k = coalesce(o->>k, '') then
      if o ? (k || '_src') then                                      -- orario invariato: resta com'era
        d := d || jsonb_build_object(k || '_src', o->(k || '_src'), k || '_at', o->(k || '_at'), k || '_by', o->(k || '_by'));
      end if;
    else
      d := d || jsonb_build_object(k || '_src', 'manual', k || '_at', now(), k || '_by', auth.uid());
    end if;
  end loop;
  new.data := d;
  return new;
end $$;
drop trigger if exists docs_stamp on public.docs;
create trigger docs_stamp before insert or update on public.docs for each row execute function public.days_stamp();

-- 6b) TICKET: CRONOMETRO DEL LAVORO (Avvio / Pausa / Fine lavori)
-- Cosa fa:
--  Ogni tecnico ha il suo cronometro sul ticket, nel campo clk = {utente: {ms: tempo già fatto, on: avviato alle, end: finito}}.
--  L'app manda solo clk_do = 'start' / 'pause' / 'stop': gli orari li scrive il server, non il telefono,
--  e nessuno può cambiare a mano il cronometro (né il proprio né quello degli altri).
--  Quando il ticket diventa «Fatto» tutti i cronometri ancora accesi si fermano.
create or replace function public.tix_clock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a text := new.data->>'clk_do';
  me text := auth.uid()::text;
  t bigint := floor(extract(epoch from now()) * 1000);
  c jsonb := '{}'::jsonb;
  m jsonb; k text; x jsonb; v bigint;
  w jsonb := case when current_setting('timbra.sq', true) = '1' and jsonb_typeof(new.data->'clk_who') = 'object' then new.data->'clk_who' end;
begin
  if new.coll <> 'tix' then return new; end if;
  new.data := new.data - 'clk_do' - 'clk_who';
  if me is null then return new; end if;                             -- pannello Supabase: nessun controllo
  if tg_op = 'UPDATE' and jsonb_typeof(old.data->'clk') = 'object' then c := old.data->'clk'; end if;
  if a in ('start', 'pause', 'stop') then
    m := coalesce(c->me, '{}'::jsonb);
    m := jsonb_build_object('ms', coalesce((m->>'ms')::bigint, 0)
           + case when m ? 'on' then greatest(t - (m->>'on')::bigint, 0) else 0 end);
    if a = 'start' then m := m || jsonb_build_object('on', t); end if;
    if a = 'stop' then m := m || '{"end": true}'::jsonb; end if;
    c := c || jsonb_build_object(me, m);
  end if;
  -- lavoro in squadra: clk_who = {utente: {a: start|pause|stop}} oppure {a: shift, dt: millisecondi} (inizio spostato)
  if w is not null then
    for k, x in select key, value from jsonb_each(w) loop
      m := c->k;
      if x->>'a' = 'shift' then
        if m is not null and not (m ? 'end') then
          v := coalesce((m->>'ms')::bigint, 0) + coalesce((x->>'dt')::bigint, 0);
          v := case when m ? 'on' then greatest(v, -greatest(t - (m->>'on')::bigint, 0)) else greatest(v, 0) end;
          c := c || jsonb_build_object(k, m || jsonb_build_object('ms', v));
        end if;
      elsif x->>'a' in ('start', 'pause', 'stop') then
        if (x->>'a' = 'start') = coalesce(m ? 'on', false) then continue; end if;   -- già acceso / già fermo
        m := coalesce(m, '{}'::jsonb);
        m := jsonb_build_object('ms', coalesce((m->>'ms')::bigint, 0)
               + case when m ? 'on' then greatest(t - (m->>'on')::bigint, 0) else 0 end);
        if x->>'a' = 'start' then m := m || jsonb_build_object('on', t); end if;
        if x->>'a' = 'stop' then m := m || '{"end": true}'::jsonb; end if;
        c := c || jsonb_build_object(k, m);
      end if;
    end loop;
  end if;
  if tg_op = 'UPDATE' and new.data->>'status' = 'Fatto' and coalesce(old.data->>'status', '') <> 'Fatto' then
    for k in select jsonb_object_keys(c) loop
      if c->k ? 'on' then
        c := c || jsonb_build_object(k, jsonb_build_object('ms', coalesce((c->k->>'ms')::bigint, 0) + greatest(t - (c->k->>'on')::bigint, 0), 'end', true));
      end if;
    end loop;
  end if;
  if c = '{}'::jsonb then new.data := new.data - 'clk'; else new.data := new.data || jsonb_build_object('clk', c); end if;
  return new;
end $$;
drop trigger if exists docs_tix_clock on public.docs;
create trigger docs_tix_clock before insert or update on public.docs for each row execute function public.tix_clock();

create or replace function public.days_log_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.docs; e uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.coll <> 'days' then return null; end if;
  if tg_op = 'UPDATE' and old.data = new.data then return null; end if;
  begin e := (r.data->>'uid')::uuid; exception when others then e := null; end;
  insert into days_log (day_id, emp, by_user, action, before, after)
  values (r.id, e, auth.uid(), lower(tg_op),
          case when tg_op <> 'INSERT' then old.data end,
          case when tg_op <> 'DELETE' then new.data end);
  return null;
end $$;
drop trigger if exists docs_days_log on public.docs;
create trigger docs_days_log after insert or update or delete on public.docs for each row execute function public.days_log_write();

-- 6c) LAVORI PER CLIENTE O RESELLER (sezione «Timbra per cliente o reseller» della Home)
-- Cosa fa:
--  Ogni lavoro è un documento docs coll='work': {uid, cli (cliente diretto) oppure rsl (reseller) + fin (cliente finale,
--  facoltativo), tix (ticket collegato), gps, mat (materiale), start/on/ms/end (tempi)}.
--  L'app manda solo do = 'start' / 'pause' / 'resume' / 'stop': gli orari li scrive il server, non il telefono,
--  e il dipendente non può cambiarli a mano. Proprietario e Admin possono correggerli.
create or replace function public.work_clock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a text := new.data->>'do';
  t bigint := floor(extract(epoch from now()) * 1000);
  o jsonb := '{}'::jsonb;
  ms bigint; v bigint; d0 bigint; dt bigint;
begin
  if new.coll <> 'work' then return new; end if;
  if a = 'inizio' then begin v := (new.data->>'inizio')::bigint; exception when others then v := null; end; end if;
  new.data := new.data - 'do' - 'inizio';
  if auth.uid() is null then return new; end if;                     -- pannello Supabase / ripristino: nessun controllo
  if tg_op = 'UPDATE' then o := old.data; end if;
  if coalesce(public.my_role(), '') = 'user' or a is not null then
    new.data := (new.data - 'start' - 'on' - 'ms' - 'end')
      || jsonb_strip_nulls(jsonb_build_object('start', o->'start', 'on', o->'on', 'ms', o->'ms', 'end', o->'end'));
  end if;
  ms := coalesce((new.data->>'ms')::bigint, 0);
  if a = 'start' and not (new.data ? 'start') then
    new.data := new.data || jsonb_build_object('start', t, 'on', t, 'ms', 0);
  elsif a = 'pause' and new.data ? 'on' and not (new.data ? 'end') then
    new.data := (new.data - 'on') || jsonb_build_object('ms', ms + greatest(t - (new.data->>'on')::bigint, 0));
  elsif a = 'resume' and not (new.data ? 'on') and not (new.data ? 'end') then
    new.data := new.data || jsonb_build_object('on', t);
  elsif a = 'stop' and not (new.data ? 'end') then
    new.data := (new.data - 'on') || jsonb_build_object('ms', ms + case when new.data ? 'on' then greatest(t - (new.data->>'on')::bigint, 0) else 0 end, 'end', t);
  elsif a = 'inizio' and tg_op = 'UPDATE' and new.data ? 'start' and not (new.data ? 'end') then
    -- «✏️ Modifica» l'inizio (ti eri dimenticato di premere Inizia): solo un'ora del giorno del lavoro e non nel futuro
    d0 := floor(extract(epoch from (coalesce(nullif(new.data->>'date', ''), to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD'))::date::timestamp
            at time zone 'Europe/Rome')) * 1000);
    if v is null or v > t or v < d0 then raise exception 'Ora di inizio non valida: deve essere del giorno del lavoro e non nel futuro'; end if;
    dt := (new.data->>'start')::bigint - v;
    if new.data ? 'on' and ms = 0 and new.data->>'on' = new.data->>'start' then
      new.data := new.data || jsonb_build_object('start', v, 'on', v);
    elsif ms + dt >= 0 then
      new.data := new.data || jsonb_build_object('start', v, 'ms', ms + dt);
    else
      raise exception 'Ora di inizio troppo tarda: c''è già stata una pausa';
    end if;
  end if;
  if tg_op = 'INSERT' and not (new.data ? 'start') then
    raise exception 'Un lavoro si inizia solo con «Inizia lavoro»';
  end if;
  return new;
end $$;
drop trigger if exists docs_work_clock on public.docs;
create trigger docs_work_clock before insert or update on public.docs for each row execute function public.work_clock();

-- 6d) LAVORO IN SQUADRA (più tecnici sullo stesso lavoro)
-- Cosa fa:
--  Chi preme «Inizia lavoro» sceglie anche i colleghi che lavorano con lui («👥 Chi lavora con te?»).
--  Ogni collega riceve il SUO lavoro (stesso cliente e ticket, grp = lavoro di chi l'ha iniziato, by = chi l'ha iniziato)
--  e il suo cronometro sul ticket, così si sa quante persone e quante ore ci sono state. Se non era assegnato al ticket
--  viene aggiunto. Pausa / Riprendi / Ferma di chi ha iniziato valgono per tutta la squadra; ognuno può fermarsi prima.
--  Il lavoro di chi ha iniziato ricorda i colleghi in sq = [utenti].
create or replace function public.work_tixs(w jsonb) returns setof text
language sql immutable as $$
  select jsonb_array_elements_text(case when jsonb_typeof(w->'tixs') = 'array' then w->'tixs'
                                        when coalesce(w->>'tix', '') <> '' then jsonb_build_array(w->>'tix') else '[]'::jsonb end)
$$;

create or replace function public.lavoro_squadra(p_work text, p_uids uuid[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me text := auth.uid()::text;
  t bigint := floor(extract(epoch from now()) * 1000);
  w jsonb; u uuid; tid text; nid text;
  ok jsonb := '[]'::jsonb; busy jsonb := '[]'::jsonb;
begin
  if public.my_role() is null then raise exception 'Accesso negato'; end if;
  select data into w from public.docs where coll = 'work' and id = p_work for update;
  if w is null or w->>'uid' is distinct from me then raise exception 'Lavoro non trovato'; end if;
  if w ? 'end' then raise exception 'Il lavoro è già finito'; end if;
  if w ? 'grp' then raise exception 'I colleghi li aggiunge chi ha iniziato il lavoro'; end if;
  perform set_config('timbra.sq', '1', true);
  foreach u in array coalesce(p_uids, '{}'::uuid[]) loop
    if u::text = me or ok ? u::text or coalesce(w->'sq' ? u::text, false) then continue; end if;
    if not exists (select 1 from public.profiles p where p.id = u and p.active and p.joined) then continue; end if;
    if exists (select 1 from public.docs d where d.coll = 'work' and d.data->>'uid' = u::text and not d.data ? 'end') then
      busy := busy || to_jsonb(u::text); continue;                    -- ha già un lavoro in corso: non lo tocchiamo
    end if;
    nid := gen_random_uuid()::text;
    insert into public.docs (coll, id, data) values ('work', nid, jsonb_strip_nulls(jsonb_build_object(
      'uid', u::text, 'date', to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD'), 't0', t,
      'cli', w->'cli', 'rsl', w->'rsl', 'fin', w->'fin', 'tix', w->'tix', 'tixs', w->'tixs', 'tixT', w->'tixT',
      'grp', p_work, 'by', me, 'do', 'start')));
    if not w ? 'on' then                                               -- chi ha iniziato è in pausa: anche il collega
      update public.docs set data = data || '{"do":"pause"}'::jsonb where coll = 'work' and id = nid;
    end if;
    for tid in select public.work_tixs(w) loop
      update public.docs set data = jsonb_set(data, '{assignees}',
          case when coalesce(jsonb_typeof(data->'assignees'), '') <> 'array' then jsonb_build_array(u::text)
               when data->'assignees' ? u::text then data->'assignees' else data->'assignees' || to_jsonb(u::text) end)
        || case when w ? 'on' then jsonb_build_object('clk_who', jsonb_build_object(u::text, '{"a":"start"}'::jsonb)) else '{}'::jsonb end
       where coll = 'tix' and id = tid and coalesce(data->>'status', '') <> 'Fatto';
    end loop;
    ok := ok || to_jsonb(u::text);
  end loop;
  if jsonb_array_length(ok) > 0 then
    update public.docs set data = data || jsonb_build_object('sq',
        case when jsonb_typeof(data->'sq') = 'array' then data->'sq' else '[]'::jsonb end || ok)
     where coll = 'work' and id = p_work;
  end if;
  return jsonb_build_object('added', ok, 'busy', busy);
end $$;
revoke all on function public.lavoro_squadra(text, uuid[]) from public, anon;
grant execute on function public.lavoro_squadra(text, uuid[]) to authenticated;

-- Pausa / Riprendi / Ferma di chi ha iniziato: vale anche per i colleghi ancora al lavoro (e per i loro cronometri sul ticket)
create or replace function public.lavoro_azione(p_work text, p_do text)
returns integer
language plpgsql security definer set search_path = public as $$
declare me text := auth.uid()::text; w jsonb; r record; tid text; n int := 0;
begin
  if public.my_role() is null then raise exception 'Accesso negato'; end if;
  if p_do not in ('pause', 'resume', 'stop') then raise exception 'Azione non valida'; end if;
  select data into w from public.docs where coll = 'work' and id = p_work;
  if w is null or w->>'uid' is distinct from me then raise exception 'Lavoro non trovato'; end if;
  perform set_config('timbra.sq', '1', true);
  for r in select id, data from public.docs where coll = 'work' and data->>'grp' = p_work and not data ? 'end' loop
    if (p_do = 'pause' and not r.data ? 'on') or (p_do = 'resume' and r.data ? 'on') then continue; end if;
    update public.docs set data = data || jsonb_build_object('do', p_do) where coll = 'work' and id = r.id;
    for tid in select public.work_tixs(r.data) loop
      update public.docs set data = data || jsonb_build_object('clk_who', jsonb_build_object(r.data->>'uid',
          jsonb_build_object('a', case when p_do = 'resume' then 'start' else 'pause' end)))
       where coll = 'tix' and id = tid;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lavoro_azione(text, text) from public, anon;
grant execute on function public.lavoro_azione(text, text) to authenticated;

-- «✏️ Modifica» l'ora di inizio (ci si era dimenticati di premere Inizia): sposta l'inizio del lavoro e aggiunge
-- (o toglie) lo stesso tempo ai cronometri del ticket. Vale anche per i colleghi partiti insieme (entro 2 minuti).
create or replace function public.lavoro_inizio(p_work text, p_ms bigint)
returns integer
language plpgsql security definer set search_path = public as $$
declare me text := auth.uid()::text; w jsonb; s0 bigint; r record; tid text; dt bigint; n int := 0;
begin
  if public.my_role() is null then raise exception 'Accesso negato'; end if;
  select data into w from public.docs where coll = 'work' and id = p_work for update;
  if w is null or w->>'uid' is distinct from me then raise exception 'Lavoro non trovato'; end if;
  if w ? 'end' then raise exception 'Il lavoro è già finito'; end if;
  s0 := (w->>'start')::bigint;
  perform set_config('timbra.sq', '1', true);
  for r in select id, data from public.docs where coll = 'work' and (id = p_work or (data->>'grp' = p_work and not data ? 'end'
             and abs(coalesce((data->>'start')::bigint, 0) - s0) <= 120000)) loop
    update public.docs set data = data || jsonb_build_object('do', 'inizio', 'inizio', p_ms) where coll = 'work' and id = r.id;
    select (r.data->>'start')::bigint - (data->>'start')::bigint into dt from public.docs where coll = 'work' and id = r.id;
    if coalesce(dt, 0) <> 0 then
      for tid in select public.work_tixs(r.data) loop
        update public.docs set data = data || jsonb_build_object('clk_who', jsonb_build_object(r.data->>'uid',
            jsonb_build_object('a', 'shift', 'dt', dt)))
         where coll = 'tix' and id = tid and coalesce(data->>'status', '') <> 'Fatto';
      end loop;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lavoro_inizio(text, bigint) from public, anon;
grant execute on function public.lavoro_inizio(text, bigint) to authenticated;

-- Ticket scelto DOPO aver iniziato il lavoro (tocco su «Senza ticket»): si aggiunge al lavoro di chi l'ha iniziato
-- e dei colleghi ancora al lavoro; ognuno viene assegnato e il suo cronometro sul ticket parte con le ore già fatte.
create or replace function public.lavoro_ticket(p_work text, p_tix text[])
returns integer
language plpgsql security definer set search_path = public as $$
declare
  me text := auth.uid()::text;
  t bigint := floor(extract(epoch from now()) * 1000);
  w jsonb; r record; tid text; td jsonb; L jsonb; nw jsonb := '[]'::jsonb; tt text; u text; done bigint; was boolean; n int := 0;
begin
  if public.my_role() is null then raise exception 'Accesso negato'; end if;
  select data into w from public.docs where coll = 'work' and id = p_work for update;
  if w is null or w->>'uid' is distinct from me then raise exception 'Lavoro non trovato'; end if;
  if w ? 'end' then raise exception 'Il lavoro è già finito'; end if;
  if w ? 'grp' then raise exception 'Il ticket lo sceglie chi ha iniziato il lavoro'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into L from public.work_tixs(w) x;
  foreach tid in array coalesce(p_tix, '{}'::text[]) loop
    if L ? tid or nw ? tid then continue; end if;
    select data into td from public.docs where coll = 'tix' and id = tid;
    if td is null or coalesce(td->>'status', '') = 'Fatto' then continue; end if;
    if coalesce(public.my_role(), '') = 'user' and td->>'uid' is distinct from me and not coalesce(td->'assignees' ? me, false) then continue; end if;
    nw := nw || to_jsonb(tid);
  end loop;
  if jsonb_array_length(nw) = 0 then return 0; end if;
  L := L || nw;
  select string_agg(coalesce(d.data->>'title', 'Ticket'), ' + ' order by x.o) into tt
    from jsonb_array_elements_text(L) with ordinality x(id, o) left join public.docs d on d.coll = 'tix' and d.id = x.id;
  perform set_config('timbra.sq', '1', true);
  for r in select id, data from public.docs where coll = 'work' and (id = p_work or (data->>'grp' = p_work and not data ? 'end')) loop
    u := r.data->>'uid';
    update public.docs set data = (data - 'tixs') || jsonb_build_object('tix', L->>0, 'tixT', tt)
        || case when jsonb_array_length(L) > 1 then jsonb_build_object('tixs', L) else '{}'::jsonb end
     where coll = 'work' and id = r.id;
    done := coalesce((r.data->>'ms')::bigint, 0) + case when r.data ? 'on' then greatest(t - (r.data->>'on')::bigint, 0) else 0 end;
    for tid in select jsonb_array_elements_text(nw) loop
      select coalesce(data->'clk'->u ? 'on', false) into was from public.docs where coll = 'tix' and id = tid;
      update public.docs set data = jsonb_set(data, '{assignees}',
          case when coalesce(jsonb_typeof(data->'assignees'), '') <> 'array' then jsonb_build_array(u)
               when data->'assignees' ? u then data->'assignees' else data->'assignees' || to_jsonb(u) end)
        || jsonb_build_object('clk_who', jsonb_build_object(u, '{"a":"start"}'::jsonb))
       where coll = 'tix' and id = tid;
      if not was then                                                  -- le ore già fatte dall'inizio del lavoro
        if not r.data ? 'on' then                                      -- lavoro in pausa: anche il cronometro del ticket
          update public.docs set data = data || jsonb_build_object('clk_who', jsonb_build_object(u, '{"a":"pause"}'::jsonb)) where coll = 'tix' and id = tid;
        end if;
        if done > 0 then
          update public.docs set data = data || jsonb_build_object('clk_who', jsonb_build_object(u, jsonb_build_object('a', 'shift', 'dt', done)))
           where coll = 'tix' and id = tid;
        end if;
      end if;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.lavoro_ticket(text, text[]) from public, anon;
grant execute on function public.lavoro_ticket(text, text[]) to authenticated;

-- nomi dei clienti per le tendine della Home e dei ticket: tutti gli utenti vedono solo nome, tipo e reseller
-- (niente indirizzi, partite IVA o contatti, che restano a Proprietario e Admin)
create or replace function public.clienti_nomi()
returns table (nome text, tipo text, rsl text)
language sql stable security definer set search_path = public as $$
  select e->>'nome', coalesce(e->>'tipo', ''), coalesce(e->>'rsl', '')
    from public.docs d,
         jsonb_array_elements(case when jsonb_typeof(d.data->'v') = 'array' then d.data->'v' else '[]'::jsonb end) e
   where d.coll = 'prev' and d.id = 'clienti' and public.my_role() is not null
     and jsonb_typeof(e) = 'object' and coalesce(e->>'nome', '') <> ''
$$;
revoke all on function public.clienti_nomi() from public, anon;
grant execute on function public.clienti_nomi() to authenticated;

-- cliente creato al volo dalla tendina (anche dai dipendenti): entra nell'archivio clienti con il solo nome,
-- il tipo (o vuoto = «da completare») e il reseller se è un suo cliente finale. Se c'è già non fa nulla.
create or replace function public.cliente_nuovo(p_nome text, p_tipo text default '', p_rsl text default '')
returns void
language plpgsql security definer set search_path = public as $$
declare
  n text := regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g');
  r text := regexp_replace(btrim(coalesce(p_rsl, '')), '\s+', ' ', 'g');
  v jsonb;
begin
  if public.my_role() is null then raise exception 'Accesso negato'; end if;
  if n = '' or length(n) > 120 then raise exception 'Nome del cliente non valido'; end if;
  if coalesce(p_tipo, '') not in ('', 'privato', 'azienda', 'reseller') then p_tipo := ''; end if;
  select d.data->'v' into v from public.docs d where d.coll = 'prev' and d.id = 'clienti' for update;
  if v is null or jsonb_typeof(v) <> 'array' then v := '[]'::jsonb; end if;
  if exists (select 1 from jsonb_array_elements(v) e
              where jsonb_typeof(e) = 'object' and lower(regexp_replace(btrim(coalesce(e->>'nome', '')), '\s+', ' ', 'g')) = lower(n)) then
    return;
  end if;
  v := v || jsonb_build_array(jsonb_build_object('nome', n, 'tipo', coalesce(p_tipo, '')) || case when r <> '' then jsonb_build_object('rsl', r) else '{}'::jsonb end);
  insert into public.docs (coll, id, data) values ('prev', 'clienti', jsonb_build_object('v', v))
  on conflict (coll, id) do update set data = public.docs.data || jsonb_build_object('v', v);
end $$;
revoke all on function public.cliente_nuovo(text, text, text) from public, anon;
grant execute on function public.cliente_nuovo(text, text, text) to authenticated;

-- 7) NOTIFICHE
-- richieste di ferie/permessi/malattia: avviso agli Admin, e al dipendente quando vengono approvate o rifiutate
create or replace function public.reqs_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; lbl text; per text; typ text := new.data->>'type'; st text := new.data->>'status'; u uuid;
begin
  if new.coll <> 'reqs' then return new; end if;
  -- se l'utente della richiesta non esiste più (account eliminato) non c'è nessuno da notificare
  begin u := (new.data->>'uid')::uuid; exception when others then return new; end;
  if not exists (select 1 from profiles where id = u) then return new; end if;
  select coalesce(nullif(name, ''), email) into who from profiles where id = u;
  lbl := case typ when 'ferie' then 'ferie' when 'permesso' then 'un permesso' when 'malattia' then 'malattia'
                  when 'modifica' then 'una modifica al calendario' else typ end;
  per := case when new.data->>'from' = coalesce(new.data->>'to', new.data->>'from') then 'il ' || (new.data->>'from')
             else 'dal ' || (new.data->>'from') || ' al ' || (new.data->>'to') end;
  -- notifica agli Admin: richieste in attesa, oppure malattia registrata dall'utente stesso
  if tg_op = 'INSERT' and (st = 'pending' or (typ = 'malattia' and coalesce(new.data->>'by', new.data->>'uid') = new.data->>'uid')) then
    insert into notifications(kind, ref, from_user, message)
      values ('req', new.id, u, coalesce(who, 'Un dipendente') || ' ha richiesto ' || lbl || ' ' || per);
  elsif tg_op = 'UPDATE' and old.data->>'status' = 'pending' and st in ('approved','rejected') then
    insert into notifications(kind, ref, from_user, to_user, message)
      values ('decision', new.id, auth.uid(), u,
              'La tua richiesta di ' || lbl || ' (' || (new.data->>'from') || ') è stata ' ||
              case when st = 'approved' then 'approvata' else 'rifiutata' end);
  end if;
  return new;
end $$;
drop trigger if exists docs_notify on public.docs;
create trigger docs_notify after insert or update on public.docs for each row execute function public.reqs_notify();

-- ticket assegnato: avviso a chi lo riceve
create or replace function public.tix_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text;
begin
  if new.coll <> 'tix' or jsonb_typeof(new.data->'assignees') is distinct from 'array' then return new; end if;
  for a in select jsonb_array_elements_text(new.data->'assignees') loop
    if tg_op = 'UPDATE' and coalesce(old.data->'assignees', '[]'::jsonb) ? a then continue; end if;
    begin
      if a::uuid is distinct from auth.uid() and exists (select 1 from profiles where id = a::uuid) then
        insert into notifications(kind, ref, from_user, to_user, message)
          values ('ticket', new.id, auth.uid(), a::uuid, 'Ti è stato assegnato il ticket "' || coalesce(new.data->>'title', '') || '"');
      end if;
    exception when others then null;
    end;
  end loop;
  return new;
end $$;
drop trigger if exists docs_tix_notify on public.docs;
create trigger docs_tix_notify after insert or update on public.docs for each row execute function public.tix_notify();

-- invio di una notifica (chiama la funzione "send-push"); p_url = pagina da aprire toccando la notifica
drop function if exists public.push_notify(uuid[], boolean, uuid, text, text, text);
create or replace function public.push_notify(p_users uuid[], p_admins boolean, p_exclude uuid, p_title text, p_body text, p_tag text default null, p_url text default './')
returns void language plpgsql security definer set search_path = public, extensions as $$
declare u text; s text;
begin
  select v into u from push_config where k = 'fn_url';
  select v into s from push_config where k = 'secret';
  if u is null or s is null then return; end if;
  perform net.http_post(
    url := u,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
    body := jsonb_build_object('users', to_jsonb(coalesce(p_users, '{}'::uuid[])), 'admins', coalesce(p_admins, false),
                               'exclude', p_exclude, 'title', p_title, 'body', p_body, 'tag', p_tag, 'url', coalesce(p_url, './')));
exception when others then null;
end $$;
revoke execute on function public.push_notify(uuid[], boolean, uuid, text, text, text, text) from public, anon, authenticated;

-- ogni notifica dell'app diventa anche una notifica push
create or replace function public.notifications_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.to_user is not null then
    perform push_notify(array[new.to_user], false, null, 'Presenze & Ticket Pro', new.message, 'n' || new.id::text);
  else
    perform push_notify(null, true, new.from_user, 'Presenze & Ticket Pro', new.message, 'n' || new.id::text);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.notifications_push();

-- permesso "a ore": ha orario di inizio e fine e non è a giornata intera
create or replace function public.req_hourly(q jsonb) returns boolean
language sql immutable as $$
  select coalesce(q->>'type', '') = 'permesso' and coalesce(q->>'full', '') <> 'true'
     and coalesce(q->>'hin', '') ~ '^\d{1,2}:\d{2}$' and coalesce(q->>'hout', '') ~ '^\d{1,2}:\d{2}$'
$$;

-- promemoria a orario: orario del singolo dipendente (o della ditta), niente nei festivi e nei giorni di riposo,
-- niente se c'è una ferie/permesso di giornata intera/malattia approvata o in attesa che copre oggi;
-- con un permesso a ore approvato l'entrata o l'uscita si spostano;
-- l'entrata si ricorda 5 minuti prima dell'orario, l'uscita 5 minuti dopo e di nuovo 90 minuti dopo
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

-- notifica di prova: parte entro un minuto, quando l'app è chiusa; risponde con il numero di dispositivi registrati
create or replace function public.push_test() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Accesso richiesto'; end if;
  select count(*) into n from push_subs where user_id = auth.uid();
  if n > 0 then
    insert into push_test(user_id, due) values (auth.uid(), now() + interval '15 seconds')
      on conflict (user_id) do update set due = excluded.due;
  end if;
  return n;
end $$;
revoke execute on function public.push_test() from public, anon;
grant execute on function public.push_test() to authenticated;

-- ogni minuto: promemoria e notifiche di prova
create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select * from push_due() loop
    perform push_notify(array[r.user_id], false, null, r.title, r.body, r.tag);
    -- i promemoria di timbratura restano anche nella chat «Timbrature» della pagina Messaggi
    if r.tag in ('in', 'out') then
      begin
        insert into msgs(chat, to_user, body) values ('timbrature', r.user_id, '⏰ ' || r.title || ': ' || r.body);
      exception when others then null;
      end;
    end if;
  end loop;
  for r in delete from push_test where due <= now() returning user_id loop
    perform push_notify(array[r.user_id], false, null, 'Notifica di prova', 'Le notifiche funzionano ✅', 'test');
  end loop;
  delete from push_log where at < now() - interval '10 days';
  -- chat «Timbrature»: si tengono gli ultimi 90 giorni (la chat interna resta tutta)
  begin delete from msgs where chat = 'timbrature' and created_at < now() - interval '90 days'; exception when others then null; end;
end $$;
revoke execute on function public.push_tick() from public, anon, authenticated;
select cron.schedule('push-tick', '* * * * *', 'select public.push_tick()');

-- Da inserire una volta sola (con i tuoi valori; la chiave privata non va mai pubblicata):
--   insert into push_config(k, v) values ('fn_url', 'https://<progetto>.supabase.co/functions/v1/send-push'),
--     ('vapid_public', '...'), ('vapid_private', '...'), ('secret', '...') on conflict (k) do update set v = excluded.v;

-- 8) PREVENTIVI: STORICO DELLE MODIFICHE
-- Cosa fa:
--  Ogni creazione, modifica o cancellazione di un preventivo, del listino, dell'anagrafica clienti
--  o dei dati azienda finisce in public.prev_log: quando, chi, e cosa è cambiato.
--  Per risparmiare spazio (piano gratuito) si salva solo la differenza, senza le immagini.
--  Le bozze di lavoro (salvate di continuo mentre si scrive) non vengono registrate.
--  Il registro è leggibile solo da Proprietario e Admin e nessuno può modificarlo dall'app.

-- toglie le immagini (spesso molto grandi) prima di salvarle nel registro
create or replace function public.prev_strip(x jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb; k text; v jsonb;
begin
  if x is null then return null; end if;
  case jsonb_typeof(x)
    when 'object' then
      r := '{}'::jsonb;
      for k, v in select * from jsonb_each(x) loop
        if k in ('img', 'logo', 'photo') and jsonb_typeof(v) = 'string' and v #>> '{}' <> '' then
          r := r || jsonb_build_object(k, '[immagine]');
        else
          r := r || jsonb_build_object(k, public.prev_strip(v));
        end if;
      end loop;
      return r;
    when 'array' then
      return coalesce((select jsonb_agg(public.prev_strip(e) order by i) from jsonb_array_elements(x) with ordinality t(e, i)), '[]'::jsonb);
    when 'string' then
      if left(x #>> '{}', 5) = 'data:' then return '"[immagine]"'::jsonb; end if;
      return x;
    else return x;
  end case;
end $$;

-- chiave di una voce di elenco: id (righe, listino) oppure nome (clienti)
create or replace function public.prev_key(e jsonb) returns text
language sql immutable as $$
  select case when jsonb_typeof(e) = 'object' then coalesce(e->>'id', nullif(lower(trim(e->>'nome')), '')) end
$$;

-- differenza tra due valori:
--   {"~": [prima, dopo]}                    valore cambiato
--   {"#": [{"k":..., "from":..., "to":...}]} elenco: voci aggiunte (from null), tolte (to null) o cambiate
--   {campo: differenza, ...}                 oggetto: solo i campi cambiati
create or replace function public.prev_diff(o jsonb, n jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare r jsonb := '{}'::jsonb; k text; d jsonb; items jsonb := '[]'::jsonb; e jsonb; f jsonb;
begin
  if o is not distinct from n then return null; end if;
  if jsonb_typeof(o) = 'object' and jsonb_typeof(n) = 'object' then
    for k in select jsonb_object_keys(o) union select jsonb_object_keys(n) loop
      d := public.prev_diff(o->k, n->k);
      if d is not null then r := r || jsonb_build_object(k, d); end if;
    end loop;
    return nullif(r, '{}'::jsonb);
  end if;
  if jsonb_typeof(o) = 'array' and jsonb_typeof(n) = 'array'
     and not exists (select 1 from jsonb_array_elements(o || n) x where public.prev_key(x) is null) then
    for e in select x from jsonb_array_elements(n) x loop                       -- aggiunte e modifiche
      f := (select x from jsonb_array_elements(o) x where public.prev_key(x) = public.prev_key(e) limit 1);
      if f is null then
        items := items || jsonb_build_array(jsonb_build_object('k', public.prev_key(e), 'from', null, 'to', public.prev_strip(e)));
      elsif f <> e then
        items := items || jsonb_build_array(jsonb_build_object('k', public.prev_key(e), 'from', public.prev_strip(f), 'to', public.prev_strip(e)));
      end if;
    end loop;
    for e in select x from jsonb_array_elements(o) x loop                       -- voci tolte
      if not exists (select 1 from jsonb_array_elements(n) x where public.prev_key(x) = public.prev_key(e)) then
        items := items || jsonb_build_array(jsonb_build_object('k', public.prev_key(e), 'from', public.prev_strip(e), 'to', null));
      end if;
    end loop;
    if jsonb_array_length(items) = 0 then
      return jsonb_build_object('~', jsonb_build_array('ordine', 'ordine'));   -- stesse voci, ordine diverso
    end if;
    return jsonb_build_object('#', items);
  end if;
  return jsonb_build_object('~', jsonb_build_array(public.prev_strip(o), public.prev_strip(n)));
end $$;

create or replace function public.prev_log_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.docs; ch jsonb; inf jsonb;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.coll not in ('prev', 'prevq') then return null; end if;
  if r.coll = 'prev' and r.id not in ('listino', 'clienti', 'azienda') then return null; end if;   -- bozze: no
  if tg_op = 'UPDATE' and old.data = new.data then return null; end if;
  if r.coll = 'prevq' then
    inf := jsonb_build_object('numero', r.data->>'numero', 'cliente', r.data#>>'{cliente,nome}', 'oggetto', left(r.data->>'oggetto', 120));
  end if;
  ch := case tg_op
    when 'UPDATE' then public.prev_diff(old.data - 'aggiornato', new.data - 'aggiornato')
    when 'INSERT' then case when r.coll = 'prevq' then public.prev_strip(new.data) end
    else public.prev_strip(old.data) end;                    -- cancellazione: resta una copia (senza immagini)
  if tg_op = 'UPDATE' and ch is null then return null; end if;   -- è cambiata solo l'ora di salvataggio
  insert into prev_log (coll, doc_id, by_user, action, info, changes)
  values (r.coll, r.id, auth.uid(), lower(tg_op), inf, ch);
  return null;
end $$;
drop trigger if exists docs_prev_log on public.docs;
create trigger docs_prev_log after insert or update or delete on public.docs for each row execute function public.prev_log_write();

-- 8b) TICKET: STORICO DELLE MODIFICHE
-- Cosa fa:
--  Ogni creazione, modifica o cancellazione di un ticket finisce in public.tix_log:
--  quando, chi, e quali campi sono cambiati (valore prima e dopo).
--  Le foto non vengono copiate (solo «[foto]»), così il registro resta piccolo (piano gratuito).
--  Lo vede chi vede il ticket (chi l'ha creato e chi ce l'ha assegnato); Proprietario e Admin vedono tutto,
--  anche lo storico dei ticket cancellati. Nessuno può modificarlo o cancellarlo dall'app.

-- valore da salvare nel registro: la foto diventa «[foto]»
create or replace function public.tix_val(k text, v jsonb) returns jsonb
language sql immutable as $$
  select case when k = 'photo' and coalesce(v #>> '{}', '') <> '' then '"[foto]"'::jsonb else v end
$$;
-- valore «vuoto» (assente, '', 0, [] o false): passare da assente a '' non è una modifica
create or replace function public.tix_empty(v jsonb) returns boolean
language sql immutable as $$
  select v is null or v in ('null'::jsonb, '""'::jsonb, '0'::jsonb, '[]'::jsonb, 'false'::jsonb, '{}'::jsonb)
$$;

create or replace function public.tix_log_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.docs; ch jsonb := '{}'::jsonb; k text; o jsonb; n jsonb;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.coll <> 'tix' then return null; end if;
  if tg_op = 'UPDATE' then
    if old.data = new.data then return null; end if;
    for k in select jsonb_object_keys(old.data) union select jsonb_object_keys(new.data) loop
      -- campi di servizio: doneAt segue lo stato, assignUsers/groups sono già in assignees/gnames
      if k in ('doneAt', 'assignUsers', 'groups', 'created') then continue; end if;
      o := old.data->k; n := new.data->k;
      if o is not distinct from n or (public.tix_empty(o) and public.tix_empty(n)) then continue; end if;
      if k = 'photo' and not public.tix_empty(o) and not public.tix_empty(n) then
        ch := ch || jsonb_build_object(k, '["[foto]", "[nuova foto]"]'::jsonb);
      else
        ch := ch || jsonb_build_object(k, jsonb_build_array(public.tix_val(k, o), public.tix_val(k, n)));
      end if;
    end loop;
    if ch = '{}'::jsonb then return null; end if;
  else
    ch := (select coalesce(jsonb_object_agg(e.key, public.tix_val(e.key, e.value)), '{}'::jsonb) from jsonb_each(r.data) e);
  end if;
  insert into tix_log (tix_id, by_user, action, title, changes)
  values (r.id, auth.uid(), lower(tg_op), left(r.data->>'title', 200), ch);
  return null;
end $$;
drop trigger if exists docs_tix_log on public.docs;
create trigger docs_tix_log after insert or update or delete on public.docs for each row execute function public.tix_log_write();

-- 9) NUOVI UTENTI
-- Cosa fa:
--  Il primo account creato in un database nuovo diventa il Proprietario.
--  Dopo, entra solo chi è stato invitato da Proprietario o Admin. Se qualcuno riuscisse a crearsi
--  un account da solo (iscrizioni libere lasciate accese in Supabase), il suo profilo nasce DISATTIVATO:
--  non vede nulla finché Proprietario o Admin non lo riattivano dal Team.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare has_owner boolean := exists (select 1 from profiles where role = 'super');
begin
  insert into profiles (id, email, name, role, active)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'name', ''),
          case when has_owner then 'user' else 'super' end,
          (not has_owner) or new.invited_at is not null)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.handle_user_login() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set joined = true where id = new.id and not joined;
  return new;
end $$;
drop trigger if exists on_auth_user_login on auth.users;
create trigger on_auth_user_login after update of last_sign_in_at on auth.users
  for each row when (old.last_sign_in_at is distinct from new.last_sign_in_at) execute function public.handle_user_login();

-- 10) AGGIORNAMENTI IN TEMPO REALE E ARCHIVIO VOCALI
do $$ begin alter publication supabase_realtime add table public.docs; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.profiles; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table public.notifications; exception when others then null; end $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ticket-audio', 'ticket-audio', false, 15728640, array['audio/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 10b) RISORSE USATE E RIMANENTI (riquadro «📊 Risorse» in Team, solo Proprietario e Admin)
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

-- 10c) MESSAGGI (pagina «💬 Messaggi»: due chat separate)
-- Cosa fa:
--  a) chat «Timbrature»: avvisi automatici. Entrate e uscite (dal telefono, a mano, senza internet) le vedono
--     Proprietario e Admin, e ognuno vede le sue; i promemoria «Timbra l'entrata/uscita» li vede solo chi li riceve.
--     Si tengono 90 giorni. Nessuno ci può scrivere dall'app.
--  b) chat «Interna»: messaggi tra colleghi, visibili a tutti gli utenti attivi; a ogni messaggio
--     parte la notifica sul telefono degli altri.
--  c) «letti fino a»: per ogni utente e chat l'ora dell'ultima apertura, per contare i messaggi nuovi.
create table if not exists public.msgs (
  id bigint generated always as identity primary key,
  chat text not null check (chat in ('timbrature', 'interna')),
  from_user uuid references auth.users(id) on delete set null,   -- null = avviso automatico
  to_user uuid references auth.users(id) on delete cascade,      -- null = tutti (interna) / Proprietario e Admin (timbrature)
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists msgs_chat_at on public.msgs (chat, created_at desc);
alter table public.msgs enable row level security;
drop policy if exists msgs_read on public.msgs;
create policy msgs_read on public.msgs for select to authenticated using (
  public.my_role() is not null and (
    to_user = auth.uid() or from_user = auth.uid()
    or (to_user is null and (chat = 'interna' or public.my_role() in ('admin', 'super')))));
drop policy if exists msgs_write on public.msgs;
create policy msgs_write on public.msgs for insert to authenticated with check (
  chat = 'interna' and from_user = auth.uid() and to_user is null and public.my_role() is not null);

create table if not exists public.msgs_seen (
  user_id uuid not null references auth.users(id) on delete cascade,
  chat text not null,
  at timestamptz not null default now(),
  primary key (user_id, chat)
);
alter table public.msgs_seen enable row level security;
drop policy if exists msgs_seen_read on public.msgs_seen;
create policy msgs_seen_read on public.msgs_seen for select to authenticated using (user_id = auth.uid());

-- l'ora del messaggio la scrive il server
create or replace function public.msgs_guard() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then new.created_at := now(); end if;
  return new;
end $$;
drop trigger if exists msgs_guard on public.msgs;
create trigger msgs_guard before insert on public.msgs for each row execute function public.msgs_guard();

-- messaggio nella chat interna: notifica sul telefono a tutti gli altri utenti attivi
create or replace function public.msgs_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; ids uuid[];
begin
  if new.chat <> 'interna' or new.from_user is null then return new; end if;
  select coalesce(nullif(name, ''), email) into who from profiles where id = new.from_user;
  select array_agg(id) into ids from profiles where active and id <> new.from_user;
  if ids is not null then
    perform push_notify(ids, false, new.from_user, '💬 ' || coalesce(who, 'Messaggio'), new.body, 'chat', './messaggi/?chat=interna');
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists msgs_push on public.msgs;
create trigger msgs_push after insert on public.msgs for each row execute function public.msgs_push();

-- entrate e uscite nella chat «Timbrature» (mai bloccare una timbratura se qualcosa va storto)
create or replace function public.days_msgs() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; d jsonb := new.data; k text; e uuid; who text; chi text; t text; oggi text;
begin
  if new.coll <> 'days' then return null; end if;
  o := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
  begin e := (d->>'uid')::uuid; exception when others then return null; end;
  select coalesce(nullif(name, ''), email) into who from profiles where id = e;
  if who is null then return null; end if;
  oggi := to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD');
  foreach k in array array['in', 'out'] loop
    if coalesce(d->>k, '') = '' or d->>k = coalesce(o->>k, '') then continue; end if;
    t := case k when 'in' then 'l''entrata' else 'l''uscita' end;
    if d->>(k || '_src') = 'server' then
      t := case k when 'in' then '🟢 ' else '🔴 ' end || who || ' ha timbrato ' || t || ' alle ' || (d->>k);
    elsif jsonb_typeof(d->'off') = 'object' and d->'off' ? k and (d->>(k || '_by')) = e::text then
      t := '📴 ' || who || ' ha timbrato ' || t || ' alle ' || (d->>k) || ' senza internet (ora del telefono)';
    else
      select coalesce(nullif(name, ''), email) into chi from profiles where id::text = d->>(k || '_by');
      t := '✏️ ' || who || ': ' || case k when 'in' then 'entrata' else 'uscita' end || ' ' || (d->>k) || ' scritta a mano'
           || case when chi is not null and (d->>(k || '_by')) <> e::text then ' da ' || chi else '' end;
    end if;
    if coalesce(d->>'date', oggi) <> oggi then
      t := t || ' (giorno ' || to_char((d->>'date')::date, 'DD/MM/YYYY') || ')';
    end if;
    insert into msgs(chat, from_user, body) values ('timbrature', e, t);
  end loop;
  return null;
exception when others then return null;
end $$;
drop trigger if exists docs_days_msgs on public.docs;
create trigger docs_days_msgs after insert or update on public.docs for each row execute function public.days_msgs();

-- quanti messaggi nuovi per chat (solo quelli che l'utente può vedere, ultimi 30 giorni, esclusi i propri)
create or replace function public.msg_unread() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'timbrature', (select count(*) from msgs m where m.chat = 'timbrature' and m.from_user is distinct from auth.uid()
       and m.created_at > greatest(now() - interval '30 days', coalesce((select s.at from msgs_seen s where s.user_id = auth.uid() and s.chat = 'timbrature'), '-infinity'))),
    'interna', (select count(*) from msgs m where m.chat = 'interna' and m.from_user is distinct from auth.uid()
       and m.created_at > greatest(now() - interval '30 days', coalesce((select s.at from msgs_seen s where s.user_id = auth.uid() and s.chat = 'interna'), '-infinity'))))
$$;
revoke all on function public.msg_unread() from public, anon;
grant execute on function public.msg_unread() to authenticated;

-- chat aperta: segna letti i suoi messaggi
create or replace function public.msg_seen(p_chat text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_chat not in ('timbrature', 'interna') then return; end if;
  insert into msgs_seen(user_id, chat, at) values (auth.uid(), p_chat, now())
    on conflict (user_id, chat) do update set at = excluded.at;
end $$;
revoke all on function public.msg_seen(text) from public, anon;
grant execute on function public.msg_seen(text) to authenticated;

do $$ begin alter publication supabase_realtime add table public.msgs; exception when others then null; end $$;

-- 11) PULIZIA di versioni molto vecchie (non fa nulla su un database nuovo)
drop policy if exists docs_write on public.docs;
drop function if exists public.is_role(text[]);
