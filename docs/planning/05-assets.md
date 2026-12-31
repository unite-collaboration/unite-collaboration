# Assets

Stand: 31. Dezember 2026.

Aus einem Eintrag wird etwas, das man weitergeben kann: ein Angebot, ein Deck, eine Agenda, eine Einverständniserklärung. Das Zeichnen macht nie eine KI. Dieselbe
Konfiguration ergibt immer dieselben Seiten.

## Entschieden

- **Namen:** Design System, Vorlage (_template_), Asset. Der Ort heißt _Assets_.
- **Eine Vorlage gehört für immer zu einem Design System.** Design Systems haben keinen gemeinsamen Vertrag und lassen sich nicht tauschen, denn sie können ganz verschieden
  aufgebaut sein. Wer ein anderes Aussehen will, nimmt eine andere Vorlage.
- **Kein Editor für Vorlagen und Design Systems.** Sie sind Dateien mit einer strengen Schnittstelle, hochgeladen als ZIP oder über MCP. Das dürfen alle Mitglieder und ihre Agents.
- **Der Eintrag ist der Anfang.** `start` füllt ohne KI aus, was sich aus dem Eintrag ergibt: ein Deck bekommt eine Folie je Überschrift. Danach ändert ein Mensch oder ein Agent, was er will.
- **Zu lang ist zu lang.** Nichts wird verkleinert oder abgeschnitten. Es steht am Feld, und bis es passt, gibt es kein PDF.
- **Nichts ändert sich von selbst.** Ein Asset behält die Version seiner Vorlage, bis jemand _Aktualisieren_ wählt. Was fertig ist, behält seine Datei.
- **Rechnungen und Angebote** werden mit denselben Vorlagen gezeichnet. Eigene dürfen es auch, aber eine Rechnung wird nachgelesen: Fehlt eine Pflichtangabe, kommt sie aus der
  mitgelieferten Vorlage. Der elektronische Teil kommt immer von unite.
- **Zuerst nur PDF.** HTML, Bilder und Videos können denselben Weg gehen: eine Vorlage, eine Konfiguration, ein anderer Zeichner.

## Warum so gezeichnet

| Möglichkeit              | Warum nicht                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Browser ohne Fenster     | Hunderte Megabyte, langsam, je Version andere Seiten, und fremder Code in einem Programm mit Netz und Dateien |
| React im eigenen Prozess | `node:vm` ist keine Grenze. Fremder Code käme an alles, was der Server kann                                   |
| Vorlagen ohne Code       | Eine eigene Sprache für Layouts wird nie so gut wie React, und Agents können React schon                      |

Entschieden: React in einer eigenen JavaScript-Maschine aus WebAssembly (QuickJS), heraus kommt nur ein Baum, den unite prüft und mit react-pdf zeichnet. Wie das gebaut ist,
steht in [Architecture](../development/architecture.md).

## Was mitkommt

Gut hundert Vorlagen in zwei Design Systems. _Standard_ ist ruhig und praktisch, _Feuilleton_ gestaltet wie ein Magazin. Eine Handvoll ist von Anfang an da, die anderen sind in der
Bibliothek einen Klick entfernt: Hundert auf einmal wären für den ersten Tag zu viel.

## Bekannte Grenzen

- Ein Inhaltsverzeichnis kennt keine Seitenzahlen.
- Übereinander liegende Elemente mit fester Position werden nicht als Fehler erkannt.
- Vorlagen für Verträge und Einwilligungen hat niemand juristisch geprüft.
- Alle können Vorlagen hochladen. Eigene Rechte dafür gibt es nicht, wie überall in unite.
