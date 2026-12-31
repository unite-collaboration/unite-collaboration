# Oberfläche

Stand: 25. Dezember 2026.

## Regeln für jede Seite

1. **Ein Rahmen.** Links die Seitenleiste: wo bin ich. Oben die Kopfzeile: der Weg hierher, wer da ist und ganz
   rechts, was ich tun kann. „Neu“ steht immer an derselben Stelle. Am Telefon gibt es statt der Seitenleiste Tabs, siehe unten.
2. **Zwei Arten von Seiten.** Eine Liste oder ein Eintrag. Wer eine Liste kennt, kennt alle; ebenso bei Einträgen.
3. **Ein Name pro Ort.** Seitenleiste, Kopfzeile und Suche lesen ihn aus `navigation.ts`.
4. **Die Adresse weiß alles.** Filter, Ansicht und offener Reiter stehen darin (mit dem Lesezeichen neben den Filtern merkt sie sich jeder unter einem Namen), ohne `#`: `/tasks?who=me`. Alte Adressen mit `#`
   führen weiter ans Ziel. Zurück führt zur Liste, wie sie war.
5. **Leere Seiten erklären sich** und bieten an, das Erste anzulegen.
6. **Nur Ungewöhnliches meldet sich.** „Online“ steht nirgends, „Offline“ schon.
7. **Löschen fragt nicht,** denn der Papierkorb hebt es auf und ⌘Z holt es zurück. Endgültiges fragt.
8. **Anlegen in einer Schublade von rechts, am Telefon von unten,** nie in einem kleinen Fenster: alle Felder, Text und Dateien auf einmal. Die
   Seite dahinter bleibt sichtbar. Wer sie schließt, obwohl etwas drinsteht, wird gefragt. Was in einem Verknüpfungsfeld fehlt, legt man dort an und kehrt zurück.
9. **Rechtsklick** auf jeden Eintrag, wo immer er steht, am Telefon ein ruhender Finger, bietet das Häufigste an. Dasselbe steht auf seiner Seite hinter
   den drei Punkten.
   Ein Klick öffnet die Seite, irgendwo auf der Zeile oder Karte, nicht nur auf dem Titel. Der Status bleibt für sich
   anklickbar. „In der Seitenleiste öffnen“ zeigt denselben Eintrag in einer Schublade über der Liste.
   Nichts verlässt sich auf Tabs oder Fenster des Browsers, denn unite soll auch in einer eigenen App laufen.
10. **Jeder Status hat eine Farbe und ein Symbol,** überall dieselben. Grau: nicht begonnen. Blau: läuft. Bernstein: wartet.
    Grün: gelungen. Rot: nicht. Festgelegt in `choices.ts`.

## Nach den Richtlinien von Apple, im Stil von shadcn

Die Regeln zum Bauen stehen in `DESIGN.md`, hier das Warum. Ein Aussehen für alle Geräte, keine eigene Gestaltung für iOS. Was die Human Interface Guidelines verlangen, gilt überall:

- **Finger** treffen auf mindestens 44 Punkte, auch wo etwas kleiner aussieht. Mit der Maus bleibt es dicht.
- **Schrift** folgt der Größe, die am Gerät eingestellt ist. Wird es eng, bricht um statt abzuschneiden: Bezeichnung über dem Feld.
- **Kontrast** mindestens 4,5 zu 1, hell und dunkel.
- **Bewegung** antwortet, sie schmückt nicht: Was sich öffnet, kommt von dort, wo jemand gedrückt hat, Karten heben sich unter der Maus um einen Punkt,
  Knöpfe geben nach, das Häkchen federt. Höchstens eine Viertelsekunde, alles in `motion.css`. Wer am Gerät weniger Bewegung will, bekommt keine.
- **Rückgängig** geht mit ⌘Z überall, und nach Abhaken und Löschen als Knopf.
- **Das Konto löschen** kann jeder selbst.

Bewusst anders: Schrift (Inter) und Symbole (Lucide) sind überall dieselben, und hell oder dunkel lässt sich auch in unite einstellen. Die
Seitenleiste ist deckend und hat eine feste Breite. Noch nicht dabei: Widgets und Inhalte in Spotlight.

