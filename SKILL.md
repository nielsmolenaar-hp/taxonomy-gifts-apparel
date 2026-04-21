---
name: gifts-taxonomy-manager
description: >
  Manage the Corporate Gifts Taxonomy — read, rename, add, move, delete, and link
  taxonomy nodes via the Apps Script API backing the GitHub-Pages editor. Use this
  skill when someone says "show the gifts taxonomy", "add X under Y", "rename X to Y",
  "delete X", "link X to /some-url", "move X under Z", "how many nodes under Drinkware",
  "export the taxonomy", "find duplicate nodes", "bulk-link nodes to their UK pages",
  or any variation of editing the Corporate Gifts category tree.
  Process: Sell Products (Ecommerce). Owner: Niels Molenaar.
compatibility: >
  Requires: mcp__workspace__web_fetch OR Bash (curl).
  Optional: None — the skill is self-contained via the Apps Script REST API.
---

# Corporate Gifts Taxonomy Manager

Manage the full Corporate Gifts category tree (463 nodes, 22 top-level branches, up
to 6 levels deep) directly from Claude. Changes push to the shared Google Sheet
backend and appear instantly in the editor at
https://<you>.github.io/<repo>/ on next load (or the Refresh button).

## Architecture

- **Data store:** Google Sheet — cell `A1` holds the full tree as JSON, cell `A2` holds a monotonic revision number.
- **API layer:** Google Apps Script web app (doGet / doPost with LockService and optimistic concurrency).
- **Frontend:** GitHub Pages static `index.html` — auto-syncs via the same API.
- **This skill:** Talks to the API to read and mutate the tree on the user's behalf.

## API Configuration

```
ENDPOINT: https://script.google.com/a/macros/helloprint.com/s/AKfycbzLcPHxLTEjkjoiZHRACnNIxWmcnGwnP_uNbS-C7d_GtOpKhhQ8d9gYvqS8RqMl2aza/exec
METHOD GET:  Returns { ok, rev, tree }
METHOD POST: Content-Type: text/plain (required — avoids CORS preflight)
             Body: { rev, tree, force? }
             Returns { ok, rev } on success, { conflict: true, rev, tree } if the
             sheet moved under you.
```

Store the endpoint once in a local variable at the start of the conversation and reuse it.

### Tree shape

Each node has exactly this shape:

```json
{
  "name": "Water Bottles",
  "url": "/printed-water-bottles",   // optional — strict Helloprint UK path only
  "children": [ /* nested nodes, possibly empty */ ]
}
```

Only the root has `name: "Corporate Gifts"` and no `url`. `url` must be either a relative
Helloprint UK path (starts with `/`) or an absolute `https://www.helloprint.co.uk/...` URL.

### Path convention

Refer to any node by a breadcrumb path using ` › ` (space, ›, space) as the separator:

```
Corporate Gifts › Drinkware › Bottles › Water Bottles › Sports
```

Path matching is case-insensitive; if a name is ambiguous at a level, ask the user to
disambiguate by its parent.

---

## Workflow

### Step 1: Classify intent

| Intent                          | Action                                              |
| ------------------------------- | --------------------------------------------------- |
| View / list nodes               | GET → pretty-print the subtree                      |
| Rename node                     | GET → mutate → POST                                 |
| Add child node                  | GET → push into `children` → POST                   |
| Add sibling                     | GET → insert at parent's `children` → POST          |
| Delete node                     | GET → confirm with user → splice → POST             |
| Set / change URL on a node      | GET → set `url` → POST                              |
| Clear URL on a node             | GET → delete `url` → POST                           |
| Move node                       | GET → cut + paste → POST                            |
| Bulk link (e.g. many URLs)      | GET → mutate many → POST                            |
| Find duplicates / orphans       | GET → walk tree → report (no write)                 |
| Count / stats                   | GET → walk → report (no write)                      |
| Export JSON                     | GET → print the tree (no write)                     |

### Step 2: Fetch current state

Always start by reading. Prefer `web_fetch`:

