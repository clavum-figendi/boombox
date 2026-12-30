# Boombox

An on-device electronic music instrument: generative groovebox, two local remix decks, and a separate live-code workspace. Inspired by [Stillwave](https://github.com/clavum-figendi/stillwave), with the same local-first approach, live visualization, genre selection, persistent transport and configurable mixing.

## Open / install

- Web: https://clavum-figendi.github.io/boombox/
- Android APK: see the [latest release](https://github.com/clavum-figendi/boombox/releases/latest). From 1.4.2 on it is signed with a new key: uninstall an older version first, after exporting your tracks.
- Source: MIT. No accounts, API keys, subscriptions, analytics, hosted inference or audio uploads.

## Workspaces

### New in 1.4 — undo, pattern tools, four more genres and a real deck transport

- **Undo / redo** (↶ ↷, or Ctrl/⌘+Z and Shift+Ctrl/⌘+Z) steps back through every groovebox sound change: variations (manual and automatic), genre picks, steps, mixer and effect edits, pattern tools and Reset. A slider drag counts as one step. History covers the current visit and restarts when a project or track is loaded.
- **Sequencer**: drag across a lane with a mouse or pen to paint or erase steps; arrow keys move between steps; a lane name mutes that voice. **Pattern tools** shift, clear, randomize or evenly spread a chosen number of hits (Euclidean rhythms) on one lane or all, and **Tap tempo** sets the BPM from your taps. Variation never repeats the previous step pattern.
- **Genres**: Trance, UK garage, Electro and Synthwave join the original eight, each with its own rhythm, instrument set and variation ranges.
- **Decks**: Pause now holds the playhead and Play continues from it; Stop returns to the loop start. The waveform shows the loop region and a moving playhead; click it to jump within the loop. Reverse continues from the same spot. Drop an audio file on a deck to load it.
- **Live code**: `play [:c3, :e3, :g3]`, `play chord(:e3, :minor7)`, `play_pattern_timed [:c4, :r, :g4], 0.25`, `play_pattern`, rests (`:r`), `use_transpose` and `use_octave`, plus the Sonic Pi synth names `tb303`, `dsaw`, `blade`, `fm`, `pretty_bell` and `hollow` mapped to the nearest patch. Ctrl/⌘+Enter runs the editor and a syntax error selects its line. New example: *Chord drift*.
- **Live visuals**: a spectrum of the master output behind the pattern score and a peak meter beside the master slider, both following groovebox, decks and code. They stop with *Moving score* off or reduced-motion on.
- **Keep screen awake while playing** (Settings) holds a screen wake lock where the browser offers one, only while sound plays in a visible page.
- Fixes: the drive curve is no longer rebuilt on every unrelated slider move; a typed tempo or seed outside its range now shows the value in use; deck EQ readouts keep their sign after loading a track; the address-bar color follows the palette; an offline-cache update announces itself.

### New in 1.3 — save, load and share editable tracks

**Tracks** saves a named starting mix containing groovebox settings/patterns, live-code text, selected source layers, both deck sources, loop points, rate, reverse, gain/EQ/filter and crossfader. Choose any combination and use **Play track** to start those layers together; loading never autoplays. Saved tracks use this browser's IndexedDB, including original audio blobs. Export a portable **`.bbx` track file** to move the mix and audio to another browser/device or keep a backup. The older project JSON export remains settings/code-only. Browser storage can be evicted or cleared; an exported file is the portable backup.

**Share link** encodes a bounded, compressed track in the URL fragment (`#bbx=…`), not a query or server record. Generated music/code needs no uploaded audio. Small audio clips can be embedded; full-song imports usually exceed a reliable link size. The app refuses an oversized complete link rather than silently dropping sound. Use the complete `.bbx` file for those mixes, or deliberately choose a settings-only link whose missing audio is clearly listed for the recipient to attach. Required audio is identified by SHA-256, not merely a filename. Links are limited to 32,000 characters and 256 KiB of original inline audio; complete track files allow up to 48 MiB of combined audio, within the existing 40 MiB-per-deck limit. Messaging apps may impose shorter link limits.

Anyone given a link or track file can read its code and embedded audio: these are shareable content, not encrypted secrets. Boombox itself makes no audio upload or link-shortener request; a messaging app receiving a full link can of course see it. Imported tracks do not grant autoplay or enable automatic-variation preferences. A saved track is an editable starting mix, not a recording of knob movements over time; use **Record live mix** for an exact performance recording.

### New in 1.2.1 — Safari recovery and output level

Audio initialization now resumes both suspended and iOS-interrupted contexts inside the playback gesture. An interrupted player shows Play again and recovers on one tap, without auto-starting on visibility changes. Where supported, the Audio Session API is asked for the music playback category; unsupported platforms keep their normal path. Startup import failures now show a retry panel instead of leaving inert controls. **Help → Local audio diagnostics** can copy browser/audio-state details for a tester to share explicitly; no project, code, file names or secret values are included or uploaded.

New projects start at **85% master**, and nominal output normalization is stronger while retaining the compressor/limiter. The tested seeded dark-techno render is approximately **4.4 dB louder** than 1.2.0; saved master-slider values (including zero) remain unchanged. All 96 Chromium level/headroom renders passed below clipping. Seven recovery/diagnostic scenarios pass in real Chromium and Linux WebKit with an iPhone touch/viewport profile. This is not physical iPhone verification, and the reported first-launch failure was not reproduced on the untouched release in Linux WebKit. Testers can use the new diagnostics if their device still fails.

### New in 1.2

The scale menu now covers all seven diatonic modes, harmonic/melodic minor, pentatonic and blues scales, whole-tone and diminished colors, and darker regional minor variants. Bass, lead and pad generation follows the chosen intervals and root. Select instruments independently per mixer lane: sub/Reese/acid bass, FM bells, plucks, supersaws, organ and glassy pads, plus expanded kick, snare/clap/rim and hat percussion. Instrument choice and waveform/decay are separate tone controls where supported; existing projects retain their classic voice when an instrument field is absent.

**Session timer → Auto variation** enables a fresh genre-aware variation every custom **0.1–120 minutes** of groovebox playback. It works with **No timer** for continuous evolving music and can coexist with a stop timer. Pause holds the countdown, Stop resets it, and manual Variation or genre selection restarts the interval. A simultaneous stop deadline takes priority. Suspended audio does not advance the countdown; returning after a long scheduling gap causes at most one variation, not a burst. Automatic variation is off initially and remains an independent local preference: importing a project cannot enable it. Neither it nor the tour starts audio automatically. Browser/OS background suspension limits still apply.

### New in 1.1

Every visit starts a fresh genre-aware sound: tempo, groove, timbres, voice levels, decay and effects vary together within the selected style. Techno starts dark and minimal, with a rounded deep kick, low bass and restrained melody. Select another genre or press Variation to explore another complete sound. **Settings → Fresh sound on each visit** can be turned off to keep an exact sound across reloads. Export JSON before exploring if you want to keep a snapshot; imported projects apply exactly to the current visit.

A skippable first-run guide and a replayable mixer walkthrough explain the six voices, melody, timbre/decay, mute/solo, filter/resonance, drive, delay, reverb and master level. Audio starts only after a playback action.

**Groovebox:** techno, house, drum & bass, psytrance, breakbeat, hardcore, acid, dub, trance, UK garage, electro and synthwave recipes; six editable 16-step lanes; seeded musical variation; tempo, key, scale, swing, activity; channel level/mute/solo; synthesizer waveform and decay; filter, resonance, drive, delay and reverb; master level and session timer.

**Remix:** open two tracks from your device. Files are decoded and processed in memory, never uploaded. Waveforms, deck transport, loop boundaries, playback rate, reverse, three-band EQ, filtering and crossfade support manual mixing over synthesized music. This is sample/deck remixing, not AI stem separation, automatic beat detection or pitch-preserving time stretching. Rate changes alter pitch. Browser audio codec support varies; WAV is the most portable interchange format. Large decoded tracks may exceed phone memory.

**Live code:** write musical loops using `use_bpm`, `use_synth`, `live_loop`, `play` (notes, lists and chords), `play_pattern_timed`, `sample`, `sleep`, `use_transpose` and bounded repetitions. Boombox renders them through its own Web Audio instruments. Start with the included examples, consult the command reference and export your performance as `.rb`.

Legacy project JSON saves settings, sequence and code, **not imported audio**; use the full track `.bbx` format for portable audio-inclusive saves. Browser storage is origin-scoped: data does not automatically transfer between the web app, another browser and the APK.

Code has one global tempo: the final `use_bpm` governs all code loops, independently of the groovebox tempo. Sleep and attack/sustain/release parameters are in beats. General Ruby, variables, user-defined functions and `with_fx` are not implemented. The instrument menu describes each patch; waveform selection is available when it shapes that patch, while decay controls its ring length.

## Offline and Android boundaries

Web: open online once and use Save offline; wait for successful cache verification. Later reloads and generation work disconnected. Browser storage eviction or clearing site data removes the cache. Android bundles the entire app and requires no network permission, so no first-run asset download is needed.

Android 8+ with **System WebView/Chromium 90 or newer** is the declared baseline. The Android wrapper uses the exact same client-side Web Audio engine. **Background/screen-off playback is not guaranteed**: this version does not include a native foreground audio service. Use it as a foreground instrument; browser/OS suspension may interrupt audio. File import/export uses the system document picker without broad storage or microphone permissions.

WAV export renders the synthesized groove. Mix recording, where supported, captures the live mixed output (including decks/code); recording support depends on MediaRecorder. Start at low volume, especially with drive/resonance and hardcore presets. The limiter is not a hearing-safety guarantee.

## Development

No remote runtime dependencies or CDN assets. The small compression dependency is bundled locally with its license. Serve `web/` with any static server, under a domain root or project subpath:

```sh
python -m http.server 8097 --directory web
npm test
python tests/browser_test.py
python tests/ui_test.py
python tests/onboarding_test.py
python tests/preset_audio_test.py
python tests/expansion_ui_test.py
python tests/tracks_ui_test.py
python tests/track_layers_test.py
python tests/tracks_offline_test.py
python tests/track_races_test.py
python tests/workflow_ui_test.py
```

Tests use Node's built-in test runner; browser tests require Python Playwright and Chromium. Browser tests render real offline WAV, measure live audio, exercise offline reload and cache repair, and check document width at mobile sizes.

Install the browser test dependencies with `python -m pip install playwright` and `python -m playwright install chromium`. Optionally set `CHROMIUM_EXECUTABLE` to an existing Chromium executable. Run `BOOMBOX_AUDIO_TEST_URL=http://127.0.0.1:8097/ npm test` to include real PCM timbre/envelope/effect/silence regressions; without that variable the browser-dependent Node test is explicitly skipped.

Android build (Java 17, SDK 35):

```sh
cd android
./gradlew :app:assembleDebug :app:lintDebug :app:assembleDebugAndroidTest
```

Every push to `main` that touches the app is built, linted and run offline on an Android emulator (`.github/workflows/android.yml`). To release, raise `versionCode` and `versionName` in `android/app/build.gradle`, write the notes in `RELEASE.md`, push, and once that run is green start **Actions → Release the Android app**. It signs the tested APK and publishes it. The key is the repository secret `BOOMBOX_SIGNING_KEY`: the password of a PKCS #12 keystore, a colon, and the keystore in Base64. Keep a copy; without the key no update installs over an earlier version. A local `./gradlew :app:assembleRelease` signs with `BOOMBOX_KEYSTORE` and `BOOMBOX_STORE_PASSWORD` (alias `boombox`) if they are set. Never put keys or passwords in source.

## Provenance and deployment

UI/workflow inspiration: Stillwave (MIT, copyright 2026 Stillwave contributors); its Gradle wrapper/build structure is adapted with its notice retained in LICENSE. Boombox's electronic engine and subset interpreter are separate implementations. Sonic Pi is a project by Sam Aaron and contributors; this is an independent app, not an official Sonic Pi port or endorsement. Browser platform: Web Audio, Canvas, Service Worker, File API and MediaRecorder. No third-party sound recordings or fonts are bundled. Created with Hermes Agent and AI coding assistance.

Track-link compression uses bundled **fflate 0.8.2**, MIT, copyright Arjun Barrett; its complete notice is in `web/vendor/fflate-LICENSE.txt`. Original imported recordings belong to their respective owners and are not part of the app distribution.

GitHub Pages publishes only `web/`. No personal server participates in public playback, file handling or synthesis. Tagged releases preserve source and signed APKs for rollback.
