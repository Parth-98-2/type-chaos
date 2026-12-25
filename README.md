# TYPE CHAOS

A generative typography playground. Type any words, pick a style, and turn them into an experimental
poster you can randomize, tune, animate and export as a high-resolution PNG.

**Live demo: https://type-chaos-chi.vercel.app**

Everything is drawn on an HTML canvas in your browser. The fonts are bundled, and nothing you type is
sent to a server.

## The five styles

Each style has its own composition algorithms, not just its own colours.

| Style | Character | Layouts |
|---|---|---|
| **Swiss Editorial** | Modular grid, strong alignment, scale contrast | Flush, Axis, Stair, Scale |
| **Brutalist** | Type stretched into thick-bordered slabs and collisions | Stack, Slabs, Collide |
| **Kinetic** | Repetition, rotation and layering in rhythm | Cascade, Orbit, Tunnel, Echo |
| **Liquid** | Warped rows, rippling rings and spirals | Swell, Current, Rings, Spiral |
| **Glitch** | RGB separation, tearing, scanlines and noise | Tear, Feedback, Smear, Corrupt |

## Screenshots

The editor:

![The TYPE CHAOS editor, with style thumbnails on the left, the artwork in the centre and settings on the right](docs/editor.png)

One composition from each style, all set in the words "Type Chaos":

![Five posters side by side: Swiss Editorial, Brutalist, Kinetic, Liquid and Glitch](docs/styles.png)

## Features

- Live preview, with style thumbnails that show your own words
- Randomize the whole composition within ranges chosen to stay legible, or shuffle only the colours
- Controls that change with the style: columns, stretch, twist, distortion, RGB split and more
- Font, weight, size, spacing, rotation and letter case, with eight bundled typefaces
- Background, primary and accent colours, 18 palettes, and transparent backgrounds
- Looping motion for Kinetic, Liquid and Glitch
- Four formats: 4:5, 1:1, 9:16 and 16:9
- PNG export at 2x or 3x, containing only the artwork
- Undo and redo, and a layout that works on phones

### Keyboard

| Key | Action |
|---|---|
| `R` | Randomize |
| `C` | Shuffle colours |
| `1` to `5` | Switch style |
| `Space` | Play or pause motion |
| `E` | Export PNG |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |

Shortcuts are off while you are typing in a text field.

## Tech stack

React, TypeScript, Vite, plain CSS and the Canvas 2D API. Fonts come from
[Fontsource](https://fontsource.org). There are no other runtime dependencies.

## Run it locally

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+.

```
git clone https://github.com/Parth-98-2/type-chaos.git
cd type-chaos
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |

## How it fits together

- `src/engine/` draws and knows nothing about React. `renderArtwork` in `render.ts` serves the preview,
  the thumbnails and the export. Coordinates are logical units; only the scale differs.
- `src/engine/styles/` has one file per style: layouts, parameters, defaults and randomizer ranges.
  To add a style, write a `StyleDef`, add its id to `StyleId` in `types.ts` and register it in `styles/index.ts`.
- `src/state/project.ts` is the reducer, with undo history. Every random choice comes from a stored seed.
- `src/components/` is the interface.

## Deploy

The build is static: host the contents of `dist/` anywhere, at a domain root or in a subfolder.
`vercel.json` holds the settings for Vercel. Opening `index.html` straight from disk does not work.

## Known limitations

- Work is not saved between page loads.
- Phones always export at 2x.
- It needs a recent browser, roughly Safari 17 or Firefox 113 and later.

## License

Released under the [MIT License](LICENSE).
