# Publish in ~10 minutes

This gives you a live, shared editor at `https://<you>.github.io/<repo>/` where every change is auto-saved to one Google Sheet that everyone shares.

You'll do three things:

1. **Set up the shared backend** — a Google Sheet + a tiny Apps Script web app.
2. **Paste the web app URL** into `index.html`.
3. **Push to GitHub and flip on Pages.**

---

## 1. Set up the shared backend (Google Sheet + Apps Script)

### 1a. Create the Sheet

- Go to <https://sheets.new>.
- Name it something like `Corporate Gifts Taxonomy`.
- Rename the first tab to `data` (lower-case). Not strictly required — the script will create it if missing — but tidier.

### 1b. Paste the Apps Script

- In the Sheet: **Extensions → Apps Script**.
- Select everything in the default `Code.gs` and delete it.
- Open `apps-script/Code.gs` from this repo, copy the whole file, paste it into the Apps Script editor.
- Save (⌘/Ctrl+S).

### 1c. Deploy as a web app

- **Deploy → New deployment**.
- Click the gear icon and choose **Web app**.
- Fill in:
  - **Description:** `Corporate Gifts Taxonomy API`
  - **Execute as:** `Me (<your-google-account>)`
  - **Who has access:** `Anyone` ← required so the static site can call it.
- Click **Deploy**.
- The first deploy asks you to authorize — approve the scopes (Sheets + execution). If Google shows the "unverified app" warning, click **Advanced → Go to ... (unsafe)** — this is your own script, it's fine.
- Copy the **Web app URL**. It looks like:

  ```
  https://script.google.com/macros/s/AKfycby...really-long-id.../exec
  ```

Keep that URL handy.

## 2. Paste the URL into `index.html`

In this folder, open `index.html` and search for:

```js
const CLOUD_URL = '';
```

Paste your web app URL between the quotes, save the file:

```js
const CLOUD_URL = 'https://script.google.com/macros/s/AKfycby.../exec';
```

Quick local sanity check: double-click `index.html`. The pill in the top-right of the header should say `Synced · rev 1` (or similar) after a moment. If it says `Local only (cloud unreachable)`, the URL is wrong or the deployment isn't set to `Anyone`.

## 3. Push to GitHub

### 3a. Create the repo

Go to <https://github.com/new>:

- **Owner:** your personal account
- **Repo name:** `corporate-gifts-taxonomy` (or whatever you like)
- **Visibility:** **Public** (required for free GitHub Pages)
- Do **not** tick "Initialize with README" (we already have one)
- **Create repository**

### 3b. Push this folder

Open a terminal in this folder (`gifts-taxonomy-repo`) and run — replacing `<you>` and `<repo>`:

```sh
git init -b main
git add .
git commit -m "Initial taxonomy editor with Sheet backend"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

If prompted for credentials, GitHub will open a browser window to sign you in.

### 3c. Enable GitHub Pages

On the repo page:

1. **Settings** → **Pages** (left sidebar)
2. **Source:** `Deploy from a branch`
3. **Branch:** `main`, folder `/ (root)`
4. **Save**

GitHub will show a green banner within ~30 seconds:

> Your site is live at `https://<you>.github.io/<repo>/`

Share that URL with the team. Everyone's edits flow into the same Google Sheet.

---

## Updating the code later

Tiny HTML/JS tweak? Just commit and push — Pages redeploys automatically within a minute.

```sh
git add index.html
git commit -m "Tweak UI"
git push
```

Changed the Apps Script? Then **you also need to redeploy the web app** (the deployment URL is tied to a specific version of the script):

1. Sheet → **Extensions → Apps Script**.
2. **Deploy → Manage deployments**.
3. Pencil icon on the active deployment → **Version: New version** → **Deploy**.
4. The URL stays the same, so `index.html` doesn't need to change.

## Troubleshooting

- **Pill says `Local only (cloud unreachable)`**
  - CLOUD_URL is blank, wrong, or the deployment's **Who has access** isn't `Anyone`.
- **Pill says `Save failed`**
  - Open the Apps Script editor → **Executions** to see the error. Usually a missed authorization — re-run Deploy → New version.
- **Someone's edit "disappeared"**
  - Two people saved at the exact same second and one got a conflict. The page offers to reload; accept, then re-apply the lost tweak. The revision counter guarantees nothing is silently overwritten.
- **Want to reset everything**
  - In the Sheet, clear cells `A1` and `A2` on the `data` tab. Next page load will re-seed from the `SEED` constant in `index.html`.
