# Plan

Stand: 22. Dezember 2026.

## Entschieden

- **Für uns selbst zuerst.** Nur Self-Hosting, ein Workspace pro Installation, keine Mandanten.
- **Extrem einfach zu hosten:** ein Container plus Postgres, Dateien in einem S3-Bucket beim eigenen
  Anbieter. Jeder weitere Dienst muss sich rechtfertigen.
- **Alles offline.** Bei Verbindung wird abgeglichen.
- **Feste Entitäten,** keine frei baubaren Felder. Genau das macht das Tool aus.
- **Tasks und Projekte** genügen, keine Epics. GTD als Kanban: Inbox, Next, Waiting, Someday, Done.
- **Finanzen:** Einnahmen und Ausgaben im Verhältnis, ohne Kontostand und ohne Bankanbindung. Den Export der Bank gleicht Claude über MCP ab.
- **E-Mail und Kalender** liest unite nicht. Das macht der Claude jeder Person, mit eigenen Konnektoren und einer Automatisierung: Die Berechtigung hängt an Claude, und es geht mit jedem Anbieter.
- **KI ist nie Voraussetzung.** Text erkennen und suchen erledigt der eigene Server. Claude arbeitet nur,
  wenn ihn jemand mit @claude ruft, über das Abo dieser Person und mit deren Rechten.
- **Agents verschiedener Anbieter:** Jede Person hat einen eigenen Agent, von Claude, ChatGPT, Gemini oder Mistral, und nennt ihn, wie sie will. Gerufen wird er
  mit diesem Namen. Wo hier „Claude“ steht, ist dieser Agent gemeint. Gemini und Mistral können niemanden um Zugang bitten, deshalb bekommen sie ihn mit jedem Aufruf, für zwei Stunden.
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
entity           id, Typ, Version, Feed-Nummer, wer und wann, gelöscht, Publikum
 ├─ task, project, document, meeting + attendee, file, comment, notification
 ├─ automation + run     Anweisung an Claude, und jedes Mal, dass er sie ausgeführt hat
 ├─ design_system, template, asset   woraus PDFs entstehen, siehe [Assets](05-assets.md)
 ├─ reference            verbindet zwei beliebige Einträge
 ├─ conversation + participant + message
 ├─ company, contact, opportunity, proposal + line_item
 └─ invoice (+ line_item), income, expense, settings
invoice_pdf      gestellte Rechnung als Datei, so wie sie verschickt wurde
release          Dateien einer Vorlage oder eines Design Systems, benannt nach ihrem Inhalt, unveränderlich
erased           Nummern endgültig gelöschter Einträge, damit alle Geräte sie entfernen
withdrawn        wer welche Unterhaltung verlassen hat, damit sie von seinen Geräten verschwindet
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

| Regel      | Beispiel                                   | Papierkorb          | Endgültig gelöscht                        |
| ---------- | ------------------------------------------ | ------------------- | ----------------------------------------- |
| **part**   | Position im Proposal, Kommentar, Nachricht | geht mit, kommt mit | wird mitgelöscht                          |
| **member** | Task im Projekt, Dokument im Dokument      | geht mit, kommt mit | wird mitgelöscht, wenn gemeinsam gelöscht |
| **link**   | Projekt einer Firma, Rechnung zum Proposal | bleibt              | Feld wird leer                            |

**Nichts hängt zwingend an einer Firma.** Firmen, Kontakte, Projekte, Tasks, Dokumente, Meetings, Deals,
Proposals und Rechnungen stehen für sich. Ihre Verknüpfungen sind echte Spalten mit Fremdschlüssel, damit man
sie in SQL verbinden kann, und dürfen immer leer sein. Was zu einer Firma gehören kann, kann stattdessen zu
einem Kontakt gehören. Wer an einem Meeting teilnimmt, ist ein Mitglied, ein Kontakt oder nur ein Name. Pflicht ist eine Verknüpfung nur
bei `part`.

**Verweise:** Felder wie `projectId` sagen, wozu etwas gehört, und davon gibt es je Art eines. Worum es sonst noch geht, hält
`reference` fest: zwei Einträge, beliebig viele je Eintrag, auf beiden Seiten sichtbar. Ein Daily verweist so auf jedes
besprochene Projekt, und das Projekt zeigt das Daily. Doppelte (offline angelegt) sind erlaubt und werden einmal gezeigt.

