---
name: RottaNoi
description: Doppio portale privato di coppia per lista desideri senza spoiler e cabina di regia Admin per finestre d'acquisto e ricorrenze.
colors:
  sea-salt-canvas: "#f4f6f7"
  surface-white: "#ffffff"
  coastal-mist: "#e6ecef"
  subtle-field: "#f8fafb"
  aegean-rail: "#142d38"
  aegean-rail-deep: "#0f232c"
  aegean-rail-active: "#204555"
  ink-primary: "#102027"
  ink-secondary: "#465b65"
  ink-muted: "#5a707a"
  coral-signal: "#d95d39"
  coral-deep: "#bf4d2b"
  coral-soft: "#fff5f2"
  coral-ink: "#a5391a"
  sage-confirmed: "#2a7b6f"
  sage-soft: "#e5f2ef"
  sage-ink: "#1c5b52"
  amber-warning: "#b47318"
  amber-soft: "#fbf4e4"
  amber-ink: "#85520c"
  border-light: "#d8e1e5"
  border-mist: "#cfd9de"
typography:
  headline:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Public Sans, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.04em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  pill: "99px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button-primary:
    backgroundColor: "{colors.coral-signal}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.coral-deep}"
    textColor: "{colors.surface-white}"
  button-rail:
    backgroundColor: "{colors.aegean-rail}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  input-field:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
---

# Design System: RottaNoi

## Overview

**Creative North Star: "Portolano & Rotta Acquisti"**

RottaNoi è un sistema operativo privato pensato per due esperienze distinte e complementari: la lista dei desideri per la partner (serena, diretta e rigorosamente priva di spoiler) e la cabina di regia per l'Admin (analitica, ordinata per urgenza temporale e orientata alla decisione d'acquisto). Il linguaggio visivo prende ispirazione dai portolani mediterranei e dalle tavole di marea: superfici chiare in sale marino opaco affiancate da una barra di navigazione laterale in blu Egeo profondo, con il corallo vivo riservato alle azioni primarie e alle finestre d'acquisto critiche.

**Key Characteristics:**
- Doppia interfaccia coerente nello stesso sistema cromatico e tipografico, senza decorazioni superflue.
- Allineamento rigoroso di date, conti alla rovescia ed importi tramite cifre tabellari (`tabular-nums`).
- Gerarchia di stato immediata tra urgenza d'acquisto (corallo), finestre prossime (ambra) e piani confermati (salvia marino).

## Colors

La tavolozza adotta una strategia contenuta ad alto contrasto: un fondo neutro freddo molto chiaro sostiene tabelle e schede dati, mentre la barra blu Egeo ancora l'orientamento e il corallo segnala ciò che richiede azione immediata.

### Primary
- **Coral Signal** (`#d95d39`): utilizzato per i pulsanti primari (`Scarica Report Completo`, `Nuovo desiderio`, `Salva`), per i badge delle scadenze urgenti e per le barre della finestra d'acquisto entrata nella zona critica.
- **Aegean Rail** (`#142d38`): colore strutturale della barra laterale Admin, dell'intestazione Partner e del pannello laterale di login.

### Secondary
- **Sage Confirmed** (`#2a7b6f`): indica stati pianificati o acquistati e barre di avanzamento con margine temporale comodo.
- **Amber Warning** (`#b47318`): segnala voci "Da valutare" o finestre in avvicinamento entro 21 giorni.

### Neutral
- **Sea Salt Canvas** (`#f4f6f7`): sfondo principale dell'area di lavoro.
- **Surface White** (`#ffffff`): superficie di pannelli, tabelle, moduli e schede desiderio.
- **Coastal Mist** (`#e6ecef`): superficie di secondo livello per le schede evento in finestra e i filtri a pillola.
- **Ink Primary** (`#102027`): testo principale e intestazioni.
- **Ink Secondary** (`#465b65`) e **Ink Muted** (`#5a707a`): sottotitoli, metadati temporali e intestazioni di colonna.

### Named Rules
**The Signal Scarcity Rule.** Il corallo (`#d95d39`) è riservato esclusivamente all'azione primaria della vista e alle urgenze d'acquisto; non viene mai usato come riempimento decorativo su elementi passivi.

## Typography

**Display Font:** `Public Sans` (fallback: `-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`)
**Body Font:** `Public Sans` (fallback: `-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`)

**Character:** un unico carattere sans-serif lineare e leggibile copre intestazioni, controlli e tabelle; tutte le date, i conti alla rovescia e gli importi in Euro applicano `font-variant-numeric: tabular-nums` per mantenere l'incolonnamento verticale.

