-- Prove delle regole del database (eseguite dai controlli automatici dopo setup.sql).
-- Ogni "assert" che fallisce ferma tutto e il controllo su GitHub diventa rosso.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- utenti: il primo diventa Proprietario, gli invitati Utenti attivi, chi si iscrive da solo nasce disattivato
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-4000-8000-000000000001', 'titolare@prova.it', '{"name":"Titolare"}');
insert into auth.users (id, email, raw_user_meta_data, invited_at) values ('00000000-0000-4000-8000-000000000002', 'mario@prova.it', '{"name":"Mario"}', now());
insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000003', 'sconosciuto@prova.it');
do $$ begin
  assert (select role from public.profiles where email = 'titolare@prova.it') = 'super', 'il primo utente deve essere Proprietario';
  assert (select role || active from public.profiles where email = 'mario@prova.it') = 'usertrue', 'un invitato deve essere Utente attivo';
  assert (select active from public.profiles where email = 'sconosciuto@prova.it') = false, 'chi si iscrive da solo deve nascere disattivato';
end $$;
update auth.users set last_sign_in_at = now() where email = 'mario@prova.it';
do $$ begin assert (select joined from public.profiles where email = 'mario@prova.it'), 'primo accesso non segnato'; end $$;

-- festività
do $$ begin
  assert public.easter_date(2027) = date '2027-03-28', 'Pasqua 2027 sbagliata';
  assert public.is_holiday(date '2026-12-25') and public.is_holiday(date '2027-03-29'), 'Natale e Pasquetta devono essere festivi';
  assert not public.is_holiday(date '2026-11-17'), 'un martedì normale non è festivo';
end $$;

-- ===== da qui si agisce come Mario (dipendente) =====
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;

-- timbratura con "punch": l'orario lo scrive il server
insert into public.docs (coll, id, data) values ('days', '00000000-0000-4000-8000-000000000002_' || to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD'),
  jsonb_build_object('uid', '00000000-0000-4000-8000-000000000002', 'date', to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD'),
                     'in', '03:00', 'in_src', 'server', 'out', '', 'punch', 'in'));
do $$ declare d jsonb := (select data from public.docs where coll = 'days'); begin
  assert d->>'in' = to_char(now() at time zone 'Europe/Rome', 'HH24:MI'), 'l''entrata deve avere l''ora del server, non quella del telefono';
  assert d->>'in_src' = 'server' and not d ? 'punch', 'entrata non marcata dal server';
end $$;
-- orario scritto a mano: segnato come manuale, anche se il browser prova a dire "server"
update public.docs set data = data || '{"out":"23:59","out_src":"server"}' where coll = 'days';
do $$ begin assert (select data->>'out_src' from public.docs where coll = 'days') = 'manual', 'uscita a mano non segnata come manuale'; end $$;

-- non può timbrare per un collega né per un giorno passato
do $$ begin
  begin
    insert into public.docs (coll, id, data) values ('days', 'x1', jsonb_build_object('uid', '00000000-0000-4000-8000-000000000001', 'date', to_char(now() at time zone 'Europe/Rome', 'YYYY-MM-DD')));
    assert false, 'un dipendente non deve poter timbrare per un altro';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.docs (coll, id, data) values ('days', 'x2', jsonb_build_object('uid', '00000000-0000-4000-8000-000000000002', 'date', '2020-01-01'));
    assert false, 'un dipendente senza permesso non deve poter scrivere giorni passati';
  exception when insufficient_privilege then null; end;
end $$;

-- richiesta ferie: anche se il browser dice "approved" resta in attesa
insert into public.docs (coll, id, data) values ('reqs', 'r1', '{"uid":"00000000-0000-4000-8000-000000000002","type":"ferie","from":"2026-12-01","to":"2026-12-02","status":"approved"}');
do $$ begin assert (select data->>'status' from public.docs where id = 'r1') = 'pending', 'il dipendente non deve potersi approvare le ferie'; end $$;

-- non può cambiarsi ruolo né permessi
update public.profiles set role = 'super', can_edit_past = true, hr = '{"ferie":999}' where id = '00000000-0000-4000-8000-000000000002';
do $$ begin assert (select role || can_edit_past || coalesce(hr::text, '') from public.profiles where id = '00000000-0000-4000-8000-000000000002') = 'userfalse',
  'il dipendente non deve potersi cambiare ruolo, permessi o saldo ferie'; end $$;

-- non vede i dati del titolare né i preventivi; non legge gli storici
reset role;
insert into public.docs (coll, id, data) values ('prevq', 'p1', '{"numero":"1","cliente":{"nome":"Cliente Prova"},"oggetto":"Rete"}');
insert into public.docs (coll, id, data) values ('days', 'altro', '{"uid":"00000000-0000-4000-8000-000000000001","date":"2026-11-17","in":"09:00"}');
set role authenticated;
do $$ begin
  assert (select count(*) from public.docs where coll in ('prevq') or id = 'altro') = 0, 'il dipendente non deve vedere preventivi né giorni altrui';
  assert (select count(*) from public.days_log) = 0, 'il dipendente non deve leggere lo storico';