**Dokumente** liegen beliebig tief ineinander und haben dort eine Reihenfolge. Jedes kann für sich zu Firma,
Kontakt oder Projekt gehören, auch wenn es in einem anderen liegt; vererbt wird nichts. Dass keines in sich
selbst landet, prüfen Server und Datenbank, auch wenn zwei Leute gleichzeitig offline verschieben.

**Bewusst nicht erzwungen:** Zwei gleichnamige Firmen oder doppelte E-Mail-Adressen sind erlaubt. Offline
Angelegtes müsste sonst abgelehnt werden.

Im Zweifel gilt `link`: Lieber bleibt etwas übrig, als dass zu viel verschwindet. Nach 30 Tagen leert sich
der Papierkorb selbst, mitsamt Verlauf und Dateiinhalt.

## Was den Kern absichert

- **Die Datenbank prüft selbst mit:** Jede Zeile gehört zu einem Eintrag ihres Typs, Verknüpfungen führen
  nur zu erlaubten Typen, Namen sind nicht leer, Texte, Tage, Prozente und Beträge liegen im erlaubten Bereich,
  und der Abschluss passt zum Status. Sie lehnt aber nie ab, was die App erlaubt. Bewusst erlaubt bleibt, was nur
  verdächtig ist, etwa ein Ende vor dem Anfang: Sonst ginge beim Abgleich Arbeit verloren.
- **Nichts blockiert die Warteschlange:** Was sich nie speichern lässt, wird abgelehnt und angezeigt, alles
  dahinter läuft weiter. Nur bei echten Störungen, etwa wenn die Datenbank weg ist, wird wiederholt.
- **Neue Versionen:** Geräte merken selbst, dass es neue Felder gibt, und laden alles frisch. Alte Einträge
  im Verlauf bleiben wiederherstellbar.
- **Abschluss mit Zeitpunkt:** `closedAt` hält fest, wann etwas erledigt, gewonnen, verloren oder beantwortet
  wurde, auch offline.

## Wer was sieht

Alles ist für alle sichtbar, außer der Inbox und Unterhaltungen. Dafür gibt es eine einzige Regel
(`apps/api/src/sync/visibility.ts`): Jeder Eintrag hat ein Publikum, das beim Anlegen feststeht. Ist es leer,
sehen ihn alle, sonst nur die Teilnehmenden dieser Unterhaltung beziehungsweise diese eine Person. Was an
etwas Privatem hängt, etwa eine Datei im Chat und die Kommentare dazu, hat dasselbe Publikum. Sync, Suche,
Verlauf, Dateien, Anwesenheit, Benachrichtigungen und Agents fragen alle dort nach.

- **Wer dazukommt,** bekommt alles bisher Gesagte. **Wer geht,** verliert es auf allen Geräten.
- Ein Agent sieht, was seine Person sieht. Er nimmt nicht selbst teil.
- Geht der Letzte, wandert die Unterhaltung in den Papierkorb.
- Nichts Privates lässt sich nach außen hängen: Eine Datei wechselt nie zwischen Chat und Workspace.

## Entschieden: Ergänzungen am Datenmodell

- **Unterhaltungen:** `conversation`, `participant`, `message`. Gelesen ist, was älter ist als `readAt`. In die
  Inbox kommen nur Erwähnungen. Eine Nachricht ändert nur, wer sie geschrieben hat. Claude wird weiterhin nur
  in Kommentaren gerufen und über zugewiesene Aufgaben gestartet.
- **Kommentare:** Eine Ebene Antworten, „erledigt“ gilt für den ganzen Faden. Erwähnungen speichern die Person
  und bleiben richtig, wenn jemand umbenannt wird oder zwei gleich heißen.
- **Verknüpfungen:** Dokument → Firma, Meeting → Opportunity. Projekt, Dokument und Rechnungen → Kontakt, Task →
  Rechnung. Eine neue Firma ist erst einmal `other` und kein Lead.
- **Einnahmen und Ausgaben:** `income` und `expense`, einmalig oder mit `rhythm`. Eine Regel speichert keine einzelnen Termine. Nur ein
  Termin, der anders ausfällt, bekommt einen eigenen Eintrag und ersetzt ihn. Betrag 0 lässt ihn aus. Der Kontostand ist entfallen: Er sagt
  nichts darüber, ob die Einnahmen reichen, und niemand trägt ihn regelmäßig ein.
