# Marktüberblick

Stand: 22. Dezember 2026. **[P]** = an der Primärquelle geprüft (README, Lizenzdatei, Herstellerdoku),
**[S]** = nur aus Sekundärquellen wie Blogs und Reviews. Keines der Produkte wurde selbst getestet.

## Das Wichtigste

1. **Macro ist fast genau unsere Idee und inzwischen Open Source.** E-Mail, Chat, Docs, Tasks, Calls,
   Agents, CRM, Datenbanken und Kalender in einem Tool, Agents arbeiten als Teilnehmer im
   CRDT-Dokument mit [P]. Lizenz: AGPL-3.0 [P].
2. **Ein breites Feature-Set allein trägt nicht.** Huly bot Ähnliches an und hat seine gehostete
   Plattform eingestellt; Self-Hosting geht weiter [P].
3. **Agents und MCP sind Standard, kein Unterscheidungsmerkmal.** Notion, Linear und Attio haben alle
   Agents und MCP-Server [S].
4. **Liquiditätsplanung im selben Tool wie Pipeline und Projekte haben wir nirgends gefunden.** In
   Macros Feature-Liste kommt sie nicht vor [P]. Das ist eine Lücke in unserer Recherche oder im Markt,
   vor einer Positionierung also gezielt nachprüfen.

## Open-Source-Alternativen