## Tabellen

Jede Tabelle steht in einem Rahmen, mit getöntem Kopf und leicht abgesetzten Zeilen (`TableFrame`), auch die Gliederung der
Dokumente.

## Navigation

Die Seitenleiste zeigt nur Orte, keine Einträge: Projekte und Dokumente direkt darin haben wir ausprobiert und verworfen.
Mit Namen steht dort nur der Inhalt. Darüber stehen vier Symbole linksbündig nebeneinander: Heute, Eingang, Nachrichten und die Suche. Am Mac sind sie in einer Zeile mit den Knöpfen des Fensters, und eingeklappt bleibt die Leiste so breit wie diese. Sie
bleiben immer an ihrem Platz, der Name erscheint unter der Maus, und eine kurze Linie trennt sie vom Inhalt. Einige andere Anordnungen haben wir verglichen, etwa
unter den Knöpfen des Fensters, als Liste mit Namen, als Kacheln oder mit einem Suchfeld. Dass das offene Symbol seinen Namen ausklappt und die Suche ganz rechts steht, haben wir verworfen. Einstellungen und Papierkorb sind im eigenen Menü ganz unten.

| Gruppe         | Orte                                          | Frage dahinter                       |
| -------------- | --------------------------------------------- | ------------------------------------ |
| (oben)         | Today, Inbox, Messages                        | Was betrifft mich?                   |
| **Work**       | Tasks, Projects, Goals, Meetings, Automations | Woran arbeiten wir?                  |
| **Knowledge**  | Documents, Assets, Files, Ideas, Feedback     | Was wissen wir?                      |
| **Customers**  | Companies, Contacts, Opportunities, Proposals | Für wen, und was kommt als Nächstes? |
| **Finance**    | Overview, Income, Expenses                    | Reicht, was hereinkommt?             |
| (eigenes Menü) | Settings, Trash                               | Selten gebraucht                     |

Ideen und Feedback hatten eine eigene Gruppe _Product_. Nicht alles davon dreht sich um ein Produkt, deshalb gehören sie zum Wissen.

Die Zeile oben und der eigene Name unten bleiben immer stehen, der Rest scrollt.

Die Suche (⌘K) führt zu jedem Ort und jedem Eintrag und legt Neues an. Orte und Neues stehen als Raster
nebeneinander, damit alles ohne Scrollen zu sehen ist; die Pfeiltasten gehen in alle Richtungen. Treffer stehen untereinander.
Rechts im Suchfeld sind zwei leise Knöpfe: einer schränkt auf eine Art ein, etwa nur Dokumente, und zeigt dann ohne Wort, was davon zuletzt
geändert wurde. Der andere schließt.

Hat eine Seite links eine eigene Spalte (Messages, Settings), steht dort oben der Name des Ortes mit dem Knopf für die
Seitenleiste. Daneben steht nur, was gewählt ist.

Im eigenen Menü sind das Konto, die Settings, der Trash und das Abmelden.

## Seiten

- **Today** beantwortet: Was ist heute noch zu tun? Nur Überfälliges und Heutiges: eigene Aufgaben (überfällig, heute fällig),
  Meetings, die heute noch kommen, und Ziele, die wieder anzusehen sind. Darunter, für alle: was fällig ist und noch niemand übernommen hat.
  Was später kommt, steht unter Tasks nach Datum, Neues in der Inbox. Karten ohne Inhalt fehlen. Ist alles weg, ist der Tag geschafft, und die Seite sagt das:
  wie bei Inbox Zero. Eine neue Aufgabe von hier ist für heute.
  Wer eine Aufgabe zieht, bekommt unten die nächsten 7 Tage und „Ohne Datum“ zum Ablegen.
  Bei „Wartet“ steht, auf wen, und das Datum heißt „Nachhaken“: Sonst hält man sich selbst für am Zug.
