# User guide

This guide follows the way from a picture to a finished print. You need only steps 1 and 8; everything in between is for a better result. Every control is described in [settings.md](settings.md). In the app, the **?** next to a control shows the same text.

- [In short](#in-short)
- [Which pictures work](#which-pictures-work)
- [1. Load a picture](#1-load-a-picture)
- [2. Cut out the picture (optional)](#2-cut-out-the-picture-optional)
- [3. Check the lines](#3-check-the-lines)
- [4. Erase parts of the relief (optional)](#4-erase-parts-of-the-relief-optional)
- [5. Simplify and smooth (optional)](#5-simplify-and-smooth-optional)
- [6. Print in color (optional)](#6-print-in-color-optional)
- [7. Base, size and height](#7-base-size-and-height)
- [8. Save and print](#8-save-and-print)
- [Four uses, four setups](#four-uses-four-setups)
- [Presets: the same settings for other pictures](#presets-the-same-settings-for-other-pictures)
- [Projects: continue later](#projects-continue-later)
- [If something looks wrong](#if-something-looks-wrong)

## In short

1. Drop a picture on the page. It opens in **Cut out**, where you can remove its background. Then click **Show 3D model**.
2. Read the notes at the bottom of the preview. Underlined words take you to the setting or view that helps.
3. Click **Download 3MF**, open the file in your slicer and give `Base` and `Relief` a filament each.

Nothing you try can break anything: **Undo** goes back up to 100 steps for the current picture, and the small red arrow next to a changed setting resets only that one.

![ToonPane with a drawing of a boy playing soccer](app.png)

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

Choose a file, drop it on the page, or paste it from the clipboard. The picture is processed on your device and is never uploaded. It opens in **Cut out**, while the 3D model is calculated with settings chosen for this picture. **Show 3D model** takes you there.

**In the 3D preview:** drag to rotate, use the mouse wheel or two fingers to zoom, or use the arrow keys and **+** and **−**. **Top** and **Tilted** jump to fixed views.

If a calculation takes longer than half a second, "Updating preview" appears. Wait for the green check mark before you judge the result.

The buttons above the preview switch between five views:

| View | What it is for |
|---|---|
| **Cut out** | Clean up the picture itself, before lines are detected |
| **3D** | Check the finished model |
| **Erase** | Remove single lines and parts of the relief |
| **Simplify** | Deal with areas that are too narrow |
| **Color** | Choose the filament of each area |

In the four flat views you can zoom with **+** and **−**, the mouse wheel, a trackpad or two fingers. Click the percentage to see everything again. **Show 3D model** or **3D** takes you back.

## 2. Cut out the picture (optional)

Use **Cut out** when a background or something next to the figure is in the way. If the picture has a plain white background, skip this step.

![A loop drawn around a jumping girl with the magic lasso](magic-lasso.png)

| Tool | What it does |
|---|---|
| **Magic lasso** | Circle something roughly. The loop snaps to its edge. |
| **Lasso** | Cuts exactly along the line you draw. |
| **Wand** | Tap an area of one color to remove it. |
| **Eraser** | Removes what you paint over. |
| **Bring back** | A brush that brings the original picture back. |
| **Remove background** | Removes the background around everything with one click. |

With both lassos you choose what happens to the circled area: **Keep inside** removes everything around it, **Remove inside** removes the area itself.

The magic lasso also works on busy backgrounds, such as a painted landscape. This takes a second or two. If small remains are left next to the figure, remove them with **Eraser**; use **Bring back** where a part of the figure is missing.

Two hints for the magic lasso:

- **Keep the loop outside the figure.** ToonPane learns the background from what lies along and outside your loop. If the loop runs across the figure, the color of the figure counts as background too, and parts of it disappear.
- **Tolerance** decides how different colors may be and still count as background. Raise it if background remains, lower it if parts of the figure disappear. It applies to the next cut, so undo the last one first.

![The girl after cutting out, the removed area is a checkerboard](cut-out.png)

## 3. Check the lines

- **Dark lines** uses the lines that are drawn in the picture. This is the right choice for almost everything with outlines.
- **Color areas** draws a line wherever two colors meet. Use it for clipart without outlines.
- **Sensitivity** is chosen automatically. Raise it if faint lines are missing, lower it if areas fill up.
- **Minimum line width** widens thin lines so that they can be printed. 0.8 mm suits a 0.4 mm nozzle.
- **Outline around the figure** adds the bolder outer line that is typical for cartoons. The settings below it control its width and which gaps are closed.

Settings marked **auto** follow the picture until you move them. The red arrow makes them automatic again.

## 4. Erase parts of the relief (optional)

Use **Erase** to remove lines after the conversion. The view shows the detected lines on top of the faded picture.

![The Erase view with lines of the drawing](erase.png)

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

## 6. Print in color (optional)

Two filaments give a base and raised lines. If your printer can use more, the areas between the lines can be printed in color, too: raise **Number of filaments**. Filament 1 is the base, 2 the relief, all others are for the areas.

![The Color view with the girl in six filaments](color.png)

**Where the colors come from:**

- **The picture:** ToonPane finds the colors that suit your picture best. Load filaments to match.
- **My filaments:** Set the colors in the list to the filaments you have. Every area gets the closest one.

Areas in nearly the color of the base or the relief are printed with that filament and need no extra one.

**Change single areas** in the **Color** view: choose a filament, then tap an area, or draw a frame around several. A frame takes every area whose middle lies inside. The color field next to the filaments, or a second tap on a filament, changes its color. **+** adds a filament. **Automatic colors** forgets which areas you chose by hand. This is also the way to color a black and white drawing.

**Color depth** is the number of base layers printed in color, counted from the top. 2 layers need few filament changes. Use more if the base shines through, and the whole base for a window picture that glows in color. The number of filament changes is shown below the preview; on printers with one nozzle, every change takes time and purges filament.

**Two areas always change together?** There is a gap in the line between them. Small gaps between clearly different colors are closed automatically; for others, raise **Close gaps in inner lines up to** step by step until they are separate. A gap to the outside is closed with **Close gaps up to**.

## 7. Base, size and height

- **Shape:** the base follows the motif, or is a rectangle or a circle.
- **Margin around the motif:** how far the base extends beyond the relief. Far left is **Flush**, where the base ends exactly at the outline.
- **Connect loose parts** adds bridges to the base, so that separate parts such as bubbles stay attached.
- **Motif size** is chosen so that fine details can be printed, from 100 mm up to 200 mm for the whole print. Move the slider to choose your own size.
- **Base** and **Relief** are set in layers. **Layer height** and **Initial layer height** must be the same as in your slicer.
- **Smooth front** puts the lines flat into the surface instead of raising them. The file then lies on its front: the print bed makes the picture smooth, or gives it the texture of your plate. **Relief** has no effect then.
- **Picture on both sides** prints the mirrored picture on the back as well, for prints that hang freely. Lines and colors on the back are always flat, so no supports are needed. Text reads backwards there. **Color depth** sets how deep both pictures go. **Back** above the preview shows the other side.
- **Hanging loop** adds rings. **Top** is for a single print, **Top and bottom** joins several prints one below the other, and **Left and right** strings them side by side as a garland. The loops sit in line with the center of mass, so that the picture hangs straight. **Move loop** slides each of them along the edge of the print; a note tells you if the picture would then hang at an angle, and the red arrow brings the loop back. For an even garland, set the same **Height of the loops** for all prints.
- **Make a bookmark** adds a thin, narrow strip below the motif. It goes between the pages, and the motif looks out of the book. Length, width and thickness can be set. Pictures with a few large areas work best, because the motif gets only 70 to 90 mm large.
- **Magnet pockets on the back** hold one large magnet or several small ones. Set the diameter and thickness of the magnets you have; ToonPane suggests how many you need and spreads them evenly. **Back** above the preview shows the pockets. If the base is too thin for them, it gets more layers automatically, so that the magnets sit flush, and a message shows the new number. You can still set **Base** lower; the magnets then stick out a little. Switching the pockets off brings your number of layers back.

![The jumping girl with loops at top and bottom, from the back, with loops left and right, and as a bookmark](hanging.png)

The suggested number is meant for usual neodymium magnets on a painted fridge, which is slippery and made of thin steel. If the print still slides, a thin layer of rubber or a dab of silicone on the back helps more than stronger magnets. Glue the magnets in flush with the back; which side faces out does not matter.

The size of the finished print is shown below the preview, with the amount of filament.

## 8. Save and print

**Download 3MF** saves one file with one part per filament: `Base` for filament 1, `Relief` for filament 2, and parts such as `Color 3 #E8452C` for the others. The same file works in Bambu Studio, OrcaSlicer and PrusaSlicer.

The file holds filament numbers, not colors. The list below the settings shows which color belongs to which number, so that you can load the filaments in the same order.

**PrusaSlicer** and **EasyPrint** next to it open the model without a download:

- **PrusaSlicer** starts the program on your computer. It needs version 2.6 or newer, with **Allow downloads from supported websites** switched on in its preferences, see [Prusa's help](https://help.prusa3d.com/article/opening-models-in-prusaslicer-from-supported-websites_399198). The button is missing on phones and tablets.
- **EasyPrint** is the slicer from Prusa that runs in the browser. It opens in a new tab and asks you to sign in.

For this, ToonPane sends the 3MF to Prusa; your picture stays on your device. If you do not want that, use **Download 3MF**.

### Bambu Studio and OrcaSlicer

1. Open the 3MF. The note "The 3mf is not from Bambu Lab, load geometry data and color data only." is normal.
2. Under **Objects** you see the parts. Missing filaments are added with colors of the slicer's choice; set them to the colors shown in the app, or give each part the filament you want.
3. Set **Layer height** and **Initial layer height** to the values shown in the app.
4. Slice, and check the filament changes in the preview. With two filaments and raised lines there is only one, between base and relief.

The model lies flat on the print bed and needs no supports. The relief is on top; with **Smooth front**, the picture faces the bed.

### PrusaSlicer

1. Choose a printer with as many extruders or filaments as the file has. With a single one, everything is printed in the same color.
2. Open the 3MF, or click **PrusaSlicer** below the preview. The object holds all parts, each with its extruder number.
3. Set the layer height and the first layer height to the values shown in the app, then slice.

Other slicers have not been tested; reports are welcome.

## Four uses, four setups

These are starting points, not fixed rules. Layers are 0.2 mm high.

| | Coloring in | Window picture | Wall art | Color print |
|---|---|---|---|---|
| | ![Girl with a white base](use-coloring.png) | ![Girl with a thin, light blue base and a loop](use-window.png) | ![Soccer player on a round tile](use-wall.png) | ![Girl printed in six filaments](use-color.png) |
| Base | 3 to 7 layers, white | 1 to 3 layers, clear or light | 7 to 10 layers | 5 to 7 layers |
| Relief | 3 to 5 layers, black | 3 to 4 layers, black | 3 to 4 layers | 3 to 4 layers |
| Size | Larger, so that a pen fits into the areas | As the window allows | As you like | As you like |
| Extra | **Narrow means below** set to the width of your pen tip | **Hanging loop**, **Picture on both sides** | **Magnet pockets on the back**, or a round or rectangular **Shape** | **Number of filaments** at 3 or more |

A base of 1 to 3 layers bends easily. For large, thin prints, use a **Bridge width** of at least 5 mm.

## Presets: the same settings for other pictures

A preset holds your settings without the picture. The buttons are below the settings.

![The buttons for presets and projects](files.png)

- **Copy preset** puts the settings on the clipboard as a short text. Keep it in a note or send it to someone. **Paste preset** loads it. If the browser does not allow access to the clipboard, a text field appears instead.
- **Save preset** and **Open preset** do the same with a small file. **Open preset** also takes the settings from a project file.

**Open the new picture first, then load the preset**, because every new picture starts with its own size, sensitivity and smoothing. Settings marked **auto** stay automatic and adapt to the new picture. Cuts, erased parts and choices for single areas belong to a picture and are not part of a preset.

## Projects: continue later

**Save project** stores the picture, all settings, cuts, erased parts, simplified and colored areas in one file that ends in `.toonpane.json`. **Open project** continues from there, also on another device. Without a project file, the picture and your cuts are gone when you close or reload the page.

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
| Two areas always get the same color | Raise **Close gaps in inner lines up to** |
| An area has the wrong color | Choose a filament in **Color** and tap the area |
| The slicer prints everything in one color | Choose a printer profile with several filaments |
| Many tiny areas | **Simplify**, then **Merge** and **Apply to remaining** |
| Bridges between parts are in the way | Turn off **Connect loose parts**, or erase the loose parts |
| The picture hangs at an angle | Reset **Move loop 1** |
| The filament changes in the middle of a line | Set the layer heights in the app and in the slicer to the same values |
| Message about changed picture data | A privacy setting of the browser adds noise to pictures. Allow canvas access for this page and reload it. |
| No 3D preview | The browser needs WebGL2. The download works without it. |