end $$;
reset role;

-- ===== ora agisce il titolare =====
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
set role authenticated;
update public.docs set data = jsonb_set(data, '{status}', '"approved"') where id = 'r1';
reset role;
do $$ begin
  assert (select data->>'status' from public.docs where id = 'r1') = 'approved', 'il titolare deve poter approvare';
  assert (select count(*) from public.notifications where kind = 'decision' and to_user = '00000000-0000-4000-8000-000000000002') = 1, 'manca l''avviso al dipendente';
  assert (select count(*) from public.notifications where kind = 'req') = 1, 'manca l''avviso agli Admin per la richiesta';
  assert (select count(*) from public.days_log) >= 3, 'lo storico delle timbrature deve registrare ogni modifica';
  assert (select count(*) from public.prev_log where doc_id = 'p1' and info->>'cliente' = 'Cliente Prova') = 1, 'lo storico preventivi deve registrare il nuovo preventivo';
end $$;
set role authenticated;
-- il Proprietario non può togliersi il ruolo
update public.profiles set role = 'user', active = false where id = '00000000-0000-4000-8000-000000000001';
do $$ begin assert (select role || active from public.profiles where id = '00000000-0000-4000-8000-000000000001') = 'supertrue', 'il Proprietario non deve potersi declassare'; end $$;
-- ticket assegnato a Mario: lui riceve l'avviso
insert into public.docs (coll, id, data) values ('tix', 't1', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Router","status":"Fare","assignees":["00000000-0000-4000-8000-000000000002"]}');
reset role;
do $$ begin assert (select count(*) from public.notifications where kind = 'ticket' and to_user = '00000000-0000-4000-8000-000000000002') = 1, 'manca l''avviso del ticket assegnato'; end $$;

-- Mario sul ticket assegnato può cambiare solo lo stato
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"status":"Fatto","title":"cambiato"}' where id = 't1';
reset role;
do $$ begin assert (select (data->>'status') || (data->>'title') from public.docs where id = 't1') = 'FattoRouter', 'sul ticket assegnato si cambia solo lo stato'; end $$;

-- storico dei ticket: creazione e cambio di stato registrati, con chi e cosa (il titolo non è cambiato davvero)
do $$ declare u jsonb := (select changes from public.tix_log where tix_id = 't1' and action = 'update'); begin
  assert (select count(*) from public.tix_log where tix_id = 't1' and action = 'insert' and by_user = '00000000-0000-4000-8000-000000000001') = 1, 'lo storico deve registrare chi ha creato il ticket';
  assert (select by_user from public.tix_log where tix_id = 't1' and action = 'update') = '00000000-0000-4000-8000-000000000002', 'lo storico deve registrare chi ha cambiato lo stato';
  assert u = '{"status":["Fare","Fatto"]}'::jsonb, 'lo storico deve avere solo lo stato, prima e dopo: ' || coalesce(u::text, 'vuoto');
end $$;
-- foto: nel registro non finisce l'immagine; ticket non suo: Mario non ne vede lo storico
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('tix', 't2', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Privato","status":"Fare","photo":"data:image/jpeg;base64,AAAA"}');
update public.docs set data = data || '{"photo":"data:image/jpeg;base64,BBBB","due":"2026-12-01"}' where id = 't2';
do $$ begin
  assert (select changes->>'photo' from public.tix_log where tix_id = 't2' and action = 'insert') = '[foto]', 'la foto non va copiata nello storico';
  assert (select changes from public.tix_log where tix_id = 't2' and action = 'update') = '{"due":[null,"2026-12-01"],"photo":["[foto]","[nuova foto]"]}'::jsonb, 'modifica di scadenza e foto non registrata bene';
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.tix_log where tix_id = 't1') = 2, 'chi ha il ticket assegnato deve vederne lo storico';
  assert (select count(*) from public.tix_log where tix_id = 't2') = 0, 'lo storico di un ticket altrui non si vede';
  begin
    delete from public.tix_log;
    assert (select count(*) from public.tix_log where tix_id = 't1') = 2, 'lo storico non si deve poter cancellare';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
delete from public.docs where id = 't2';
do $$ begin assert (select changes->>'title' from public.tix_log where tix_id = 't2' and action = 'delete') = 'Privato', 'la cancellazione deve lasciare una copia nello storico'; end $$;

-- arrotondamento e tipi di permesso (settings/rules): li salvano Proprietario e Admin, i dati ditta solo il Proprietario
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  begin
    insert into public.docs (coll, id, data) values ('settings', 'rules', '{"rnd":{"inStep":15}}');
    assert false, 'un dipendente non deve poter cambiare l''arrotondamento';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