- **Inbox** ist fertig, wenn sie leer ist. Öffnen heißt nur gelesen, erst das Häkchen erledigt einen Eintrag. Erledigtes ist
  30 Tage lang einen Reiter weiter und lässt sich zurückholen. Jede Zeile nennt, wozu der Eintrag gehört. Was von heute ist,
  steht für sich.
- **Messages:** links Personen und Gruppen in einer Liste, wer zuletzt geschrieben hat zuerst. Darunter, unter „Jemandem schreiben“, wem
  noch niemand geschrieben hat: Ein Klick auf einen Namen genügt. Rechts der Chat, am Telefon nacheinander. Mit @ nennt man Personen und
  jeden Eintrag. Dort steht davon nichts, weil nicht alle die Unterhaltung sehen. Jeder Tag
  beginnt mit einer Linie. Dateien, Antworten auf
  einzelne Nachrichten, Ändern und Löschen der eigenen.
- **Tasks:** Board zum Planen, nach Datum für den Überblick, Tabelle zum Abarbeiten, und „Abgegeben“: was ich oder mein Claude für andere angelegt hat, nach Person. Was jemand anderes angelegt und ich nur weitergegeben habe, steht dort nicht. Was wann dran ist, folgt aus dem Datum, nie aus einem Status. Filter nach Person, Termin und Projekt, in der Tabelle auch nach Status. Ohne Auswahl sieht jeder seine eigenen Aufgaben, unter „Abgegeben“ alle. Was im Eingang noch niemandem gehört, steht in Board und Tabelle immer dabei, damit nichts liegen bleibt. „Erledigt“ zeigt am Board die letzten 14 Tage, der Rest ist einen Klick weiter. Am Telefon ist eine Aufgabe in jeder Ansicht gleich aufgebaut. Filter sehen überall aus wie die Werte, nach denen sie filtern. In der
  Spalte, auf die jemand zeigt, erscheint eine leere Karte zum Losschreiben. Eine Unteraufgabe steht nur für sich da, wo ihre
  Hauptaufgabe nicht zu sehen ist, und nach Datum und unter Today immer, wenn sie einen Tag hat. Dann steht die Hauptaufgabe
  daneben. Sonst sagt ein kleines „2/4“ an Aufgaben und Projekten, wie weit sie sind.
- **Projects:** Karten mit Fortschritt, Firma, Termin und Person, daneben die Tabelle. Ein Projekt wechselt seinen Status selten,
  deshalb kein Board. Gezeigt werden geplante und aktive, die übrigen sind einen Klick weiter.
- **Goals:** dieselben Karten wie Projekte, dazu der Stand in eigenen Worten. Keine Tabelle: Es sind wenige.
- **Automations:** eine Tabelle: Titel, wann, was zuletzt herauskam, und ein Knopf „Starten“. Fertige zum Übernehmen gibt es bewusst nicht: Jeder schreibt seine eigenen. Auf der Seite einer Automatisierung steht
  zuerst, was Claude zuletzt gesagt hat, dann die Anweisung, dann alles Frühere. Will Claude etwas wissen, legt es eine Aufgabe an, verbunden mit der Automatisierung, und macht weiter,
  sobald sie erledigt ist: So gibt es nur einen Ort für alles, was man zu tun hat. Vorschläge sind darin Häkchen, alle gesetzt: Die meisten stimmen, und wer einen nicht will, nimmt es weg. Jede Automatisierung kann für eine Art von Eintrag sein. Dann steht sie dort als Knopf unter dem Titel, mit ihrem eigenen Namen, und die Antwort am selben Ort: Feste Knöpfe wie „Nachbereiten“ nur am Meeting waren zu eng. Ausgelöst wird sie mit einem Klick, zu festen Zeiten, um Meetings herum, oder wenn man selbst etwas anlegt oder in einen Status bringt. Was Claude tut, löst nur dort etwas aus, wo jemand das eingeschaltet hat, und nie im Kreis. Die Verbindung „mit deinem Claude“ steht nirgends
  als Hinweis, solange sie funktioniert: nur wenn sie fehlt, dann deutlich.