- **Prognosen:** Womit gerechnet wird, ist eine Ausgabe mit `isForecast`, einmal oder regelmäßig. Die Rechnung ist ein eigener Eintrag und ersetzt sie, bei
  Regelmäßigem nur diesen einen Termin. So bleibt sichtbar, was geplant war, und ohne die Rechnung gilt wieder die Prognose. Bei Einnahmen
  übernehmen das Deals und Angebote.
- **Belege:** eine Ausgabe und eine angehängte Datei. Einlesen und mit der Bank abgleichen macht Claude über MCP, ohne eigene Funktion. Was sich nicht
  zuordnen lässt, wird eine Aufgabe.
- **Rechnungen (Österreich):** Pflichtangaben nach § 11 UStG, Nummern lückenlos vom Server beim Stellen, danach unveränderlich, Storno statt
  Löschen, sieben Jahre aufbewahrt (§ 132 BAO). E-Rechnung nach EN 16931 im PDF/A-3 (Factur-X, auch ZUGFeRD). Verpflichtend ist sie derzeit nur gegenüber
  dem Bund, innerhalb der EU ab Juli 2030 (ViDA). Verschickt wird selbst, nicht aus unite. Eine Registrierkasse gehört
  nicht dazu. Die Unterlagen für die Steuerberatung stellt Claude über MCP zusammen, eine eigene Funktion gibt es dafür nicht.
- **Kategorien:** eigene Einträge statt fester Werte, je eine Liste für Einnahmen und Ausgaben, eine Ebene, dürfen leer sein. Alle können sie anlegen, umbenennen,
  färben, ordnen, zusammenführen und löschen. Was am Anfang da ist, bleibt englisch gespeichert und wird übersetzt gezeigt, bis jemand es umbenennt. Eine Kategorie gilt für eine
  ganze Rechnung, nicht je Position, und geht vom Deal über das Angebot bis zur Rechnung mit. Was nur durchläuft, wie die USt., zählt in keiner Summe.
- **IDs** sind UUIDs. Geräte vergeben sie offline selbst, die Datenbank speichert 16 Byte.
- **Proposals:** Fortlaufende Nummer vom Server, Lücken werden nie gefüllt. Rabatt in Prozent auf alle
  Positionen, vor der Steuer.
- **Meetings** haben einen Status: angelegt, vorbereitet, nachbereitet (`created`, `prepared`, `debriefed`). Er
  wird von Hand oder vom Agent gesetzt. Einen eigenen Ablauf mit Regeln gibt es für keinen Status.
- **Einstellungen:** Genau ein Eintrag mit Firma, Bank, Währung, Steuersatz für neue Positionen und den nächsten Nummern.
- **Reihenfolge:** Tasks, Dokumente und Positionen haben einen Platz, der sich zwischen zwei andere schieben lässt, ohne
  sie zu ändern. Im Board zählt nur noch diese Reihenfolge; was fällig ist, zeigt der Filter.

- **Unteraufgaben** sind Tasks mit `parentId`. Es gibt nur eine Ebene: Wer eine Unteraufgabe in eine andere legt, landet bei
  der Hauptaufgabe. Sie werden mit ihr gelöscht und wiederhergestellt und haben kein eigenes Projekt, sondern das der
  Hauptaufgabe. Ein Projekt zählt nur Hauptaufgaben.

- **Wiederkehrende Tasks** (`rhythm`): Der nächste entsteht am Server, sobald der letzte erledigt ist, mit Text und Unteraufgaben. Es gibt also nie
  zwei davon, und niemand wird benachrichtigt. Wird der erledigte wieder geöffnet, geht der nächste wieder weg, solange ihn niemand
  angefasst hat. `previousId` verbindet die beiden.
- **Vorlagen für Projekte gibt es nicht.** Jedes Projekt ist eine: Seine Tasks lassen sich in ein anderes kopieren. Vorlagen für PDFs schon, siehe [Assets](05-assets.md).
- **Gespeicherte Ansichten** (`view`) sind eine Adresse mit Namen und gehören einer Person. Geteilt wird ein Link.

## Anmeldung

- **Mit Google, Microsoft oder einem eigenen Anbieter,** der OpenID Connect spricht, wie Keycloak. Keine Passwörter, Passkeys oder Links per
  E-Mail. Jede Installation braucht dort einen eigenen Client.