```
Tool: mcp__workspace__web_fetch
URL:  <ENDPOINT>
```

Curl fallback:

```bash
curl -sL "<ENDPOINT>"
```

Parse the JSON. Remember two things from the response: `rev` (need it for the next
write) and `tree` (the full current state).

### Step 3: Locate the node

Resolve the user's target to exact coordinates in the tree:

- If the user gave a path (`A › B › C`), walk `tree.children` level by level.
- If the user gave only a name, walk the whole tree; if there are multiple matches,
  show them as paths and ask which one.
- If nothing matches, list the closest candidates (Levenshtein / substring) and ask.

A reference walker in Python:

```python
def find_by_path(tree, path):
    parts = [p.strip() for p in path.split('›')]
    # root
    if parts[0].lower() != tree['name'].lower():
        return None
    node = tree
    for part in parts[1:]:
        nxt = next((c for c in node.get('children', []) if c['name'].lower() == part.lower()), None)
        if nxt is None:
            return None
        node = nxt
    return node

def find_all_by_name(tree, name, prefix=''):
    here = f"{prefix} › {tree['name']}" if prefix else tree['name']
    hits = [(tree, here)] if tree['name'].lower() == name.lower() else []
    for c in tree.get('children', []):
        hits.extend(find_all_by_name(c, name, here))
    return hits
```

### Step 4: Mutate in memory

All writes are whole-tree replacements, so build the new tree by deep-copying + editing
the old one. Small helpers:

```python
import copy

def clone(tree):
    return copy.deepcopy(tree)

def add_child(parent, child_name, url=None):
    child = {'name': child_name, 'children': []}
    if url: child['url'] = url
    parent['children'].append(child)
    return child

def rename(node, new_name):
    node['name'] = new_name

def set_url(node, url):
    if url: node['url'] = url
    else:   node.pop('url', None)

def delete_at(tree_or_parent, target_node):
    tree_or_parent['children'] = [c for c in tree_or_parent.get('children', []) if c is not target_node]

def move(tree, src_path, dst_parent_path):
    # parent of src
    src_parent_parts = src_path.split(' › ')[:-1]
    src_parent = find_by_path(tree, ' › '.join(src_parent_parts))
    src = find_by_path(tree, src_path)
    dst_parent = find_by_path(tree, dst_parent_path)
    if not (src_parent and src and dst_parent):
        raise ValueError('path not found')
    src_parent['children'] = [c for c in src_parent['children'] if c is not src]
    dst_parent['children'].append(src)
```

### Step 5: POST the new tree

Send the full new tree with the `rev` you read in Step 2:

```
Tool: mcp__workspace__web_fetch
URL: <ENDPOINT>
Method: POST
Headers: { "Content-Type": "text/plain" }
Body: {"rev": <rev>, "tree": <newTree>}
```

Curl fallback:

```bash
curl -sL -X POST "<ENDPOINT>" \
  -H "Content-Type: text/plain" \
  -d '{"rev": <rev>, "tree": <newTree>}'
```

On response:
- `{ ok: true, rev: N }` → success, remember the new rev for follow-ups.
- `{ conflict: true, rev, tree }` → someone else wrote between your GET and POST.
  Refetch, replay your change against the new tree, POST again. After one retry,
  if still in conflict, tell the user and stop.
- `{ ok: false, error: "..." }` → show the error; do NOT retry silently.

### Step 6: Confirm

Report in plain language what changed. Include the path(s) affected.

---

## Output Format

### Viewing the tree

Use indent-based ASCII with path breadcrumbs at the leaves that have a URL:

```
Corporate Gifts (463 nodes)
├── Drinkware
│   ├── Bottles
│   │   ├── Water Bottles → /printed-water-bottles
│   │   │   ├── Sports
│   │   │   ├── Stainless steel
│   │   │   └── Kids
│   │   └── ...
│   └── ...
├── Pens
│   ├── Cheap Pens → /basic-pens
│   └── ...
└── ...
```

For long subtrees, cap at the first ~30 lines and append `… (N more)`.

### Confirming a change