- **Opportunities und Proposals:** Board nach Phase oder Status (am Telefon beginnt es bei der ersten Spalte, in der etwas ist), mit der Summe je Spalte, wo es um
  Geld geht. Daneben dieselbe Tabelle wie überall.
- **Listen** ohne Board zeigen zuerst, was offen ist; Erledigtes ist ein Reiter weiter. In der
  Tabelle ändert man nur Status oder Phase, alles andere auf der Seite des Eintrags. Jede Spalte sortiert.
- **Documents:** oben Favoriten und zuletzt Verwendetes, auf breitem Bildschirm rechts neben der Gliederung. Darunter die Gliederung:
  auf- und zuklappen, verschieben, und im Menü der Zeile Neues darin anlegen. Projekt, Firma und
  Kontakt zeigt die Tabelle daneben. Die Gliederung ist überall ein ruhiger Baum ohne Linien: Pfeil, Icon oder Emoji, Titel,
  sonst nichts, auch kein Gesicht und kein Griff. Die ganze Zeile lässt sich ziehen. Am Telefon ist sie anfangs zugeklappt. Darüber stehen kleine Karten mit den Favoriten (Stern im Menü, für jede
  Person eigene, auf allen ihren Geräten) und dem, was sie auf diesem Gerät zuletzt geöffnet hat. Beides steht überall in einer Zeile, auf großen Geräten mit dem Anfang des Textes. Unterwegs wird nachgelesen, nicht umgebaut: Verschieben und
  Neues darin sind im Menü der Zeile. Was in einem Dokument liegt, zeigt seine Seite über dem Text, mit derselben Gliederung. Worin es liegt, steht nur über dem Titel.
- **Assets** hat drei Reiter: Assets, Templates, Design systems, in dieser Reihenfolge, weil die meisten nur den ersten brauchen. Jedes steht als Karte mit seiner ersten
  Seite. Begonnen wird meistens am Eintrag, nicht hier: _Asset_ oben im Dokument oder Meeting. Beim Bearbeiten stehen die Seiten in der Mitte und die Felder rechts, am Telefon die Seiten klein über den
  Feldern. Was zu lang ist, steht am Feld. Mehr in [Assets](05-assets.md).
- **Opportunities**, auf Deutsch _Deals_, zeigen in Liste und Board den nächsten Schritt: die früheste offene Aufgabe dazu. Fehlt er, fällt das auf.
- **Ideas** stehen nach der Zahl der verschiedenen Unternehmen, die dahinterstehen.
- **Income und Expenses:** je eine Liste nach Fälligkeit, Überfälliges zuerst, jede Gruppe mit Summe. Einmaliges und Regelmäßiges unterscheidet ein Reiter, kein
  Menüpunkt. Bei den Ausgaben zeigt „Prognose“, womit gerechnet wird, zuerst wofür die Rechnung fehlt. Rechnungen stehen bei den Einnahmen. Bankexport und Belege gehen von hier als Aufgabe an den eigenen Claude.
- **Files** erkennt man am Bild, deshalb eine Galerie. Eine Datei kann man überall in unite fallen lassen, auch auf das Symbol der App: Claude findet heraus, wohin sie gehört.
- **Tabellen am Telefon:** werden zu Listen. Oben Titel und Betrag, darunter, was ausgefüllt ist. Sortiert und gefiltert wird
  dort hinter einem Knopf.
- **Overview (Finance):** zuerst ein Satz, der die Frage beantwortet („Fixe Einnahmen decken 73 % der Ausgaben“), darunter Einnahmen als Balken in drei
  Stufen (erhalten, fix, Potenzial schraffiert) über den Ausgaben. Und was übrig bleibt. Mehr steht dort nicht: Vier Kacheln mit denselben Zahlen haben wir ausprobiert und verworfen. Dann der Verlauf als drei Flächen mit Verlauf wie im Dashboard von shadcn (Ausgaben, fixe Einnahmen, mit Potenzial gestrichelt), immer summiert. Pro Monat sind es Balken, weil Linien zwischen einzelnen Monaten nur springen. Dazu eine Tabelle, und woraus die Summen bestehen: Potenzial, Fixes, das noch
  nicht da ist, und Einnahmen wie Ausgaben nach Kategorie. Ein Klick auf eine oder mehrere davon grenzt die ganze Seite darauf ein, wie der Filter oben. Dann steht dort nur, wie viel es ist, und nicht, ob es reicht: Von einem Teil lässt sich das nicht sagen. Die Monate gibt es auch in den Farben der Kategorien, Einnahmen oder Ausgaben. Ein Entwurf ist nur fix, wenn er zu etwas Vereinbartem gehört. Alles ohne Umsatzsteuer. Gewonnenes und Angenommenes ist sofort fix, bis Rechnung oder geplanter Eingang an seine Stelle treten: Ein gewonnener Deal darf die Summe nie senken. Was noch keins von beidem hat, wird genannt.
