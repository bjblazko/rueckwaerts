# Design

Follows the `huepattl-rams-design` skill. The one job of the screen: record a word and hear it backward.

## Decisions

- **One file.** `index.html` holds markup, styles and script, so people can download and host a single
  file. Manifest, service worker and icons sit beside it and are optional.
- **15 seconds at most.** Enough for a sentence; the ring and the countdown show the time left.
- **The microphone is opened for each recording and closed right after.** Keeping it open would start
  faster, but the browser's recording indicator would stay on. The status says when to speak.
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
