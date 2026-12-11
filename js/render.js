function render() {
  const root = document.getElementById("app");

  if (state.contextBoard !== BOARD_ID) {
    root.innerHTML = `
      <div class="message">
        ${esc(
          state.error ||
            (state.contextBoard == null
              ? "Connecting to monday.com..."
              : "Open Supplier Selection on the Bulk Orders board."),
        )}
      </div>
    `;
    return;
  }

  const projects = ["All", ...new Set(state.scopes.map((s) => s.project))];

  const statuses = [
    "All",
    "Not Started",
    "Awaiting Quotation",
    "Under Review",
    "Supplier Selected",
    "Order Placed",
    "Blocked",
    "Not recorded",
  ];

  const options = (values, selected) =>
    values
      .map(
        (v) => `
    <option value="${esc(v)}"
      ${v === selected ? "selected" : ""}>
      ${esc(v)}
    </option>
  `,
      )
      .join("");

  const searchFocused = document.activeElement?.id === "searchBox";
  const caret = searchFocused ? document.activeElement.selectionStart : null;

  root.innerHTML = `
    <main class="register">
      <header class="toolbar">
        <h1>Supplier Selection</h1>

        <div class="filters">
          <select id="projectFilter" aria-label="Project">
            ${options(projects, state.project)}
          </select>

          <select id="statusFilter" aria-label="Sub-scope status">
            ${options(statuses, state.status)}
          </select>

          <input id="searchBox"
            aria-label="Search scopes and suppliers"
            placeholder="Search scopes or suppliers"
            value="${esc(state.search)}">

          <button data-refresh ${state.loading ? "disabled" : ""}>
            ${state.loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </header>

      ${
        state.error
          ? `<div class="error">${esc(state.error)}
           ${state.lastLoaded ? " — showing last loaded data." : ""}
           </div>`
          : ""
      }

      <div id="results"></div>

      <footer>
        ${esc(BUILD_VERSION)} · Board ${BOARD_ID}
        ${
          state.lastLoaded
            ? " · Updated " + esc(state.lastLoaded.toLocaleTimeString("en-IE"))
            : ""
        }
      </footer>
    </main>
  `;

  renderResults();

  if (searchFocused) {
    const input = document.getElementById("searchBox");
    input.focus();
    input.setSelectionRange(caret, caret);
  }
}

function renderResults() {
  const container = document.getElementById("results");
  if (!container) return;

  const scopes = visibleScopes();

  container.innerHTML = `
    <p class="result-count">${scopes.length} scopes shown</p>
    ${scopes.map(({ scope, children }) => scopeCard(scope, children)).join("")}

    ${
      !scopes.length
        ? `<div class="message">${
            state.loading ? "Loading scopes..." : "No matching scopes"
          }</div>`
        : ""
    }
  `;
}

function scopeCard(scope, children) {
  const metrics = scopeMetrics(scope);
  const expanded = state.expanded.has(scope.id);

  return `
    <section class="scope-card">
      <div class="scope-header">

        <button
          type="button"
          class="scope-name scope-toggle"
          data-toggle="${esc(scope.id)}"
          aria-expanded="${expanded}">
          ${expanded ? "▾" : "▸"} ${esc(scope.name)}
          <small>${esc(scope.project)}</small>
        </button>

        <span>
          <small>Due date</small>
          ${esc(fmtDate(scope.due))}
        </span>

        <span>
          <small>Suppliers assigned</small>
          ${metrics.assigned}/${metrics.total}
        </span>

        <button
          type="button"
          class="budget-cell"
          data-edit-budget="${esc(scope.id)}"
          title="Click to edit budget">
          <small>Budget</small>
          ${esc(money(scope.budget))}
        </button>

        <span>
          <small>Agreed value · ${metrics.priced}/${metrics.total}</small>
          ${esc(money(metrics.value))}
        </span>

        ${statusLabel(scope.status)}

      </div>

      ${
        expanded
          ? `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Sub-scope</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Agreed value</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${children.map(subScopeRow).join("")}

<tr>
  <td colspan="5">
    <div class="add-subscope">
      <input
        id="subscope-${esc(scope.id)}"
        placeholder="New sub-scope name"
        aria-label="New sub-scope name">
      <button
        class="add-subscope-btn"
        data-add-subscope="${esc(scope.id)}">
        + Add Sub-scope
      </button>
    </div>
  </td>
</tr>
            </tbody>
          </table>
        </div>
      `
          : ""
      }
    </section>
  `;
}

function subScopeRow(child) {
  const expanded = state.expandedQuotations.has(child.id);
  const count = child.quotationData?.quotations.length || 0;

  return `
    <tr>
     <td>
        <button
          type="button"
          class="scope-toggle"
          data-quotations="${esc(child.id)}"
          aria-expanded="${expanded}">
          ${expanded ? "▾" : "▸"} ${esc(child.name)}
          <small>${count} ${count === 1 ? "supplier" : "suppliers"}</small>
        </button>
      </td>

      <td class="${child.supplier ? "" : "muted"}">
        ${esc(child.supplier || "Unassigned")}
      </td>

      <td>${statusLabel(child.status)}</td>

      <td>${esc(money(child.value))}</td>

      <td>
        <div class="row-actions">
          <button
            class="quotation-toggle"
            data-quotations="${esc(child.id)}"
            aria-expanded="${expanded}">
            ${expanded ? "▾" : "▸"}
            Quotations (${count})
          </button>

          <button data-edit-subscope="${esc(child.id)}">
            Edit
          </button>
        </div>
      </td>
    </tr>

    ${
      expanded
        ? `
      <tr class="quotation-detail">
        <td colspan="5">
          ${quotationPanel(child)}
        </td>
      </tr>
    `
        : ""
    }
  `;
}

function statusLabel(status) {
  const label = status || "Not recorded";

  return `
    <span class="status" data-status="${esc(label)}">
      ${esc(label)}
    </span>
  `;
}