- **PDF:** Angebot und Rechnung haben oben den Knopf _PDF_. Er zeigt die Seiten in einer Schublade, mit einem Knopf zum Herunterladen und der Wahl des Layouts. Im Angebot stehen der Text, die Positionen und je Rhythmus eine eigene Summe. Wird ein Angebot nach dem Versenden geändert, ist es von selbst _Überarbeitet_ und wird von Version 1.0 zu 1.1. Dabei bleibt es, bis es erneut verschickt ist. Die Version lässt sich jederzeit von Hand setzen, etwa auf 2.0. Jede verschickte Version bleibt als PDF.
- **Settings:** eine eigene Leiste mit zwei Gruppen: _Personal_ (nur für mich) und _Workspace_ (für alle). Dort sind auch die Kategorien. Eine neue entsteht genauso im Auswahlfeld, indem jemand ihren Namen tippt.
- **Trash:** eine Tabelle mit Typ, wer gelöscht hat und wie lange noch Zeit ist.

## Seite eines Eintrags

Links, worum es geht: Titel, das Wichtigste der Art (Tasks eines Projekts, Positionen eines Proposals,
Teilnehmende eines Meetings, nächste Termine einer regelmäßigen Ausgabe) und der Text.

- **Invoice:** oben genau der nächste Schritt: was fehlt (gleich dort ausfüllbar), stellen, herunterladen und verschicken, bezahlt. Nach dem Stellen nur noch lesbar.
- **Task:** Unteraufgaben zum Abhaken und Umordnen. Die Leiste darüber hat ein Stück je Aufgabe, Erledigtes ist grün; ab 31
  Aufgaben ist sie durchgehend. Dieselbe Leiste steht am Projekt.
- **Meeting:** Teilnehmende, dann vier Reiter: Vorbereitung, Notizen, Ergebnis, Transkript. Vorher ist die Vorbereitung vorne, ab dem
  Beginn sind es die Notizen, nach dem Auswerten das Ergebnis. Ist es vorbei und nicht ausgewertet, heißt es überall „Geführt“ (`stepOfMeeting`),
  und ein ruhiger Hinweis führt zu den Aufgaben. Eine Warnung ist er bewusst nicht. Unter dem Ergebnis steht von selbst, was daraus wurde. Der Reiter und die Stelle im Transkript stehen in der Adresse.
  In der App nimmt „Aufnahme starten“ unter den Teilnehmenden das Meeting auf, daneben macht „Aufnahme hinzufügen“ aus einer Datei ein Transkript. Ist der Reiter Transkript offen und leer, steht beides dort.
  Während der Aufnahme steht darunter, was zuletzt gesagt wurde, und führt zum Reiter Transkript, wo alles mitläuft. Ein blauer Punkt am Reiter zeigt, dass dort etwas entsteht. Dort steht auch, wie es läuft und was daraus wird; überall sonst ist es eine kleine Leiste
  unten, am Mac an der Kamera und auf dem iPhone in der Dynamic Island. Wer in einem Transkript benannt wird, wird Teilnehmer.
  Viele Meetings gehen Stunden später weiter: „Weiter aufnehmen“ bleibt da, bis das Meeting ausgewertet ist, und setzt dasselbe Transkript fort. Danach steht es nur noch beim Transkript.
  Ohne Transkript lässt sich dort eine Textdatei (.txt, .vtt, .srt) ablegen, in der App auch Ton oder Video, und das überall im Meeting. Die Datei selbst wird nicht aufgehoben. Unter Dateien bleibt sie eine Datei.
