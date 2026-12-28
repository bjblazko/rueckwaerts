# Design

Follows the `huepattl-rams-design` skill. The one job of the screen: record a word and hear it backward.

## Decisions

- **One file.** `index.html` holds markup, styles and script, so people can download and host a single
  file. Manifest, service worker and icons sit beside it and are optional.
- **15 seconds at most.** Enough for a sentence; the ring and the countdown show the time left.
- **The microphone stays open for up to a minute after a recording,** or until the page is hidden.
  Opening it for each press cut off the first syllable, and on `file://`, where browsers forget the
  permission, the prompt interrupted every single press. The price is that the browser's microphone
  indicator stays on for that time; the app says so under "About this app".
- **Recording runs on for 0.3 s after release,** because the finger is up before the last sound is out.
- **No echo cancellation or noise suppression:** they are made for calls and swallow quiet beginnings.
- **Playback starts by itself after a recording,** in the chosen direction, backward at first. Switching
  the direction plays the recording right away; one button plays it again or stops it.
- **`navigator.audioSession` is left alone.** Setting it to `play-and-record` made Safari on the Mac
  play nothing, without any error (found with a real microphone; a simulated one does not show it).
- **Silence at both ends is cut off,** so backward playback starts right away.
- **Tape-style speed:** pitch follows speed. The slider is logarithmic with normal speed in the middle.
- **A failed or too short take keeps the previous recording.**
- **Nothing is stored,** not even the language: it follows the browser until you switch it.
- **The service worker prefers the network,** so a new version needs no version number to arrive.

## Deviations from huepattl-rams-design

| Deviation | Reason |
|---|---|
| IBM Plex is named in the font stack but not shipped; most people see their system font. | The app must stay one small file without third-party content. |
| The microphone button has an icon only. | The status line right below says what to do; the button has an accessible name. |
