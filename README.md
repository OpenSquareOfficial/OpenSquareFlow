# Open Square Flow

**Plan. Focus. Achieve.**
A local-first productivity workspace by Open Square (Productivity & Utilities).

## What is in this release

Overview, tasks, projects, daily planner, goals with milestones, focus timer,
analytics, global search, light/dark/system themes and backup import/export.

Not included: accounts, cloud sync and multi-device sync. Data lives only in the
browser that created it. Use **Settings > Export data** to back it up or move it.

## Run it

No build step and no dependencies. Open `index.html`, or serve the folder:

    python3 -m http.server 8000

then visit http://localhost:8000.

## Deploy with GitHub Pages

1. Create a repository, for example `OpenSquareFlow`.
2. Choose **Add file > Upload files**, select every file in this folder and commit.
   All files sit at the top level, so no folders need to be created.
3. Open **Settings > Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`.
5. After a minute the site is at `https://<username>.github.io/OpenSquareFlow/`.

`.nojekyll` is a hidden file that some phone file pickers skip. The site works
without it.

## Files

| File | Purpose |
|---|---|
| `index.html` | Entry point and script order |
| `styles.css` | Design tokens, components, responsive rules |
| `store.js` | The only code that reads or writes storage; validation and migrations |
| `ui.js` | Escaping, dates, dialogs, toasts |
| `forms.js` | Create, edit and delete dialogs; task row |
| `timer.js` | Focus timer engine |
| `views-overview.js` | Overview |
| `views-work.js` | Tasks and projects |
| `views-plan.js` | Planner, goals and focus |
| `views-insights.js` | Analytics and settings |
| `app.js` | Navigation, routing, search, onboarding |
| `icons.js` | Lucide icons used by the app |

## Changing the data format

Stored data carries a `version` number. To change its shape, raise `VERSION` in
`store.js`, add a function to `migrations` that converts the previous version,
and update the matching validator in `clean`.

## Adding cloud sync later

All persistence goes through the `adapter` object in `store.js`
(`read`, `write`, `clear`). A sync layer can wrap it. Records already have stable
ids, and tasks carry `updatedAt`; other record types will need the same field
before conflicts can be resolved.

## Shortcuts

`n` new task, `/` or `Ctrl/⌘ + K` search, `Esc` close.

## Behaviour to know about

- The focus timer is based on a saved end time, so it stays accurate across pages,
  background tabs and reloads. If the browser is closed, the session is recorded
  when you next open the app; no alert can sound while it is closed.
- Planner blocks can be dragged with a mouse. On touch screens use the arrow
  buttons in the Schedule list, or edit the block.