update public.profiles set role = 'admin', active = true where id = '00000000-0000-4000-8000-000000000003';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', false); end $$;
set role authenticated;
insert into public.docs (coll, id, data) values ('settings', 'rules', '{"rnd":{"inStep":15,"inDir":"up"}}');
update public.docs set data = '{"rnd":{"inStep":30,"inDir":"up"}}' where coll = 'settings' and id = 'rules';
do $$ begin
  assert (select data->'rnd'->>'inStep' from public.docs where coll = 'settings' and id = 'rules') = '30', 'l''Admin deve poter salvare l''arrotondamento';
  begin
    insert into public.docs (coll, id, data) values ('settings', 'company', '{"name":"altra"}');
    assert false, 'l''Admin non deve poter cambiare i dati della ditta';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- permesso a ore approvato (dalle 16 alle 18): il promemoria di uscita arriva alle 16, non alle 18
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('settings', 'company', '{"name":"Prova","in":"09:00","out":"18:00","pause":60}') on conflict (coll, id) do nothing;
insert into public.push_subs (user_id, endpoint, p256dh, auth) values ('00000000-0000-4000-8000-000000000002', 'https://prova/1', 'x', 'y');
insert into public.docs (coll, id, data) values ('reqs', 'p1', '{"uid":"00000000-0000-4000-8000-000000000002","type":"permesso","kind":"rol","from":"2026-11-17","to":"2026-11-17","hin":"16:00","hout":"18:00","hours":2,"status":"approved"}');
insert into public.docs (coll, id, data) values ('days', '00000000-0000-4000-8000-000000000002_2026-11-17', '{"uid":"00000000-0000-4000-8000-000000000002","date":"2026-11-17","in":"09:00","out":""}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 15:50 Europe/Rome') where tag = 'out') = 0, 'troppo presto per il promemoria di uscita';
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 16:04 Europe/Rome') where tag = 'out') = 0, 'il promemoria di uscita arriva 5 minuti dopo l''orario';
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 16:05 Europe/Rome') where tag = 'out') = 1, 'con il permesso dalle 16 il promemoria di uscita deve arrivare alle 16:05';
  -- secondo avviso di uscita: 90 minuti dopo la fine dell'orario (16:00 → 17:30), una volta sola
  update public.push_log set at = timestamptz '2026-11-17 16:05 Europe/Rome' where key like 'out:%2026-11-17';
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 17:29 Europe/Rome') where tag = 'out') = 0, 'troppo presto per il secondo avviso di uscita';
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 17:30 Europe/Rome') where title = 'Uscita non ancora timbrata') = 1, 'alle 17:30 deve arrivare il secondo avviso di uscita';
  assert (select count(*) from public.push_due(timestamptz '2026-11-17 17:45 Europe/Rome') where tag = 'out') = 0, 'il secondo avviso arriva una volta sola';
  -- entrata: 5 minuti prima dell'orario (9:00 → 8:55)
  assert (select count(*) from public.push_due(timestamptz '2026-11-18 08:54 Europe/Rome') where tag = 'in') = 0, 'troppo presto per il promemoria di entrata';
  assert (select count(*) from public.push_due(timestamptz '2026-11-18 08:55 Europe/Rome') where tag = 'in') = 1, 'il promemoria di entrata deve arrivare alle 8:55';
end $$;

-- permesso pomeridiano (dalle 14 alle 18, oppure solo «4 ore» senza orario): la mattina il promemoria di entrata arriva lo stesso
insert into public.docs (coll, id, data) values ('reqs', 'p2', '{"uid":"00000000-0000-4000-8000-000000000002","type":"permesso","from":"2026-11-19","to":"2026-11-19","hin":"14:00","hout":"18:00","hours":4,"status":"approved"}');
insert into public.docs (coll, id, data) values ('reqs', 'p3', '{"uid":"00000000-0000-4000-8000-000000000002","type":"permesso","from":"2026-11-20","to":"2026-11-20","hours":4,"status":"approved"}');
insert into public.docs (coll, id, data) values ('reqs', 'p4', '{"uid":"00000000-0000-4000-8000-000000000002","type":"permesso","full":true,"from":"2026-11-23","to":"2026-11-23","status":"approved"}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-11-19 08:55 Europe/Rome') where tag = 'in') = 1, 'con il permesso dalle 14 la mattina deve arrivare il promemoria di entrata';
  assert (select count(*) from public.push_due(timestamptz '2026-11-20 08:55 Europe/Rome') where tag = 'in') = 1, 'con un permesso di 4 ore senza orario il promemoria di entrata deve arrivare';
  assert (select count(*) from public.push_due(timestamptz '2026-11-23 08:55 Europe/Rome') where tag = 'in') = 0, 'con il permesso di giornata intera niente promemoria';
end $$;

-- completamento del ticket: Mario, sul ticket assegnato da altri, salva anche materiale e ore (rep), ma non il resto
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('tix', 't9', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Caldaia","status":"Fare","assignees":["00000000-0000-4000-8000-000000000002"]}');
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"status":"Fatto","doneAt":1763900000000,"title":"cambiato","rep":{"mat":[{"d":"Valvola","q":"1"}],"min":90,"link":"https://onedrive.live.com/x"}}' where id = 't9';
reset role;
do $$ declare d jsonb := (select data from public.docs where id = 't9'); begin
  assert d->>'status' = 'Fatto' and d->>'title' = 'Caldaia', 'sul ticket assegnato il titolo non si cambia';
  assert (d->'rep'->>'min')::int = 90 and d->'rep'->'mat'->0->>'d' = 'Valvola', 'materiale e ore del completamento non salvati';
  assert (d->>'doneAt')::bigint = 1763900000000, 'data di completamento non salvata';
