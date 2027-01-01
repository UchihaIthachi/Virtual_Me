# The room

The second place in Virtual Me, beside the studio. A cut-away bedroom where everything can be used without leaving the page. State of 1 Jan 2027.

Open it with the Studio | Room control, `?place=room`, or by asking the assistant ("show me your room").

## What a visitor can do

| Thing | What happens | Code |
|---|---|---|
| Three monitors | The camera moves up to the monitor and a working desktop runs on its glass: icons, start menu with search, taskbar, windows that move, resize, snap, minimise and maximise. Apps: Browser (my own site, in an iframe), Files, Projects, Open source, Resume (PDF), Terminal, Monitor (live status). | `components/Desk.jsx`, `DeskIcons.jsx`, `lib/deskShell.js`, `lib/screenFit.js` |
| Bookshelf | Seven books to drag off the shelf and read, each a different kind (memoir, ledger, field notes, blueprint, pocket guide, notebook, manga). Pages bend as they turn and follow the pointer. Links in a book open on the room's computer. | `components/Shelf.jsx`, `ShelfTools.jsx`, `lib/books.js`, `lib/bookPaint.js` |
| PC tower | A look inside: each part stands for tools I work with. The lights' colour can be changed. | `PcParts` in `Bedroom.jsx`, `PcTools` in `ShelfTools.jsx`, `PARTS` in `lib/books.js` |
| Whiteboard | Draw on it (colours, pen sizes, rubber, wipe). Kept in the browser. | `Whiteboard` in `Bedroom.jsx` |
| Projector | The small hologram is the assistant. Clicking it enters the studio. | `lib/hologram.js`, `Holo.jsx` |
| Lamp, window | Lights on/off, day/night. | `Spot`s in `Bedroom.jsx` |
| Guided tour | Six stops with a caption and a "try it" button each. | `lib/tour.js`, `components/RoomTour.jsx` |
| Wall clock | The real time in Colombo. | `WallClock` in `Bedroom.jsx` |

Other ways in: the side panel (six tiles), a dock along the bottom on phones, and keys on a computer: `1`–`6` open the things, `T` the tour, `L` lights, `N` day/night, `Esc` steps back.

## How it is built

- **One store.** `lib/place.js` holds everything (place, what is open, the tour stop, the book and its page, lights). Only one thing is open at a time: opening one closes the others (`AWAY`). Chat commands go through `apply()`, which accepts a fixed list of actions only.
- **The avatar never moves.** The room is drawn large around the spot where the avatar stands, so it looks like a small hologram on the desk.
- **The desktop is ordinary page content laid on the glass.** `OnGlass` (in `Bedroom.jsx`) projects the monitor's four corners every frame and sets a CSS `matrix3d` on the desktop element; at rest it snaps to whole pixels so text is sharp (`lib/screenFit.js`). Links are real links and the keyboard works.
- **One desktop, not two.** While nobody uses a monitor, it shows a canvas picture of the same desktop (`lib/deskPaint.js`: wallpaper, icons, taskbar, clock, the window it starts with), drawn at the size the real one has. The real one fades in over it.
- **Books are drawn, not modelled.** Covers, spines and pages are canvases (`lib/bookPaint.js`); a page is a strip of quads bent on the CPU. Page pictures are made one per frame, shortly before they are needed, and freed when the book goes back.
- **Camera.** Every move inside the room eases in and out (`glide` in `Experience.jsx`), and a longer way takes a little longer. When the visitor is idle the room sways about two degrees; any input stops it.
- **Loading.** The room's code and model load only when the room is opened. `PlaceLoader.jsx` covers the swap between the places; `index.html` has the first-load cover.

## Numbers (room overview, measured in the debug readout, `?debug`)

| | Before 1 Jan 2027 | Now |
|---|---|---|
| Draw calls | 251 | about 132 |
| Triangles | 200,000 | about 103,000 |
| Bookshelf view, draw calls | 152 | about 60 |

`room.glb` is 1.6 MB. The bed sheets were over 60% of the room's triangles and were simplified (meshoptimizer, error 0.002); nothing else in the model was touched.

## Tests

`cd Frontend && node --test tests/*.mjs` (27 tests): the store (`place.test.mjs`), the terminal (`deskShell.test.mjs`), fitting the desktop to the glass (`screenFit.test.mjs`), the books, the PC parts and the tour (`books.test.mjs`).

Checked in a browser on a machine without a graphics card: computer and phone sizes, no page errors, no sideways scroll, memory flat after opening all seven books. **Not measured:** the frame rate on a real graphics card and on real phones.

## Content rules

- Everything written in the books and on the desktop is already public on the portfolio. Nothing private about my employer goes in.
- The room model is "Low Poly Isometric Room" by amurin (CC BY 4.0), modified. The credit is in the room panel and in `public/models/ROOM-CREDITS.txt`.

## Ideas not built

- The window looking out onto the portfolio's island.
- The browser's Back button stepping between the places.
- Focus returning to the thing that was clicked when a panel closes.