### Hierarchy
- **Headline** (700, `25px`, line-height `1.25`, tracking `-0.02em`): titolo pagina nell'intestazione operativa (`Quando prendere cosa`).
- **Title** (700, `16px`, line-height `1.35`): intestazioni di pannello e titoli delle schede desiderio.
- **Body** (400, `14px`, line-height `1.5`): celle tabella, descrizioni e controlli di modulo.
- **Label** (700, `12px`, letter-spacing `0.04em`, uppercase): intestazioni di colonna nelle tabelle dati.

## Layout

Su desktop l'interfaccia Admin usa una griglia fissa a due colonne: barra laterale sticky di `248px` (`#142d38`) e area operativa fluida a destra con padding `28px 36px 48px`. Nella vista principale, sotto la barra superiore compaiono le 3 schede *Finestra di Rotta* in griglia a 3 colonne (`repeat(3, minmax(0, 1fr))`, gap `16px`), seguite dal pannello tabella a piena larghezza. Sotto `960px` la barra laterale collassa in un menu a comparsa attivabile dall'intestazione mobile, la griglia eventi passa a colonna singola e le tabelle scorrono orizzontalmente nel proprio contenitore senza causare overflow di pagina.

## Elevation & Depth

Il sistema priviligia la separazione tonale tramite bordi netti da `1px` (`#d8e1e5` e `#cfd9de`) su superfici opache; le ombre restano discrete e funzionali solo ai contenitori principali (`0 1px 2px rgba(16, 32, 39, 0.05)`) e al cassetto laterale di modifica (`-12px 0 36px rgba(16, 32, 39, 0.14)`).

## Shapes

Raggi morbidi ma contenuti (`6px` per badge e controlli compatti, `8px` per bottoni e campi di input, `12px` per pannelli e schede principali, `99px` per chip filtro e barre di avanzamento). Nessuna forma inclinata o ombra rigida a blocco.

## Components

### Buttons
- **Shape:** angoli arrotondati (`8px`) su bottoni standard, `6px` su azioni compatte in tabella (`padding: 6px 11px`).
- **Primary:** sfondo `#d95d39`, testo `#ffffff`, `padding: 10px 16px`, font-weight `600`.
- **Hover / Focus:** scurimento a `#bf4d2b`, anello di focus esterno `2px solid #d95d39` con offset `2px`.
- **Secondary / Rail:** sfondo `#ffffff` con bordo `#cfd9de`, oppure pieno `#142d38` per azioni secondarie forti (`Nuova data speciale`, `Aggiungi richiesta`).

### Chips
- **Style:** pillole arrotondate (`99px`), sfondo `#e6ecef`, testo `#465b65`, font-size `13px`, font-weight `600`.
- **State:** il filtro attivo passa a sfondo `#142d38` con testo `#ffffff`.

### Cards / Containers
- **Corner Style:** `12px` per pannelli principali e schede desiderio.
- **Background:** `#ffffff` per contenitori operativi, `#e6ecef` per schede finestra d'acquisto a riposo, `#fff5f2` con bordo `#ebb6a7` per finestre urgenti.
- **Shadow Strategy:** `0 1px 2px rgba(16, 32, 39, 0.05)`.

### Inputs / Fields
- **Style:** bordo `1px solid #cfd9de`, sfondo `#ffffff`, raggio `8px`, `padding: 10px 12px`, cursore `#d95d39`.
- **Focus:** bordo `#142d38` con alone morbido `0 0 0 3px rgba(20, 45, 56, 0.12)`.

### Finestra di Rotta (Signature Component)
Scheda compatta per ciascuna delle prossime 3 ricorrenze (`Mesiversario`, `Anniversario`, `Evento Speciale`): mostra titolo con contatore ricorrenza, conto alla rovescia al giorno limite d'acquisto in corallo o salvia, riga metadati compatta su una sola riga (`data · anticipo · regali · budget`) e barra orizzontale da `7px` di avanzamento verso la data limite.

## Do's and Don'ts

### Do:
- **Do** applicare `.tabular` (`font-variant-numeric: tabular-nums`) su tutte le date, i giorni mancanti e i valori in Euro.
- **Do** usare icone vettoriali consistenti (`lucide-react`) evitando emoji o glifi di sistema nei controlli.
- **Do** mantenere la separazione assoluta dei dati tra vista Partner e vista Admin anche visivamente.

### Don't:
- **Don't** inserire etichette o soprattitoli ("kicker") sopra i titoli principali di sezione.
- **Don't** usare testo sfumato, ombre rigide non sfocate o bordi laterali colorati spessi per marcare le righe urgenti.
- **Don't** generare report in automatico all'apertura della dashboard: l'esportazione resta esclusivamente su comando esplicito tramite il pulsante dedicato.
