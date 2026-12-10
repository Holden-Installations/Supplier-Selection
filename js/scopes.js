const savingBudgets = new Set();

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

async function saveScopeBudget(scopeId, budget, original) {
  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Invalid board context.");
  }

  if (!Number.isFinite(budget) || budget < 0) {
    throw new Error("Enter a valid budget.");
  }

  const latest = await readScopeBudget(scopeId);

  if (latest !== original) {
    throw new Error("Budget has changed. Refresh the board.");
  }

  if (latest === budget) return;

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
    throw new Error("Unable to verify saved budget.");
  }
}

function editBudgetCell(button) {
  const scopeId = button.dataset.editBudget;

  if (state.contextBoard !== BOARD_ID || savingBudgets.has(scopeId)) {
    return;
  }

  const scope = state.scopes.find((s) => s.id === scopeId);

  if (!scope) return;

  const original = scope.budget;
  const wrapper = document.createElement("div");

  wrapper.className = "budget-cell editing";

  wrapper.innerHTML = `
    <small>Budget</small>
    <input
      type="number"
      min="0"
      step="0.01"
      required
      aria-label="Scope budget in euro"
      title="Enter to save. Escape to cancel."
      value="${esc(original ?? "")}"
    >
  `;

  button.replaceWith(wrapper);

  const input = wrapper.querySelector("input");

  input.focus();
  input.select();

  let finished = false;

  function cancel() {
    if (finished || savingBudgets.has(scopeId)) return;

    finished = true;
    wrapper.replaceWith(button);
  }

  async function save() {
    if (finished || savingBudgets.has(scopeId)) return;

    if (!input.checkValidity()) {
      input.reportValidity();
      return;
    }

    const budget = Number(input.value);

    savingBudgets.add(scopeId);
    input.disabled = true;

    try {
      await saveScopeBudget(scopeId, budget, original);

      scope.budget = budget;
      finished = true;

      renderResults();

      monday.execute("notice", {
        message: "Budget updated.",
        type: "success",
      });

      await loadBoard();
    } catch (error) {
      AM.reportApiFailure(error);

      monday.execute("notice", {
        message: error.message,
        type: "error",
      });
    } finally {
      savingBudgets.delete(scopeId);

      if (!finished && input.isConnected) {
        input.disabled = false;
        input.focus();
      }
    }
  }

  input.addEventListener("keydown", (event) => {
    event.stopPropagation();

    if (event.key === "Enter") {
      event.preventDefault();
      save();
    }

    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  });

  input.addEventListener("blur", () => {
    if (!savingBudgets.has(scopeId)) cancel();
  });
}
