# Settings

Every setting, with the text of its tooltip. The app hides settings that have no effect at the moment.

*This page is generated from `js/options.js`. Do not edit it by hand; run `node tools/settings-doc.cjs`.*

## Colors

### Number of filaments

How many filaments your printer can use for one print. 2 gives a base and raised lines, for coloring in or for window pictures. With 3 or more, the areas between the lines are printed in the colors of your picture: filament 1 is the base, 2 the relief, all others are for the areas.

- **Default:** 2
- **Values:** 2 to 8

### Choose colors from

“The picture” looks for the colors that suit your picture best, and you load filaments to match. “My filaments” works the other way round: set the colors below to the filaments you have, and every area gets the closest one.

- **Default:** The picture
- **Values:** The picture, My filaments

### Color depth

How many layers of the base are printed in color, counted from its top, and from the back for a picture on both sides. The lines go equally deep where they lie flat in the surface. More layers cover better and glow more evenly in a window, but every layer needs its own filament changes. At the number of base layers or above, the color goes all the way through. The total height stays the same.

- **Default:** 2 layers
- **Values:** 1 to 30 layers

### Filament 1, base

Color of the base. Areas of the picture in nearly this color stay part of the base. The file for the slicer holds filament numbers, so load a filament of this color as number 1 there.

- **Default:** #ffffff
- **Values:** any color

### Filament 2, relief

Color of the raised lines. Areas of the picture in nearly this color are printed with it, too. The file for the slicer holds filament numbers, so load a filament of this color as number 2 there.

- **Default:** #1a1a1a
- **Values:** any color

### Filament 3

Color of filament 3. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 3.

- **Default:** automatic
- **Values:** any color

### Filament 4

Color of filament 4. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 4.

- **Default:** automatic
- **Values:** any color

### Filament 5

Color of filament 5. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 5.

- **Default:** automatic
- **Values:** any color

### Filament 6

Color of filament 6. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 6.

- **Default:** automatic
- **Values:** any color

### Filament 7

Color of filament 7. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 7.

- **Default:** automatic
- **Values:** any color

### Filament 8

Color of filament 8. With “The picture”, it is chosen automatically, and a color you pick here replaces it in the preview without changing which areas belong to it. With “My filaments”, set it to the filament you have loaded as number 8.

- **Default:** automatic
- **Values:** any color

## Lines

### Line detection

“Dark lines” uses the lines already drawn in your picture, also in colored pictures. “Color areas” draws a line wherever two colors meet, for clipart that has no outlines of its own.

- **Default:** Dark lines
- **Values:** Dark lines, Color areas

### Sensitivity

How much of the picture becomes a line. Raise it if faint lines are missing, lower it if areas fill up with black. It is chosen automatically for each picture until you move it.

- **Default:** automatic
- **Values:** 2 to 98%

### Minimum line width

Thinner lines are widened to this value, wider lines stay as they are. With a 0.4 mm nozzle, 0.8 mm gives two clean passes per line. Lines below 0.5 mm may not print.

- **Default:** 0.8 mm
- **Values:** 0.4 to 3 mm

### Remove specks up to

Deletes dots and closes holes smaller than this area. Useful for scans and photographed drawings. Lower it if small details such as freckles disappear.

- **Default:** 0.5 mm²
- **Values:** 0 to 10 mm²

### Close gaps in inner lines up to

Closes breaks in the lines inside the figure with a new piece of line, so that neighboring areas can have different colors. It also divides areas at places narrower than this, so use the smallest value that works. Gaps in the outer line have their own setting under “Cartoon outline”.

- **Default:** off
- **Values:** off to 4 mm

### Ignore dark fills and shadows

For colored pictures: only drawn lines become relief, while dark color areas and painted shadows stay flat. It is set automatically when a picture has dark fills. Turn it off if black areas are missing.

- **Default:** automatic
- **Values:** on, off

### Remove small separate parts

Leaves out everything that stands apart from the main figure and is smaller than 5 % of it, such as a signature, a date or a watermark. Off keeps extras such as stars and bubbles.

- **Default:** off
- **Values:** on, off

### Outline solid black areas

Turns large black areas, such as dark hair, into an outline, so the area inside shows the base color or can be colored in. Off keeps them as solid raised areas.

- **Default:** off
- **Values:** on, off

### Even out shadows

