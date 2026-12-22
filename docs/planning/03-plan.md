# Plan

Stand: 22. Dezember 2026.

## Entschieden

- **Für uns selbst zuerst.** Nur Self-Hosting, ein Workspace pro Installation, keine Mandanten.
- **Extrem einfach zu hosten:** ein Container plus Postgres, Dateien in einem S3-Bucket beim eigenen
  Anbieter. Jeder weitere Dienst muss sich rechtfertigen.
- **Alles offline.** Bei Verbindung wird abgeglichen.
- **Feste Entitäten,** keine frei baubaren Felder. Genau das macht das Tool aus.
- **Tasks und Projekte** genügen, keine Epics. GTD als Kanban: Inbox, Next, Waiting, Someday, Done.
- **Liquidität:** am Anfang nur Forecast und von Hand eingetragene Zahlungen, keine Bankanbindung.
- **E-Mail und Kalender** erst in Phase 2.
- **KI ist nie Voraussetzung.** Text erkennen und suchen erledigt der eigene Server. Claude arbeitet nur,
  wenn ihn jemand mit @claude ruft, über das Abo dieser Person und mit deren Rechten.
- **Oberfläche:** shadcn mit Base UI, Preset `bbVJxYW`.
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
 ├─ task, project, document, meeting + attendee, file, comment, notification
 └─ company, contact, opportunity, proposal + line_item, payment, balance
