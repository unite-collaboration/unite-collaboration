# Plan

Stand: 22. Dezember 2026.

## Entschieden

- **Für uns selbst zuerst.** Nur Self-Hosting, ein Workspace pro Installation, keine Mandanten.
- **Extrem einfach zu hosten:** ein Container plus Postgres. Jeder weitere Dienst muss sich rechtfertigen.
- **Alles offline.** Bei Verbindung wird abgeglichen.
- **Feste Entitäten,** keine frei baubaren Felder. Genau das macht das Tool aus.
- **Tasks und Projekte** genügen, keine Epics. GTD als Kanban: Inbox, Next, Waiting, Someday, Done.
- **Liquidität:** am Anfang nur Forecast und von Hand eingetragene Zahlungen, keine Bankanbindung.
- **E-Mail und Kalender** erst in Phase 2.
- **MIT, Drizzle, eigener Sync,** kein TanStack. Begründung im [Tech-Stack](02-tech-stack.md).

## Leitideen

1. **Ein Kern für alle Entitäten.** Sync, Verlauf, Kommentare, Erwähnungen, Suche und
   Benachrichtigungen gibt es einmal, nicht pro Modul.
2. **Agents sind Akteure, keine Sonderfälle.** Ein Agent schreibt über denselben Weg wie ein Mensch, und
   man sieht ihn ebenso: wo er ist und welches Feld er bearbeitet.
3. **Keine Arbeit verschwindet still.** Überschriebenes steht im Verlauf, Abgelehntes wird angezeigt.

## Datenmodell

Jede Entität hat eine Zeile in einer gemeinsamen Tabelle und eine eigene mit echten, typisierten
Spalten:

```
actor            Mensch oder Agent
entity           id, Typ, Version, Feed-Nummer, wer und wann, gelöscht
 ├─ task, project, document, comment   heute
 └─ meeting, company, contact, opportunity, proposal, payment, …   später
entity_version   Verlauf: ein Eintrag je Arbeitssitzung, mit allen Beteiligten
body_update      Text der Dokumente als Yjs-Änderungen, regelmäßig zusammengefasst
body_author      wer hinter welchem Text steht
mutation         bereits verarbeitete Änderungen, gegen doppeltes Anwenden
```

Ein Kommentar kann an jeder Entität hängen. **Meeting-Notiz** wird ein Dokument plus Termin und
Teilnehmende, **Proposal** ein Dokument plus Positionen, Summe und Status.

## Verlauf

Ein Eintrag umfasst alles, was am Stück geändert wurde, auch von mehreren gleichzeitig. Ein neuer
beginnt nach zehn Minuten Pause, spätestens nach einer Stunde, und beim Anlegen, Löschen und
Wiederherstellen. Überschreibt jemand ein Feld, das eine andere Person im selben Eintrag gesetzt hat,
beginnt ebenfalls ein neuer, damit deren Wert erhalten bleibt. Aufgeklappt zeigt ein Eintrag den
Vergleich zum vorherigen, mit Farbe je Person.

## Etappen

Jede Etappe endet mit etwas, das wir selbst täglich benutzen.

|                         | Inhalt                                                             | Fertig, wenn                                   |
| ----------------------- | ------------------------------------------------------------------ | ---------------------------------------------- |
| **1 Kern** (steht)      | Datenmodell, Sync, Versionierung, MCP, Präsenz, einfaches Board    | Mensch und Agent arbeiten live zusammen        |
| **2 Dokumente** (steht) | Editor, gemeinsames Schreiben, Textcursor auch für Agents, Verlauf | Protokolle entstehen hier, To-dos werden Tasks |
| **3 Arbeiten**          | Projekte, Zuständige, Termine, @mentions, Inbox, Webhooks, Suche   | Wir verwalten unsere Aufgaben hier             |
| **4 CRM**               | Firmen, Kontakte, Pipeline, Proposals                              | Wir führen unseren Vertrieb hier               |
| **5 Finanzen**          | Forecast, eingetragene Zahlungen, 13-Wochen-Sicht                  | Die Liquidität kommt ohne Tabelle aus          |
| **6 Kommunikation**     | Nachrichten, Push                                                  | Interne Absprachen laufen hier                 |
| **Phase 2**             | macOS- und iOS-Apps, lokale Transkription, E-Mail, Kalender        |                                                |

Dokumente kommen vor den übrigen Task-Funktionen, weil sie technisch das größte Risiko tragen und
Meeting-Notizen, Proposals und lange Beschreibungen darauf aufbauen.

## Bekannte Grenzen des Kerns

- **Notizen an Tasks werden als Ganzes gespeichert.** Schreiben zwei gleichzeitig dieselbe Notiz, gewinnt
  die spätere Fassung; die andere steht im Verlauf. Der Text von Dokumenten kann das besser und ließe
  sich auch dort verwenden.
- **Keine Bilder und Dateien** zum Hochladen in Dokumenten, nur per Adresse.
- **Agents finden Dokumente nur über den Titel.** Die Suche im Text kommt in Etappe 3.
- **Keine Rechte:** Alle sehen und ändern alles. Ein Token lässt sich noch nicht widerrufen.
- **Jedes Gerät lädt den ganzen Workspace.** Mit 10.000 Einträgen dauerte das im Test rund sechs
  Sekunden, danach startet die App aus dem lokalen Speicher. Für ein Team reicht das lange.
- **Der Verlauf ist nur online lesbar.**
- **Eine Server-Instanz:** Präsenz liegt im Arbeitsspeicher.

## Größte Risiken

- **Umfang.** Jedes Modul ist anderswo ein ganzes Unternehmen. Gegenmittel: Etappen, eigene Nutzung,
  Mut zum Weglassen.
- **Editor in WebViews.** Texteingabe in iOS-WebViews ist erfahrungsgemäß heikel. Früh auf echten Geräten
  prüfen, nicht erst in Phase 2.
- **Rechte im Nachhinein.** Sobald jemand nicht alles sehen darf, betrifft das Sync, Suche und Agents.
