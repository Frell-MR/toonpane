# User guide

This guide follows the way from a picture to a finished print. You need only steps 1 and 7; everything in between is for a better result. Every control is described in [settings.md](settings.md). In the app, the **?** next to a control shows the same text.

- [In short](#in-short)
- [Which pictures work](#which-pictures-work)
- [1. Load a picture](#1-load-a-picture)
- [2. Cut out the picture (optional)](#2-cut-out-the-picture-optional)
- [3. Check the lines](#3-check-the-lines)
- [4. Erase parts of the relief (optional)](#4-erase-parts-of-the-relief-optional)
- [5. Simplify and smooth (optional)](#5-simplify-and-smooth-optional)
- [6. Base, size and height](#6-base-size-and-height)
- [7. Save and print](#7-save-and-print)
- [Three uses, three setups](#three-uses-three-setups)
- [Presets: the same settings for other pictures](#presets-the-same-settings-for-other-pictures)
- [Projects: continue later](#projects-continue-later)
- [If something looks wrong](#if-something-looks-wrong)

## In short

1. Drop a picture on the page. A few seconds later you see the 3D model.
2. Read the notes at the bottom of the preview. Underlined words take you to the setting or view that helps.
3. Click **Download 3MF**, open the file in your slicer and give `Base` and `Relief` a filament each.

Nothing you try can break anything: **Undo** goes back up to 100 steps for the current picture, and the small red arrow next to a changed setting resets only that one.

![ToonPane with the sample motif Snail](app.png)

## Which pictures work

| Picture | Result |
|---|---|
| Black and white line art, coloring pages | Best |
| Clipart and cartoons with drawn outlines, also in color | Good, dark fills and painted shadows are left out automatically |
| Clipart without outlines | Good with **Color areas** |
| Photographed or scanned drawings | Usually good; **Even out shadows** helps |
| Photos of people, animals or places | Not supported yet |

At least 1000 pixels on the longer side give smooth lines. SVG files are always sharp. Use pictures that you made yourself or have the rights to.

## 1. Load a picture

Choose a file, drop it on the page, or paste it from the clipboard. The picture is processed on your device and is not uploaded. The 3D model appears with settings chosen for this picture.

**In the 3D preview:** drag to rotate, use the mouse wheel or two fingers to zoom, or use the arrow keys and **+** and **−**. **Top** and **Tilted** jump to fixed views.

If a calculation takes longer than half a second, "Updating preview" appears. Wait for the green check mark before you judge the result.

The buttons above the preview switch between four views:

| View | What it is for |
|---|---|
| **Cut out** | Clean up the picture itself, before lines are detected |
| **3D** | Check the finished model |
| **Erase** | Remove single lines and parts of the relief |
| **Simplify** | Deal with areas that are too narrow |

In the three flat views you can zoom with **+** and **−**, the mouse wheel, a trackpad or two fingers. Click the percentage to see everything again. **Show 3D model** takes you back.

## 2. Cut out the picture (optional)

Use **Cut out** when a background or something next to the figure is in the way. If the picture has a plain white background, skip this step.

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

Two hints for the magic lasso:

- **Keep the loop outside the figure.** ToonPane learns the background from the colors along your loop. If the loop runs across the figure, the color of the figure counts as background too, and parts of it disappear.
- **Tolerance** decides how different colors may be and still count as background. Raise it if background remains, lower it if parts of the figure disappear. It applies to the next cut, so undo the last one first.

![The cat after cutting out, the removed area is a checkerboard](cut-out.png)

## 3. Check the lines

- **Dark lines** uses the lines that are drawn in the picture. This is the right choice for almost everything with outlines.
- **Color areas** draws a line wherever two colors meet. Use it for clipart without outlines, such as the sample motif Fish.
- **Sensitivity** is chosen automatically. Raise it if faint lines are missing, lower it if areas fill up.
- **Minimum line width** widens thin lines so that they can be printed. 0.8 mm suits a 0.4 mm nozzle.
- **Outline around the figure** adds the bolder outer line that is typical for cartoons. The settings below it control its width and which gaps are closed.

Settings marked **auto** follow the picture until you move them. The red arrow makes them automatic again.

## 4. Erase parts of the relief (optional)

Use **Erase** to remove lines after the conversion. The view shows the detected lines on top of the faded picture.

![The Erase view with the sample motif Fish](erase.png)

- **Part** deletes a separate part with one tap, such as a signature, a bubble or an eye.
- **Eraser** and **Lasso** remove what you paint over or circle.
- **Bring back** undoes erasing with a brush.

If you cut into the figure, the outline closes along the cut and the base follows it.

**Cut out or Erase?** Use *Cut out* for backgrounds and anything that confuses the line detection. Use *Erase* for single lines and parts that you do not want in the print.

## 5. Simplify and smooth (optional)

### Areas that are too narrow

Small areas between the lines are hard to color in. A note tells you how many there are; click **Show and simplify** to see them in red. **Narrow means below** sets the limit. For coloring in, about the width of your pen tip is a good value.

![A turtle whose narrow areas are red](simplify.png)

Choose a tool, then tap a red area or draw a frame around several:

| Tool | What it does | Good for |
|---|---|---|
| **Merge** | Removes the line to a neighboring area | Patterns, scales, folds |
| **Fill** | Makes the area part of the relief | Pupils, claws, small marks |
| **Keep** | Leaves the area as it is | Areas that may stay small |

A dot marks areas you have decided on: green for merged and filled ones, gray for kept ones. To change your mind, tap the dot with another tool.

**Apply to remaining** uses the tool for everything that is still red. **Apply to all** also replaces what you decided before. A good order is: first the special areas one by one, then **Apply to remaining**.

If very many areas are red, a larger **Motif size** is often the better way.

### Shaky lines

**Smooth lines** rounds off jags and wobbles, while the lines keep their width. Start with 3 to 5 mm and compare. High values also round off small shapes and corners.

![An owl drawn with a shaky hand, without smoothing on the left and with 5 mm on the right](smooth.png)

## 6. Base, size and height

- **Shape:** the base follows the motif, or is a rectangle or a circle.
- **Margin around the motif:** how far the base extends beyond the relief. Far left is **Flush**, where the base ends exactly at the outline.
- **Connect loose parts** adds bridges to the base, so that separate parts such as bubbles stay attached.
- **Motif size** is chosen so that fine details can be printed, from 100 mm up to 200 mm for the whole print. Move the slider to choose your own size.
- **Base** and **Relief** are set in layers. **Layer height** and **Initial layer height** must be the same as in your slicer.
- **Hanging loop** adds a ring. **Balanced** puts it above the center of mass, so that the picture hangs straight.
- **Magnet pocket on the back** needs a base that is about 0.7 mm thicker than the magnet. A note tells you if there is not enough room.

The size of the finished print is shown below the preview, with the amount of filament.

## 7. Save and print

**Download 3MF** saves one file with two parts: `Base` for filament 1 and `Relief` for filament 2.

### Bambu Studio

1. Open the 3MF. The note "The 3mf is not from Bambu Lab, load geometry data and color data only." is normal.
2. Under **Objects** you see `Base` and `Relief`. Give each part the filament you want.
3. Set **Layer height** and **Initial layer height** to the values shown in the app.
4. Slice, and check in the preview that the filament changes only once, between base and relief.

The model lies flat on the print bed with the relief on top and needs no supports.

### Other slicers

PrusaSlicer 2.7 loads the two parts as separate objects and puts the relief on the print bed. A better file for it is planned. Other slicers have not been tested; reports are welcome.

## Three uses, three setups

These are starting points, not fixed rules. Layers are 0.2 mm high.

| | Coloring in | Window picture | Wall art |
|---|---|---|---|
| | ![Turtle with a white base](use-coloring.png) | ![Cat with a thin, light blue base and a loop](use-window.png) | ![Turtle on a round tile](use-wall.png) |
| Base | 3 to 7 layers, white | 1 to 3 layers, clear or light | 7 to 10 layers |
| Relief | 3 to 5 layers, black | 3 to 4 layers, black | 3 to 4 layers |
| Size | Larger, so that a pen fits into the areas | As the window allows | As you like |
| Extra | **Narrow means below** set to the width of your pen tip | **Hanging loop** | **Magnet pocket on the back**, or a round or rectangular **Shape** |

A base of 1 to 3 layers bends easily. For large, thin prints, use a **Bridge width** of at least 5 mm.

## Presets: the same settings for other pictures

A preset holds your settings without the picture. The buttons are below the settings.

![The buttons for presets and projects](files.png)

- **Copy preset** puts the settings on the clipboard as a short text. Keep it in a note or send it to someone. **Paste preset** loads it. If the browser does not allow access to the clipboard, a text field appears instead.
- **Save preset** and **Open preset** do the same with a small file. **Open preset** also takes the settings from a project file.

**Open the new picture first, then load the preset**, because every new picture starts with its own size, sensitivity and smoothing. Settings marked **auto** stay automatic and adapt to the new picture. Cuts, erased parts and choices for single narrow areas belong to a picture and are not part of a preset.

## Projects: continue later

**Save project** stores the picture, all settings, cuts, erased parts and simplified areas in one file that ends in `.toonpane.json`. **Open project** continues from there, also on another device. Without a project file, the picture and your cuts are gone when you close or reload the page.

The file contains the original picture. Share it only if you may share the picture.

## If something looks wrong

| Problem | Try this |
|---|---|
| Large areas are black | Turn on **Ignore dark fills and shadows**, or lower **Sensitivity** |
| Black hair or a black nose is missing | Turn off **Ignore dark fills and shadows** |
| Lines are missing | Raise **Sensitivity**, or switch to **Color areas** |
| The background becomes lines | **Cut out**, then **Remove background** |
| The magic lasso removes parts of the figure | **Undo**, then draw the loop farther outside or lower **Tolerance** |
| The outline does not run all the way around | Raise **Close gaps up to** |
| Dots and dirt from a scan | Raise **Remove specks up to** |
| Lines are jagged or shaky | Raise **Smooth lines** |
| Fine details run together | Raise **Motif size**, or lower **Minimum line width** (not below 0.5 mm with a 0.4 mm nozzle) |
| Many tiny areas | **Simplify**, then **Merge** and **Apply to remaining** |
| Bridges between parts are in the way | Turn off **Connect loose parts**, or erase the loose parts |
| The picture hangs at an angle | Set **Loop position** to **Balanced** |
| The filament changes in the middle of a line | Set the layer heights in the app and in the slicer to the same values |
| Message about changed picture data | A privacy setting of the browser adds noise to pictures. Allow canvas access for this page and reload it. |
| No 3D preview | The browser needs WebGL2. The download works without it. |
