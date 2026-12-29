# User guide

> Draft. The full guide will be written for version 0.1.

This guide follows the way from a picture to a finished print. Every control is described in [settings.md](settings.md). In the app, the **?** next to a control shows the same text.

- [Which pictures work](#which-pictures-work)
- [1. Load a picture](#1-load-a-picture)
- [2. Cut out the picture (optional)](#2-cut-out-the-picture-optional)
- [3. Check the lines](#3-check-the-lines)
- [4. Erase parts of the relief (optional)](#4-erase-parts-of-the-relief-optional)
- [5. Base, size and height](#5-base-size-and-height)
- [6. Save and print](#6-save-and-print)
- [Save and open a project](#save-and-open-a-project)
- [Three uses, three setups](#three-uses-three-setups)
- [If something looks wrong](#if-something-looks-wrong)

## Which pictures work

| Picture | Result |
|---|---|
| Black and white line art, coloring pages | Best |
| Clipart and cartoons with drawn outlines, also in color | Good, dark fills and painted shadows are left out automatically |
| Clipart without outlines | Good with **Color areas** |
| Photographed or scanned drawings | Usually good; **Even out shadows** helps |
| Photos of people, animals or places | Not supported yet |

At least 1000 pixels on the longer side give smooth lines. SVG files are always sharp.

## 1. Load a picture

Choose a file, drop it on the page, or paste it from the clipboard. The picture is processed on your device and is not uploaded. The 3D model appears right away, with settings chosen for this picture.

![ToonPane with the sample motif Snail](app.png)

Drag to rotate the preview and use the mouse wheel or two fingers to zoom. **Top** and **Tilted** jump to fixed views.

## 2. Cut out the picture (optional)

Open **Cut out** to remove things from the picture before it becomes a relief, above all a colored background. **Show 3D model** takes you back at any time.

![A loop drawn around a cat with the magic lasso](magic-lasso.png)

| Tool | What it does |
|---|---|
| **Magic lasso** | Circle something roughly. The loop snaps to its edge. |
| **Lasso** | Cuts exactly along the line you draw. |
| **Wand** | Tap an area of one color to remove it. |
| **Eraser** | Removes what you paint over. |
| **Bring back** | A brush that brings the original picture back. |
| **Remove background** | Removes the background around everything with one click. |

With both lassos you choose what happens to the circled area: **Keep inside** removes everything around it, **Remove inside** removes the area itself.

**Tolerance** decides how different colors may be and still count as background. Raise it if background remains, lower it if parts of the figure disappear. It applies to the next cut, so undo the last one first.

![The cat after cutting out, the removed area is a checkerboard](cut-out.png)

To work precisely, zoom with **+** and **−**, the mouse wheel, a trackpad or two fingers. Click the percentage to see the whole picture again.

## 3. Check the lines

- **Dark lines** uses the lines that are drawn in the picture. This is the right choice for almost everything with outlines.
- **Color areas** draws a line wherever two colors meet. Use it for clipart without outlines.
- **Sensitivity** is chosen automatically. Raise it if faint lines are missing, lower it if areas fill up.
- **Outline around the figure** adds the bolder outer line that is typical for cartoons. The settings below it control its width and which gaps are closed.

## 4. Erase parts of the relief (optional)

Open **Erase** to remove lines after the conversion. The view shows exactly the lines that will be printed.

![The Erase view with the sample motif Fish](erase.png)

- **Part** deletes a separate part with one tap, such as a signature, a bubble or an eye.
- **Eraser** and **Lasso** remove what you paint over or circle.
- **Bring back** undoes erasing with a brush.

If you cut into the figure, the outline closes along the cut and the base follows it.

**Cut out or Erase?** Use *Cut out* for backgrounds and anything that confuses the line detection. Use *Erase* for single lines and parts that you do not want in the print.

## 5. Base, size and height

- **Shape:** the base follows the motif, or is a rectangle or a circle.
- **Margin around the motif:** how far the base extends beyond the relief. Far left is **Flush**, where the base ends exactly at the outline.
- **Motif size** is chosen so that fine details can be printed, from 100 mm up to 200 mm for the whole print. Move the slider to choose your own size.
- **Base** and **Relief** are set in layers. **Layer height** and **Initial layer height** must be the same as in your slicer.
- **Hanging loop** and **Magnet pocket on the back** are optional.

Every changed setting shows a small red arrow that resets only this setting. **Undo** and **Redo** also cover cutting and erasing.

## 6. Save and print

**Download 3MF** saves one file with two parts: `Base` for filament 1 and `Relief` for filament 2.

### Bambu Studio

1. Open the 3MF. The note "The 3mf is not from Bambu Lab, load geometry data and color data only." is normal.
2. Under **Objects** you see `Base` and `Relief`. Give each part the filament you want.
3. Set **Layer height** and **Initial layer height** to the values shown in the app.
4. Slice. All lines have the same height, so one filament change is enough.

### Other slicers

PrusaSlicer 2.7 loads the two parts as separate objects and puts the relief on the print bed. A better file for it is planned. Other slicers have not been tested; reports are welcome.

## Save and open a project

Below the settings, **Save project** stores the picture, all settings, cutouts and erased parts in one file that ends in `.toonpane.json`. **Open project** continues from there, also on another device. Without a project file, the picture and your cuts are gone when you close or reload the page.

The file contains the original picture. Share it only if you may share the picture.

## Three uses, three setups

These are starting points, not fixed rules.

| | Coloring in | Window picture | Two-color wall art |
|---|---|---|---|
| Base | 7 layers, white | 1 to 3 layers, clear or white | 7 to 10 layers |
| Relief | 4 to 5 layers, black | 3 to 4 layers, black | 4 layers |
| Size | Larger, so that a pen fits into the areas | As the window allows | As you like |
| Extra | **Warn about areas below** set to the width of your pen | **Hanging loop** | **Magnet pocket on the back** |

## If something looks wrong

| Problem | Try this |
|---|---|
| Large areas are black | Turn on **Ignore dark fills and shadows**, or lower **Sensitivity** |
| Black hair or a black nose is missing | Turn off **Ignore dark fills and shadows** |
| Lines are missing | Raise **Sensitivity**, or switch to **Color areas** |
| The background becomes lines | **Cut out**, then **Remove background** |
| The outline does not run all the way around | Raise **Close gaps up to** |
| Dots and dirt from a scan | Raise **Remove specks up to** |
| Fine details run together | Raise **Motif size**, or lower **Minimum line width** (not below 0.5 mm with a 0.4 mm nozzle) |
| Bridges between parts are in the way | Turn off **Connect loose parts**, or erase the loose parts |
| The filament changes in the middle of a line | Set the layer heights in the app and in the slicer to the same values |
| Message about changed picture data | A privacy setting of the browser adds noise to pictures. Allow canvas access for this page and reload it. |
| No 3D preview | The browser needs WebGL2. The download works without it. |
