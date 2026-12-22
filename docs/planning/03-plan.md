# Plan (Entwurf)

Stand: 22. Dezember 2026. Diskussionsgrundlage, nichts davon ist beschlossen.

## Leitideen

1. **Ein Kern für alle Entitäten.** Kommentare, Erwähnungen, Links, Rechte, Suche, Verlauf und
   Benachrichtigungen gibt es einmal, nicht pro Modul.
2. **Agents sind Akteure, keine Sonderfälle.** Was ein Mensch über die Oberfläche kann, kann ein Agent
   über MCP, mit eigenen Rechten und nachvollziehbar. Verantwortlich bleibt ein Mensch.
3. **Eine Stelle für Geschäftslogik.** Oberfläche, REST, MCP und Automationen rufen dieselben Befehle auf.
4. **Self-Hosting mit einem Befehl.** Jeder zusätzliche Dienst muss sich rechtfertigen.

## Datenmodell

Jede Entität hat eine Zeile in einer gemeinsamen Tabelle und eine eigene, typisierte Tabelle:

```
entity     id, workspace, type, title, created_by, timestamps
 ├─ task, project, document, meeting, company, contact, opportunity, proposal, …
 ├─ comment        hängt an jeder entity
 ├─ link           entity ↔ entity, auch aus @mentions
 ├─ activity       wer hat wann was geändert
 ├─ permission     wer darf was
 └─ search_index   Volltext und Embedding

actor      Mensch oder Agent: Autor, Erwähnung, Zuständigkeit
```

Damit gilt „comment everything“ ohne Zusatzaufwand, und trotzdem bleiben Beträge, Daten und Phasen
echte Spalten, mit denen Forecasts rechnen können.

### Anmerkungen zur Entitätenliste

- **Meeting-Notiz** ist ein Dokument plus Termin, Teilnehmende und Transkript. Beschlossene To-dos
  werden echte Tasks mit Link zur Stelle im Protokoll.
- **Proposal** ist ein Dokument plus Positionen, Summe, Gültigkeit und Status.
- **Epic** wäre eine dritte Ebene über Task und Project. Für kleine Teams reichen vermutlich Projekte
  und Teilaufgaben.
- **Es fehlen** Workspace, Team, Agent, Channel, Datei und Tag. Für die Liquidität zusätzlich Konto,
  geplante Zahlung, wiederkehrende Kosten, Rechnung und Szenario.

## Liquiditätsplanung

- **Einnahmen** aus Opportunities (Betrag × Wahrscheinlichkeit), angenommenen Proposals
  (Zahlungsplan) und Rechnungen (Fälligkeit).
- **Ausgaben** aus wiederkehrenden Kosten und einmaligen Posten.
- **Sicht** auf 13 Wochen und 12 Monate, mit Szenarien wie „Deal X fällt weg“.
- Sichere und gewichtete Beträge bleiben immer getrennt sichtbar.
- **Bankanbindung** kommt später; am Anfang genügen Kontostand und CSV-Import.

## Etappen

Jede Etappe endet mit etwas, das wir selbst täglich benutzen.

|                     | Inhalt                                                                  | Fertig, wenn                                   |
| ------------------- | ----------------------------------------------------------------------- | ---------------------------------------------- |
| **0 Fundament**     | Entscheidungen, Zero-Prototyp, Login, Workspace, Entitäten-Kern, Rechte | Zwei Personen sehen Änderungen live            |
| **1 Arbeiten**      | Tasks, Projekte, Listen, Boards, Kommentare, @mentions, Inbox           | Wir verwalten unsere Aufgaben hier             |
| **2 Wissen**        | Dokumente, Meeting-Notizen, Suche                                       | Protokolle entstehen hier, To-dos werden Tasks |
| **3 Agents**        | MCP-Server, Webhooks, Agent-Sessions, Mitschreiben im Dokument          | Ein Agent bereitet ein Meeting nach            |
| **4 CRM**           | Firmen, Kontakte, Pipeline, Proposals                                   | Wir führen unseren Vertrieb hier               |
| **5 Finanzen**      | Forecast, Liquidität, Szenarien                                         | Der 13-Wochen-Plan kommt ohne Tabelle aus      |
| **6 Kommunikation** | Chat, Push                                                              | Interne Absprachen laufen hier                 |
| **Phase 2**         | macOS- und iOS-Apps, lokale Transkription mit Sprecherprofilen          |                                                |

Chat steht spät, weil ein halbguter Chat niemanden von Slack wegholt, Kommentare an jeder Entität aber
viel davon abdecken. Agents sind ab Etappe 0 im Datenmodell, auch wenn MCP erst später kommt.

## Größte Risiken

- **Umfang.** Jedes Modul ist anderswo ein ganzes Unternehmen. Gegenmittel: Etappen, eigene Nutzung,
  Mut zum Weglassen.
- **Rechte im Nachhinein.** Suche, Sync und Agents müssen sie kennen, sonst sickern Daten durch.
- **Editor in WebViews.** Texteingabe in iOS-WebViews ist erfahrungsgemäß heikel. Früh auf echten Geräten
  prüfen, nicht erst in Phase 2.

## Offene Entscheidungen

1. Zielgruppe und Abgrenzung zu Macro
2. Lizenz ([Empfehlung](02-tech-stack.md#lizenz): AGPL-3.0)
3. Prisma oder Drizzle
4. Zero-Prototyp ja oder nein, Offline-Anforderungen
5. Feste Entitäten mit Custom Fields oder frei definierbare Datenbanken wie in Notion
6. E-Mail- und Kalenderanbindung
7. Epics
8. Reihenfolge der Etappen
9. Geschäftsmodell: nur Community oder auch gehostetes Angebot
