# How ToonPane works

Background for everyone who changes the code: terms, decisions and traps. How to use the app is in [README.md](README.md).

## The path from picture to print

```
picture -> line mask -> cleaned mask -> outline -> contours in mm -> colors    -> 3D parts -> 3MF
           detect.js    trace.js        outline.js trace.js          colors.js    model.js    export3mf.js
```

1. `findMotif` finds the motif on a small preview of the picture, so empty borders do not count towards the size.
2. `traceLines` runs on the cropped picture. It detects the lines, applies erased areas, removes specks, widens thin lines, adds the outline and returns closed contours.
3. `colorAreas` gives every enclosed area a filament number.
4. `buildParts` builds the base, the relief and one part per color as watertight meshes.
5. `make3mf` writes the file.

Everything before `main.js` works without the page (no DOM). That is why the tests can run it in Node.js. Keep it that way.

## Terms

| Term | Meaning |
|---|---|
| Line mask | One byte per pixel, 1 = becomes relief |
| `ppm` | Pixels per millimeter at the chosen motif size, **not** pixels per meter |
| Ring | Closed contour in mm, origin in the center, y pointing up |
| Figure | The drawing with all enclosed areas filled |
| Main figure | Large parts that get the bold outline |
| Extra | Small separate part, such as a star, that stays thin |
| Flush | The base ends exactly at the outline |
| Part | One mesh with its own name and filament number |

Motif size is the longer side of the drawing **without** outline, margin and hanging loop. The dimensions shown in the app are those of the finished print.

## Cutting out and erasing

There are two separate steps, because they work on different things.

**Cut out** changes the picture before any lines are detected. Removed pixels are painted white, or with the background color when a single part is removed. Settings that depend on the picture (`fits`) are chosen again after each cut, unless the user changed them. The magic lasso (`shrinkWrap`) learns the background from the colors along the loop and removes it from there inwards. If the background has more than six common colors, `findFigure` takes over: it learns the colors of figure and background as two mixtures of normal distributions and looks for the cheapest border between them (GrabCut). It does this on a copy of 360 pixels and then once more in full size along the edge. The first way stays for plain backgrounds, because it is exact to the pixel and keeps fine strokes. If nothing stands out, it uses the loop as it was drawn.

**Erase** (`cut` in `erase.js`) removes lines from the line mask. Where that opens a figure, a new line closes it along the cut.

Both keep a list of steps (`cuts`, `edits`) in picture coordinates. The lists are replaced, never changed, so the undo history can hold the old ones.

## Line detection

**Dark lines.** For plain line art, a threshold is enough; Otsu's method chooses it. In colored pictures it would also turn dark fur or painted shadows black. `inkLines` therefore asks a different question: is this place darker than what lies on *both* of its sides? A line is, the edge of a shadow is not. A narrow fill between two darker lines, such as a finger, is not a line either (`between`). `looksColored` decides when this mode is switched on ("Ignore dark fills and shadows").

**Color areas.** Marks places where two colors meet. Shadow edges become lines as well, so "Dark lines" is the better choice as soon as a picture has drawn outlines.

## Cartoon outline

The rules follow the usual look of cartoons:

- The outline is closed and bolder than the lines inside.
- It grows outwards only. Growing inwards would shrink the areas to color in.
- The extra width is 1 % of the motif size, between 0.6 and 2 mm, until the user moves the slider.
- Loose strokes, such as antennae, and extras below 5 % of the figure are not widened.
- Narrow parts that enclose an area, such as fingers, count as part of the figure. They get 40 % of the extra width and are never filled from inside; with the full width, neighboring fingers would grow into one black patch at the default settings.
- Slits below 1.2 mm are filled only where the outline touches them. Eyes and highlights stay open.

## Automatic values

Sensitivity, outline width and motif size follow the picture until the user moves the control. The object `auto` in `main.js` keeps track of that. Other values, such as "Light lines on dark", are set once for each picture and kept in `fits`; they count as the default for that picture, so the reset button returns to them.

Settings that belong to a picture are listed in `PER_PICTURE` and are not stored. For all others only **changed** values are stored in the browser. This way new defaults reach everyone who has not changed them. If the meaning of a stored value changes, use a new storage key and convert the old values.

## Size and print limits

`sizeForDetails` looks for the smallest size at which the areas between the lines stay open after thin lines have been widened. The app uses at least 100 mm for the motif and at most 200 mm for the whole print, so that it fits common print beds. The base starts with 7 layers and the relief with 4; these values come from the first test print, where 2 mm and 1 mm were thicker than needed.

