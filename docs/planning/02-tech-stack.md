# Tech-Stack-Bewertung

Stand: 22. Dezember 2026. Versionen, Lizenzen und Peer-Abhängigkeiten stammen aus der npm-Registry.
Nichts davon ist unter Last getestet.

| Vorschlag    | Entscheidung       | Kurz                                            |
| ------------ | ------------------ | ----------------------------------------------- |
| NestJS       | Ja                 | Version 12, als modularer Monolith              |
| Postgres     | Ja                 | Auch für Suche, Vektoren und Jobs               |
| Hocuspocus   | Nein, nur Yjs      | Text läuft über denselben Sync wie alles andere |
| Prisma       | Nein, Drizzle 0.45 | Im Vergleich weniger Umwege und viel kleiner    |
| shadcn/React | Ja                 | Als Vite-SPA, nicht Next.js                     |
| BlockNote    | Ja                 | Lizenz der XL-Pakete beachten                   |

## Realtime: zwei Probleme, ein Weg

Die wichtigste Architekturfrage im Projekt.

**Rich Text** (Dokumente, Meeting-Notizen, Beschreibungen): Mehrere tippen im selben Absatz. Dafür ist
Yjs richtig, und zwar ohne Hocuspocus: Yjs-Änderungen lassen sich in beliebiger Reihenfolge
zusammenführen und passen deshalb in die Warteschlange, die es ohnehin gibt. So sind alle Dokumente
offline da, auch nie geöffnete, und Abbrüche, Abstürze und mehrere Tabs sind schon gelöst. Im Test
erschien Getipptes bei anderen nach rund 0,14 Sekunden.

**Strukturierte Daten** (Kanban, Pipeline, Listen): Hier geht es um Filter, Rechte, Relationen und
Auswertungen. Lägen sie in Yjs-Dokumenten, wären SQL-Abfragen, Rechte pro Datensatz und Forecasts
schwierig. Postgres bleibt die Wahrheit, Änderungen werden an die Clients verteilt.

### Sync: vier Varianten im Vergleich

