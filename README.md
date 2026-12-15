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
Supplier Register `5100466671`. The app verifies that its current context is Bulk Orders before accessing or changing records. Bulk Orders (SS) `5101746025` is not a supported host.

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
`<link>` in `index.html` (currently `18`).

Release steps (handover document, Section 8.7.5):
1. Make the change on a branch and open a pull request.
2. Test it against a test board.
3. Merge; the pipeline deploys it to monday code as a new app version.
4. Tag the release and record it in the app version register (handover document, Section 9.3).

## Commercial GUI and data integrity (v21)

- Open the view on Bulk Orders `5109239190`. The old Bulk Orders (ss) board is not a supported write context.
- `js/commercial.js` extends the existing view, editors, data loaders and mutation guards. Its script must load after the quotation editor and before app startup. It supplies the active implementations of the overridden functions.
- Scope create/edit, archive of empty scopes, sub-scope create/rename/archive, supplier contacts, quotations, award amount, document upload/preview, material links and date display are available in the view. Archive guards prevent removal of records containing procurement history.
- One current quotation per supplier per sub-scope is supported. Quote documents are exclusive to a quotation; shared specifications can be associated with multiple quotes. Uploads are retained even if the editor is cancelled. Select documents explicitly after upload; they are not automatically attributed to a supplier.
- A quote remains distinct from the agreed award. Mark ordered records an order already placed; it does not issue a purchase order or create a Xero transaction.
- Decision dates use the existing Bulk Orders due-date column. Required order/PO/site dates are read from linked Material Orders (ss) `5100466517`. The newer Material Orders board `5109882295` has a different schema and is not substituted or migrated by this release. New links must match the material record's Project relation to the Bulk Orders project group title.
- Data remains on monday.com. The app uses the current user's monday SDK session and board permissions; no API token is embedded by this release. The board and required column schemas are verified before mutations. The existing monitoring integration is unchanged.
- Version-1 quotations remain in the existing long-text column. monday limits this field to 2,000 characters; writes above the limit, duplicate IDs, conflicting awards and unavailable documents are rejected rather than truncated. A larger quotation-storage design requires an approved board schema and migration.
- A local per-record lock and optimistic re-reads prevent most stale or duplicate UI writes. monday mutations do not provide a documented atomic compare-and-swap operation; simultaneous edits from different clients can still race. Re-read records after a verification error; do not blindly retry a write.
- For local validation (Node.js 22, no npm dependencies):

  ```sh
  node --test .github/tests/commercial.test.cjs
  node .github/tests/validate-static.cjs
  ```

  These checks exercise data contracts and mocked mutations, compile the JavaScript and validate the static deployment inputs. They do not authenticate to monday or exercise the live browser UI. The release requires acceptance testing on an approved test setup with the app's read/write scopes and the intended board access. The existing deployment workflow deploys a push to main; the local installer does not commit, push or deploy.