end $$;

-- foto del ticket (step16): Mario, sul ticket assegnato da altri, aggiunge le foto (elenco degli id di Google Drive)
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"foto":[{"id":"drv1","at":1763900000000,"by":"00000000-0000-4000-8000-000000000002"}],"title":"ancora"}' where id = 't9';
reset role;
do $$ declare d jsonb := (select data from public.docs where id = 't9'); begin
  assert d->'foto'->0->>'id' = 'drv1', 'il tecnico assegnato deve poter aggiungere le foto';
  assert d->>'title' = 'Caldaia', 'con le foto il titolo non si cambia';
end $$;

-- spunte del ticket unito (step18): Mario, assegnato, spunta una parte (chk) ma non cambia il titolo
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"chk":[{"id":"c1","t":"Caldaia","done":true}],"title":"ancora"}' where id = 't9';
reset role;
do $$ declare d jsonb := (select data from public.docs where id = 't9'); begin
  assert (d->'chk'->0->>'done')::boolean, 'il tecnico assegnato deve poter spuntare le parti del ticket';
  assert d->>'title' = 'Caldaia', 'con le spunte il titolo non si cambia';
end $$;

-- listino per i ticket: Mario non legge il listino, ma dalla funzione riceve codice e nome, senza prezzi e senza manodopera
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('prev', 'listino', '{"v":[{"id":"a1","cat":"mat","codice":"VS1","titolo":"Valvola","um":"pz","prezzo":12.5,"costo":7},{"id":"a2","cat":"man","descr":"Manodopera","um":"h","prezzo":40}]}')
  on conflict (coll, id) do update set data = excluded.data;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.docs where coll = 'prev' and id = 'listino') = 0, 'il dipendente non deve leggere il listino con i prezzi';
  assert (select count(*) from public.listino_voci()) = 1, 'il dipendente deve vedere le voci del listino tranne la manodopera';
  assert (select codice || ' ' || titolo from public.listino_voci()) = 'VS1 Valvola', 'voce del listino sbagliata';
end $$;
reset role;

-- cronometro del lavoro: Mario avvia, mette in pausa e finisce; gli orari li scrive il server e non si falsificano
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('tix', 't11', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Server","status":"Fare","assignees":["00000000-0000-4000-8000-000000000002"],"clk":{"x":{"ms":999}}}');
do $$ begin assert (select data ? 'clk' from public.docs where id = 't11') = false, 'alla creazione il cronometro non si scrive a mano'; end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"clk_do":"start"}' where id = 't11';
update public.docs set data = data || '{"clk":{"00000000-0000-4000-8000-000000000002":{"ms":99999999}}}' where id = 't11';
reset role;
do $$ declare c jsonb := (select data->'clk'->'00000000-0000-4000-8000-000000000002' from public.docs where id = 't11'); begin
  assert (c->>'ms')::bigint = 0 and c ? 'on', 'Avvio lavori: il cronometro deve partire (e non si cambia a mano)';
  assert (select data ? 'clk_do' from public.docs where id = 't11') = false, 'il comando non va salvato nel ticket';
end $$;
-- un'ora fa (lo sposta il pannello, senza utente)
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update public.docs set data = jsonb_set(data, '{clk,00000000-0000-4000-8000-000000000002,on}', to_jsonb(floor(extract(epoch from now()) * 1000)::bigint - 3600000)) where id = 't11';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"clk_do":"pause"}' where id = 't11';
reset role;
do $$ declare c jsonb := (select data->'clk'->'00000000-0000-4000-8000-000000000002' from public.docs where id = 't11'); begin
  assert (c->>'ms')::bigint between 3600000 and 3660000 and not c ? 'on', 'Pausa: il cronometro deve fermarsi a circa un''ora';
end $$;
set role authenticated;
update public.docs set data = data || '{"clk_do":"start"}' where id = 't11';
reset role;
-- il titolare completa il ticket: il cronometro di Mario si ferma da solo
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
set role authenticated;
update public.docs set data = data || '{"status":"Fatto"}' where id = 't11';
reset role;
do $$ declare c jsonb := (select data->'clk'->'00000000-0000-4000-8000-000000000002' from public.docs where id = 't11'); begin
  assert not c ? 'on' and (c->>'end')::boolean and (c->>'ms')::bigint >= 3600000, 'completando il ticket i cronometri si devono fermare';
  assert (select count(*) from public.tix_log where tix_id = 't11' and changes ? 'clk') >= 3, 'lo storico deve registrare avvio e pausa';
end $$;