Removes uneven lighting. Turn it on for a photographed drawing where a shadow or a gray corner shows up as black.

- **Default:** off
- **Values:** on, off

### Light lines on dark

For pictures with white lines on a dark background, such as chalk drawings. It is set automatically when the border of the picture is dark.

- **Default:** automatic
- **Values:** on, off

## Cartoon outline

### Outline around the figure

Draws a bolder line around every main figure, as is common in cartoons. It grows outwards only, so the areas inside keep their size.

- **Default:** on
- **Values:** on, off

### Extra outline width

How much wider the outline is than the lines inside. It follows the motif size automatically (1 %, between 0.6 and 2 mm) until you move it.

- **Default:** automatic
- **Values:** 0.2 to 3 mm

### Close gaps up to

Bridges breaks in the outer line so that the outline runs all the way around. Raise it for sketchy drawings. 0 leaves every gap open.

- **Default:** 1.5 mm
- **Values:** 0 to 5 mm

### Fill narrow gaps below

Fills slits next to the outline that are too narrow to print or color cleanly. Eyes and highlights inside the figure stay open. 0 turns this off.

- **Default:** 1.2 mm
- **Values:** 0 to 3 mm

### Keep small details thin

Loose strokes such as antennae and small extras such as stars keep their line width, because a bold outline makes them look clumsy. Off outlines everything.

- **Default:** on
- **Values:** on, off

### Small means below

Parts smaller than this share of the whole figure count as small details and get no bold outline. Raise it if stars or bubbles look too heavy.

- **Default:** 5%
- **Values:** 1 to 30%

## Simplify

### Smooth lines

Rounds off jags and wobbles in the lines that are shorter than about this length, for example in sketches or drawn fur. Lines keep their width. 3 to 5 mm calm a rough drawing; high values also round off small shapes and corners. Off keeps the lines as drawn.

- **Default:** off
- **Values:** off to 10 mm

### Narrow means below

Areas between the lines that are narrower than this count as narrow. A note tells you how many there are, and the “Simplify” view shows them. For coloring in, choose about the width of your pen tip. 0 turns this off.

- **Default:** 3 mm
- **Values:** 0 to 10 mm

### All narrow areas

“Merge” removes the line to a neighboring area, so that one larger area remains. “Fill” turns narrow areas into raised lines. “Keep” changes nothing. An area without a neighbor behind a thin line is filled instead of merged. In the “Simplify” view you can choose for each area.

- **Default:** Keep
- **Values:** Keep, Merge, Fill

## Base

### Shape

The shape of the base below the relief. “Silhouette” follows the motif, “Rectangle” and “Circle” put it on a tile.

- **Default:** Silhouette
- **Values:** Silhouette, Rectangle, Circle

### Motif size, longest side

Length of the longer side of the motif, without outline and margin. For each picture, the smallest size that keeps fine details printable is chosen automatically: at least 100 mm, and no more than 200 mm including the margin. Move the slider to choose your own size.

- **Default:** automatic
- **Values:** 40 to 240 mm

### Margin around the motif

How far the base extends beyond the relief. Far left is “Flush”: the base ends exactly at the outline, also in tight corners. At 0 mm, corners are still filled as set in “Fill bays up to”.

- **Default:** 2 mm
- **Values:** Flush to 15 mm

### Fill bays up to

Rounds off notches in the edge of the base, for example between tail and body. Higher values give a smoother, sturdier shape. 0 follows every notch.

- **Default:** 3 mm
- **Values:** 0 to 20 mm

### Connect loose parts

Adds bridges to the base between separate parts, such as bubbles next to a fish, so that everything prints as one piece. Off leaves them as single pieces.

- **Default:** on
- **Values:** on, off

### Bridge width

Width of the bridges between separate parts. Wider bridges break less easily. Use at least 5 mm for a base of only a few layers.

- **Default:** 4 mm
- **Values:** 2 to 15 mm

## Front and back

### Smooth front

Puts the lines flat into the surface instead of raising them. The file lies on its front, so that the print bed makes the picture smooth or gives it the texture of the plate. Off raises the lines, which helps when coloring in.

- **Default:** off
- **Values:** on, off

### Picture on both sides