- **Opportunity:** Stand, nächster Schritt, Angebote, wer mitredet. Gewonnen: ein Hinweis, der zum Projekt führt oder es anlegt.
- **Project:** oben das Ziel mit ganzem Text („Zahlt ein auf“), dann der neueste offene Kommentar: das, was man vor einem Anruf sucht. Auch Company, Contact und Opportunity zeigen ihn.
- **Company und Contact:** auf einen Blick Projekte mit Stand, offene Deals, Angebote und was noch nicht bezahlt ist, höchstens vier je Art. Dann, was sie gesagt haben und was daraus wurde. „Telefonat notieren“ am Kontakt legt ein Meeting an: Dafür gibt es keine eigene Art.
- **Idea:** Bedarf, wohin sie führt samt Fortschritt, und alle Aussagen dazu. Ist sie noch offen, obwohl schon etwas daraus wurde, bietet ein Hinweis „Angenommen“ an. **Goal:** der Stand in eigenen Worten, erledigte Aufgaben der Projekte und die Zeit bis zum Termin, dann was dazu beiträgt. Ob es auf Kurs ist, beurteilt unite nicht.
- **Proposal:** Weicht der Betrag nach dem Annehmen vom Deal ab, lässt er sich übernehmen; netto und brutto gelten beide als richtig. Positionen mit Rhythmus, darunter die Summen: einmalig und je Rhythmus eine eigene, nie zusammengezählt. Titel und Zahlen ändert man in der Zeile, alles Weitere im Fenster der Position (Stift): Die Zeile selbst stellt sich nie um.
  Versendet: ein Hinweis, solange kein Nachfassen geplant ist. Angenommen: Knöpfe für Deal, Anzahlung, Rechnung, regelmäßige Einnahme und Projekt, bis alles da ist.
  Was vor dem Projekt verrechnet oder geplant wurde, kommt beim Start mit.

Entscheidungen haben keine eigene Art: Sie stehen im Ergebnis des Meetings. Als eigene Einträge haben wir sie ausprobiert und
verworfen.

Rechts, hinter einer Linie von ganz oben bis ganz unten, was jeder Eintrag hat, immer gleich, in Reitern (dazu kommt _Assets_ überall, wo es Vorlagen geben kann: beliebig viele, mit _Neues Asset_):

- **Details:** die eigenen Felder, auch wozu der Eintrag gehört.
- **Links:** alles andere rundherum, ohne zu wiederholen, was in den Details steht, von beiden Seiten: was dazugehört, worum es geht und wo es vorkommt. Eine Suche über alle
  Arten verknüpft Bestehendes oder legt Neues an.
- **Comments** und **Files:** alle Dateien, mit dem Hinweis, welche im Text stehen. Wozu eine Datei gehört, ändert sich nicht. Darum fragt die Seite Files danach, bevor sie eine hinzufügt; leer lassen geht.

Der Verlauf ist hinter den drei Punkten und dem Rechtsklick.

**Ein anderer Eintrag ist überall eine Marke** (`RecordBadge`): Symbol seiner Liste in der Farbe seines Status, dahinter der
Titel. In Tabellen, auf Karten, in Feldern und im Text.

Wo jemand danach entscheidet, steht der Stand auch als Wort daneben: bei Verknüpftem und bei dem, was aus einer Aussage wurde. Farbe allein
genügt nicht.

**Am Telefon** steht über dem Titel klein, was der Eintrag ist, etwa _Aufgaben_ oder _Dokumente › Handbuch_, und führt dorthin. Liegt mehr dazwischen, steht dort nur das Nächste.

**Am Telefon** ist unten immer ein Feld für einen Kommentar. Im Text ruft `@claude` niemanden, deshalb wird dort angeboten, einen Kommentar daraus zu machen.