-- ticket scaduto: avviso a fine giornata (uscita 18:00) a chi l'ha inserito e agli assegnati, una volta sola;
-- Mario (assegnato) può ripianificarlo cambiando solo la data, e lo storico lo registra
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('tix', 't13', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Allarme","status":"Fare","due":"2026-12-01","assignees":["00000000-0000-4000-8000-000000000002"]}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-12-01 17:59 Europe/Rome') where tag = 'latet13') = 0, 'il ticket non è ancora scaduto';
  assert (select count(*) from public.push_due(timestamptz '2026-12-01 18:00 Europe/Rome') where tag = 'latet13') = 2, 'alla scadenza avvisa chi l''ha inserito e l''assegnato';
  assert (select count(*) from public.push_due(timestamptz '2026-12-01 18:01 Europe/Rome') where tag = 'latet13') = 0, 'l''avviso di scadenza arriva una volta sola';
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"due":"2026-12-02","title":"cambiato"}' where id = 't13';
reset role;
do $$ declare d jsonb := (select data from public.docs where id = 't13'); begin
  assert d->>'due' = '2026-12-02' and d->>'title' = 'Allarme', 'l''assegnato può cambiare solo la data di scadenza';
  assert exists (select 1 from public.tix_log where tix_id = 't13' and changes ? 'due'), 'lo storico deve registrare la nuova scadenza';
  assert (select count(*) from public.push_due(timestamptz '2026-12-02 18:00 Europe/Rome') where tag = 'latet13') = 2, 'ripianificato: alla nuova scadenza si avvisa di nuovo';
  assert (select count(*) from public.push_due(timestamptz '2026-12-04 18:00 Europe/Rome') where tag = 'latet13') = 0, 'scaduto da più di un giorno: niente notifica (ci pensa l''app)';
end $$;

-- ticket su più giorni (dal = primo giorno, due = ultimo): l'assegnato può estenderlo o spostarlo (anche dal);
-- il promemoria arriva il primo giorno, la notifica «scaduto» dopo l'ultimo
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"dal":"2026-12-02","due":"2026-12-04","title":"cambiato"}' where id = 't13';
reset role;
do $$ declare d jsonb := (select data from public.docs where id = 't13'); begin
  assert d->>'dal' = '2026-12-02' and d->>'due' = '2026-12-04' and d->>'title' = 'Allarme', 'l''assegnato può estendere il ticket su più giorni (dal e due)';
end $$;
insert into public.docs (coll, id, data) values ('tix', 't14', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Cablaggio","status":"Fare","dal":"2026-12-09","due":"2026-12-11","time":"08:00","dur":480,"rem":60}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-12-09 07:00 Europe/Rome') where tag = 'tixt14') = 1, 'promemoria del lavoro su più giorni: il primo giorno';
  assert (select count(*) from public.push_due(timestamptz '2026-12-09 18:00 Europe/Rome') where tag = 'latet14') = 0, 'non scade il primo giorno';
  assert (select count(*) from public.push_due(timestamptz '2026-12-11 18:00 Europe/Rome') where tag = 'latet14') = 1, 'scade dopo l''ultimo giorno';
end $$;

-- risorse usate (riquadro «📊 Risorse»): solo Proprietario e Admin, conta lo spazio dei vocali
insert into storage.objects (bucket_id, name, metadata) values ('ticket-audio', 'a.webm', '{"size":1000}'), ('ticket-audio', 'b.webm', '{"size":500}');
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  begin perform public.uso_risorse(); assert false, 'un dipendente non deve vedere le risorse';
  exception when raise_exception then null; end;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
do $$ declare r jsonb := public.uso_risorse(); begin
  assert (r->>'db')::bigint > 0, 'spazio database non letto';
  assert (r->>'file')::bigint = 1500 and (r->>'vocali')::int = 2, 'spazio dei vocali sbagliato';
  assert (r->>'utenti')::int = 3 and (r->>'mese')::int >= 1, 'conteggio utenti sbagliato';
  assert jsonb_array_length(r->'tabelle') between 1 and 6, 'elenco tabelle mancante';
end $$;
reset role;

-- secondo avviso di uscita all'ora scelta in Impostazioni (settings/rules.out2): 19:00, una volta sola; 'off' = spento
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
insert into public.docs (coll, id, data) values ('settings', 'rules', '{"out2":"19:00"}') on conflict (coll, id) do update set data = public.docs.data || '{"out2":"19:00"}';
insert into public.docs (coll, id, data) values ('days', '00000000-0000-4000-8000-000000000002_2026-11-19', '{"uid":"00000000-0000-4000-8000-000000000002","date":"2026-11-19","in":"09:00","out":""}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-11-19 18:05 Europe/Rome') where tag = 'out') = 1, 'primo avviso di uscita alle 18:05';
  update public.push_log set at = timestamptz '2026-11-19 18:05 Europe/Rome' where key like 'out:%2026-11-19';
  assert (select count(*) from public.push_due(timestamptz '2026-11-19 18:59 Europe/Rome') where title = 'Uscita non ancora timbrata') = 0, 'troppo presto per il secondo avviso scelto alle 19:00';
