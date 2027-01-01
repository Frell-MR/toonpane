# ToonPane

Turn line art and clipart into 3D-printable cartoon reliefs: a flat base with raised lines. Hang the print in a window, use it as wall art, or color it in. With several filaments, the areas between the lines are printed in color as well.

![ToonPane turning a drawing of a boy playing soccer into a relief](docs/app.png)

**Live:** https://frell-mr.github.io/toonpane/

Everything runs in your browser. There is no installation, and your pictures never leave your device.

## Quick start

1. Choose a picture (PNG, JPG, WebP or SVG), drop it on the page or paste it.
2. Check the lines in the 3D preview. If something is missing or too much turns black, adjust **Sensitivity** or switch **Line detection**.
3. Open **Cut out** to clean up the picture itself, for example to remove its background, or **Erase** to remove single parts of the relief, such as a signature. Both are optional.
4. For a print in color, raise **Number of filaments** and check the result in the **Color** view.
5. Set the base shape, the size and the number of layers.
6. Click **Download 3MF** and open the file in your slicer, or open it directly in **PrusaSlicer** or **EasyPrint** with one click.

The [user guide](docs/guide.md) explains every step and tool with pictures, starting points for coloring in, window pictures and wall art, and what to do if something looks wrong. All settings are listed in [docs/settings.md](docs/settings.md).

### Printing in Bambu Studio

- The note "The 3mf is not from Bambu Lab, load geometry data and color data only." is normal.
- **Objects** lists the parts: `Base` (filament 1), `Relief` (filament 2) and one part for each further color, such as `Color 3 #E8452C`. Each can get its own filament.
- Set **Layer height** and **Initial layer height** to the same values as in ToonPane. With two filaments, a single change between base and relief is then enough.

### Printing in PrusaSlicer

The same file opens as one object with one part per extruder. Choose a printer profile with as many extruders as the file has filaments.

The buttons **PrusaSlicer** and **EasyPrint** below the preview skip the download. They send the 3MF to Prusa, which passes it on to the slicer; see [Privacy](#privacy).

## Features

### Line detection
- **Dark lines** uses the lines already drawn in the picture, also in colored and shaded pictures
- **Color areas** draws a line wherever two colors meet, for clipart without outlines
- Automatic sensitivity, recognition of light lines on a dark background, and correction of uneven light in photographed drawings
- Lines that are too thin to print are widened to a minimum width; specks are removed

### Cartoon outline
- A bolder line around the main figure that grows outwards only, so the areas inside keep their size
- Small gaps in the outer line are bridged; narrow slits next to it are filled
- Loose strokes and small extras stay thin

### Color printing
- 2 to 8 filaments; with 3 or more, every color becomes a part of its own
- Colors are taken from the picture, or matched to the filaments you have
- Tap an area to give it another filament, or draw a frame around several
- The colors sit in the top layers of the base, so the surface stays flat and the lower layers need no filament changes

### Cutting out the picture
- "Remove background" with one click
- Magic lasso: circle something roughly, and the loop snaps to its edge, also on a busy background
- Freehand lasso, magic wand, eraser and a brush that brings the picture back
- Zoom with buttons, mouse wheel, trackpad or two fingers

### Erasing in the relief
- Remove a part with one tap, paint over it with a brush, or cut it out with a lasso
- The outline closes along the cut; "Bring back" undoes erasing

### Base and size
- Silhouette, rectangle or circle, with a margin or flush with the outline
- Bridges hold separate parts together
- The motif size is chosen from the finest details, normally 100 mm and up to 200 mm overall
- Base and relief height are set in layers, from a one-layer sheet to a sturdy plate
- Lines raised or flat in the surface; a flat front is printed face down on the bed
- Picture on one side, or mirrored on the back as well for prints that hang freely in a window
- Optional hanging loop above the center of mass, or two loops to join prints in a row or a garland; all can be moved along the edge
- Bookmarks, with a thin strip that goes between the pages
- Optional pockets for one large or several small magnets, spread evenly

### Working with it
- 3D preview with rotation and zoom
- Smooths jagged lines without changing their width
- Shows areas that are too narrow, and merges or fills them one by one or all at once
- Copy or save the settings as a preset and use them for similar pictures
- Save a project with its picture, settings and cuts, and open it again later
- A tooltip for every setting, a reset button for every changed setting, and undo and redo for up to 100 steps
- Light and dark theme, following the system

## Known limits

- Needs a browser version from 2024 or newer. The 3D preview uses WebGL2.
- Made for line art and clipart. Photos are planned for a later version.
- An area has one color. Shades and patterns inside an area without a line around them become that color, too.
- The 3MF holds filament numbers, not colors. Load filaments in the slicer to match the list in the app.
- The 3MF was opened with the command line versions of Bambu Studio 2.5, OrcaSlicer 2.5, PrusaSlicer 2.7 and 2.9, and printed with two filaments from Bambu Studio. Color prints with more filaments have not been tested on a printer yet.

## Project structure

```
index.html          Page markup, loads the scripts in order
style.css           Styles, light and dark theme
imprint.html        Imprint and privacy page of the online version
icon.svg            Icon in the browser tab
js/
  version.js        Version number
  options.js        Every setting: control, range, default, tooltip
  raster.js         Distance maps, regions, thinning, minimum line width
  detect.js         Picture to line mask
  figure.js         Separates a figure from a busy background
  cutout.js         Magic lasso, wand and background removal in the source picture
  erase.js          Erased areas, finding the part under a tap
  outline.js        Cartoon outline, gaps in the lines inside
  colors.js         Colors of the areas, matched to filaments
  trace.js          Line mask to contours in mm, automatic size
  magnets.js        How many magnets, and where
  model.js          Contours to 3D parts (base, relief, colors)
  export3mf.js      3D parts to a 3MF file
  smooth.js         Smooths lines along their center
  simplify.js       Finds, merges and fills narrow areas
  handoff.js        Hands the 3MF to PrusaSlicer or EasyPrint
  project.js        Saves and checks project files and presets
  viewer.js         3D preview (WebGL2)
  main.js           User interface, history, connects everything
fonts/              Grandstander and Figtree, with licenses
vendor/             manifold-3d, with license
tests/              Tests for Node.js, no packages needed
docs/               User guide, list of all settings, pictures
tools/              Scripts that write the list of settings, pack manifold-3d and put the website together
.github/            Templates for issues and pull requests, automatic tests
README.md           What it is and how to use it
CONTEXT.md          How it works inside, and why
CONTRIBUTING.md     How to change it
CHANGELOG.md        What changed in each version
LICENSE.txt         GNU AGPL, version 3
```

## Run locally

There is no build step. Download the folder and open `index.html` with a double click.

You can also use any static web server from the project folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

Node.js 20 or newer is enough:

```bash
node tests/core.test.cjs
```

GitHub runs the same tests for every change.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) describes how to work on ToonPane, and [CONTEXT.md](CONTEXT.md) explains how it works inside.