**Im Text:** `/` und das Plus fügen Neues ein, auch Dateien. `@` erwähnt einen Eintrag oder eine Person. Die Marke zeigt immer den heutigen Titel, bei Aufgaben auch den Status, und verknüpft beide, solange sie im Text steht. Ein Tipp öffnet sie, auch mitten im Schreiben. Aufklapper und Hinweise
(Emoji und sechs Farben, beides am Emoji gewählt, damit der Text die ganze Breite hat) nehmen alles auf, auch einander. Die Punkte neben
einem Block können zwei Dinge: kommentieren und löschen. Farben für Text gibt es nicht. Kommentiertes ist gelb markiert, einzelne
Wörter ebenso wie ganze Blöcke jeder Art.

**In der Kopfzeile** steht zurückhaltend, wann der Eintrag zuletzt geändert wurde, mit dem Gesicht dazu. Wer selbst ändert, sieht stattdessen, ob alles
gespeichert ist.

Teilnehmende sind Marken in einer Zeile, die sich seitlich bewegt und nie umbricht. „Hinzufügen“ bleibt daneben immer sichtbar: Mitglieder mit Gesicht (führt zu den Nachrichten), Kontakte mit Rahmen und Symbol (führt zum
Kontakt), alle anderen nur als Name. Hinzufügen ist eine weitere, gestrichelte Marke.

Felder sehen aus wie Text, bis jemand darauf zeigt oder hineingeht. Werte stehen dort wie in Übersichten, etwa mit dem
Gesicht der Person. Überschriften im Text sind kleiner als der Titel.

## Wer gerade da ist

Anwesenheit hat genau ein Zeichen: einen kleinen **Kreis** mit Foto, Initialen oder Icon und einem **Ring** in der Farbe der Person.
Der Name erscheint beim Zeigen. Ein Gesicht ohne Ring heißt etwas anderes, etwa wer zuständig ist. Claude ist immer orange, wem auch
immer es gehört; kein Mensch bekommt diese Farbe. Nur der Cursor im Text trägt einen Namen, weil ein Gesicht dort zu klein wäre.

Früher war das Zeichen ein Fähnchen mit Namen. Das war zu groß, vor allem bei Claude.

- **Seitenleiste:** am Bereich, den jemand offen hat, auch ohne Eintrag, etwa die Finanzen. Mehrere werden gezählt.
  Eingeklappt sitzt der Kreis an der Ecke des Symbols.
- **Nachrichten:** In der Personenliste hat das Gesicht einen Ring, solange jemand da ist.
- **Kopfzeile:** nur wer dieselbe Seite offen hat. Wer geht, verschwindet dort und steht am neuen Bereich.
- **Eintrag:** in Zeilen hinter dem Titel, auf Karten an der Kante, dazu ein Rahmen in der Farbe. Anklicken, Aufnehmen
  und Verschieben zählt schon. Wer an einer Position schreibt, ist auch am Angebot.
- **Feld und Tabellenzelle:** Rahmen und Kreis an der Oberkante, ohne dass sich etwas verschiebt.

Ein kleiner Stift am Kreis heißt: bearbeitet gerade. Ein Tab im Hintergrund zählt nicht als da. Niemand sieht sich selbst, auch
nicht aus einem zweiten Tab.

Agenten stehen nur dort, wo sie gerade arbeiten: mindestens eine Sekunde, damit nichts flackert, und höchstens eine Minute. Wer an nichts
arbeitet, steht nirgends.

**Folgen** wie in Figma: Ein Klick auf den Kreis in der Kopfzeile oder Seitenleiste führt mit, wohin die Person geht. Ein Rahmen in ihrer Farbe
sagt es, und ein Kreuz beendet es, ebenso Esc oder ein eigener Schritt. Wer gerade schreibt oder ein Fenster offen hat, wird nie weggeholt. In Zeilen und auf
Karten folgt der Kreis nicht: Dort öffnet ein Klick den Eintrag.

## Hell und dunkel

Von sich aus wie das Gerät, umstellbar in den Settings. Das gilt für das Gerät, nicht für
die Person, und verschwindet beim Abmelden. Farben kommen immer aus dem Theme, nie fest aus einer Komponente.

