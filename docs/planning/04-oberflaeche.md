# Oberfläche

Stand: 22. Dezember 2026.

## Regeln für jede Seite

1. **Ein Rahmen.** Links die Seitenleiste: wo bin ich. Oben die Kopfzeile: der Weg hierher, wer da ist und ganz
   rechts, was ich tun kann. „Neu“ steht immer an derselben Stelle.
2. **Zwei Arten von Seiten.** Eine Liste oder ein Eintrag. Wer eine Liste kennt, kennt alle; ebenso bei Einträgen.
3. **Ein Name pro Ort.** Seitenleiste, Kopfzeile und Suche lesen ihn aus `navigation.ts`.
4. **Die Adresse weiß alles.** Filter, Ansicht und offener Reiter stehen darin. Zurück führt zur Liste, wie sie war.
5. **Leere Seiten erklären sich** und bieten an, das Erste anzulegen.
6. **Nur Ungewöhnliches meldet sich.** „Online“ steht nirgends, „Offline“ schon.
7. **Löschen fragt nicht,** denn der Papierkorb hebt es auf. Endgültiges fragt.

## Navigation

| Gruppe        | Orte                                          | Frage dahinter                       |
| ------------- | --------------------------------------------- | ------------------------------------ |
| (ohne Namen)  | Today, Inbox, Messages                        | Was betrifft mich?                   |
| **Work**      | Tasks, Projects, Meetings, Documents, Files   | Woran arbeiten wir?                  |
| **Customers** | Companies, Contacts, Opportunities, Proposals | Für wen, und was kommt als Nächstes? |
| **Finance**   | Liquidity, Payments, Recurring payments       | Reicht das Geld?                     |
| (unten)       | Trash, Settings, eigener Name                 | Selten gebraucht, immer sichtbar     |

Die Suche (⌘K) führt zu jedem Ort und jedem Eintrag und legt Neues an.

## Seiten

- **Today** beantwortet morgens: Was muss ich tun, wen treffe ich, was ist neu? Der Tag in einer Zeile,
  dann Überfälliges zuerst, abhaken direkt hier. Termine stehen Tag für Tag, mit der Uhrzeit vorne.
- **Inbox** ist fertig, wenn sie leer ist. Öffnen erledigt einen Eintrag. Was von heute ist, steht für
  sich.
- **Messages:** links die Unterhaltungen, rechts die offene. Am Telefon nacheinander. Jeder Tag
  beginnt mit einer Linie. Dateien, Antworten auf
  einzelne Nachrichten, Ändern und Löschen der eigenen.
- **Tasks:** Board zum Planen, Tabelle zum Abarbeiten. Filter nach Person, Termin und Projekt.
- **Projects, Opportunities und Proposals:** Board nach Status oder Phase, mit der Summe je Spalte, wo es um
  Geld geht. Daneben dieselbe Tabelle wie überall.
- **Listen** ohne Board zeigen zuerst, was offen ist; Erledigtes ist ein Reiter weiter. Jeder Wert ist in der
  Tabelle änderbar, jede Spalte sortiert. Was leer ist, zeigt erst die Zeile, bei der jemand ist.
- **Documents:** oben, woran zuletzt geschrieben wurde, mit dem Anfang des Textes. Darunter die Gliederung:
  auf- und zuklappen, verschieben, darin Neues anlegen, und wer wann zuletzt daran war. Projekt, Firma und
  Kontakt ändert man in der Tabelle daneben.
- **Files** erkennt man am Bild, deshalb eine Galerie.
- **Tabellen am Telefon:** werden zu Listen. Oben Titel und Betrag, darunter, was ausgefüllt ist. Der Kopf
  bleibt zum Sortieren.
- **Liquidity:** Kontostand, tiefster Punkt, Ein- und Ausgänge, dann der Verlauf über 13 Wochen. Die
  schwächste Woche ist markiert.
- **Settings:** erst, was mich betrifft, dann, was alle betrifft.

## Seite eines Eintrags

Links, worum es geht: Titel, das Wichtigste der Art (Tasks eines Projekts, Positionen eines Proposals,
Teilnehmende eines Meetings, nächste Termine einer wiederkehrenden Zahlung), Text oder Notizen, und was dazugehört. Neues von dort aus ist schon verknüpft.

Rechts, was jeder Eintrag hat, immer gleich: Details, Comments, Files, History.

Felder sehen aus wie Text, bis jemand darauf zeigt oder hineingeht. Werte stehen dort wie in Übersichten, etwa mit dem
Gesicht der Person. Überschriften im Text sind kleiner als der Titel.

## Hell und dunkel

Von sich aus wie das Gerät, umstellbar im eigenen Menü und in den Settings. Das gilt für das Gerät, nicht für
die Person, und verschwindet beim Abmelden. Farben kommen immer aus dem Theme, nie fest aus einer Komponente.

## Zeit und Personen

Tage heißen, wie man sie sagt: „Today“, „Tomorrow“, „Dec 28“, das Jahr nur, wenn es ein anderes ist. Was geschehen ist,
sagt, wie lange es her ist, und genau, wenn man darauf zeigt. Auf Karten steht für eine Person ihr Gesicht.

## Verschieben

Mit der Maus, am Telefon nach kurzem Halten, mit der Tastatur über Leertaste und Pfeile. Ein Klick öffnet
weiterhin.

- **Board:** in eine andere Spalte ändert Status oder Phase. Nur bei Tasks zählt auch der Platz in der Spalte,
  alle anderen ordnen sich nach Datum.
- **Dokumente:** nach oben und unten der Platz, zur Seite die Ebene. Was darin liegt, kommt mit.
- **Positionen:** die Reihenfolge im Proposal. Wo es eng ist, stehen die Zahlen unter dem Titel.

## Noch nicht dabei

- Kalender und E-Mail. Sie gehören zu Phase 2 im [Plan](03-plan.md).
