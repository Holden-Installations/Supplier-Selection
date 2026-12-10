async function readScopeBudget(scopeId) {
  const data = await queryMonday(`
    query {
      items(ids: [${JSON.stringify(String(scopeId))}]) {
        id
        board { id }
        parent_item { id }
        column_values(ids: ["${SCOPE_COLS.budget}"]) {
          id
          text
        }
      }
    }
  `);

  const item = data?.items?.[0];

  if (
    !item ||
    String(item.id) !== String(scopeId) ||
    Number(item.board?.id) !== BOARD_ID ||
    item.parent_item
  ) {
    throw new Error("Invalid scope record.");
  }

  return numOf(item, SCOPE_COLS.budget);
}

async function updateScopeBudget(scopeId, budget, original) {
  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  if (!Number.isFinite(budget) || budget < 0) {
    throw new Error("Enter a valid budget.");
  }

  const latest = await readScopeBudget(scopeId);

  if (latest !== original) {
    throw new Error("The budget has changed. Refresh and reopen the editor.");
  }

  if (budget === latest) return;

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const columns = {
    [SCOPE_COLS.budget]: String(budget),
  };

  const result = await queryMonday(`
    mutation {
      change_multiple_column_values(
        board_id: ${BOARD_ID}
        item_id: ${JSON.stringify(String(scopeId))}
        column_values: ${JSON.stringify(JSON.stringify(columns))}
      ) {
        id
      }
    }
  `);

  if (String(result?.change_multiple_column_values?.id) !== String(scopeId)) {
    throw new Error("Budget update was not confirmed.");
  }

  const saved = await readScopeBudget(scopeId);

  if (saved !== budget) {
    throw new Error("Unable to verify the saved budget. Refresh the board.");
  }
}

function openBudgetEditor(scopeId) {
  if (
    state.contextBoard !== BOARD_ID ||
    document.getElementById("budgetEditor")
  ) {
    return;
  }

  const scope = state.scopes.find((s) => s.id === String(scopeId));

  if (!scope) return;

  const original = scope.budget;
  const dialog = document.createElement("dialog");

  dialog.id = "budgetEditor";
  dialog.className = "quotation-editor";

  dialog.innerHTML = `
    <form id="budgetForm">

      <h2>Edit Scope Budget</h2>

      <p>${esc(scope.project)}</p>
      <h3>${esc(scope.name)}</h3>

      <label for="scopeBudget">
        Budget (€)
      </label>

      <input
        id="scopeBudget"
        name="budget"
        type="number"
        min="0"
        step="0.01"
        value="${esc(scope.budget ?? "")}"
        required
      >

      <p id="budgetError"
        role="alert"
        style="color:#b8324a;margin:0">
      </p>

      <div class="editor-actions">
        <button type="button" id="cancelBudget">
          Cancel
        </button>

        <button type="submit" class="primary-btn">
          Save Budget
        </button>
      </div>

    </form>
  `;

  document.body.appendChild(dialog);

  dialog.addEventListener("close", () => dialog.remove(), { once: true });

  const form = dialog.querySelector("form");
  const save = form.querySelector('[type="submit"]');
  const cancel = dialog.querySelector("#cancelBudget");
  const errorBox = dialog.querySelector("#budgetError");

  let busy = false;

  cancel.onclick = () => dialog.close();

  dialog.addEventListener("cancel", (event) => {
    if (busy) event.preventDefault();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (busy) return;

    busy = true;
    save.disabled = true;
    cancel.disabled = true;
    save.textContent = "Saving...";
    errorBox.textContent = "";

    try {
      const fields = new FormData(form);
      const budget = Number(fields.get("budget"));

      await updateScopeBudget(scopeId, budget, original);

      dialog.close();

      await loadBoard();

      monday.execute("notice", {
        message: "Scope budget updated.",
        type: "success",
      });
    } catch (error) {
      AM.reportApiFailure(error);
      errorBox.textContent = error.message;
    } finally {
      busy = false;
      save.disabled = false;
      cancel.disabled = false;
      save.textContent = "Save Budget";
    }
  });

  dialog.showModal();
}
