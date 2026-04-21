/**
 * Corporate Gifts Taxonomy — Google Apps Script backend
 *
 * Stores the full taxonomy tree as JSON in cell A1 of the sheet called "data".
 * Cell A2 holds a monotonically-increasing revision number used for optimistic
 * concurrency (clients include the revision they read; a write that doesn't
 * match is rejected so you don't silently overwrite a colleague's edit).
 *
 * Deploy this as a Web App:
 *   Extensions → Apps Script → paste this file into Code.gs → Deploy → New deployment
 *   Type: Web app
 *   Description: Corporate Gifts Taxonomy API
 *   Execute as: Me (your Google account)
 *   Who has access: Anyone            ← required so the static GitHub Pages site can call it
 *
 * Copy the deployment URL and paste it into the CLOUD_URL constant in index.html.
 */

const SHEET_NAME = 'data';
const CELL_DATA  = 'A1';
const CELL_REV   = 'A2';

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(CELL_DATA).setValue('');
    sh.getRange(CELL_REV).setValue(0);
  }
  return sh;
}

function readState_() {
  const sh = getSheet_();
  const raw = sh.getRange(CELL_DATA).getValue();
  const rev = Number(sh.getRange(CELL_REV).getValue()) || 0;
  let tree = null;
  if (raw && typeof raw === 'string') {
    try { tree = JSON.parse(raw); } catch (e) { tree = null; }
  }
  return { tree: tree, rev: rev };
}

function writeState_(tree, rev) {
  const sh = getSheet_();
  sh.getRange(CELL_DATA).setValue(JSON.stringify(tree));
  sh.getRange(CELL_REV).setValue(rev);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** GET — returns the current tree + revision. */
function doGet(e) {
  const state = readState_();
  return json_({ ok: true, rev: state.rev, tree: state.tree });
}

/**
 * POST — body is JSON { rev: <last-read rev>, tree: <new tree> }.
 * If rev matches the current sheet rev, we accept the write and bump rev.
 * If not, we return the current state so the client can resolve the conflict.
 * force=true in the body bypasses the version check (use sparingly).
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(5000);
  } catch (err) {
    return json_({ ok: false, error: 'Could not acquire lock; try again.' });
  }
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const incomingRev = Number(body.rev);
    const force = body.force === true;
    const tree = body.tree;
    if (!tree || !tree.name) {
      return json_({ ok: false, error: 'Missing or invalid tree.' });
    }

    const state = readState_();
    if (!force && incomingRev !== state.rev) {
      return json_({
        ok: false,
        conflict: true,
        error: 'Revision mismatch — the sheet was updated by someone else.',
        rev: state.rev,
        tree: state.tree
      });
    }

    const newRev = state.rev + 1;
    writeState_(tree, newRev);
    return json_({ ok: true, rev: newRev });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
