# Assets

Stand: 1. Januar 2027.

Aus einem Eintrag wird etwas, das man weitergeben kann: ein Angebot, ein Deck, eine Agenda, eine Einverständniserklärung. Das Zeichnen macht nie eine KI. Dieselbe
Konfiguration ergibt immer dieselben Seiten.

## Entschieden

- **Namen:** Design System, Vorlage (_template_), Asset. Der Ort heißt _Assets_.
- **Eine Vorlage gehört für immer zu einem Design System.** Design Systems haben keinen gemeinsamen Vertrag und lassen sich nicht tauschen, denn sie können ganz verschieden
  aufgebaut sein. Wer ein anderes Aussehen will, nimmt eine andere Vorlage.
- **Kein Editor für Vorlagen und Design Systems.** Sie sind Dateien mit einer strengen Schnittstelle, hochgeladen als ZIP oder über MCP. Das dürfen alle Mitglieder und ihre Agents.
- **Der Eintrag ist der Anfang.** `start` füllt ohne KI aus, was sich aus dem Eintrag ergibt: ein Deck bekommt eine Folie je Überschrift. Danach ändert ein Mensch oder ein Agent, was er will.
- **Zu lang ist zu lang.** Nichts wird verkleinert oder abgeschnitten. Es steht am Feld, und bis es passt, gibt es kein PDF.
- **Nichts ändert sich von selbst.** Ein Asset behält die Version seiner Vorlage, bis jemand _Aktualisieren_ wählt. Was final ist, behält seine Datei.
- **Rechnungen und Angebote** werden mit denselben Vorlagen gezeichnet. Eigene dürfen es auch, aber eine Rechnung wird nachgelesen: Fehlt eine Pflichtangabe, kommt sie aus der
  eingebauten. Der elektronische Teil kommt immer von unite.
- **Zuerst nur PDF.** HTML, Bilder und Videos können denselben Weg gehen: eine Vorlage, eine Konfiguration, ein anderer Zeichner.

## Warum so gezeichnet

| Möglichkeit                                               | Warum nicht                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser ohne Fenster                                      | Hunderte Megabyte, langsam, je Version andere Seiten, und fremder Code in einem Programm mit Netz und Dateien                                                                                                                                               |
| React im eigenen Prozess                                  | `node:vm` ist keine Grenze. Fremder Code käme an alles, was der Server kann                                                                                                                                                                                 |
| Nur ein Asset je Eintrag oder Typ                         | Ein Eintrag hat beliebig viele, auch eine Rechnung: Nummer und Beträge kommen immer aus ihr, also sind es Ausfertigungen derselben. Welches davon ihr PDF ist, sagt `layoutId`, und nie das neueste                                                         |
| Mehr als zwei Stände, oder eine Variante als die richtige | Zwischenschritte pflegt niemand, und oft geht mehreres zugleich hinaus. Es gibt nur Entwurf und final, mit dem Tag und ohne Empfänger. unite fragt kurz nach dem Herunterladen. Was final ist, geht mit einem Klick zurück zum Entwurf oder wird dupliziert |
| „Verschickt“, „Veröffentlicht“ oder „Freigegeben“         | Das eine klingt nach einer Mail, das andere nach öffentlich im Netz, das dritte nach einer Prüfung. „Final“ passt auch, wenn Assets einmal Webseiten, Bilder oder Videos sind. Etwas wirklich online zu stellen, wäre eine eigene Aktion                    |
| Vorlagen ohne Code                                        | Eine eigene Sprache für Layouts wird nie so gut wie React, und Agents können React schon                                                                                                                                                                    |

Entschieden: React in einer eigenen JavaScript-Maschine aus WebAssembly (QuickJS), heraus kommt nur ein Baum, den unite prüft und mit react-pdf zeichnet. Wie das gebaut ist,
steht in [Architecture](../development/architecture.md).

## Was mitkommt

Nichts. Ein Workspace beginnt ohne Vorlagen und ohne Design Systems: Was jemand weitergibt, soll nach ihm aussehen und nicht nach unite. Menschen und ihre Agents machen sich
ihre eigenen, und die Anleitung (`template_guide`) enthält dafür ein ganzes Beispiel. Eine Bibliothek mit fertigen gab es kurz, sie ist wieder draußen.

Die eine Ausnahme ist kein Design, sondern eine Pflicht: Rechnung und Angebot haben immer ein neutrales Layout, sonst könnte am ersten Tag niemand eine gültige Rechnung stellen. Es
ist fest eingebaut, hat kein Logo und keine Farbe und erscheint nirgends als Vorlage. Logo und Farben kommen nur aus dem Design System, nie aus den Einstellungen. Die Beispiele in `packages/kit/library` sind nur für Tests, Demo und Bilder.

## Bekannte Grenzen

- Ein Inhaltsverzeichnis kennt keine Seitenzahlen.
- Übereinander liegende Elemente mit fester Position werden nicht als Fehler erkannt.
- Alle können Vorlagen hochladen. Eigene Rechte dafür gibt es nicht, wie überall in unite.
