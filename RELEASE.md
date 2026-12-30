# Boombox 1.4.2: undo, pattern tools, four more genres and half the work

**Do you have an earlier version?** This one is signed with a new key, so Android will not install it over the old app. Before you uninstall that, export what you want to keep: *Tracks → Export full .bbx* for each track. Uninstalling deletes everything the old app has saved. Then install `boombox-1.4.2.apk` and import the files again. Later versions will install over this one.

It needs Android 8 or later with Android System WebView 90 or later, and no network.

## New since 1.3.0

- **Undo and redo** for every sound change in the groovebox.
- **Pattern tools:** paint steps with a drag of the pen or mouse; shift, clear, randomize or evenly spread the hits of a lane. Tap the tempo.
- **Trance, UK garage, Electro and Synthwave** join the eight genres.
- **Decks** pause and continue in place. The waveform shows the loop and a playhead, and a tap jumps within the loop.
- **Live code** knows chords, `play_pattern_timed`, rests, transposing and more synth names, and it marks the line of an error.
- **Live spectrum and level meter** for everything that plays.

## Lighter

- Half the processor work while playing, and none when nothing plays.
- Exporting 20 seconds of audio takes 1 second instead of 5 (on a desktop).
- A reversed deck no longer needs a second copy of its audio in memory.

## Fixed

- On Android 15 and later, the clock and the status icons no longer cover the top of the app, and the keyboard no longer covers the live-code editor.
- Back closes an open sheet instead of leaving the app.

Each build is tested without a network on an emulator with Android 15, not on particular phones.