Prints the mirrored picture on the back as well, for a picture that hangs freely in a window. On the back, lines and colors always lie flat in the surface, so no supports are needed. Text reads backwards there. “Color depth” sets how deep both pictures go; magnet pockets leave holes in the back one.

- **Default:** off
- **Values:** on, off

## Height in layers

### Base

Number of layers of the base. 1 layer gives a thin, flexible sheet that lets light through, 10 layers a sturdy plate.

- **Default:** 7 layers
- **Values:** 1 to 30 layers

### Relief

Number of layers of the raised lines. 3 to 5 layers are a good start, also to guide a pen when coloring in. All lines have the same height, so one filament change is enough.

- **Default:** 4 layers
- **Values:** 1 to 15 layers

### Layer height

Must match “Layer height” in your slicer. Otherwise the number of layers will differ and the filament change can land inside a layer.

- **Default:** 0.2 mm
- **Values:** 0.08, 0.12, 0.16, 0.2, 0.24, 0.28 mm

### Initial layer height

Must match “Initial layer height” in your slicer. It is the height of the first layer on the build plate.

- **Default:** 0.2 mm
- **Values:** 0.12, 0.16, 0.2, 0.24, 0.28 mm

## Bookmark

### Make a bookmark

Adds a long, narrow strip below the motif that goes between the pages, while the motif looks out of the book. The motif then gets a size of 70 to 90 mm, unless you choose your own. Pictures with a few large areas work best.

- **Default:** off
- **Values:** on, off

### Strip length

How far the strip reaches below the motif. 80 to 120 mm suit most books. Together with the motif it has to fit on your print bed.

- **Default:** 100 mm
- **Values:** 30 to 170 mm

### Strip width

Width of the strip. Narrow strips are more flexible, wide ones hold better between the pages and break less easily.

- **Default:** 18 mm
- **Values:** 8 to 50 mm

### Strip thickness

Number of layers of the strip, at most as many as the base has. 2 to 4 layers stay flexible and hardly press into the pages.

- **Default:** 3 layers
- **Values:** 1 to 10 layers

## Hanging

### Hanging loop

Adds rings to the base for a ribbon, a hook or a key ring: one at the top, or two to join several prints.

- **Default:** off
- **Values:** on, off

### Where

“Top” hangs a single print. “Top and bottom” joins several prints one below the other: tie the lower loop of one to the upper loop of the next. “Left and right” strings them side by side, like a garland of pennants.

- **Default:** Top
- **Values:** Top, Top and bottom, Left and right

### Height of the loops

How high the two loops sit, from the bottom to the top of the base. Automatic: high enough that the print does not turn over, and where it is wide. For an even garland, set the same value for all prints.

- **Default:** 75%
- **Values:** 5 to 100%

### Move loop 1

Moves the loop along the edge of the base, to the right clockwise, as a share of the way around. In the middle it sits where the center of mass puts it, so that the picture hangs straight. Loop 1 is the upper or the left one.

- **Default:** balanced
- **Values:** −50% to 50%

### Move loop 2

Moves the second loop, the lower or the right one, along the edge of the base, to the right clockwise. In the middle, a lower loop lies in line with the upper one and the center of mass, so that the next print does not pull this one askew.

- **Default:** balanced
- **Values:** −50% to 50%

### Hole diameter

Inner diameter of the hanging loops. The ring around each is always 3 mm wide.

- **Default:** 4 mm
- **Values:** 2 to 10 mm

### Magnet pockets on the back

Adds round recesses in the back for gluing in magnets, one large one or several small ones. They are spread evenly, so that each carries a similar share of the print. If the base is too thin, it gets more layers until the magnets sit flush.

- **Default:** off
- **Values:** on, off

### Magnet diameter

Diameter of your magnets. The pockets are made 0.2 mm wider so that the magnets fit in.

- **Default:** 10 mm
- **Values:** 3 to 30 mm

### Magnet thickness

Thickness of your magnets. At least 0.6 mm of base stays above it, so the base gets more layers for thick magnets.

- **Default:** 1 mm
- **Values:** 0.5 to 5 mm

### Number of magnets

Automatic: as many as the weight of the print needs on a painted fridge, with usual neodymium magnets of the chosen size, and more on a large print so that no corner is far from a magnet. The pockets move to their best places whenever the number changes. Rubber or ferrite magnets are much weaker and need several times as many.

- **Default:** automatic
- **Values:** 1 to 12
