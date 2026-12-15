# Supplier Selection

A monday board view on Bulk Orders. The commercial team and QS see every scope with its due date, budget, agreed
value and status. They can create, edit and archive the sub-scopes of a scope, and record supplier quotations
(requested and received dates, quoted value, lead time, comments and quotation files).

| | |
|---|---|
| App ID | 11846662 |
| Hosted on | Bulk Orders (Supplier Selection view) |
| Used by | Commercial team and QS |

## Files

| File | What it holds |
|---|---|
| `index.html` | Page layout; loads the scripts below in order |
| `css/styles.css` | All styles |
| `js/monitoring.js` | Error monitoring: sends errors to the central Error Ingest workflow (loaded first) |
| `js/vendor/monday-sdk.js` | The monday SDK, bundled in the repo |
| `js/config.js` | Board IDs, column IDs (`SUB_COLS`) and the build version shown in the footer |
| `js/monday-api.js` | monday SDK connection, API version and monitoring set-up |
| `js/state.js` | App state |
| `js/utils.js` | HTML escaping and small helpers |
| `js/quotations.js` | Quotation data stored in the Quotations long-text column |
| `js/data-loader.js` | Queries that load scopes, sub-scopes and suppliers |
| `js/view-model.js` | Totals and figures per scope |
| `js/quotation-view.js` | Quotation panel |
| `js/render.js` | Page rendering |
| `js/scopes.js` | Scope budgets |
| `js/events.js` | Clicks and inputs |
| `js/subscopes.js` | Creating, editing and archiving sub-scopes |
| `js/quotation-editor.js` | Adding and editing quotations |
| `js/app.js` | Start-up (loaded last) |

The load order in `index.html` matters. All files share one scope, so a new top-level name must not reuse one
from another file.

## Boards

The board IDs are fixed in `js/config.js`: Bulk Orders `5109239190`, its sub-scopes board `5109239328` and the
Supplier Register `5100466671`. The app verifies its host board context before reading or writing records. Bulk Orders (SS) `5101746025` is not a supported host.

Quotations are saved as JSON in the long-text column set in `SUB_COLS.quotations` in `js/config.js`. Quotation text
is limited to 2,000 characters.

## monday.com API version

All monday.com calls use API version **2026-07**,
It is set once with `monday.setApiVersion("2026-07")` in `js/monday-api.js`.

To move to a newer API version, change that line, test on a test board, and release.

Note: `js/monday-api.js` uses Windows (CRLF) line endings; keep them when editing it.

## Deploying

Pushing to `main` deploys through `.github/workflows/deploy.yml`, which calls Holden's shared monday deploy
workflow (`Holden-Installations/shared-workflows`, `monday-deploy.yml`). Pull requests to `main` run it too, and
it can be started by hand from the Actions tab. It needs the `MONDAY_API_TOKEN` repository secret.

When you release, update `BUILD_VERSION` in `js/config.js`. When you change the CSS, bump the `?v=` stamp on its
`<link>` in `index.html` (currently `22`).

Release steps (handover document, Section 8.7.5):
1. Make the change on a branch and open a pull request.
2. Test it against a test board.
3. Merge; the pipeline deploys it to monday code as a new app version.
4. Tag the release and record it in the app version register (handover document, Section 9.3).

## v22 – Restricted commercial interface

This version uses `js/app.js` and `js/commercial-model.js` with the existing configuration, SDK, monitoring and utility modules. Earlier view/editor modules remain tracked but are no longer loaded. The board remains authoritative; the app holds only a temporary view of records.

- Scope names and booking due dates are read-only; scope budget, agreed amount and remaining budget are calculated from sub-scopes. The parent budget/status are reconciled on refresh and after changes. Incomplete budget allocations are marked. The existing EEMS03 Beam Encasements budget was allocated to its only child before release. Unallocated legacy parent budgets are not silently cleared on refresh.
- Users add, rename or archive unawarded sub-scopes, and edit sub-scope budgets. Archive retains quotations, files and updates; records with awards, linked material orders or locked/inconsistent data are protected.
- Suppliers are retrieved from the register, including primary and additional contacts. Only one current quote per supplier is allowed per sub-scope. Quote amount, lead time and dates are separate from the independent award amount. Selection/unselection is immediate; the default agreed amount is the quote amount. An award requires price and lead time, not a document or receipt date. Split awards are supported. Order Placed and Blocked lock award changes. Actual order placement is supplied by the existing downstream process, not by this app.
- Quotation files are explicitly associated with the intended supplier after upload. Specifications are shared by all suppliers in the sub-scope. The SDK upload and preview modals are used, not native item cards. Uploaded files remain on the sub-scope even if a quote is removed or an editor is cancelled. Unassigned files are visible.
- Scope status: all children ordered = Complete; some ordered = Partially Ordered; any blocked child = Blocked; otherwise any active child = In Progress; no active children = Not Started. Selection alone never completes a scope.
- The new numeric sub-scope budget column is `numeric_mma2avet`. The existing supplier relation `board_relation_mm9pdewb` must allow multiple suppliers and link to Supplier Register `5100466671`. Material Order relationships are read only for archive protection; no changes to them are made.
- Quotation data v2 supports an `agreedValue` on each quotation. Existing v1 records are converted in memory and written only on an explicit quotation edit or award action. Conflicts between quotation data, linked suppliers and the agreed amount block edits rather than overwrite legacy values. Existing v1-only clients cannot safely edit v2 data. Do not run old and new clients concurrently; reload all clients after release.
- The existing 2,000-character quotation column limit is enforced before write. Larger storage requires a separate data model change. Scope rollups and child writes are separate monday mutations, not a distributed transaction. Per-client serialization, re-reads, validation and verification reduce stale writes but cannot guarantee atomic writes across clients. If a parent rollup fails after a child was saved, refresh to reconcile and do not blindly repeat the original mutation.
- Node.js 22+ is required for local static validation and unit tests. No npm dependencies or build step are needed. Run `node --test .github/tests/commercial.test.cjs` and `node .github/tests/validate-static.cjs`. Live acceptance tests with the actual monday user permissions are still required.