## Sprache

Deutsch oder Englisch, von sich aus wie der Browser, umstellbar in den Settings. Jeder Text steht im Code auf Englisch in
`t()`, die Übersetzung in `german.ts`. Fehlt eine, schlägt die Typprüfung an. Wir sagen „du“.

## Am Telefon

Unten sind vier Tabs, **Profil, Heute, Nachrichten, Inhalte**, und die **Suche**. Es sind nur Symbole: Der Name erscheint darüber, solange ein Finger darauf
liegt oder darüber gleitet. Der offene Tab ist gefüllt. In der App ist die Suche ein eigener runder Knopf daneben, wie bei iOS üblich, im Browser der letzte Platz in der Leiste. „Profil“ ist das eigene Gesicht, und in Rot, wie viel im Eingang neu ist. Dort
sind der Eingang, alle Einstellungen, der Papierkorb und der Account, wie anderswo im Menü der Person. „Inhalte“ ist eine Seite mit allem Übrigen, in den Gruppen der
Seitenleiste. Oben rechts bleibt Platz für das, was man auf der Seite tun kann; Eingang und Profil dort hatten wir ausprobiert und verworfen.

- Auf allem anderen steht oben links ein Pfeil. Er führt dorthin, woher jemand kam, sonst zur Liste.
- Die Tabs bleiben auch auf einem Eintrag, unter dem Feld für einen Kommentar. Nur ein Gespräch hat den ganzen Bildschirm.
- Die Überschrift eines Tabs ist groß und wird beim Scrollen klein.
- Nach links wischen hakt eine Aufgabe oder einen Eintrag im Eingang ab. Dasselbe geht immer auch anders.
- Was über der Seite schwebt, ist aus Glas (`glass` in `index.css`). Die Kopfzeile hat keine Kante, der Inhalt läuft unter ihr aus, auch unter
  der Statusleiste des Systems.
- In der App für iOS zeichnet das System die Tabs, im Browser die Seite, an derselben Stelle. Was darin steht, sagt immer die Seite.
- Ab der Breite eines Tablets gibt es die Seitenleiste. Im Querformat steht sie fest und lässt sich einklappen, im Hochformat liegt sie über der
  Seite und geht nach der Wahl wieder zu.

## Fenster als App

Installiert reicht unite bis an den oberen Rand des Fensters. Wo das nicht geht, trennt eine Linie Fenster und App.

## Zeit und Personen

Tage heißen, wie man sie sagt: „Today“, „Tomorrow“, „Dec 28“, das Jahr nur, wenn es ein anderes ist. Was geschehen ist,
sagt, wie lange es her ist, und genau, wenn man darauf zeigt. Auf Karten steht für eine Person ihr Gesicht.

## Fehlt noch etwas

Manche Schritte brauchen eine Angabe: eine Person, wenn eine Aufgabe die Inbox verlässt, einen Grund für „verloren“, ein Projekt oder
eine Aufgabe für eine angenommene Idee. Dann fragt ein kleines Fenster genau danach, egal ob auf dem Board, in der Tabelle, im Menü oder
auf der Seite. Wer abbricht, ändert nichts.

## Verschieben

Mit der Maus, am Telefon nach kurzem Halten und erst, wenn sich der Finger bewegt (ruht er weiter, öffnet sich das Menü), mit der Tastatur über Leertaste und Pfeile. Ein Klick öffnet
weiterhin.

- **Board:** in eine andere Spalte ändert Status oder Phase. Nur bei Tasks zählt auch der Platz in der Spalte,
  alle anderen ordnen sich nach Datum.
- **Dokumente:** nach oben und unten der Platz, zur Seite die Ebene. Was darin liegt, kommt mit.
- **Positionen:** die Reihenfolge im Proposal. Wo es eng ist, stehen die Zahlen unter dem Titel.

## Noch nicht dabei

- Ein eigener Kalender. Ein Postfach kommt nicht: E-Mails und Termine liest der Claude jeder Person, siehe [Plan](03-plan.md).