- **`openid-client` statt `better-auth`:** better-auth hätte mehr Anbieter dabei, brächte aber eigene Tabellen und Sitzungen mit. Unsere Regeln (wer
  dabei ist, wer geht, was am Gerät bleibt) müssten daneben noch einmal gelten.
- **Wer zur Firma gehört, ist dabei.** `MEMBERS` nennt Domains und einzelne Adressen. Wer sich das erste Mal anmeldet,
  tritt damit bei. Einladungen gibt es nicht.
- **Die Firma bestätigt der Anbieter,** nicht die E-Mail-Adresse. Google mit `hd`: Ein Google-Konto mit Firmenadresse kann jeder anlegen
  und behält es nach dem Ausscheiden. Bei Microsoft nur der eigene Tenant ohne Gäste, sonst nur bestätigte Adressen.
- **Eine Person ist ihr Konto beim Anbieter,** nicht ihre Adresse. Wer später dieselbe Adresse bekommt, wird nicht zu ihr. Deshalb verbindet auch
  niemand außer ihr selbst ein zweites.
- **Der Name kommt vom Anbieter,** bei jeder Anmeldung neu.
- **Eine Sitzung pro Gerät.** Geräte lassen sich einzeln abmelden und leeren dabei ihre Kopie.
- **Der Anbieter dient nur zum Anmelden:** Name, Adresse, Bild und Firma. unite fragt nach nichts sonst und behält keinen Zugang.
- **Wer geht, wird mit `disable` gesperrt.** Ein gesperrtes Google-Konto allein beendet bestehende Sitzungen noch nicht.

## Benachrichtigungen

Was in die Inbox kommt, geht sofort an die Geräte der Person und nach einer Stunde als E-Mail, wenn es
niemand geöffnet hat (`readAt` am Eintrag, Lesen ist nicht Erledigen), gesammelt in einer. Was zu senden ist, wird zusammen mit dem Inbox-Eintrag gespeichert.
E-Mails nennen den Titel, nicht den Inhalt. Nachrichten in Unterhaltungen ohne Erwähnung melden sich nicht.

Ein Gerät hat eine Art (`push_kind`), und jede Art
einen Kanal (`apps/api/src/push/channel.ts`). Browser und die App für iOS und macOS haben je
einen. Der zu Apple braucht einen Schlüssel aus einem bezahlten Entwicklerkonto. Er gehört zur App, nicht zum Server: Für fremde
Server bräuchte es einen Dienst dazwischen (offen). Ohne Schlüssel meldet die App, was neu ist, solange sie läuft. Apple kann
mitlesen und erfährt deshalb nur, wer etwas getan hat, nicht worum es geht.

## Apps für iOS und macOS

Eine Hülle in Swift (`apps/apple`), darin die Web-App, die der jeweilige Server ausliefert. App und Server passen so
immer zusammen, und jeder Server funktioniert ohne eigene App.

- **Mehrere Server und Konten:** Jedes Konto hat einen eigenen Speicher in WebKit, mit eigenen Cookies und eigener
  Kopie des Workspace, auch zweimal auf demselben Server. Geöffnete Konten bleiben gleichzeitig verbunden.
- **Google mit beliebigen Domains:** Jeder Server hat ohnehin seinen eigenen Client bei Google, und der genügt. Zum Anmelden
  öffnet die App Apples Anmeldefenster (`ASWebAuthenticationSession`), weil Google eingebettete WebViews ablehnt. Google
  führt wie immer zum Server zurück, und der gibt die Antwort mit `unite://` an die App weiter. Einlösen kann sie nur die App,
  die gefragt hat: Nur dort liegt das Cookie mit dem Schlüssel dazu (PKCE).
- **Entwickelt und getestet wird ohne eigenen Mac:** GitHub baut die App auf macOS, geht sie auf iPhone, iPad und Mac wie ein
  Mensch durch und legt Bilder von jedem Schritt in den Branch `app-results`.
