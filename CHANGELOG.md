# Changelog

Versions up to 0.2.8 are from December 2026, newer ones from January 2027.

## 0.3.1
- A new picture opens in **Cut out**, so that you can clean it up first. **Show 3D model** takes you to the preview. Projects keep the current view.
- If the preview cannot be updated, a message says why. Before, "Updating preview" could stay forever.

## 0.3.0
- **Picture on both sides**: the mirrored picture is printed on the back as well, for pictures that hang freely in a window. No supports are needed.
- **Smooth front**: the lines lie flat in the surface instead of being raised. The file lies on its front, so that the print bed makes the picture smooth.
- **Hanging loops for several prints**: "Top and bottom" joins prints one below the other, "Left and right" strings them together as a garland. The height of the side loops is chosen automatically and can be changed.
- **Move loop** slides each loop along the edge of the print. By default, the loops sit where the center of mass puts them, and a note says if the picture would hang at an angle. This replaces "Loop position".
- **Bookmark**: a thin, narrow strip below the motif goes between the pages.
- **Better colors in tinted pictures**: a cream-colored shirt in warm light counts as white and is no longer mixed up with the skin.
- In color prints, a small gap in a line between clearly different colors, such as tongue and face, is closed automatically.
- The 3D preview shows the back as bright as the front.

## 0.2.8
- **PrusaSlicer** and **EasyPrint** below the preview open the model directly in the slicer, without a download. For this, the 3MF is sent to Prusa; your picture stays on your device.
- The 3D preview no longer cuts off wide models in the tilted view.

## 0.2.7
- SVG files without a fixed size open correctly. Before, the model was missing or showed the wrong section.
- **My filaments**: every area really gets the closest filament. Similar areas were sometimes joined first.
- The note about the background is right after opening a project and after **Undo**.
- If magnets are too thick for the highest base, the message says so instead of suggesting an impossible number of layers.
- Projects with more than 1000 choices or erased parts can be opened again.
- A clear message if no lines are left, or if **Remove background** finds nothing to remove. The note about a missing 3D preview stays visible.

## 0.2.6
- The base gets more layers automatically when magnet pockets need them, with a message right at the setting. Switching the pockets off brings the old number back.

## 0.2.5
- **Several magnets**: use one large magnet or up to 12 small ones. ToonPane suggests the number from the size of the magnets and the weight of the print, and spreads them evenly over the back.
- A note appears if the magnets are too weak or do not fit.
- **Back** shows the magnet pockets in the 3D preview.

## 0.2.4
- Fingers and other narrow areas between two lines stay open in colored pictures instead of turning black.
- The cartoon outline runs around fingers and other narrow parts instead of across them, and is thinner there, so that they stay apart.
- Pale parts at the edge of a figure, such as fingertips, are no longer cut off.
- In color prints with thin lines, areas could get the filament of a tiny neighbor in the 3D model. They now match the **Color** view.

## 0.2.3
- The sample motifs are gone. ToonPane starts empty and waits for your picture.

## 0.2.2
- **One 3MF for all slicers**: the same file opens in Bambu Studio, OrcaSlicer and PrusaSlicer, with all parts in one object and a filament for each. The setting "Save the 3MF for" is gone.

## 0.2.1
- The color of a filament can be changed right in the **Color** view, and **+** selects the new filament.
- With one more filament, all others keep their number, their areas and the colors you chose.
- A tap with a small slip of the pointer colors the area instead of drawing an empty frame.

## 0.2.0
- **Color printing**: choose 2 to 8 filaments. With 3 or more, the areas between the lines become parts of their own, in the colors of the picture or in those of your filaments.
- **Color** view: tap an area, or draw a frame around several, to give it another filament.
- **Magic lasso** and **Remove background** now find a figure on a busy background, such as a painted meadow.
- **Color depth** sets how many layers of the base are printed in color.
- **PrusaSlicer**: a file of its own keeps all parts together, each with its extruder.
- **Close gaps in inner lines** separates areas that run into each other through a break in a line.
- Changing only colors no longer calculates the lines again.

## 0.1.15
- The 3D preview comes back when the browser has taken its graphics memory away, for example on a phone.
- Undo with the keyboard works in the preset text field.
- The user guide is complete, with new pictures: views, simplifying, smoothing, presets and projects.
- Code review: consistent formatting, unused code removed, a script that packs new versions of manifold-3d.

## 0.1.14
- **Presets**: copy your settings as a short text or save them as a file, and load them for similar pictures. Automatic settings stay automatic, and loading can be undone.

## 0.1.13
- Slanted and curved edges no longer show the pixel steps of the picture.

## 0.1.12
- **Smooth lines** rounds off jags and wobbles in the drawing while the lines keep their width.

## 0.1.11
- **Simplify**: draw a frame around several areas to change them together.
- **Apply to remaining** changes only areas that are still red. **Apply to all** now also replaces choices made for single areas.
- “Keep” on a green dot brings the area back and no longer reports it as narrow.

## 0.1.10
- New **Simplify** view: shows narrow areas in red. Merge them with a neighbor, fill them or keep them, one by one or all at once.
- A busy sign appears when updating the preview takes longer than half a second, followed by a check mark.
- The hanging loop sits above the center of mass, so that uneven motifs hang straight. “Loop position” can put it in the middle instead.
- Notes link to the setting or view they mention.
- **Save project** and **Open project**: picture, settings, cutouts and erased parts in one file.
- A clear message when the browser falsifies picture data to prevent tracking, instead of a wrong model.
- After an update, browsers always load the new files.

## 0.1.9
- New **Cut out** view for the source picture: a magic lasso that snaps to the figure, a freehand lasso, a wand, an eraser and "Remove background". It is optional; pictures still open directly as a 3D model.
- **Cut out** and **Erase** can be zoomed, and a circle shows the brush size.
- User guide with pictures and a list of all settings.

## 0.1.8
- ToonPane is now free software under the GNU Affero General Public License, version 3 (AGPL-3.0-only).

## 0.1.7
- Code split into one file per job, with documentation for users and contributors. Nothing changes in how the app works.
- The version is shown below the settings.

## 0.1.6
- The motif size is chosen from the finest details, normally 100 mm and up to 200 mm overall.
- New **Erase** view: remove parts with a tap, a brush or a lasso. The outline closes along the cut.

## 0.1.5
- **Dark lines** finds drawn lines in colored and shaded pictures.
- Small separate parts, such as signatures, can be removed.
- Every changed setting has its own reset button.
- Undo and redo for up to 100 steps.

## 0.1.4
- Thinner defaults after the first test print: 7 layers for the base, 4 for the relief.

## 0.1.3
- New name: ToonPane (before: Coloring Relief Maker).

## 0.1.2
- Interface and code in English, a tooltip for every setting.
- All rules of the cartoon outline can be adjusted.
- The base can end flush with the outline.
- Bridges connect separate parts.

## 0.1.1
- Cartoon outline around the figure.
- A note about areas that are too small to color in.

## 0.1
- First prototype: picture to line relief, 3D preview and 3MF with two parts.