## Privacy

Pictures are processed in your browser and never uploaded. ToonPane has no accounts, no cookies and no analytics. It sends something to another site in one case only: if you click **PrusaSlicer** or **EasyPrint**, the finished 3MF goes to Prusa, so that the slicer can open it. According to Prusa, the file can be opened for 30 minutes and is deleted within a day. Only settings you changed are stored in your browser. The online version is hosted on GitHub Pages; GitHub logs the IP addresses of visitors for security, see [About GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection).

## Dependencies

All of them are part of the repository. The page loads nothing from other sites.

| Component | Version | License | Used for |
|---|---|---|---|
| [manifold-3d](https://github.com/elalish/manifold) | 4.0.0 | Apache-2.0 | Contours and watertight 3D parts |
| [Grandstander](https://fonts.google.com/specimen/Grandstander) | variable, Latin | OFL-1.1 | Headings |
| [Figtree](https://fonts.google.com/specimen/Figtree) | variable, Latin | OFL-1.1 | Text |

manifold-3d is repacked as a classic script by [tools/pack-manifold.cjs](tools/pack-manifold.cjs), its calculations are unchanged. The fonts are the unchanged files from Fontsource.

### Methods

The rest of the code was written for ToonPane. It uses these published methods:

- Distance maps: Felzenszwalb and Huttenlocher, *Distance Transforms of Sampled Functions*, 2012
- Thinning lines to their center: Zhang and Suen, 1984
- Automatic threshold: Otsu, 1979
- Fast minimum and maximum filter: van Herk, 1992
- Contours: marching squares
- Finding a figure on a busy background: GrabCut, Rother, Kolmogorov and Blake, 2004, with the maximum flow method of Boykov and Kolmogorov, 2004
- Comparing colors: Oklab, Ottosson, 2020
- Grouping colors: Ward, *Hierarchical Grouping to Optimize an Objective Function*, 1963
- Closing gaps between areas: trapped-ball segmentation, Zhang et al., *Vectorizing Cartoon Animations*, 2009
- Smoothing lines: the idea behind PAEK, Bodansky, Gribov and Pilouk, 2002

## Pictures and copyright

Use pictures you made yourself or have the rights to. Please do not add well-known film or comic characters to the repository, also not as test pictures.

## License

Copyright (c) 2026 Frank Beutell

ToonPane is free software under the GNU Affero General Public License, version 3 only (`AGPL-3.0-only`). The full text is in [LICENSE.txt](LICENSE.txt). In short, and without replacing that text:

- You may use, change and share ToonPane, also commercially.
- If you share it or a changed version, pass on the source code under the same license.
- This also applies if you offer a changed version as a website: its users must be able to get the source code.

It comes without any warranty. The components listed above keep their own licenses, which are stored next to them.