end $$;
delete from public.push_log where key like 'out2:%2026-11-19';
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-11-19 19:00 Europe/Rome') where title = 'Uscita non ancora timbrata') = 1, 'alle 19:00 (ora scelta) arriva il secondo avviso';
end $$;
update public.docs set data = data || '{"out2":"off"}' where coll = 'settings' and id = 'rules';
insert into public.docs (coll, id, data) values ('days', '00000000-0000-4000-8000-000000000002_2026-11-20', '{"uid":"00000000-0000-4000-8000-000000000002","date":"2026-11-20","in":"09:00","out":""}');
do $$ begin
  assert (select count(*) from public.push_due(timestamptz '2026-11-20 18:05 Europe/Rome') where tag = 'out') = 1, 'il primo avviso resta anche con il secondo spento';
  update public.push_log set at = timestamptz '2026-11-20 18:05 Europe/Rome' where key like 'out:%2026-11-20';
  assert (select count(*) from public.push_due(timestamptz '2026-11-20 23:00 Europe/Rome') where title = 'Uscita non ancora timbrata') = 0, 'secondo avviso spento: non deve arrivare';
end $$;
update public.docs set data = data - 'out2' where coll = 'settings' and id = 'rules';

-- lavori per cliente o reseller (Home): Mario inizia, mette in pausa e ferma; gli orari li scrive il server
insert into public.docs (coll, id, data) values ('prev', 'clienti', '{"v":[{"nome":"Pizzeria Mare","tipo":"azienda","piva":"01234567890","tel":"0382 1"},{"nome":"TecnoService","tipo":"reseller"},{"nome":"Farmacia","tipo":"azienda","rsl":"TecnoService"}]}')
  on conflict (coll, id) do update set data = excluded.data;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.docs where coll = 'prev' and id = 'clienti') = 0, 'il dipendente non deve leggere l''archivio clienti completo';
  assert (select count(*) from public.clienti_nomi()) = 3, 'il dipendente deve vedere i nomi dei clienti per le tendine';
  assert (select rsl from public.clienti_nomi() where nome = 'Farmacia') = 'TecnoService', 'il cliente finale deve dire il suo reseller';
  begin
    insert into public.docs (coll, id, data) values ('work', 'w0', '{"uid":"00000000-0000-4000-8000-000000000002","cli":"Pizzeria Mare"}');
    assert false, 'un lavoro si crea solo con «Inizia lavoro»';
  exception when raise_exception then null; end;
  begin
    insert into public.docs (coll, id, data) values ('work', 'w9', '{"uid":"00000000-0000-4000-8000-000000000001","cli":"Pizzeria Mare","do":"start"}');
    assert false, 'il dipendente non può iniziare un lavoro a nome di un altro';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.docs (coll, id, data) values ('work', 'w1', '{"uid":"00000000-0000-4000-8000-000000000002","rsl":"TecnoService","fin":"Farmacia","do":"start","start":1,"ms":99999999}');
update public.docs set data = data || '{"ms":88888888,"end":5}' where id = 'w1';
select public.cliente_nuovo('  Bar  Sport ', '', 'TecnoService');
select public.cliente_nuovo('bar sport', 'azienda', '');
reset role;
do $$ declare w jsonb := (select data from public.docs where id = 'w1'); begin
  assert (w->>'ms')::bigint = 0 and w ? 'on' and not w ? 'end' and not w ? 'do' and (w->>'start')::bigint > 1000, 'Inizia lavoro: tempi dal server, non scrivibili a mano';
  assert (select count(*) from jsonb_array_elements((select data->'v' from public.docs where coll = 'prev' and id = 'clienti')) e where e->>'nome' = 'Bar Sport' and e->>'rsl' = 'TecnoService') = 1, 'il cliente creato al volo entra una volta sola sotto il reseller';
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update public.docs set data = jsonb_set(data, '{on}', to_jsonb(floor(extract(epoch from now()) * 1000)::bigint - 1800000)) where id = 'w1';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
update public.docs set data = data || '{"do":"pause"}' where id = 'w1';
update public.docs set data = data || '{"do":"resume"}' where id = 'w1';
update public.docs set data = data || '{"do":"stop","mat":{"used":false}}' where id = 'w1';
reset role;
do $$ declare w jsonb := (select data from public.docs where id = 'w1'); begin
  assert (w->>'ms')::bigint between 1800000 and 1860000 and not w ? 'on' and w ? 'end', 'Ferma: circa mezz''ora di lavoro, cronometro fermo';
  assert w->'mat'->>'used' = 'false', 'deve restare scritto che il materiale non è stato usato';
end $$;
-- il titolare vede i lavori di tutti (Report aziende) e può correggere i minuti
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
set role authenticated;
update public.docs set data = data || '{"ms":3600000}' where id = 'w1';
do $$ begin
  assert (select (data->>'ms')::bigint from public.docs where id = 'w1') = 3600000, 'il titolare può correggere il tempo del lavoro';
end $$;
reset role;

