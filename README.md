# MultiCamView

MultiCamView shows two USB microscopes side by side. It helps to set the X0/Y0
point of a compact CNC mill: the microscopes are mounted at 90° to each other
and watch the tool tip from the X and the Y direction.

The target system is Windows 11. The app is built with
[Electron](https://www.electronjs.org/) and contains no Windows-specific code,
so it can also be built for Linux and macOS. It has only been tested on Windows.

## Features

- Two live images at the same time, each with its own camera and resolution
- Rotation in 90° steps and mirroring, to match the image to the mounting position
- Zoom up to 10×
- A movable crosshair per image that stays on the same image point when the view
  is zoomed, rotated or mirrored
- Optional "always on top" mode for use next to the CNC software
- User interface in English and German, switchable at the top right
- All settings are saved; unplugged cameras resume when they are plugged in again

## Download

The [latest release](https://github.com/thomasblankschein/multi-cam-view/releases/latest)
contains two files for Windows:

- `MultiCamView-<version>-portable.exe` runs without installation
- `MultiCamView-<version>-setup.exe` installs the app for the current user

The files are not digitally signed, so Windows may show a warning at the first
start.

## Operation

| Action | Effect |
| --- | --- |
| Double-click | Set the crosshair |
| Arrow keys | Move the crosshair by one image pixel (click the image first) |
| Shift + arrow keys | Move the crosshair by 10 image pixels |
| Mouse wheel | Zoom at the mouse pointer |
| Zoom slider | Zoom at the crosshair |
| Drag | Move the enlarged image |
| F11 | Full screen |

"Lock position" protects both crosshairs against accidental changes. Selecting
the camera of the other image swaps the two cameras.

The zoom is digital. It enlarges the pixels of the camera image and does not
replace the optical focus or magnification of the microscope.

## Two cameras on USB

Two cameras can exceed the bandwidth of a shared USB hub. If the second camera
does not start, choose a lower resolution or connect each camera directly to a
port of the computer. The resolution is a request; the size actually delivered
by the camera is shown at the bottom left of the image.

Microscopes of the same type report the same name and are numbered in the
camera list. Windows distinguishes them by their USB port, so always use the
same ports. Otherwise select the cameras again.

## Development

Requires Node.js 22.12 or later.

```sh
npm install
npm start      # run the app
npm test       # run the unit tests
npm run dist   # build the installer and the portable app into dist/
```

To try the app without cameras, let Chromium simulate two of them:

```sh
npx electron . --use-fake-device-for-media-stream=device-count=2
```

| Path | Content |
| --- | --- |
| `src/main.js` | Window, permissions and other desktop functions |
| `src/renderer/app.mjs` | Header, language and camera assignment |
| `src/renderer/camera-pane.mjs` | One live image with its controls |
| `src/renderer/geometry.mjs` | Conversion between image and screen coordinates |
| `src/renderer/i18n.mjs` | English and German texts |

## License

Copyright (C) 2026 Thomas Blankschein

MultiCamView is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, either version 3 of the License, or (at your option) any later
version. It is distributed without any warranty. See [LICENSE](LICENSE) for
details.