```
✅ Added 'Stainless steel' under
   Corporate Gifts › Drinkware › Bottles › Water Bottles

   New rev: 47 · sheet updated · editor will pick up on next sync.
```

### Reporting stats

```
📊 Corporate Gifts taxonomy — rev 47
   • 463 nodes total
   • 22 top-level branches
   • 79 nodes linked to a dedicated UK page
   • Deepest path: 6 levels (Drinkware › Bottles › Water Bottles › Sports › …)
```

---

## Common Recipes

### "Rename X to Y"
GET → find X (path or unique name) → `rename(node, 'Y')` → POST. If ambiguous, list candidates.

### "Add X under A › B › C"
GET → `find_by_path('A › B › C')` → `add_child(parent, 'X')` → POST.

### "Delete X" (or its subtree)
GET → find X → show what will be deleted (name + child count) → ask "Are you sure?" → on yes, `delete_at(parent, node)` → POST.

### "Link X to /some-path"
GET → find X → validate path starts with `/` or `https://www.helloprint.co.uk/` → `set_url(node, path)` → POST.

### "Move X under Y"
GET → `move(tree, 'path to X', 'path to Y')` → POST. Refuse if Y is a descendant of X.

### "Which nodes have no URL?"
GET → walk → list leaves (no children) with no `url` field. Do NOT write.

### "Bulk-link nodes to their UK pages"
Ask the user for the mapping (path → url) or accept a JSON blob. Build all changes
against one in-memory copy, then POST once. Report how many nodes were updated.

### "Find duplicates"
GET → walk → group by lower-cased name → report groups with 2+ occurrences, showing
each path.

---

## Guardrails

1. **Never delete without confirmation.** Always show the node name, its path, and
   how many descendants will be removed. Proceed only on explicit "yes".

2. **Always merge, never blank.** Writes replace the whole tree, so you MUST fetch
   the current tree first and edit it. Never send a tree you built from scratch,
   you will lose everyone else's work.

3. **Handle conflicts gracefully.** On `conflict: true`, refetch, replay, retry
   once. If it conflicts again, surface it and stop — don't create a loop.

4. **Don't invent nodes or URLs.** Only create what the user explicitly asked for.
   URLs in particular must be given by the user or confirmed — don't guess a path
   from the node name.

5. **Root name is sacred.** Never rename or delete the root `Corporate Gifts` node.

6. **URLs must be Helloprint UK.** Only accept relative paths starting with `/` or
   absolute URLs on `https://www.helloprint.co.uk/`. Reject anything else.

7. **Moves must not create cycles.** Refuse a move where the destination is inside
   the node being moved.

8. **Bulk changes get a preview.** If a single request touches more than 10 nodes,
   summarize the plan (first 10 + "… and N more") and confirm before POSTing.

---

## Error Handling

| Error                                   | What to do                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| API unreachable / timeout               | Tell the user. Suggest checking the Apps Script deployment is still active and "Who has access" is "Anyone". |
| `conflict: true` on POST                | Refetch + replay once. Only escalate after a second conflict.                               |
| Path not found                          | Show the candidates at each level where matching broke, ask the user to pick.               |
| Name ambiguous                          | List all paths matching that name and ask which one.                                        |
| User gives a malformed URL              | Explain the rule (Helloprint UK only, must start with `/` or `https://www.helloprint.co.uk/`) and ask to retry. |
| POST returns `ok: false`                | Show the error verbatim. Do not retry silently.                                             |

---

## Installation

1. Copy this folder (`skill/`) to `~/.claude/skills/gifts-taxonomy-manager/` (or
   to your Cowork user skills directory at
   `/sessions/<session>/mnt/.claude/skills/gifts-taxonomy-manager/`).
2. Edit `SKILL.md` and replace the placeholder on the `ENDPOINT:` line with your
   Apps Script Web App URL — the same one you pasted into `index.html`'s
   `CLOUD_URL`.
3. Trigger it with any phrase from the description, e.g. "show me the gifts
   taxonomy" or "rename 'Cheap Pens' to 'Budget Pens'".