| Produkt                                           | Schwerpunkt                       | Lizenz                                     | Bedeutung für uns                                                             |
| ------------------------------------------------- | --------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------- |
| [Macro](https://github.com/macro-inc/macro)       | Alles in einem, E-Mail im Zentrum | AGPL-3.0 [P]                               | Direkteste Konkurrenz. Rust und SolidJS, nutzt Cloudflare Durable Objects [P] |
| [Huly](https://github.com/hcengineering/platform) | Tasks, Chat, Docs                 | EPL-2.0 [S]                                | Self-Hosting gilt als schwergewichtig (8 bis 16 GB RAM) [S]                   |
| [Twenty](https://github.com/twentyhq/twenty)      | CRM                               | AGPL-3.0, einzelne Dateien kommerziell [P] | Gleicher Stack (NestJS, React, Postgres) [S], beste CRM-Referenz              |
| [Plane](https://github.com/makeplane/plane)       | Projektmanagement                 | AGPL-3.0 [P]                               | Referenz für Boards und Zyklen                                                |
| [AFFiNE](https://github.com/toeverything/AFFiNE)  | Docs und Whiteboard               | MIT, Backend eigene Lizenz [P]             | Beispiel für Open Core                                                        |
| [Docmost](https://github.com/docmost/docmost)     | Wiki                              | AGPL-3.0, Enterprise-Teil proprietär [P]   | Kompakte Wiki-Referenz                                                        |
| [Outline](https://github.com/outline/outline)     | Wiki                              | BSL 1.1, nicht Open Source [P]             | UX-Referenz                                                                   |
| AppFlowy                                          | Notion-Klon                       | AGPL-3.0, Server umstritten [S]            | Datenbank-Views                                                               |

### Macro selbst hosten

Lizenzrechtlich ist alles offen; das README sagt ausdrücklich „not open core“ [P]. Praktisch ist es
schwer: Die Compose-Datei startet über 25 Dienste [P]. Dazu kommen laut
[Anleitung eines Dritten](https://www.aibrew.io/blog/macro-workspace-self-host-guide) Redis, Kafka,
OpenSearch, FusionAuth und ein nachgebautes AWS, und Google-Anmeldung, GitHub-Anmeldung und Stripe
funktionieren mit den Platzhaltern nicht [S]. Ob die Zusammenarbeit in Dokumenten ohne Cloudflare
läuft, ist offen. Unser Gegenentwurf: ein Container plus Postgres.

## Was wir uns abschauen

- **Macro:** Aufgaben entstehen dort, wo gesprochen wird, und bleiben mit der Quelle verlinkt.
  Alle Objekte hängen in einem bidirektionalen Graphen. Agents bearbeiten Dokumente als Peers. [P]
- **[Linear](https://linear.app/developers/agents):** Ein Agent wird _delegate_, nie _assignee_; ein Mensch
  bleibt verantwortlich. Jede Aufgabe läuft als Session mit sichtbaren Schritten, und der Agent muss
  sich binnen 10 Sekunden melden. Agents zählen nicht als bezahlte User. [P]
- **Attio:** flexibles Datenmodell, Workflows als Agent-Orchestrierung [S].
- **Notion:** externe Agents im Workspace, Auslöser und Zeitpläne [S].
- **Agicap:** 13-Wochen-Sicht, Szenarienvergleich, Bankanbindung [S].

## Mögliche Positionierung

Statt „Macro in anderem Stack“:

> Das Betriebssystem für kleine Dienstleister und Agenturen: vom Meeting über Angebot und Projekt bis
> zur Liquidität, selbst hostbar, mit lokaler Transkription.

Der Kern wäre eine durchgehende Kette, die wir in keinem der Tools gefunden haben: **Opportunity → Proposal →
Project → erwartete Zahlung → Liquidität.**

## Was Linear, sevDesk und Twenty können und unite nicht

Stand 26. Dezember 2026, nach den Seiten der Anbieter ([Linear](https://linear.app/docs), [sevDesk](https://sevdesk.at/funktionen/),
[Twenty](https://twenty.com/releases)). Was bringt etwas, was nicht: nach zwei Gesprächsrunden mit Personas.

**Bringt etwas.** Eine Aufgabe kommt erst wieder, wenn die letzte erledigt ist. Als Vorlage genügt es, eine Liste von Aufgaben zu kopieren.

| Funktion                           | Wer sie hat                                            | In unite heute                                       |
| ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| **Wiederkehrende Aufgaben**        | [Linear](https://linear.app/docs/creating-issues)      | Seit Dezember 2026                                   |
| **Vorlagen für Aufgaben**          | [Linear](https://linear.app/docs/issue-templates)      | Seit Dezember 2026: Aufgaben eines Projekts kopieren |
| **Gespeicherte Ansichten**         | [Linear](https://linear.app/docs/custom-views), Twenty | Seit Dezember 2026, jeder für sich                   |
| **E-Mails und Termine am Kontakt** | Twenty                                                 | Nein: macht Claude mit eigenen Konnektoren           |

**Macht Claude über MCP,** ohne eigene Funktion (entschieden): E-Mails und Termine lesen, Belege daraus eintragen und die Unterlagen für die Steuerberatung zusammenstellen (`create_download` gibt ihm die Dateien).

**Nicht nötig** für ein kleines Team:

| Funktion                              | Wer sie hat                                                                | In unite heute                                              |
| ------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Regelmäßige Rechnungen von selbst** | [sevDesk](https://sevdesk.de/funktionen/)                                  | Ein Klick je Termin                                         |
| **Rechnung senden, Mahnstufen**       | [sevDesk](https://sevdesk.de/funktionen/)                                  | PDF herunterladen, Text für eine Erinnerung                 |
| **Doppelte zusammenführen**           | Twenty                                                                     | Fehlt                                                       |
| **Stand eines Projekts mit Ampel**    | [Linear](https://linear.app/docs/initiative-and-project-updates)           | Der neueste Kommentar steht oben, ohne Ampel und Erinnerung |
| **„Blockiert durch“**                 | [Linear](https://linear.app/docs/project-dependencies), zwischen Projekten | „Wartet auf“ als freier Text                                |
| **Meilensteine**                      | [Linear](https://linear.app/docs/project-milestones)                       | Fehlt                                                       |
| **Auftragsbestätigung**               | [sevDesk](https://sevdesk.at/preise/)                                      | Fehlt                                                       |

**Bewusst nicht:** eigene Felder und Objekte, Automationen zum Zusammenklicken (das macht Claude), Rollen und Rechte, Sprints und Schätzpunkte, SLAs,
Serienmails, Lager, Kassenbuch und Steuererklärungen. Das ist für große Teams oder eine Buchhaltung gemacht.

**Umgekehrt** haben wir auf den Seiten von sevDesk keine Planung künftiger Ausgaben gefunden, und keine Umsatzsteuervoranmeldung über FinanzOnline.

## Quellen

Primär: die verlinkten Repositories und Dokumentationen.
Sekundär:
[Macro-Review](https://baeseokjae.github.io/posts/macro-unified-email-chat-tasks-docs-agents-2026/),
[Macro self-hosten](https://www.aibrew.io/blog/macro-workspace-self-host-guide),
[Plane, Huly, Taiga](https://www.pistack.xyz/posts/plane-vs-huly-vs-taiga-self-hosted-project-management-guide-2026/),
[Twenty-Review](https://www.toolworthy.ai/tool/twenty),
[Notion-Alternativen](https://devhandbook.io/blog/2026-08-29-self-hosted-notion-alternative/),
[Agent-Vergleich](https://planoda.com/blog/ai-work-platforms-2026-agent-features-compared),
[Attio](https://www.usecarly.com/blog/attio-crm/),
[Agicap](https://agicap.com/en/products/liquidity-planning/).
