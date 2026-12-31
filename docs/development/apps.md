# Apps for Apple devices

How the app for iOS and macOS works, and how to change it without a Mac.

`apps/apple` is a shell in Swift. It shows the page that the server delivers, so app and server always fit
together.

For when the server cannot be reached, the app keeps that page. WebKit gives apps no service worker, and lets a page of the server load
nothing from the app, so the page has to be one file: `offline.html`, made by `vite.offline.config.ts` with every build of the client.
`OfflinePage.swift` asks for it each time the page has loaded, and gets it only if it has changed. It is shown at the address of the server, where
it finds the copy of the workspace, and goes when its account is removed. Its policy lets only the scripts in it run.

On an iPhone, the page goes from edge to edge and keeps clear of the bars of the system by itself. The tabs at the bottom are native: the
page says what is in them, when they are shown and which one is open (`lib/app.ts`), and hears which one somebody has chosen. In a browser,
the page shows its own in the same place.

The menus, the shortcuts, the actions for Siri and those at the icon are native as well, but do nothing by themselves: `Commands.swift` tells the page
what somebody wants, and the page does it (`hooks/use-commands.ts`). A button in a notification calls the server directly, because the page may
not be running.

## Listening

`apps/apple/Listening` is a Swift package that turns meetings into transcripts, in two parts:

- **`Hearing`** decides everything that needs neither a microphone nor a model: when a recording runs, who said what, which words go, whose voice it is, what the camera of a Mac shows.
  It is tested on Linux as well, with `swift test --package-path apps/apple/Listening`.
- **`Ears`** has the microphone, the sound of other apps and the models, through [FluidAudio](https://github.com/FluidInference/FluidAudio). GitHub tests it on a Mac with
  the real models and with recordings of real people, who talk in turns, at the same time, and out of a loudspeaker.

While a meeting is recorded, `Live` (in `Hearing`) writes along: each second it understands the last piece of the growing file again, and keeps what a pause has ended. It works
only as long as a page asks for it (`live`, every 0.7 seconds while it can be seen), less often on a device that is hot or saves power, and catches up if somebody looks later. Nothing of it is stored
or sent: the transcript is made anew from the whole recording. A recording that somebody adds as a file goes to the app in pieces (`Incoming`), becomes sound of our own (`Files.swift`) and is
from then on like any other. `skills` in the state tells the page what the app can do, because the two are not updated together.

In the app, `Studio.swift` connects them with the pages. A page asks with JSON (`lib/recorder.ts`, answered by `Desk.swift`) and writes the transcript itself, as any other. With the argument
`--invented-voices`, a debug build records without a microphone.

| Model                                                | For                                     | License     |
| ---------------------------------------------------- | --------------------------------------- | ----------- |
| Parakeet Ultra by Moondream, from Parakeet by NVIDIA | From speech to words                    | CC-BY-4.0   |
| Nemotron 3 Diarization by NVIDIA                     | Who speaks when                         | OpenMDW-1.1 |
| WeSpeaker, from the pipeline by pyannote             | What a voice sounds like                | CC-BY-4.0   |
| LocalVQE                                             | Without what the loudspeaker plays, Mac | Apache-2.0  |

They are converted for Apple devices by FluidInference and come from Hugging Face, never from your server.

## Without a Mac

GitHub tests the app against a real server with invented people:

| Workflow        | When                                                       | What                                                                 |
| --------------- | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| `apps.yml`      | Every push that concerns the app or its pages              | Builds, unit tests, and signing in, on a Mac and an iPhone           |
| `apps-full.yml` | Every push that changes `apps/apple`, every night, by hand | Goes through all of it like a person, also on an iPad, with pictures |

The pictures of the second one can be fetched:

```bash
git push
apps/apple/scripts/results.sh   # waits, then puts pictures and logs into apps/apple/build/results
```

It needs only git, because the results are on the branch `app-results`. In a fork, turn on GitHub Actions first. If only pages
have changed, start `apps-full.yml` by hand, or look at them without the app:

```bash
pnpm --filter @unite/website... run build
pnpm --filter @unite/website exec playwright install webkit chromium   # once
pnpm --filter @unite/website looks                                     # pictures in apps/website/looks/pictures
```

A test that fails is tried once more, and GitHub shows a warning about it. What the first try has seen is in `first-try`.

At times GitHub has no Mac to spare and ends a run before it has begun. `try-again.yml` starts it again ten minutes later, at most three times.

## With a Mac

You need Xcode 26 or later and [XcodeGen](https://github.com/yonaskolb/XcodeGen), which makes the project from `project.yml`.

```bash
pnpm db:up && pnpm build
apps/apple/scripts/serve.sh                          # in a window of its own
apps/apple/scripts/test.sh "platform=macOS"          # all of it, or with `mac essentials` behind it only what every push needs
ONLY=UniteUITests/FlowTests/testRecording apps/apple/scripts/test.sh "platform=macOS"
xcodegen --spec apps/apple/project.yml && open apps/apple/Unite.xcodeproj
```

### On your own iPhone or iPad

A free Apple account is enough. Add it in Xcode under Settings, Accounts, turn on the developer mode of the device and connect
it by cable once. Then:

```bash
apps/apple/scripts/device.sh              # builds, and lists the devices
apps/apple/scripts/device.sh "My iPhone"  # also installs and opens it
```

With a free account the app opens for seven days, until you install it again. It is installed under an identifier of its own,
`com.unite-collaboration.app.dev`. The server has to be reachable with HTTPS: `localhost` would be the phone itself.

## How signing in works

Providers such as Google refuse to be shown inside an app, and every server has an address of its own. So the server stays the only one that
they know:

1. The page in the app starts at `/api/session/google?app=true`, or that of another provider. The server puts a cookie with a secret into the app.
2. The app opens the provider in the sign-in window of the system.
3. The provider leads back to the server, which sees that an app has asked and hands the answer over with `unite://`.
4. The page in the app takes the answer to the server, together with the cookie, and is signed in.

The app knows where Google and Microsoft are. Where any other provider is, only the server knows, so its page opens only if the server has just led there.

Whoever gets hold of the answer cannot do anything with it: the cookie is only in the app that asked.
