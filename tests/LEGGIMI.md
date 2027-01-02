# Controlli automatici

Questa cartella **non fa parte dell'app**: serve solo a controllare che l'app funzioni.

A ogni modifica GitHub apre l'app in un browser di prova, con un **database finto**
(`fake-supabase.js`), e prova le cose principali:

- apertura dell'app, accesso con email e password, scelta della ditta (`?ditta=`)
- `supabase/setup.sql`: si installa su un database vuoto, si riesegue senza errori e le regole funzionano
  (il primo utente è Proprietario, il dipendente non si approva le ferie, non timbra per altri, ecc.)
- timbratura entrata/uscita con l'orario del server, orari scritti a mano segnati come manuali
- richiesta ferie del dipendente e approvazione del titolare
- Richieste a schede (Modifiche, Ferie, Permessi, Malattia, Chiusure) col numero in attesa; chiusure aziendali: ferie segnate a tutti, reperibilità sì/no, saldo non contato due volte, modifica ed eliminazione
- permesso a ore (dalle/alle) con tipo di permesso, uscita prevista in «Oggi», promemoria spostato all'ora del permesso
- arrotondamento degli orari: l'orario reale resta salvato, le ore si calcolano arrotondate
- modifica presenza dell'Admin: oltre a entrata/uscita/pausa anche non lavorato, ferie, malattia e permesso (a ore o giornata)
- tolleranza su entrata e uscita (es. orario 8:00, tolleranza 10 minuti: chi timbra 8:10 conta 8:00)
- promemoria di timbratura nell'app: entrata 5 minuti prima dell'orario, uscita 5 minuti dopo (anche le notifiche sul telefono, provate nel database)
- iPhone: ogni notifica push si mostra sempre (anche con app aperta o già timbrato), altrimenti iOS smette di mandarle ad app chiusa; permesso pomeridiano (dalle 14) o senza orario: la mattina arriva lo stesso il promemoria di entrata; «Richiedi modifica» e «Timbratura mancante» chiedono il permesso dalle/alle
- permesso a ore in un giorno lavorato: conta solo le ore che mancano per arrivare all'orario previsto (es. 4 h di permesso, 5 h lavorate su 8 → 3 h), anche nel saldo e nei report
- ticket dettato a voce (o scritto): l'AI compila i campi, quelli mancanti chiesti tutti insieme in una schermata (si detta una volta, «Salta tutte e salva» o «Salva»)
- pagina Clienti (Privati, Aziende, Reseller): i clienti scritti nei ticket entrano da soli («da completare»), si salvano nell'archivio dei preventivi; lavoro interno della ditta (es. «Lumianetwork» detto a voce) non diventa un cliente
- Home «Timbra per cliente o reseller»: lavoro con Inizia/Pausa/Riprendi/Ferma (orari dal server), domande ticket e materiale, reseller senza cliente finale, cliente finale creato al volo sotto il reseller, stessa scelta nel ticket, Report aziende per chi paga (Oggi/Settimana/Mese, togli selezione, invio), interruttori RSL e GPS, menu «Altro» sul telefono
- «📅 Posticipa al…» dal tocco sul ticket: calendario del mese, giorni non lavorativi grigi, l'assegnato cambia solo la data, chi ha creato il ticket anche ora e chi lo fa
- ticket su più giorni (8 ore al giorno): compare in ogni giorno di lavoro, si sposta tenendo gli stessi giorni, «➕ Estendi» se non è finito
- creazione di un ticket e chiusura; storico modifiche del ticket (chi, quando, cosa)
- due appuntamenti alla stessa ora per lo stesso tecnico: l'app chiede «Vuoi inserirlo lo stesso?» e con OK lo salva (anche nel ticket dettato)
- link alla cartella dei backup (Google Drive) nelle impostazioni ditta, pulsante «📁 Cartella backup» in Team per Proprietario e Admin
- due persone che modificano lo stesso ticket: si salvano solo i campi cambiati; se cambiano lo stesso campo l'app chiede prima di sovrascrivere
- meno dati scaricati: dopo una modifica si ricarica solo la raccolta toccata, le modifiche in tempo reale aggiornano solo quel documento, il controllo completo ogni 2 minuti solo con l'app in primo piano
- senza internet: timbratura e ticket restano sul telefono (📴), l'app si riapre con i dati salvati, al ritorno della rete partono da soli; se il server ne rifiuta uno compare un avviso
- l'ordine dei file divisi in `js/` e `preventivi/js/` (`controlla-ordine.js`)
- preventivi: accesso solo per Proprietario/Admin, totali, PDF, archivio online, riapertura dal PDF,
  anteprima ferma su computer e modificabile cliccandola,
  unione delle modifiche di due admin; preventivo di connessione: cella accanto al servizio larga 1/3 dello spazio, spunta per mostrare o nascondere il listino VoIP
