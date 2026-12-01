# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Node.js + Express backend with built-in SQLite (`node:sqlite`, zero native compilation on Windows) and React + Vite frontend, runnable locally with a single command and deployable to any Node host.

## Users

- **Partner (lei):** inserisce desideri, richieste, regali o cose da fare/avere, con eventuali link, note, categoria e livello di desiderio, e consulta la propria lista personale in un ambiente privato e accogliente, senza visibilità su piani segreti, stato d'acquisto o budget dell'Admin.
- **Admin (lui):** gestisce la dashboard completa con tutte le richieste, scadenze, budget, stato d'acquisto (da valutare, pianificato, acquistato, consegnato), date speciali (anniversari, mesiversari ricorrenti mensili, compleanni ed eventi speciali), finestra temporale di "quando prendere cosa" ed esportazione manuale on-demand del report completo.

## Product Purpose

Trasformare le idee e i desideri sparsi della partner in una lista viva e semplice per lei, e in una cabina di regia privata per l'Admin capace di incrociare richieste, urgenza, budget e calendario degli eventi speciali per sapere esattamente cosa comprare, per quale occasione e entro quando — con la possibilità di scaricare un report completo solo su richiesta esplicita tramite pulsante.

## Positioning

Un doppio portale privato per la coppia: un lato sereno e lineare per raccogliere e consultare i desideri senza rovinare le sorprese, e un lato operativo riservato all'Admin che calcola automaticamente i tempi d'acquisto ("quando comprare") incrociando gli eventi ricorrenti (anniversari, mesiversari, ricorrenze) con i giorni di anticipo necessari.

## Operating Context

- Uso quotidiano/settimanale da mobile o desktop da parte della partner per aggiungere un'idea al volo o rivedere la propria lista.
- Uso periodico da parte dell'Admin per pianificare gli acquisti prima di anniversari, mesiversari o eventi speciali e generare il report completo al clic.
- Autenticazione basata su password distinte per ruolo (`partner` vs `admin`) con sessioni HTTP-only sicure e separazione rigorosa dei dati lato server (le API partner non espongono mai note segrete, stato d'acquisto, budget o abbinamenti agli eventi).

## Capabilities and Constraints

- **Ruolo Partner:** login con password dedicata; aggiunta, modifica ed eliminazione delle proprie richieste (titolo, categoria, link/riferimento, fascia di prezzo indicativa o nota personale, livello di desiderio/priorità, data desiderata opzionale); visualizzazione pulita della propria lista senza spoiler.
- **Ruolo Admin:** login con password admin; dashboard completa con filtri, ordinamento, stato avanzamento privato, assegnazione della richiesta a un evento, budget effettivo, note private; gestione calendario eventi speciali (anniversari annuali, mesiversari mensili automatici da una data di inizio, eventi singoli/speciali) con calcolo automatico della data consigliata di acquisto ("quando prendere" = data evento meno giorni di anticipo configurabili).
- **Report completo on-demand:** nessun report generato automaticamente in background o salvato in giro senza richiesta; un pulsante dedicato nella dashboard genera e scarica/apre al momento del clic un report completo (HTML stampabile in PDF elegante + opzione download Markdown/CSV) con riepilogo per evento, finestra d'acquisto e checklist operativa.
- **Lingua dell'interfaccia:** Italiano.
- **Credenziali iniziali:** configurabili via variabili d'ambiente / file `.env` con valori di default documentati per l'avvio immediato in locale.

## Product Principles

1. **Zero spoiler per lei:** la vista partner e le relative risposte API non devono mai trapelare ciò che l'Admin ha pianificato, acquistato o associato a una sorpresa.
2. **Chiarezza temporale per l'Admin:** ogni richiesta ed evento devono tradursi in una risposta concreta alla domanda "cosa devo prendere adesso e entro quando?".
3. **Report solo su comando:** il report completo viene generato ed esportato esclusivamente quando l'Admin clicca il pulsante dedicato.
4. **Avvio immediato e dati locali sicuri:** nessuna dipendenza cloud obbligatoria; database SQLite locale persistente e configurazione semplice.
