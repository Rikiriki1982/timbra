# Database

- **`setup.sql`** è il file da usare per **una ditta nuova** (vedi `docs/GUIDA-NUOVA-DITTA.md`).
  Contiene tutto il database nella versione attuale, ogni funzione una volta sola.
  Si può rieseguire senza perdere dati.
- I vecchi file di aggiornamento (da `step1-…` a `step15-…` e `migrazione-…`) sono stati tolti: erano già eseguiti e già dentro `setup.sql`
  (restano nella storia di GitHub).
- Quando si cambia il database: aggiornare `setup.sql` **e** preparare il file di aggiornamento per i database
  già installati. I controlli automatici su GitHub provano `setup.sql` su un database vuoto
  (`tests/db/prova-database.sh`).
