# Noctorium Electron

The whole Noctorium player in an Electron window, running on Noctorium's own Kotlin engine. Nothing is cut down:

- every service: YouTube Music, SoundCloud, Bandcamp, Spotify, VK Music, Apple Music, Deezer and Tidal;
- your sign-ins, library, queue, autoplay and radio;
- lyrics, the equaliser and volume boost, downloads and Connect;
- your Noctorium account and Stats, every theme, and every setting.

It's the same engine as Noctorium on the desktop and the phone, and the same player as `noctorium web`.

## How it works

1. **The engine starts.** The window runs the Noctorium CLI's engine as `noctorium web --shell`: the Kotlin engine
   that plays, searches, signs in and keeps your library. It listens on this computer only, behind a key, and tells
   the window where it is.
2. **The window opens the player.** It shows a loading screen, then the full player the engine serves.
3. **Links open in your browser,** not in the window.
4. **Closing the window stops the engine.** If it doesn't stop in a few seconds, it's ended.

Sign-ins and settings are the Noctorium CLI's own, so signing in here also signs in `noctorium` in a terminal.

## Where the engine comes from

The window looks for the engine in this order:

1. `NOCTORIUM_CLI`: a launcher named outright, for example a CLI built from source:
   `NOCTORIUM_CLI=../Noctorium-cli/build/install/noctorium/bin/noctorium`.
2. **The engine packaged with the app**, in its resources. `npm run dist` puts it there.
3. **A Noctorium CLI installed on this computer**, as `noctorium` on the PATH.

`npm run engine` fetches the packaged engine:

- with no option, from the latest release;
- with `-- --tag v0.43.0`, from that release;
- with `-- --from <folder>`, from a CLI built beside this one.

## Running and building

```bash
npm install
NOCTORIUM_CLI=/path/to/noctorium npm start            # run it against an engine of your choice
npm test                                               # the engine's start, stop and failure cases
npm run dist                                           # fetch the engine and package the app for this system
NOCTORIUM_SCREENSHOT=shot.png npm start                # a picture of the window once the player is up, then quit
```

`npm run dist` makes, for each system:

- **Windows:** an installer and a zip.
- **macOS:** a disk image and a zip.
- **Linux:** an AppImage, a .deb and a tar.gz.

## License

GPL-3.0, as the rest of Noctorium.