- importa un preventivo già fatto (Word .docx, PDF): il testo si legge nel browser, l'AI (finta) ricava i dati,
  la bozza mostra gli avvisi (es. totale del documento diverso dalla somma delle voci) e si salva senza spostare la numerazione
- completamento del ticket con materiale usato (dal listino, con seriali), ore di lavoro e link alla pagina OneNote;
  il ticket creato da un preventivo nasce con il materiale del preventivo
- rapporto di intervento in PDF alla chiusura del ticket (senza prezzi, con cliente, materiale e seriali), da scaricare o mandare al cliente
- ticket scaduti: notifica a fine giornata, riquadro all'apertura con «Continua il…» al giorno lavorativo successivo (salta i festivi), «Un giorno in più», altra data, cancella, «più tardi»; l'assegnato può cambiare solo la data
- ticket lavorato ma non chiuso: scade solo dopo l'ultimo giorno, resta nel calendario nei giorni in cui ci si è lavorato («🛠 lavorato questo giorno»); se allungandolo si accavalla con altri ticket l'app chiede se spostare gli altri dopo o tenerli tutti
- foto dei ticket su Google Drive (script di Google finto): collegamento del Proprietario, il tecnico aggiunge ed elimina foto, nel database resta solo l'elenco; senza internet restano in attesa e partono al ritorno della rete
- pagina «💬 Messaggi»: pulsante con i messaggi nuovi, chat «Timbrature» (solo avvisi, filtro per persona per il titolare) e «Chat interna» separate; nel database chi vede cosa e chi può scrivere
- durante il lavoro in corso (Home) e nel ticket aperto: «✍️ Lavorazioni», «📸 Foto» che apre subito la fotocamera e «📦 Materiale» con seriali; tutto resta nel ticket e al «⏹ Ferma» il materiale risulta già segnato
- Home, ricerca in tutto: se nessun nome inizia con quello che scrivi, cerca pezzi di parola, indirizzi, telefoni, un errore di battitura e i ticket aperti (anche senza cliente); scelto il ticket, il lavoro parte già con il suo cliente/reseller; nel Report aziende i lavori senza cliente stanno nel gruppo «Senza cliente»; i lavori dello stesso cliente sono riuniti in una riga per giorno (ticket, tecnici, ore sommate), anche nel PDF; ci entrano anche i ticket chiusi dalla pagina Ticket con le ore (senza contarli due volte)
- Home con «📋 Da fare oggi» (anche gli scaduti) e «🕓 Recenti»: il dipendente vede solo i suoi ticket; toccandone uno l'anteprima ha già «🧭 Naviga» se c'è l'indirizzo
- Home: toccando il cronometro del lavoro si modifica l'inizio; «➕ Inizia un altro lavoro» chiede se mettere in pausa l'altro o farli andare insieme (anche con «▶ Riprendi»)
- cronometro del lavoro nel ticket (Avvio / Pausa / Fine lavori): ogni tecnico ha il suo, il totale precompila le ore di lavoro
- grafica: tema scuro di partenza e scelta Chiaro/Scuro/Auto, calendario con casella = carico e badge = quantità (`grafica.spec.js`, nessuna scrittura nel database)

Il risultato si vede su GitHub, scheda **Actions**: ✅ tutto bene, ❌ qualcosa si è rotto.

Per provarli sul computer (serve Node.js; per il database serve PostgreSQL e `bash tests/db/prova-database.sh`): `cd tests`, `npm ci`, `npx playwright install chromium`, `npm test`.