## Magnets

`magnets.js` answers two questions without asking for the strength of a magnet.

- **How many?** `pull` estimates the pull of a neodymium disc from diameter and thickness; the formula is fitted to catalog values of discs between 6 and 60 mm. On a fridge a print does not fall off, it slides down, and that takes far less force: K&J Magnetics measured 0.24 lb for a magnet with 6.44 lb of pull on a painted fridge, about 4 %. `holds` uses 2 %, so half is kept as a reserve.
- **Where?** `spread` uses Lloyd's algorithm (centroidal Voronoi cells): each magnet moves to the middle of the part of the base nearest to it, but only to places with enough base around the pocket. Several starting points compete. Among similar results the one with more magnets at the top wins, because a print tips away from the wall there.

On its own (`magnetCount` 0) the app adds magnets, up to four, until no part of the base is farther than 60 mm plus two diameters from one. A number set by hand is kept; a note appears only if it is too low for the weight.

`fitBase` in `main.js` raises **Base** until the magnets sit flush (`flushLayers`), shows a message at both settings and remembers the number from before, which returns when the pockets are switched off or the magnets get thinner. A thinner base chosen while the pockets are on is kept, and so is the base of a project or preset.

## 3MF: the traps

- The file holds **the model twice**, because the slicers keep parts together in different ways. Each slicer finds only its own copy:
  - Bambu Studio and OrcaSlicer follow the link in `_rels/.rels` to `3D/parts.3dmodel`: one object made of components. The filament of each part is stored as `extruder` in `Metadata/model_settings.config`.
  - PrusaSlicer reads every file that ends in `.model`, linked or not: `3D/3dmodel.model` with **one mesh** for the whole object. `Metadata/Slic3r_PE_model.config` lists which triangles belong to which part. It reads that list only if the model carries `slic3rpe:Version3mf`.
- `parts.3dmodel` **must not end in `.model`**, otherwise PrusaSlicer loads it as well and shows the model a second time, in separate objects. `3dmodel.model` must not be linked, otherwise Bambu Studio loads it as well.
- Without a linked `.model` file PrusaSlicer 2.9 ignores transforms. The position on the bed is therefore part of the coordinates in `3dmodel.model`.
- One shared mesh for all slicers does not work: Bambu Studio reads `firstid` and `lastid`, but no longer splits the mesh by them.
- **Do not add color resources** (`basematerials`). Bambu Studio then drops the assignment above and opens its color dialog.
- Bambu Studio and OrcaSlicer add missing filaments when they open the file, but with colors of their own. That is why the part names contain the color.
- Part names and numbers follow the list `parts` from `buildParts`. Preview and export work with any number of parts.
- The mesh of every part must be watertight. The tests check that each edge has exactly one partner.

## Colors

An enclosed area gets one filament. `areaColors` takes the median color of its pixels, so that soft edges and specks do not count. `groupColors` then joins similar colors until there are as many groups as filaments. Base and relief are fixed groups: a white area stays base, a black one becomes part of the relief. Weights are the square root of the area, otherwise small striking areas would take the color of large neighbors.

Choices by hand (`paint`) are points in picture coordinates, like those for narrow areas. Colors of filaments 3 and up follow the picture (`auto`) unless the user works with "My filaments".

In the model, colors replace the top layers of the base. The lower layers stay in one color and need no filament change. The colored shapes reach 0.25 mm under the lines, so that no base color shows at the edges. Strips of base under a thin line would be too narrow to print; a color next to them takes them over. `calculate` keeps the traced lines (`kept`) while only colors change, because tracing takes most of the time.

`closeInside` splits areas that are connected only through a gap. It is off by default, because it also divides areas at places that are narrow on purpose. With 3 or more filaments it always runs once for gaps up to 0.6 mm, but only between clearly different colors.

Warmly lit pictures have no real white. `whitePoint` takes the brightest spots of the whole picture, before cutting out, as white if they have a slight tint. `colorAreas` then corrects all colors and allows more distance to a white base. Without a tint, the limit stays strict, because pale skin on white paper is as close to white as a cream-colored shirt in warm light.

## Front and back

`buildParts` cuts the base into slices from bottom to top: the back picture, a plain core and the front picture. Each slice has a map of shapes that replace the base there. If both pictures together are as deep as the base, one slice goes all the way through.