- **Transkription:** ganz auf dem Gerät (`apps/apple/Listening`), siehe `02-tech-stack.md`. Der Ton verlässt es nie und wird gelöscht, sobald
  der Text da ist. Das Transkript schreibt die Seite, wie jedes andere. Am Mac hört die App Mikrofon und Ausgabe getrennt: So steht fest, wer im
  Raum ist und wer am Computer. Auf dem iPhone lässt Apple das nicht zu. Diktiert wird nur am Mac. Während der Aufnahme schreibt die App mit, als Vorschau nur
  auf dem Gerät, das aufnimmt: nie gespeichert, nie geteilt. Das Transkript entsteht danach neu aus der ganzen Aufnahme. Eine fertige Aufnahme (Ton oder Video) wird genauso
  zum Transkript, auch nur in der App.
- **Offen:** Schlüssel und Signatur für Push über Apple, Start ohne Verbindung auf dem iPhone, Verteilung (TestFlight, Signatur).

## Agents und Aufgaben

Eine Aufgabe, die ein Mensch einem Agent zuweist, startet ihn wie `@claude`. Weist ein Agent zu, startet
niemand, sonst könnten sich zwei gegenseitig beschäftigen. Zuweisen kann man an jede Person, aber an keinen
Claude außer dem eigenen: Er würde das Abo eines anderen verbrauchen und könnte verraten, was nur der sieht.
Der Server lehnt das ab, auch über MCP. Auch `@claude` ruft immer den eigenen.

**Automatisierungen** sind Anweisungen, die immer wieder gebraucht werden. Alle sehen sie und was herauskam, ändern kann sie nur, wer sie gemacht hat.
Wer auf „Starten“ klickt, schickt immer den eigenen Claude, auch bei der Automatisierung von jemand anderem: So teilt ein Team gute Anweisungen, ohne dass jemand das Abo
oder die Rechte eines anderen benutzt. Von selbst startet nur, was ein Mensch dafür eingeschaltet hat, höchstens 50 am Tag je Person. „Fragt vorher“ ist eine Bitte an Claude, keine Sperre:
Eine echte bräuchte eigene Rechte je Lauf. In ein Postfach schaut Claude nur über das, was jemand in Claude selbst verbunden hat.

## Live-Anwesenheit

Wo jemand gerade ist, gehört zum Eintrag und Feld, nicht zur Ansicht. Jede Ansicht fragt den Kern „Wer ist
an diesem Feld?“ und wird nur neu gezeichnet, wenn sich genau dort etwas ändert. Board, Tabelle und
Detailseite zeigen deshalb dasselbe, und neue Ansichten bekommen es ohne eigenen Aufwand. Im Test mit
20.000 Tasks und 30 gleichzeitig Tippenden kam ein Fokus auf demselben Rechner nach rund 2 ms an, eine
Änderung nach rund 50 ms.

## Oberfläche

Die Logik steckt in Hooks (`use-*.ts`), das Aussehen in kleinen Bausteinen, möglichst nah an den Blöcken von
shadcn. Was auf welcher Seite steht und warum, sagt [Oberfläche](04-oberflaeche.md).

## Verlauf

Ein Eintrag umfasst alles, was am Stück geändert wurde, auch von mehreren gleichzeitig. Ein neuer
beginnt nach zehn Minuten Pause, spätestens nach einer Stunde, und beim Anlegen, Löschen und
Wiederherstellen. Überschreibt jemand ein Feld, das eine andere Person im selben Eintrag gesetzt hat,
beginnt ebenfalls ein neuer, damit deren Wert erhalten bleibt. Aufgeklappt zeigt ein Eintrag den
Vergleich zum vorherigen, mit Farbe je Person.

## Etappen

Jede Etappe endet mit etwas, das wir selbst täglich benutzen.

|                            | Inhalt                                                             | Fertig, wenn                                   |
| -------------------------- | ------------------------------------------------------------------ | ---------------------------------------------- |
| **1 Kern** (steht)         | Datenmodell, Sync, Versionierung, MCP, Präsenz, einfaches Board    | Mensch und Agent arbeiten live zusammen        |
| **2 Dokumente** (steht)    | Editor, gemeinsames Schreiben, Textcursor auch für Agents, Verlauf | Protokolle entstehen hier, To-dos werden Tasks |
| **3 Dateien** (steht)      | Dateien in S3, Texterkennung, Suche nach Wort und Sinn, @claude    | Wir finden alles wieder                        |
| **4 Arbeiten** (steht)     | Projekte, Zuständige, Termine, @mentions, Inbox                    | Wir verwalten unsere Aufgaben hier             |
| **5 CRM** (Kern)           | Firmen, Kontakte, Pipeline, Proposals                              | Wir führen unseren Vertrieb hier               |
| **6 Finanzen** (Kern)      | Rechnungen, Einnahmen, Ausgaben, fix und Potenzial                 | Rechnungen und Planung kommen ohne Tabelle aus |
| **7 Kommunikation** (Kern) | Nachrichten, Push                                                  | Interne Absprachen laufen hier                 |
| **Phase 2**                | macOS- und iOS-Apps, lokale Transkription                          |                                                |

