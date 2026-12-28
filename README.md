# Hüpattl! Rückwärts

Hold the button, say something, let go, and hear it backward. A small web app for the fun of
finding out what words sound like in reverse, in German and English.

- Records while you hold the button (mouse, finger, space bar or Enter), up to 15 seconds.
- Plays it backward as soon as you let go. Switch the direction, or play it again as often as you like.
- The speed slider works like a tape: slow is low, fast is high (0.5× to 2×), also while playing.
- **Nothing is saved and nothing is sent.** The recording exists only in memory. It is gone when you
  close the page or make a new one. The page's Content Security Policy (`connect-src 'none'`)
  forbids it to make connections.
- The microphone stays ready for up to a minute after a recording, then it is switched off. It records
  only while you hold the button, and for 0.3 seconds after.

No backend, no dependencies, no build step.

## Run it yourself

`index.html` is the whole app. Put it on any web server, or open it from your disk.

Browsers only allow the microphone on **`https://`** addresses and on `localhost`, so a server on
your network needs a certificate. When you open the file directly from your disk, browsers do not
remember the permission and ask again each time the microphone is opened.

To make it installable and usable offline (a PWA), put these files next to it:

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

[MIT](LICENSE), without warranty.