- Below **raised** lines (`colored`), colors reach a little under the lines. Where the lines lie **flat in the surface** (`surface`), they are a shape like the colors, and the colors end at their edges.
- The back always gets flat lines. Raised lines on both sides would need supports.
- The back shows the same shapes as the front. Seen from behind, they are mirrored, and they have to be, because both sides share one contour. Text therefore reads backwards.
- With **Smooth front**, `make3mf` turns the model over (`facedown`), so that the bed makes the picture smooth. Parts, preview and notes stay face up. `heights` in `main.js` counts the first layer to the side that is printed first.

## Hanging loops

The upper loop sits right above the center of mass. In a chain, the lower loop sits right below the upper one, so that the weight of the next print pulls straight down. For a garland, both loops have the same height; the automatic choice looks above the center of mass for a place that is wide and high, so that the print neither turns over nor swings much.

`around` is the line on which the middle of a hole can lie: the edge of the base, moved outwards. **Move loop** is a share of its length, counted from the automatic place. If the upper loop of a chain was moved, the lower one goes where a line from it through the center of mass leaves the print.

## Bookmark

The strip is a shape of its own (`strip`), because it is thinner than the base. It joins the slices of the base that lie on the print bed, so with **Smooth front** it is on the front. Behind openings, such as between two legs, it reaches up to where the base holds its whole width. A bookmark has its own automatic size; the limit of 200 mm does not apply, because the strip would shrink the motif.

## Smoothing lines

`smooth.js` thins the lines to their center (Zhang-Suen), drops short side branches, joins the two straightest branches at each junction, smooths every path and draws it again with its own width. The smoothing is a local quadratic regression along the line, the idea behind PAEK (Bodansky et al. 2002) in cartography; a plain average would shrink curves. Smoothing the edges instead, as Potrace does, hardly changes jags that are wider than the line, and blurring the picture breaks thin lines. Solid areas get a smooth edge.

It runs before the minimum width and the outline, so the outline follows the smooth line.

## Narrow areas

`simplify.js` works on the finished line mask, after minimum width and outline, because only there it is clear how much room is left. Choices for single areas are points in picture coordinates, not masks, so they survive changes of size and line width. `merge` removes line pixels by the sum of the distances to both areas; the outside is never a neighbor, so the outline stays closed.

## Busy sign

The calculation runs on the page's own thread. `compute` only asks for it; `finish` runs it once the browser had a chance to paint, so several requests become one calculation. `finish` also catches every error, because the sign would otherwise turn forever. The sign uses only opacity and transform animations, because those keep running while the page is blocked.

## Project files

`project.js` writes and reads them as JSON with a format name and a version number. `readProject` checks every value, because files can come from other people. Raise `VERSION` when old files would be read wrongly, and keep reading the older versions. Masks are stored as run lengths and belong to a picture size of at most 1000 pixels; points are in picture coordinates.

Presets hold only settings. Settings that follow the picture are left out, and `usePreset` in `main.js` resets everything missing to automatic or default. `readPreset` is more forgiving than `readProject`, because the text may have been through a notes app or a chat: it accepts curly quotes and text around the preset, and skips settings it does not know.

## Memory in manifold-3d

manifold-3d runs as WebAssembly, and JavaScript does not free its objects. In `buildParts`, every new object goes through `M(...)`, which collects it for deletion at the end. An object that skips `M` leaks memory with every movement of a slider.

## Why there are no modules and no CDN

Browsers block ES modules on pages that are opened with a double click (`file://`). ToonPane should work that way, so the files are classic scripts and share a few global names. `index.html` loads them in order, and each file in `js/` takes the functions it needs from `Core` in its first lines, so it has to come after the files that provide them. The names: `Core`, `Viewer`, `OPTIONS`, `loadManifold`. All libraries and fonts are included, so the app works offline and no other site learns about its visitors.

## Opening the 3MF in PrusaSlicer or EasyPrint

`handoff.js` is the only file that sends anything, and only after a click. It follows [Prusa's guide for developers](https://slicer.printables.com/developers/import), section B: the 3MF goes to `slicer.printables.com/import`, without an account or a key, and the answer holds one link for each program, valid for 30 minutes.

- A page cannot hand a file to PrusaSlicer without a detour: its `prusaslicer://` links accept only files on `printables.com` and a few other sites.
- The new tab opens after the upload. If that takes more than a few seconds, browsers may block it, so the message contains a link as well.
- The button for PrusaSlicer is hidden on phones and tablets, where that program does not exist.
