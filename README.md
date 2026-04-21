# Corporate Gifts Taxonomy

An interactive, in-browser editor for Helloprint's Corporate Gifts category taxonomy — hosted on GitHub Pages, with a shared Google Sheet as the backend so everyone edits the same tree.

**Live site:** https://<your-username>.github.io/<repo-name>/

## What it does

- Renders 463 category nodes across 22 top-level branches, nested up to 6 levels deep.
- Lets anyone rename, add, reorder, or delete nodes directly in the browser.
- Links ~79 nodes to their dedicated Helloprint UK page when one exists (strict match — e.g. "Stainless steel" under Water Bottles gets no link because there's no dedicated stainless-steel water-bottle page on the store).
- Auto-saves to a shared Google Sheet via a tiny Apps Script web app, so everyone sees each other's edits.
- Falls back to `localStorage` if the cloud is unreachable, so you never lose local work.
- Uses a revision counter + Apps Script `LockService` for optimistic concurrency — if two people save at the same instant, the second is asked to reload.

## Architecture (1-minute version)

```
 Browser (index.html on GitHub Pages)
      │  fetch JSON  ▲
      │              │
      ▼              │
 Apps Script Web App (doGet / doPost)
      │              ▲
      ▼              │
 Google Sheet "data" tab
   A1 = JSON tree
   A2 = revision number
```

The page also caches the tree in `localStorage` so it still works if the Apps Script is slow or temporarily down.

## One-time setup

### 1. Create the Google Sheet

1. Create a new Google Sheet (any name — e.g. `Corporate Gifts Taxonomy`).
2. Rename the first tab to `data`. (The Apps Script will create it on first run if missing, but being explicit is cleaner.)

### 2. Paste the Apps Script

1. In the Sheet: **Extensions → Apps Script**.
2. Replace the default `Code.gs` with the contents of [`apps-script/Code.gs`](apps-script/Code.gs) from this repo.
3. Save (⌘/Ctrl+S).

### 3. Deploy as a web app

1. In the Apps Script editor: **Deploy → New deployment**.
2. Gear icon → **Web app**.
3. Settings:
   - **Description:** `Corporate Gifts Taxonomy API`
   - **Execute as:** `Me (your Google account)`
   - **Who has access:** `Anyone` ← required so the static GitHub Pages site can call it without auth.
4. Click **Deploy** → authorize when prompted.
5. Copy the **Web app URL** (looks like `https://script.google.com/macros/s/AKfy.../exec`).

### 4. Wire the URL into the page

1. Open `index.html` and find:
   ```js
   const CLOUD_URL = '';
   ```
2. Paste the web app URL between the quotes.
3. Save.

### 5. Push to GitHub and enable Pages

See [`PUBLISH.md`](PUBLISH.md) for the 3-minute git/Pages checklist.

## Updating the Apps Script later

If you change `apps-script/Code.gs`, you must redeploy for the changes to take effect:

- **Deploy → Manage deployments** → pencil icon on the active deployment → **Version: New version** → **Deploy**.
- The web app URL stays the same, so no client-side change is needed.

## Why a Sheet and not a "real" database?

- Zero infra, zero cost, zero ops — you probably already have Google Workspace.
- The Sheet itself is the audit log: cell A1 history shows every save.
- If you ever outgrow it, swap the backend for Cloudflare Workers + KV or Supabase; the client contract (`GET → {rev, tree}`, `POST {rev, tree} → {ok, rev}`) is tiny.

## Editing via Claude (optional)

There's a companion Claude skill in [`skill/SKILL.md`](skill/SKILL.md) — same pattern as the SEO Agent Manager. Drop it into `~/.claude/skills/gifts-taxonomy-manager/`, paste your Apps Script Web App URL into the `ENDPOINT:` line, and you can then say things like:

- "show me the gifts taxonomy"
- "add 'Stainless Steel' under Corporate Gifts › Drinkware › Bottles › Water Bottles"
- "rename 'Cheap Pens' to 'Budget Pens'"
- "link 'Sports' under Water Bottles to `/sports-water-bottles`"
- "move 'Cotton Totes' under 'Bags › Tote Bags'"
- "which nodes have no URL?"

Every change goes through the same Apps Script + revision-counter pipeline as the browser editor, so conflicts between a Claude edit and a teammate's browser edit are detected and resolved the same way.

## Keyboard shortcuts

- `Tab` — add a subcategory under the focused node
- `Shift+Enter` — add a sibling at the same level
- `Enter` — stop editing
- Search field — live-highlights matching nodes and expands their ancestors

## Local preview

No build step — just open `index.html` directly, or:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

Local previews hit the same Apps Script web app, so your edits sync to the shared Sheet from localhost too. If you'd prefer an offline preview, temporarily blank out `CLOUD_URL` and the page will use `localStorage` only.

## License

Internal tool for Helloprint. Keep private unless approved for public release.
