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
Supplier Register `5100466671`. Because the board ID is fixed, the view shows the new Bulk Orders board even
when it is opened on Bulk Orders (SS) `5101746025`.

Quotations are saved as JSON in the long-text column set in `SUB_COLS.quotations` in `js/config.js`. Quotation text
is limited to 2,000 characters.

## monday.com API version

All monday.com calls use API version **2026-07**, the same as the n8n workflows (handover document, Section 9.1).
It is set once with `monday.setApiVersion("2026-07")` in `js/monday-api.js`.

To move to a newer API version, change that line, test on a test board, and release.

Note: `js/monday-api.js` uses Windows (CRLF) line endings; keep them when editing it.

## Deploying

Pushing to `main` deploys through `.github/workflows/deploy.yml`, which calls Holden's shared monday deploy
workflow (`Holden-Installations/shared-workflows`, `monday-deploy.yml`). Pull requests to `main` run it too, and
it can be started by hand from the Actions tab. It needs the `MONDAY_API_TOKEN` repository secret.

When you release, update `BUILD_VERSION` in `js/config.js`. When you change the CSS, bump the `?v=` stamp on its
`<link>` in `index.html` (currently `17`).

Release steps (handover document, Section 8.7.5):
1. Make the change on a branch and open a pull request.
2. Test it against a test board.
3. Merge; the pipeline deploys it to monday code as a new app version.
4. Tag the release and record it in the app version register (handover document, Section 9.3).
