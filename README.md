# RottaNoi — Lista Desideri & Cabina Acquisti

Applicazione web privata per la coppia divisa in due accessi separati e sicuri:

1. **Lista di Lei (Partner — Zero Spoiler):** interfaccia pulita e accogliente per inserire desideri, regali o esperienze con categoria, priorità (`Sogno`, `Alta`, `Media`, `Bassa`), fascia di prezzo indicativa, link, data desiderata e note personali. **Non mostra mai** lo stato d'acquisto, il budget reale, le note segrete o gli abbinamenti alle ricorrenze.
2. **Cabina Admin (Dashboard Completa):** area riservata con password dedicata per gestire richieste, abbinare i regali alle ricorrenze, monitorare le finestre d'acquisto (**"Quando prendere cosa"**), impostare budget e note private e scaricare su richiesta il report completo.

## Funzionalità principali

- **Accessi protetti con cookie HTTP-only e sessioni SQLite:** separazione rigorosa lato API (le route Partner non restituiscono mai campi Admin).
- **Calendario Ricorrenze Automatiche:** supporto per **Mesiversari** ricorrenti ogni mese (con calcolo automatico del numero `#N` e gestione dei giorni di fine mese), **Anniversari** annuali, **Compleanni** ed **Eventi Speciali**.
- **Calcolo automatico "Prendi entro":** ogni evento ha un anticipo configurabile in giorni (`lead_days`) che calcola automaticamente la data limite d'acquisto e il conto alla rovescia (*Finestra di Rotta*). È inoltre possibile impostare una scadenza manuale sulla singola richiesta.
- **Report Completo On-Demand:** nessun report viene generato o salvato automaticamente; solo al clic sul pulsante **Scarica Report Completo** l'Admin genera e scarica il riepilogo operativo in formato **HTML stampabile / PDF**, **Markdown (`.md`)** o **CSV (`.csv`)**.
- **Gestione Password & Dati Locali:** database SQLite locale (`node:sqlite`, nessuna compilazione nativa richiesta su Windows), con cambio password diretto dalla sezione *Impostazioni*.

## Avvio rapido in locale

Requisiti: **Node.js >= 22** (testato su Node 24).

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend API (Express + SQLite): `http://localhost:3001`

### Build e avvio in produzione

```bash
npm run build
npm start
```

In produzione il server Express serve sia le API che l'app compilata su `http://localhost:3001` (o sulla porta definita in `PORT`).

### Credenziali di default

Al primo avvio (se non configurate nel file `.env` o nelle Environment Variables di Vercel), vengono usate le password predefinite:

- **Lista di Lei (Partner):** `amore2026`
- **Cabina Admin:** `admin2026`

Puoi personalizzarle copiando `.env.example` in `.env` (o impostando `PARTNER_PASSWORD` e `ADMIN_PASSWORD` su Vercel), oppure modificarle in qualsiasi momento dalla scheda **Impostazioni** della Dashboard Admin.

## Deploy su Vercel

Il progetto è già configurato con [vercel.json](vercel.json) e [api/index.js](api/index.js) per funzionare su Vercel come Vite SPA + Express Serverless Function con database Postgres persistente.

1. Importa la repository `and-mazzaro/pick_your_gift` su **Vercel** (*Framework Preset: Vite*).
2. Nella scheda **Storage** del progetto su Vercel crea e collega un database **Neon (Postgres)** (oppure **Supabase**): Vercel aggiungerà automaticamente `DATABASE_URL` / `POSTGRES_URL` alle *Environment Variables*. Le tabelle vengono create automaticamente alla prima richiesta.
3. In **Settings → Environment Variables** aggiungi:
   - `PARTNER_PASSWORD` = la password per la tua ragazza
   - `ADMIN_PASSWORD` = la tua password Admin
4. Esegui il **Deploy** (o **Redeploy** dopo aver collegato Storage e variabili).

## Test automatici

```bash
npm test
```