erased           Nummern endgültig gelöschter Einträge, damit alle Geräte sie entfernen
entity_version   Verlauf: ein Eintrag je Arbeitssitzung, mit allen Beteiligten
body_update      Text der Dokumente als Yjs-Änderungen, regelmäßig zusammengefasst
body_author      wer hinter welchem Text steht
blob             hochgeladene Datei: erkannter Text, Vorschau, Stand der Verarbeitung
passage          Suche: jeder Text in Abschnitten, mit Wortindex und Vektor
agent_connection Webhook je Person
agent_request    Kommentare mit @claude und wie weit sie sind
mutation         bereits verarbeitete Änderungen, gegen doppeltes Anwenden
```

Ein Kommentar kann an jeder Entität hängen, auch an einem Absatz im Text. **Meeting** und **Proposal**
haben denselben Text wie ein Dokument, dazu Termin und Teilnehmende beziehungsweise Positionen und Status.

## Löschen

Nichts lässt sich „nicht löschen, weil anderes davon abhängt“. Jede Verknüpfung hat eine von drei Regeln.
Sie stehen an einer Stelle (`packages/contracts/src/relations.ts`), gelten in der Datenbank und auf den
Geräten, auch offline:

| Regel      | Beispiel                                  | Papierkorb          | Endgültig gelöscht                        |
| ---------- | ----------------------------------------- | ------------------- | ----------------------------------------- |
| **part**   | Position im Proposal, Kommentar           | geht mit, kommt mit | wird mitgelöscht                          |
| **member** | Task im Projekt, Datei an einem Task      | geht mit, kommt mit | wird mitgelöscht, wenn gemeinsam gelöscht |
| **link**   | Projekt einer Firma, Zahlung zum Proposal | bleibt              | Feld wird leer                            |

Im Zweifel gilt `link`: Lieber bleibt etwas übrig, als dass zu viel verschwindet. Nach 30 Tagen leert sich
der Papierkorb selbst, mitsamt Verlauf und Dateiinhalt.

## Was den Kern absichert

- **Die Datenbank prüft selbst mit:** Jede Zeile gehört zu einem Eintrag ihres Typs, Verknüpfungen führen
  nur zu erlaubten Typen, Prozente und Beträge liegen im erlaubten Bereich, und der Abschluss passt zum
  Status.
- **Nichts blockiert die Warteschlange:** Was sich nie speichern lässt, wird abgelehnt und angezeigt, alles
  dahinter läuft weiter. Nur bei echten Störungen, etwa wenn die Datenbank weg ist, wird wiederholt.
- **Neue Versionen:** Geräte merken selbst, dass es neue Felder gibt, und laden alles frisch. Alte Einträge
  im Verlauf bleiben wiederherstellbar.
- **Abschluss mit Zeitpunkt:** `closedAt` hält fest, wann etwas erledigt, gewonnen, verloren oder beantwortet
  wurde, auch offline.

## Offene Fragen zum Datenmodell

Noch nicht entschieden, jeweils mit Empfehlung:

1. **Nachrichten zwischen Personen** fehlen noch ganz. Empfehlung: Unterhaltungen, die nur Teilnehmende sehen.
   Heute ist nur die Inbox privat, der Sync braucht dafür also eine allgemeine Regel, wer was sieht.
2. **Kommentare:** Antworten und „erledigt“ fehlen. Empfehlung: eine Ebene Antworten und „erledigt“ pro
   Faden. Erwähnungen sollten die Person speichern statt nur ihren Namen im Text.
3. **Verknüpfungen:** Dokumente hängen nur an Projekten, Meetings nicht an Opportunities. Empfehlung: beides
   ergänzen.
4. **Wiederkehrende Zahlungen** sind ein einziger Eintrag. Weicht ein Monat ab, lässt sich das nicht
   festhalten. Empfehlung: die Regel vom einzelnen Zahlungstermin trennen.
5. **Proposals:** Nummer und Rabatt fehlen, Währung und 20 % Steuer sind fest. Empfehlung: fortlaufende
   Nummer vom Server sowie Währung und Steuersatz als Einstellung des Workspace.
6. **Tasks:** Reihenfolge von Hand, Unteraufgaben und Wiederholungen fehlen. Empfehlung: zuerst die
   Reihenfolge, der Rest bei Bedarf.

## Live-Anwesenheit

Wo jemand gerade ist, gehört zum Eintrag und Feld, nicht zur Ansicht. Jede Ansicht fragt den Kern „Wer ist
an diesem Feld?“ und wird nur neu gezeichnet, wenn sich genau dort etwas ändert. Board, Tabelle und
Detailseite zeigen deshalb dasselbe, und neue Ansichten bekommen es ohne eigenen Aufwand. Im Test mit
20.000 Tasks und 30 gleichzeitig Tippenden kam ein Fokus auf demselben Rechner nach rund 2 ms an, eine
Änderung nach rund 50 ms.

## Oberfläche

Die Logik steckt in Hooks (`use-*.ts`), das Aussehen in kleinen Bausteinen. Die Seiten und die Navigation
sind bewusst nur ein Gerüst und werden später neu angeordnet.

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
| **3 Dateien** (steht)   | Dateien in S3, Texterkennung, Suche nach Wort und Sinn, @claude    | Wir finden alles wieder                        |
| **4 Arbeiten** (steht)  | Projekte, Zuständige, Termine, @mentions, Inbox                    | Wir verwalten unsere Aufgaben hier             |
| **5 CRM** (Kern)        | Firmen, Kontakte, Pipeline, Proposals                              | Wir führen unseren Vertrieb hier               |
| **6 Finanzen** (Kern)   | Forecast, eingetragene Zahlungen, 13-Wochen-Sicht                  | Die Liquidität kommt ohne Tabelle aus          |
| **7 Kommunikation**     | Nachrichten, Push                                                  | Interne Absprachen laufen hier                 |
| **Phase 2**             | macOS- und iOS-Apps, lokale Transkription, E-Mail, Kalender        |                                                |

Etappe 4: Aufgaben lassen sich nach Person, Projekt und Fälligkeit filtern, als Board oder Tabelle, und jede
Tabelle ist direkt bearbeitbar. Im Board steht oben, was zuerst fällig ist; eine Reihenfolge von Hand gibt
es noch nicht.

Bei Etappe 5 und 6 stehen Datenmodell, Regeln, Agents und einfache Seiten. Es fehlen die eigentlichen
Ansichten, etwa die Pipeline als Kanban oder ein Diagramm zur Liquidität.

Dokumente kommen vor den übrigen Task-Funktionen, weil sie technisch das größte Risiko tragen und
Meeting-Notizen, Proposals und lange Beschreibungen darauf aufbauen.

## Bekannte Grenzen des Kerns

- **Notizen an Tasks werden als Ganzes gespeichert.** Schreiben zwei gleichzeitig dieselbe Notiz, gewinnt
  die spätere Fassung; die andere steht im Verlauf. Der Text von Dokumenten kann das besser und ließe
  sich auch dort verwenden.
- **Erwähnt wird nur in Kommentaren.** Mit @ im Text entsteht ein Kommentar zu diesem Absatz.
- **Endgültig Gelöschtes** steht noch in älteren Backups, und im Bucket, falls der Anbieter alte Versionen
  aufbewahrt.
- **Handschrift** erkennt die Texterkennung nicht zuverlässig. Claude kann solche Bilder auf Zuruf lesen.
- **Keine Rechte:** Alle sehen und ändern alles. Zugänge lassen sich sperren und erneuern, vorerst nur
  auf der Kommandozeile.
- **Jedes Gerät lädt den ganzen Workspace.** Mit 10.000 Einträgen dauerte das im Test rund sechs
  Sekunden, danach startet die App aus dem lokalen Speicher. Für ein Team reicht das lange.
- **Schreiben geht der Reihe nach:** Im Test brauchte der Server rund 12 ms je Änderung, 200 auf einmal gut
  zwei Sekunden. Für ein Team reicht das, für große Importe bräuchte es einen eigenen Weg.
- **Der Verlauf ist nur online lesbar.**
- **Eine Server-Instanz:** Präsenz liegt im Arbeitsspeicher.

## Größte Risiken

- **Umfang.** Jedes Modul ist anderswo ein ganzes Unternehmen. Gegenmittel: Etappen, eigene Nutzung,
  Mut zum Weglassen.
- **Editor in WebViews.** Texteingabe in iOS-WebViews ist erfahrungsgemäß heikel. Früh auf echten Geräten
  prüfen, nicht erst in Phase 2.
- **Rechte im Nachhinein.** Sobald jemand nicht alles sehen darf, betrifft das Sync, Suche und Agents.
