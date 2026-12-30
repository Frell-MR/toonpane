# Contributing to ToonPane

Ideas, bug reports and pull requests are welcome. For larger changes, please open an issue first, so that nobody works in vain.

## Reporting a problem

Please include the browser, the changed settings and what you expected. A picture helps most, but attach it only if you have the rights to it.

## Ground rules

- **Language:** code, comments, interface and documentation are in English.
- **Privacy:** pictures stay on the device. No analytics, and no requests to other sites, except the 3MF that goes to Prusa after a click on **PrusaSlicer** or **EasyPrint**.
- **No build step:** `index.html` must keep working with a double click. Do not use ES modules or a CDN; [CONTEXT.md](CONTEXT.md) explains why.
- **Pictures:** only motifs you drew yourself or that are freely licensed. No well-known characters.

## License of contributions

ToonPane is licensed under `AGPL-3.0-only`. By contributing, you agree that your contribution is published under the same license.

- Start every new source file with the two license lines used in the other files.
- Take over code from other projects only if their license allows it under AGPL-3.0, and keep their copyright notice.
- `vendor/` and `fonts/` keep their own licenses. Do not add our license lines there.

## Changing the code

1. Read [CONTEXT.md](CONTEXT.md). It lists the traps, above all for the 3MF file.
2. Put the change where it belongs: one file, one job. The list is in the README. Calculations stay free of page access.
3. Run `node tests/core.test.cjs`. It takes up to a minute.
4. Open the page and check a line drawing and a colored picture in the 3D preview.
5. If the 3MF changes, open it in Bambu Studio and PrusaSlicer and check that one object lists all parts with their filament.
6. Add a line to [CHANGELOG.md](CHANGELOG.md). If a decision or a trap changes, update CONTEXT.md in the same step.

### Adding a setting

Add one entry to `js/options.js`. The control, the tooltip, the reset button and undo are created from it. Then run `node tools/settings-doc.cjs`, which updates `docs/settings.md`; the tests fail if it is out of date.

- Every setting needs a tooltip that says what it does and when to change it. The tests check that a tooltip exists and is longer than 50 characters.
- Use `when` to hide a setting while it has no effect.
- Choose the default so that a first print works without changes.
- If the value belongs to a single picture, add it to `PER_PICTURE` in `js/main.js`.

### Formatting

The code is formatted with [Prettier](https://prettier.io), using the settings in `.prettierrc.json`. `npx prettier@3 --write .` formats everything; nothing has to be installed in the project.

### Tests

Tests draw small pictures in code instead of loading files. A fixed bug gets a test that fails without the fix.

## Updating the included libraries

Nothing updates by itself, and nothing has to: the included versions keep working. Look at them before a release, or a few times a year.

- **manifold-3d:** `npm view manifold-3d version` shows the newest one. `npm pack manifold-3d && tar xzf manifold-3d-*.tgz && node tools/pack-manifold.cjs package` packs it. Then change the version in the README, run the tests and compare a print file with the old version.
- **Fonts:** replace them only if a glyph is missing or broken. They come from `@fontsource-variable/figtree` and `@fontsource-variable/grandstander`.
- **GitHub Actions:** Dependabot opens a pull request.
- **Bambu Studio, OrcaSlicer, PrusaSlicer:** after a larger update, check that a 3MF still opens as one object with one part per filament. The file relies on how each of them finds its model, see [CONTEXT.md](CONTEXT.md).

## Releasing a version

1. Set the number in `js/version.js` and in every `?v=` in `index.html`. The `?v=` makes browsers load the new files; the tests check that both match.
2. Complete the entry in CHANGELOG.md (the tests check that the version has one), written for users: what is better now, not which function changed.
3. Run the tests and do a test print if lines, heights or the 3MF changed.
4. Tag the version, for example `v0.1.15`. Every change on the main branch goes online by itself.

Bug fixes and small additions raise the last number, new abilities the middle one.

## The website

`.github/workflows/pages.yml` publishes the main branch on GitHub Pages while the repository is public. `tools/site.cjs` collects the files the app needs and puts the imprint into `imprint.html`.

Under Settings, "Pages", the source has to be "GitHub Actions". With "Deploy from a branch", the files would go online as they are in the repository, without the imprint.

Name and address are not part of the repository. They are stored as the secret `IMPRINT` under Settings, "Secrets and variables", "Actions": one line each for name, street, city, country and e-mail address, more lines are optional. Without the secret nothing is published. If you run your own version online, enter your own details; in many countries they are required.

To see the page as it goes online:

```bash
IMPRINT="$(printf 'Jane Doe\n1 Sample Street\n12345 Sample City\nGermany\njane@example.com')" node tools/site.cjs _site
```
