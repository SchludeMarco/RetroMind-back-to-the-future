# Back to the Future

**Ab hier nur noch nach vorn.** Eine App von [RetroMind](https://github.com/SchludeMarco/retromind),
so wie RetroMind Gaming: Was steht fest, was zeichnet sich ab, was wird
vermutlich kommen, und was wäre wenn? Nachfolger von RetroMind Horizon
(Repo `retromind---timetravel`), aber mit eigenem Repo, eigenem
Vercel-Projekt und nur noch mit der Zukunft (Marco, 2026-12-16).

- Live: https://retromind-back-to-the-future.vercel.app (nur für eingeladene Gäste)
- Technik: Vite, React 19, TypeScript; eine Vercel-Funktion
  ([`api/future.js`](api/future.js)) und die Gästetür ([`middleware.js`](middleware.js))
- Look: eigener 80er-Neon-Nachtlook (Orange, Pink, Türkis, Violett, Gitter
  bis zum Horizont). Bewusst ohne Filmlogo, Auto oder Figuren: der Name ist
  eine Anspielung, Bilder und Animationen sind eigene.

## Was Back to the Future kann

**Start:** Jeder Start (und in RetroMind jedes Öffnen) beginnt mit einer
eigenen Start-Animation und einem Startton
([`src/BootScreen.tsx`](src/BootScreen.tsx),
[`src/bootSound.ts`](src/bootSound.ts)): Neon-Linie, ein Ring aus zwölf
Lichtern geht mit steigenden Pieptönen an, Zündung mit Blitz, Druckwelle,
Akkord und Glockenspiel, Emblem und Metal-Schriftzug, „Zeitmaschine bereit“. Ein
Tipp überspringt es; ohne Tonfreigabe des Browsers wartet „Tippen zum
Starten“.

**Metal-Logo:** das Geschwister-Logo zu RetroMind und RetroMind Gaming:
dieselben Klingenflügel und dieselbe Schrift, in der Mitte ein Blitz, der durch
ein Zeitportal schlägt. Eigener Entwurf, ohne Anleihen beim Filmlogo;
Vektor-Vorlagen in [`docs/logo/`](docs/logo/).

**Vorladen aus RetroMind:** Während in RetroMind der Startbildschirm läuft,
lädt eine unsichtbare Seite ([`/preload.html`](vite.config.ts), beim Build
erzeugt) die Dateien dieser App nacheinander in den Browser-Cache und meldet
RetroMind den Fortschritt. Der Zeitsprung öffnet die App danach aus dem
Cache, ohne dass das Handy alles auf einmal laden muss. Während Animationen
in RetroMind pausiert das Vorladen.

**Am Computer** nutzt die App die ganze Bildschirmbreite
([`src/wide.css`](src/wide.css)); Handy und Hochkant-Tablet sehen davon nichts.

Sechs Bereiche in der Leiste unten ([`src/FutureApp.tsx`](src/FutureApp.tsx)):

- **Früher & heute:** Was früher mühsam war und heute leicht geht – dank KI
  und neuer Technik ([`src/ThenNowScreen.tsx`](src/ThenNowScreen.tsx), Inhalte
  handverlesen in [`src/thenNow.ts`](src/thenNow.ts)). Wählbar, wie weit
  zurück (10, 20, 30, 50 Jahre) und nach Thema (KI, Alltag, Geld, Freizeit,
  Gesundheit, Technik). Jede Karte zeigt früher und heute nebeneinander, lässt
  beide gegeneinander rennen („×450 schneller“), hat bei vielen ein handverlesenes freies
  Video von Wikimedia Commons ([`api/clip.js`](api/clip.js), mit Urheber und
  Lizenz) und endet mit „Als Nächstes“ samt **„Sprung nach …“** in die
  Zeitmaschine. Die **Zeitleiste** stellt alles nach Jahr (mit Jahrzehnten)
  oder als Rangliste nach Größe des Sprungs auf, mit logarithmischen Balken.
- **Jetzt (die Startrampe):** Was gerade passiert, als Sprungbrett nach vorn
  ([`src/NowScreen.tsx`](src/NowScreen.tsx), [`api/now.js`](api/now.js)). Der
  Bordcomputer wählt aus den Nachrichten der letzten Tage die 7 wichtigsten
  Meldungen (bunt gemischt), erzählt sie nur nach dem Material nach und sagt
  zu jeder, wohin sie wahrscheinlich führt – mit Jahr und Prozent. Oben ein
  JETZT-Laufband, Themenfilter, jede Meldung mit Bild: ein freies Bild aus
  Wikipedia (nur frei lizenziert, mit Nachweis) oder eine eigene animierte
  Neon-Szene je Thema ([`src/NowArt.tsx`](src/NowArt.tsx)). Eine
  Lichtbrücke läuft von HEUTE ins Zieljahr. Antippen öffnet die Meldung mit
  „Warum das wichtig ist“, „Wohin das führt“, Vorlesen (Stimme des Browsers,
  in RetroMinds Android-App die des Handys),
  Glaub ich/Niemals, Zeitkapsel, Quelle und **„Sprung nach …“**: die
  Zeitmaschine startet und springt direkt in das Jahr. **„Erzählen lassen“**
  spielt alle Meldungen wie Nachrichten aus der Zukunft ab: Bild mit langsamer
  Kamerafahrt, Text, Sprecherstimme, Synthie-Teppich darunter, danach der
  Jahreszähler mit Lichtringen und dem Blick nach vorn; Pause, vor, zurück.
  Ton beim Öffnen (Radio stimmt sich ein), beim Antippen und beim Sprung über
  die Brücke ([`src/nowSound.ts`](src/nowSound.ts)), alles am Schalter
  „Sound an/aus“. Im Zeitsprung zeigt ein kleines Laufband das Heute und
  führt nach „Jetzt“. Ohne KI gibt es die Schlagzeilen, wie sie sind.

- **Zeitsprung:** Wähle +1, +5, +10, +25 oder +50 Jahre und spring. Die
  Maschine lädt in Ruhe (Energieanzeige und Bordmeldungen: Systeme, Energie,
  Kurs), ein Zeittunnel füllt den ganzen Bildschirm (Sterne, Lichtringe,
  Funken), der Jahreszähler läuft Jahr für Jahr – langsam los, schnell in der
  Mitte, bremsend vor dem Ziel – mit Tempoanzeige und den Ereignissen der
  Jahre, die gerade vorbeiziehen, dann ein Blitz – und du bist da. Etwa 7
  Sekunden. „Zurück ins Heute“ ist ein eigener Rücksprung mit derselben
  Animation, rückwärts und in Türkis. Dazu ein
  eigener Sound (Aufladen, Rauschen, Doppelknall bei der Ankunft), in der
  Maschine mit „Sound an/aus“ abschaltbar ([`src/jumpSound.ts`](src/jumpSound.ts)). Darunter steht, was dort wahrscheinlich wartet; von
  dort springst du weiter oder zurück ins Heute. Darunter „Dein nächster
  Schritt“ und „Die Strecke vor dir“: alle Einträge als Lichter auf einer
  Linie von heute bis 2100, ein Tipp springt in die Nähe.
- **Denklabor** ([`src/LabScreen.tsx`](src/LabScreen.tsx),
  [`src/lab.ts`](src/lab.ts), [`api/think.js`](api/think.js)): ein eigenes
  „Was wäre, wenn …“ zu Ende gedacht: Folgen in drei Stufen, drei Verläufe
  mit Wahrscheinlichkeit (einen davon tippen), Gegenargument, Anzeichen und
  Anschlussfrage. Jede Folge lässt sich „Weiterdenken“, der Gedankenfaden
  geht mit; die letzten 24 Gedanken bleiben im Browser. Jeder Tag hat seine
  Frage. **Theorien** ([`src/LabTheories.tsx`](src/LabTheories.tsx)): sieben
  zum Selberdrehen, ohne KI gerechnet (Zeitdilatation, Andromeda-Paradoxon,
  Großvater-Paradoxon, Drake/Fermi, Kardaschow, Exponential- gegen S-Kurve,
  Gotts Schätzung).
- **Ausblick, erste Hälfte:** „Steht fest“ (bestätigte Termine nach heute, mit
  Kalender-Erinnerung als .ics) und „Zeichnet sich ab“ (klare Trends, grobes
  Jahr). Beides nur aus Quellen; die Quellen stehen darunter.
- **Ausblick, zweite Hälfte:** „Vermutungen“ (was der Bordcomputer für wahrscheinlich
  hält, mit blinkendem Prozent-Balken) und „Was wäre wenn“ (mutige Gedankenspiele bis
  ca. 75 Jahre voraus). Zu jeder Karte „Glaub ich“ oder „Niemals“ (nochmal
  tippen nimmt es zurück); oben steht, wie viele Ja und Niemals du hast.
  Jeder Tipp hat Ton und kleine Animation: „Glaub ich“ steigt hell an, der
  Knopf hüpft und sprüht grüne Funken; „Niemals“ brummt abwärts, der Knopf
  schüttelt sich, die Karte flackert rot. Umschalten zwischen den beiden
  Arten klickt kurz. Alle Töne hängen am Schalter „Sound an/aus“ in der
  Maschine.
- **Spürbar** – jede Aktion vibriert (Tippen, Wischen, Schreiben, Regler,
  Zeitsprünge), und der Bildschirm wackelt mit
  ([`src/haptics.ts`](src/haptics.ts)); in RetroMind gilt dessen Vibrationsschalter.
- **Zeitkapsel:** eigene Prognosen für 1, 5, 10 oder 25 Jahre verschließen;
  der Inhalt bleibt bis zum Stichtag verborgen. Jede Karte aus den anderen
  Bereichen lässt sich ebenfalls hineinlegen (geht in ihrem Jahr auf).
  Eingetroffene Kapseln geben Hellseher-Punkte.
- **Details zu jeder Meldung:** Jeder Eintrag, egal wo er steht (Karten,
  Lichter auf der Strecke, aufgegangene Kapseln), öffnet per Tipp ein Blatt
  mit Hintergrund vom Bordcomputer ([`api/detail.js`](api/detail.js)):
  Zusammenfassung und feste Abschnitte je nach Art, dazu die Knöpfe der Karte
  und bei Terminen/Trends die Quelle. Bei Terminen erklärt die KI nur den
  Hintergrund und erfindet keine neuen Daten. Antworten teilt Vercel eine
  Woche lang zwischen allen Gästen; geöffnete Details bleiben im Browser.

**Material:** Der Server holt es selbst aus kostenlosen Quellen ohne
Schlüssel ([`api/_sources.js`](api/_sources.js)): Nachrichten-Feeds,
Wikipedias Jahresseiten und die Startliste der Raumfahrt. Gemini (ohne
Google-Suche) wählt und formuliert; „Steht fest“ und „Zeichnet sich ab“
müssen ihre Quelle nennen, Vermutungen und Was-wäre-wenn sind als
Spekulation gekennzeichnet. Alle Gäste teilen sich eine Antwort pro Sprache
(6 Stunden in Vercels Zwischenspeicher). Ohne KI zeigt die App die nächsten
Raketenstarts so, wie sie sind. „Jetzt“ teilt sich eine Antwort pro Sprache
für 3 Stunden.

**Roter Faden:** Beim ersten Besuch eine kurze Einführung (danach hinter dem
? oben, dort auch der Sprachwechsel), in jedem Bereich „So geht’s hier“,
„Neu“ an Einträgen, die man noch nicht gesehen hat, und nach jedem Knopf eine
kurze Meldung. Bei „Bewegung reduzieren“ im Handy springt die App ohne
Animation.

**In RetroMind:** RetroMind öffnet die App als Ebene über der eigenen Seite
(iframe, `src/embed.ts`), mit einer Zeitsprung-Animation beim Öffnen und
rückwärts beim Schließen; die Musik dort läuft weiter. Ältere Links mit
`jetzt`, `zukunft`, `damals` landen im passenden neuen Bereich.

**Gästetür:** Nur Gäste von Marcos gemeinsamer Gästeliste kommen hinein
([`middleware.js`](middleware.js)). Ohne Cookie geht es zur RetroMind-Tür
(`/api/admin?view=pass`), die mit einem Einmal-Code nach `/_gate/pass`
zurückschickt; der Code wird serverseitig mit dem eigenen Schlüssel
(`APPS_GUEST_SECRET`, in RetroMind `APP_SECRET_BACK_TO_THE_FUTURE`)
eingelöst. In Omni Admin heißt die App `back-to-the-future`.
Vorschau-Deployments schützt Vercel selbst. Fehlt `APPS_GUEST_SECRET`, bleibt
die App zu.

## Einrichten (Vercel)

Umgebungsvariablen (Production), siehe [`.env.example`](.env.example):
`GEMINI_API_KEY` und `APPS_GUEST_SECRET`.

## Ideen und offene Punkte

### Sollte
- Gemeinsame Tipps: sehen, wie viele Gäste bei einer Vermutung „Glaub ich“
  gesagt haben (braucht einen kleinen Speicher, z. B. den von RetroMind).
- Zeitkapsel geräteübergreifend speichern (heute nur in diesem Browser).

### Könnte
- „Früher & heute“ erweitern: mehr Karten, eigene Vorschläge der Gäste,
  Videos für die Karten, die noch keins haben.
- Eigene KI-Bilder je Meldung (z. B. über Vercel AI Gateway oder Gemini
  Bildmodelle), sobald dafür Zugang bzw. Kontingent da ist; heute freie
  Wikipedia-Bilder und eigene Neon-Szenen.
- Natürlichere Sprecherstimme für die Sendung (KI-Sprachausgabe statt der
  Browserstimme).
- Wochenrückblick nach vorn: jeden Montag die drei spannendsten neuen
  Vermutungen als kleine Meldung in RetroMind.
- „Zukunfts-Duell“ mit RetroMind Gaming: wer liegt mit seinen Kapseln öfter
  richtig, als Highscore.
