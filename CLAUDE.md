# Regole del progetto Timbra

## Cos'è
App web (PWA) per presenze, ferie/permessi, ticket di lavoro e preventivi. Usata da titolare, admin e tecnici, su telefono e PC.
Il titolare (riccardo) non è un programmatore: risposte in italiano, passi semplicissimi, una miglioria per volta con la sua conferma.

## Come è fatto
- Sito statico su GitHub Pages: si pubblica da solo quando una modifica entra in `main` (cartella principale). Nessuna build.
- Codice app in `js/01..08` (script globali caricati in ordine, condividono le variabili); preventivi in `preventivi/js/`; chat in `messaggi/`.
- Backend Supabase: tabella generica `docs(coll,id,data jsonb)` + altre tabelle; regole e funzioni in `supabase/setup.sql`.
- Più ditte: un progetto Supabase per ditta, elencate in `config.js`, scelte con `?ditta=codice`.
- Skill di design in `.claude/skills/` (installate con `npx skills add`, elenco in `skills-lock.json`): `hallmark` (`/hallmark`, `/hallmark audit <file>`), `unslop` (`/unslop`, licenza CC BY 4.0: lasciare il credito all'autore). Usarle sull'app solo se riccardo lo chiede: le regole fisse qui sopra (tasti 44 px, testi in italiano) valgono sempre.

## Regole fisse
- **Versione dei js**: a ogni modifica ai file in `js/` cambia il numero `?v=AAAAMMGG` in `index.html` **e** in `sw.js`, e aumenta la cache `ptp-pagesN` in `sw.js`. Se cambi ancora lo stesso giorno usa un suffisso (`20261215b`). Senza questo il telefono resta sulla versione vecchia.
- **Database**: ogni modifica va in `supabase/setup.sql` (deve restare rieseguibile su un DB vuoto e su uno esistente) **e** in un file SQL di aggiornamento separato da far incollare a riccardo nell'SQL Editor di Supabase. Rilascio: prima l'SQL, poi il merge.
- Non usare `apply_migration` del connettore Supabase: l'approvazione non arriva a riccardo.
- **Tasti**: mai sotto 44 px di altezza (blocco «tasti comodi al tocco» in fondo allo `<style>`).
- Testi dell'app in italiano, semplici.
- Mai mettere chiavi segrete nel codice: in `config.js` solo la chiave anon.

## Controlli prima di consegnare
- `cd tests && npm ci && npx playwright test` (Playwright con Supabase finto) e `node controlla-ordine.js ../js/*.js` e `node controlla-ordine.js ../preventivi/js/*.js`.
- Per una funzione nuova aggiungi una prova in `tests/e2e/` e una riga in `tests/LEGGIMI.md`.
- Il database si prova con `bash tests/db/prova-database.sh`.
- Su GitHub gira «Controlli automatici» a ogni PR.

## Da non toccare
- Non lavorare direttamente su `main`: ramo + PR, e merge solo con l'ok di riccardo.
- I dati della ditta Lumia vanno sempre preservati.