Etappe 4: Aufgaben lassen sich nach Person, Projekt und Fälligkeit filtern, als Board oder Tabelle, und jede
Tabelle ist direkt bearbeitbar. Im Board gilt die Reihenfolge von Hand, mit der Maus verschiebbar.

Bei Etappe 5 bis 7 stehen Datenmodell, Regeln, Agents und die Ansichten: Pipeline als Board, Finanzen als
Diagramm, Unterhaltungen. Im Alltag erprobt sind sie noch nicht.

Dokumente kommen vor den übrigen Task-Funktionen, weil sie technisch das größte Risiko tragen und
Meeting-Notizen, Proposals und lange Beschreibungen darauf aufbauen.

## Bekannte Grenzen des Kerns

- **Notizen an Tasks werden als Ganzes gespeichert.** Schreiben zwei gleichzeitig dieselbe Notiz, gewinnt
  die spätere Fassung; die andere steht im Verlauf. Der Text von Dokumenten kann das besser und ließe
  sich auch dort verwenden.
- **Erwähnt wird nur in Kommentaren und Nachrichten.** Mit @ im Text entsteht ein Kommentar zu diesem Absatz.
- **Endgültig Gelöschtes** steht noch in älteren Backups, und im Bucket, falls der Anbieter alte Versionen
  aufbewahrt.
- **Handschrift** erkennt die Texterkennung nicht zuverlässig. Claude kann solche Bilder auf Zuruf lesen.
- **Keine Rechte:** Alle sehen und ändern alles, außer Unterhaltungen und die Inbox anderer. Sperren lässt sich ein Zugang nur auf der Kommandozeile.
- **Jedes Gerät lädt den ganzen Workspace.** Mit 10.000 Einträgen dauerte das im Test rund sechs
  Sekunden, danach startet die App aus dem lokalen Speicher. Mit 73.000 Einträgen, 7.000 langen Texten und
  4.000 gelesenen Dateien (rund fünf Jahre mit 20 Leuten) waren es im lokalen Test etwa 20 Sekunden und
  150 MB (komprimiert rund 35 MB), danach startet die App in etwa einer Sekunde. Bis alles da ist, sagt die
  App, dass sie lädt.
- **Die Suche ohne Verbindung liest jedes Mal alle Texte.** Mit 7.000 langen Texten dauerte sie im Test rund
  neun Sekunden, mit Verbindung gut eine. Das ist so gewollt: Ein fertiger Suchtext auf dem Gerät wäre
  schneller, aber der Speicherplatz dort ist wichtiger.
- **Schreiben geht der Reihe nach:** Im Test brauchte der Server rund 12 ms je Änderung, 200 auf einmal gut
  zwei Sekunden. Für ein Team und für den Umzug aus einem anderen Werkzeug reicht das: Agents
  legen mit `create_many` 50 Einträge samt Text auf einmal an. Mit `createdAt`
  und `updatedAt` behält jeder Eintrag seine echten Daten; er landet dann in keinem Posteingang und weckt keinen
  Agent. Der Verlauf nennt weiterhin den Tag, an dem etwas hier passiert ist.
- **Der Verlauf ist nur online lesbar.**
- **Eine Server-Instanz:** Präsenz liegt im Arbeitsspeicher.

## Größte Risiken

- **Umfang.** Jedes Modul ist anderswo ein ganzes Unternehmen. Gegenmittel: Etappen, eigene Nutzung,
  Mut zum Weglassen.
- **Editor in WebViews.** Texteingabe in iOS-WebViews ist erfahrungsgemäß heikel. Früh auf echten Geräten
  prüfen, nicht erst in Phase 2.
- **Rechte im Nachhinein.** Sobald jemand nicht alles sehen darf, betrifft das Sync, Suche und Agents.