-- (data di due ore fa: subito dopo mezzanotte l'inizio spostato indietro resta nel giorno del lavoro)
-- lavoro in squadra: Mario inizia con Luca sul ticket «Rete»; Luca ha il suo lavoro e il suo cronometro;
-- l'inizio si può correggere (anche per Luca) e Pausa / Ferma di Mario valgono per Luca
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
insert into auth.users (id, email, raw_user_meta_data, invited_at) values ('00000000-0000-4000-8000-000000000004', 'luca@prova.it', '{"name":"Luca"}', now());
update auth.users set last_sign_in_at = now() where email = 'luca@prova.it';
insert into public.docs (coll, id, data) values ('tix', 'tq', '{"uid":"00000000-0000-4000-8000-000000000001","title":"Rete","status":"Fare","assignees":["00000000-0000-4000-8000-000000000002"]}');
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
insert into public.docs (coll, id, data) values ('work', 'ws', jsonb_build_object('uid', '00000000-0000-4000-8000-000000000002',
  'date', to_char((now() - interval '2 hours') at time zone 'Europe/Rome', 'YYYY-MM-DD'), 'cli', 'Pizzeria Mare', 'tix', 'tq', 'tixT', 'Rete', 'do', 'start'));
update public.docs set data = data || '{"clk_do":"start","clk_who":{"00000000-0000-4000-8000-000000000004":{"a":"start"}}}' where coll = 'tix' and id = 'tq';
do $$ declare r jsonb; begin
  assert not (select data->'clk' ? '00000000-0000-4000-8000-000000000004' from public.docs where coll = 'tix' and id = 'tq'), 'clk_who scritto a mano non deve valere';
  r := public.lavoro_squadra('ws', array['00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002']::uuid[]);
  assert r->'added' = '["00000000-0000-4000-8000-000000000004"]'::jsonb, 'si aggiunge solo Luca (non sé stessi né chi non è mai entrato): ' || r::text;
  begin perform public.lavoro_inizio('ws', floor(extract(epoch from now()) * 1000)::bigint + 3600000); assert false, 'inizio nel futuro non ammesso';
  exception when raise_exception then null; end;
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update public.docs set data = data || jsonb_build_object('date', to_char((now() - interval '2 hours') at time zone 'Europe/Rome', 'YYYY-MM-DD')) where coll = 'work' and data->>'grp' = 'ws';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  perform public.lavoro_inizio('ws', (select (data->>'start')::bigint from public.docs where coll = 'work' and id = 'ws') - 1800000);
end $$;
reset role;
do $$ declare l jsonb := (select data from public.docs where coll = 'work' and data->>'grp' = 'ws'); m jsonb := (select data from public.docs where coll = 'work' and id = 'ws');
  t jsonb := (select data from public.docs where coll = 'tix' and id = 'tq'); begin
  assert l->>'uid' = '00000000-0000-4000-8000-000000000004' and l->>'by' = '00000000-0000-4000-8000-000000000002' and l->>'tix' = 'tq' and l ? 'on', 'Luca deve avere il suo lavoro in corso: ' || coalesce(l::text, 'nessuno');
  assert m->'sq' = '["00000000-0000-4000-8000-000000000004"]'::jsonb, 'il lavoro di Mario ricorda la squadra';
  assert t->'assignees' ? '00000000-0000-4000-8000-000000000004' and t->'clk'->'00000000-0000-4000-8000-000000000004' ? 'on', 'Luca assegnato al ticket con il cronometro acceso';
  assert l->>'start' = m->>'start' and (m->>'start')::bigint < floor(extract(epoch from now()) * 1000) - 1790000, 'inizio spostato di mezz''ora per Mario e Luca';
  assert (t->'clk'->'00000000-0000-4000-8000-000000000004'->>'ms')::bigint between 1790000 and 1810000
     and (t->'clk'->'00000000-0000-4000-8000-000000000002'->>'ms')::bigint between 1790000 and 1810000, 'mezz''ora in più sul cronometro del ticket di entrambi: ' || (t->'clk')::text;
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin assert public.lavoro_azione('ws', 'pause') = 1, 'la pausa di Mario ferma anche Luca'; end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000004', false); end $$;
do $$ begin
  assert (select count(*) from public.docs where coll = 'tix' and id = 'tq') = 1, 'Luca ora vede il ticket';
  begin perform public.lavoro_squadra('ws', array['00000000-0000-4000-8000-000000000001']::uuid[]); assert false, 'Luca non aggiunge colleghi al lavoro di Mario';
  exception when raise_exception then null; end;
end $$;
update public.docs set data = data || '{"do":"stop"}' where coll = 'work' and data->>'grp' = 'ws';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
do $$ begin assert public.lavoro_azione('ws', 'stop') = 0, 'Luca si era già fermato da solo'; end $$;
reset role;
do $$ declare l jsonb := (select data from public.docs where coll = 'work' and data->>'grp' = 'ws'); c jsonb := (select data->'clk'->'00000000-0000-4000-8000-000000000004' from public.docs where coll = 'tix' and id = 'tq'); begin
  assert l ? 'end' and not l ? 'on' and (l->>'ms')::bigint >= 1800000, 'Luca fermo con almeno mezz''ora: ' || l::text;
  assert not c ? 'on', 'cronometro di Luca sul ticket in pausa';
end $$;

-- ticket scelto dopo: Mario inizia «senza ticket» con Luca, poi sceglie il ticket «Stampante»: collegato a tutti e due con le ore già fatte
insert into public.docs (coll, id, data) values ('tix', 'tp', '{"uid":"00000000-0000-4000-8000-000000000002","title":"Stampante","status":"Fare"}');
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
insert into public.docs (coll, id, data) values ('work', 'wt', jsonb_build_object('uid', '00000000-0000-4000-8000-000000000002',
  'date', to_char((now() - interval '2 hours') at time zone 'Europe/Rome', 'YYYY-MM-DD'), 'cli', 'Pizzeria Mare', 'do', 'start'));
do $$ begin
  perform public.lavoro_squadra('wt', array['00000000-0000-4000-8000-000000000004']::uuid[]);
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update public.docs set data = data || jsonb_build_object('date', to_char((now() - interval '2 hours') at time zone 'Europe/Rome', 'YYYY-MM-DD')) where coll = 'work' and data->>'grp' = 'wt';
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
do $$ begin
  perform public.lavoro_inizio('wt', (select (data->>'start')::bigint from public.docs where coll = 'work' and id = 'wt') - 3600000);
  assert public.lavoro_ticket('wt', array['tp', 'nonesiste']) = 2, 'ticket collegato al lavoro di Mario e di Luca';
  assert public.lavoro_ticket('wt', array['tp']) = 0, 'già collegato: niente da fare';
end $$;
reset role;
do $$ declare m jsonb := (select data from public.docs where coll = 'work' and id = 'wt'); l jsonb := (select data from public.docs where coll = 'work' and data->>'grp' = 'wt');
  t jsonb := (select data from public.docs where coll = 'tix' and id = 'tp'); begin
  assert m->>'tix' = 'tp' and m->>'tixT' = 'Stampante' and l->>'tix' = 'tp', 'il ticket è sul lavoro di entrambi';
  assert t->'assignees' ? '00000000-0000-4000-8000-000000000004' and t->'clk'->'00000000-0000-4000-8000-000000000004' ? 'on', 'Luca assegnato con il cronometro acceso';
  assert (t->'clk'->'00000000-0000-4000-8000-000000000002'->>'ms')::bigint between 3590000 and 3610000
     and (t->'clk'->'00000000-0000-4000-8000-000000000004'->>'ms')::bigint between 3590000 and 3610000, 'l''ora già fatta conta sul ticket: ' || (t->'clk')::text;
end $$;

-- messaggi: chat «Timbrature» (avvisi automatici, nessuno ci scrive) e chat «Interna» (tutti)
insert into public.msgs (chat, from_user, body) values ('timbrature', '00000000-0000-4000-8000-000000000001', 'entrata del titolare');
do $$ begin
  assert exists (select 1 from public.msgs where chat = 'timbrature' and from_user = '00000000-0000-4000-8000-000000000002' and body like '🟢 Mario ha timbrato l''entrata alle %'),
    'la timbratura di Mario deve comparire nella chat Timbrature';
  assert exists (select 1 from public.msgs where chat = 'timbrature' and body like '✏️ Mario: uscita 23:59 scritta a mano%'), 'l''uscita scritta a mano deve comparire come manuale';
end $$;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
set role authenticated;
insert into public.msgs (chat, from_user, body, created_at) values ('interna', '00000000-0000-4000-8000-000000000002', 'Ciao a tutti', '2000-01-01');
do $$ begin
  begin
    insert into public.msgs (chat, from_user, body) values ('timbrature', '00000000-0000-4000-8000-000000000002', 'finto');
    assert false, 'nessuno deve poter scrivere nella chat Timbrature';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.msgs (chat, from_user, body) values ('interna', '00000000-0000-4000-8000-000000000001', 'a nome di altri');
    assert false, 'non si scrive a nome di un collega';
  exception when insufficient_privilege then null; end;
  assert not exists (select 1 from public.msgs where body = 'entrata del titolare'), 'il dipendente non vede le timbrature dei colleghi';
  assert exists (select 1 from public.msgs where chat = 'timbrature' and from_user = '00000000-0000-4000-8000-000000000002'), 'il dipendente vede le sue timbrature';
  assert (select created_at from public.msgs where body = 'Ciao a tutti') > now() - interval '1 minute', 'l''ora del messaggio la scrive il server';
end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
set role authenticated;
do $$ begin
  assert exists (select 1 from public.msgs where body = 'Ciao a tutti'), 'il titolare vede la chat interna';
  assert exists (select 1 from public.msgs where chat = 'timbrature' and from_user = '00000000-0000-4000-8000-000000000002'), 'il titolare vede le timbrature di tutti';
  assert (public.msg_unread()->>'interna')::int = 1, 'un messaggio nuovo nella chat interna';
  perform public.msg_seen('interna');
  assert (public.msg_unread()->>'interna')::int = 0, 'aperta la chat, nessun messaggio nuovo';
end $$;
reset role;

select 'Tutte le prove del database sono passate' as esito;