Alles muss offline gehen, auch das Schreiben. Damit scheidet Zero aus: Es kennt
[keine Offline-Schreibzugriffe](https://zero.rocicorp.dev/docs/offline). Die übrigen Varianten liefen
in echtem Chromium gegen echtes Postgres, mit einem Proxy, der Verbindungen kappt und Antworten
verschluckt. Zehn feste Szenarien, dazu zwei Tabs und ein Chaos-Lauf: drei Clients, 300 zufällige
Aktionen, Abbrüche und Abstürze.

| Variante                        | Zehn Szenarien                           | Chaos-Lauf                                      | Zusätzlicher Dienst               |
| ------------------------------- | ---------------------------------------- | ----------------------------------------------- | --------------------------------- |
| **Eigener Sync** (IndexedDB)    | Bestanden                                | Bestanden, sechs Läufe                          | Keiner                            |
| **PowerSync 2.7**               | Bestanden                                | Bestanden, ein Lauf                             | Ja, rund 324 MB RAM und eigene DB |
| **RxDB 17**                     | Bestanden                                | Gleicher Endstand, aber Zwischenschritte fehlen | Keiner                            |
| **TanStack DB** (Release Cand.) | 500 Offline-Änderungen nicht rechtzeitig | Nicht zu Ende gelaufen                          | Keiner                            |

**Entscheidung: eigener Sync.** Er kennt jede einzelne Änderung statt nur den Endstand (das braucht die
Versionierung), kommt ohne weiteren Dienst aus und ist klein genug, um ihn ganz zu verstehen. PowerSync
ist der Plan B.

Zur Einordnung: Variante und Szenarien stammen vom selben Entwickler, das begünstigt die eigene Lösung.
Bei RxDB haben wir die Ursache der fehlenden Schritte vermutet (Anlegen und Löschen werden offline
zusammengefasst), aber nicht nachgewiesen. Electric wurde nicht getestet.

Wie der Sync funktioniert, steht in der [Dokumentation](../../apps/docs/src/content/docs/development/sync.md).

## ORM: Drizzle

Dieselbe Kern-Transaktion, Volltextsuche, Vektorsuche und Migration in vier Varianten:

| Variante           | Pro Transaktion | `node_modules` | Bemerkung                                                          |
| ------------------ | --------------- | -------------- | ------------------------------------------------------------------ |
| **Drizzle 0.45.4** | 5,5 ms          | 87 MB          | Stabil, Migrationen aus dem Schema                                 |
| Drizzle 1.0-rc.6   | 4,4 ms          | 58 MB          | Noch Release Candidate                                             |
| Kysely 0.29        | 4,7 ms          | 56 MB          | Schema und Migrationen von Hand                                    |
| Prisma 7.10.1      | 6,5 ms          | 364 MB         | Rohes SQL für Volltext, Vektoren und Updates mit Sequenz notwendig |

Alle funktionierten. Die Zeiten liegen so nah beieinander, dass sie nicht den Ausschlag geben.
**Entscheidung: Drizzle 0.45**, Umstieg auf 1.0, sobald es stabil ist.

## BlockNote

Kommentare gehören zum [MPL-Kern](https://www.blocknotejs.org/docs/features/collaboration/comments).
Zwei Einschränkungen:

- **Mehrspaltigkeit, AI und Export** (`xl-*`) stehen unter GPL-3.0 oder kommerzieller Lizenz.
  Mit MIT nutzen wir sie nicht.
- **Vorschlagsmodus und Versionsverlauf** von BlockNote brauchen Yjs 14, das noch nicht fertig ist. Den
  Verlauf haben wir deshalb selbst gebaut: Er bündelt eine Arbeitssitzung zu einem Eintrag.

## Weitere Bausteine

- **Auth:** Google, Microsoft oder ein eigener Anbieter mit OpenID Connect (Code und PKCE), mit `openid-client` (MIT). Konten und Sitzungen sind selbst
  gebaut (`apps/api/src/accounts`): Fertige Pakete wie better-auth bringen eigene Tabellen und Sitzungen mit.
- **Zugang für Claude und ChatGPT:** OAuth 2.1 mit Code und PKCE, ebenfalls selbst gebaut (`apps/api/src/agents`). Zustimmen muss
  eine angemeldete Person in der App. Clients weisen sich über ein Dokument unter ihrer Adresse aus (Client ID Metadata
  Document), erlaubt sind nur `https://claude.ai` und `https://chatgpt.com`, eine offene Registrierung gibt es nicht. Agents ohne Person haben
  weiterhin ein Zugangstoken.
- **E-Mails:** Nodemailer (MIT-0) über einen beliebigen SMTP-Server, nur Text.
- **Push:** Web Push mit `web-push` (MPL-2.0, als Paket unproblematisch), ohne Dienst dazwischen.
- **Hintergrundjobs ohne eigene Bibliothek:** Was zu tun ist, steht ohnehin in den Tabellen (Datei noch
  nicht gelesen, Text noch nicht im Index, @claude noch nicht gerufen). Eine kleine Schleife arbeitet es
  ab; nach einem Neustart geht es dort weiter. pg-boss und Redis braucht es dafür nicht.
- **Suche: Postgres-Volltext plus pgvector**, Worttreffer zuerst, Ähnliches getrennt darunter. Dazu
  `pg_trgm` für Wortteile und Tippfehler, weil die Volltextsuche deutsche Komposita nicht zerlegt.
- **Modell: EmbeddingGemma 2** (Apache-2.0), 4 Bit, 512 Zahlen je Abschnitt, auf dem eigenen Server. Im Test
  mit 400 deutschen Fragen stand die richtige von 474 Stellen in 93 % auf Platz 1 (multilingual-e5-small:
  87 %), und es versteht auch Bilder: 20 von 20 deutschen Beschreibungen fanden ihr Bild. Braucht rund 1 GB
  Arbeitsspeicher, nach zehn Minuten Ruhe wird er frei.
- **Dateien: S3** über das AWS-SDK, Bucket beim eigenen Anbieter. Für Entwicklung und Tests vertritt ihn
  [Garage](https://garagehq.deuxfleurs.fr) (AGPL, nur als eigener Dienst, nicht Teil von unite).
- **Text aus Dateien:** PDFium für PDF, Tesseract für Bilder und Scans, eigener kleiner Leser für Office.
  Läuft in einem eigenen Prozess, damit eine kaputte Datei nicht den Server mitnimmt.
- **API-Verträge: Zod** in `packages/contracts`. NestJS 12 validiert solche Schemas direkt.
- **Vite statt Next.js:** Die App liegt hinter dem Login und läuft später in nativen WebViews.
  Server-Rendering brächte wenig. Die Website nutzt Astro.
- **Transkription: [FluidAudio](https://github.com/FluidInference/FluidAudio)** (Apache-2.0) für macOS und
  iOS: Parakeet Ultra für 25 europäische Sprachen (633 MB), Nemotron 3 trennt bis zu acht Stimmen (102 MB), WeSpeaker
  macht den Stimmabdruck (22 MB), LocalVQE nimmt am Mac den Lautsprecher aus dem Mikrofon (19 MB). Niemand wählt ein Modell.
  Geladen wird beim ersten Start im WLAN. Die Version ist fest, weil die Schwellen damit gemessen sind (`EarsTests`).
  Stimmprofile sind heikle personenbezogene Daten: Benannte Stimmen liegen seit
  Dezember 2026 zentral auf dem Server, verschlüsselt in der Datenbank, und alle Apps im Workspace erkennen sie. Ende-zu-Ende-Verschlüsselung mit
  Freigabe jedes Geräts wurde gebaut und verworfen: zu umständlich. Die Einwilligung wird mündlich eingeholt und in unite nicht abgefragt;
  festgehalten wird nur, wer wen wann benannt hat. Wer nicht will, wird ausgenommen. Benannte Stimmen haben keine Frist, unbenannte bleiben auf
  dem Gerät und sind nach sieben Tagen weg. Rechtlich prüfen.
- **Andere Modelle, verglichen im Dezember 2026** an nachgestellten deutschen Gesprächen zu zweit und zu dritt, vor Ort, online und gemischt, mit
  Reden aus VoxPopuli. Gewechselt wird nur bei mindestens 10 % weniger Fehlern. Fluid Speech Pro von FluidVoice (CC-BY-4.0) ist
  gleichauf mit Parakeet Ultra (8,8 statt 8,6 % Fehler). Cohere Transcribe 2.0 Nano (Apache-2.0) macht 7 % weniger, aber nicht gesichert, und lässt
  Sätze aus, wenn es nicht an Pausen schneidet: Bei einer neuen Fassung lohnt ein zweiter Blick. CAM++ erkennt Stimmen deutlich schlechter als
  WeSpeaker. Der Vergleich liegt im Branch `claude/compare-speech-models`.

## Lizenz

**Entscheidung: MIT für alles.** Jeder darf alles damit machen, auch geschlossene Produkte daraus bauen.
Dafür gilt für uns:

| Baustein                                                                | Lizenz                   | Nutzbar                             |
| ----------------------------------------------------------------------- | ------------------------ | ----------------------------------- |
| [FluidAudio](https://github.com/FluidInference/FluidAudio)              | Apache-2.0               | Ja, als Bibliothek                  |
| Parakeet Ultra von Moondream, aus Parakeet von NVIDIA (Spracherkennung) | CC-BY-4.0                | Ja, mit Namensnennung               |
| Nemotron 3 (Sprechertrennung)                                           | OpenMDW-1.1              | Ja                                  |
| WeSpeaker (Stimmabdruck), Modellsatz „Community-1“                      | CC-BY-4.0                | Ja, mit Namensnennung               |
| LocalVQE (Echo)                                                         | Apache-2.0               | Ja                                  |
| [FluidVoice](https://github.com/altic-dev/FluidVoice) (Mac-App)         | GPL-3.0                  | Nein, nur als Vorbild               |
| BlockNote, Kern                                                         | MPL-2.0                  | Ja, geänderte Dateien bleiben offen |
| BlockNote, `xl-*`                                                       | GPL-3.0 oder kommerziell | Nein                                |
| Code aus Twenty, Plane, Macro                                           | AGPL-3.0                 | Nein, nur als Vorbild               |

Die Modelle laden wir beim ersten Start herunter. Im Repository der Sprechertrennung liegen auch Teile,
die nicht unter CC-BY-4.0 stehen; genutzt wird nur der genannte Modellsatz.

## Quellen

[Zero self-hosten](https://zero.rocicorp.dev/docs/self-host),
[Electric bei Databricks](https://stackmaven.io/news/databricks-acquires-electric/),
[BlockNote-Changelog](https://github.com/TypeCellOS/BlockNote/blob/main/CHANGELOG.md),
[NestJS 12 Migration](https://docs.nestjs.com/migration-guide),
[Parakeet v3 für Core ML](https://huggingface.co/FluidInference/parakeet-tdt-0.6b-v3-coreml),
[Sprechertrennung für Core ML](https://huggingface.co/FluidInference/speaker-diarization-coreml).
