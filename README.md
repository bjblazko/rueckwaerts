# Hüpattl! Rückwärts

Hold the button, say something, let go, and hear it backward. A small web app for the fun of
finding out what words sound like in reverse, in German and English.

> **Everything stays on your device.** The app runs entirely in your browser. Your recording is never
> uploaded and never saved; it exists only in memory until you record again or close the page.

**Try it: [rueckwaerts.huepattl.de](https://rueckwaerts.huepattl.de)** ·
[Product page](https://huepattl.de/products/rueckwaerts) ·
[Download](https://github.com/bjblazko/rueckwaerts/releases/latest)

| Record | Listen |
| --- | --- |
| ![Recording: a yellow ring around the microphone button, the seconds left below](docs/images/recording.png) | ![After recording: a switch for Backward and Forward, the Play button and the speed slider](docs/images/ready.png) |

## Features

- Records while you hold the button (mouse, finger, space bar or Enter), up to 15 seconds.
- Plays it backward as soon as you let go. Switch the direction, or play it again as often as you like.
- The speed slider works like a tape: slow is low, fast is high (0.5× to 2×), also while playing.
- Installs as an app (PWA) and works offline.
- No backend, no dependencies, no build step, no account.

## Privacy

- Nothing is uploaded. The page's Content Security Policy (`connect-src 'none'`) forbids it to make
  connections.
- Nothing is saved: no recordings, no settings, no cookies. For offline use the browser caches the
  app's own files.
- The microphone stays ready for up to a minute after a recording, then it is switched off. It records
  only while you hold the button, and for 0.3 seconds after.

## Run it yourself

`index.html` is the whole app. [Download it](https://github.com/bjblazko/rueckwaerts/releases/latest)
and put it on any web server, or open it from your disk.

Browsers only allow the microphone on **`https://`** addresses and on `localhost`, so a server on
your network needs a certificate. When you open the file directly from your disk, browsers do not
remember the permission and ask again each time the microphone is opened.

To make it installable and usable offline, put these files next to it (all of them are in
`rueckwaerts.zip` of the release):

```
index.html
manifest.webmanifest
sw.js
icons/
```

To try it locally:

```sh
python3 -m http.server 8080 --bind 127.0.0.1    # then open http://localhost:8080
```

If your server sends a `Content-Security-Policy` or `Permissions-Policy` header, it must allow
inline scripts and styles, and the microphone. For Caddy:

```
header Permissions-Policy "microphone=(self)"
```

## Browsers

Used by hand with a real microphone in Chrome and Safari on macOS. Any browser with `MediaRecorder`
and Web Audio should work.

## Test

```sh
node test/e2e.mjs                  # needs Node 22 or newer and Chrome
node test/e2e.mjs some/folder      # also saves screenshots
CHROME=/path/to/chrome node test/e2e.mjs
```

The test drives a real Chrome with a fake microphone and checks, among other things, that the
backward sound is the exact reverse, that the permission is asked for only once, that the microphone
is switched off when you leave the page, and that nothing is stored or sent.

## Design

See [docs/DESIGN.md](docs/DESIGN.md).

## License

[Apache License 2.0](LICENSE), without warranty. Copyright 2026 Timo Böwing.
