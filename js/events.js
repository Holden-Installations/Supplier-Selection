function wireEvents() {
  const root = document.getElementById("app");

  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;

    if (button.hasAttribute("data-refresh")) {
      loadBoard();
      return;
    }

    if (button.dataset.addQuote) {
      openQuotationEditor(button.dataset.addQuote);
      return;
    }

    if (button.dataset.removeQuote) {
      removeQuotation(button.dataset.quoteItem, button.dataset.removeQuote);
      return;
    }

    if (button.dataset.editQuote) {
      openQuotationEditor(button.dataset.quoteItem, button.dataset.editQuote);
      return;
    }

    if (button.dataset.selectQuote) {
      selectSupplier(button.dataset.quoteItem, button.dataset.selectQuote);
      return;
    }

    if (button.dataset.editBudget) {
      editBudgetCell(button);
      return;
    }

    if (button.dataset.editSubscope) {
      openSubscopeEditor(button.dataset.editSubscope);
      return;
    }

    if (button.dataset.addSubscope) {
      addSubscope(button.dataset.addSubscope);
      return;
    }

    if (button.dataset.quotations) {
      const id = button.dataset.quotations;

      if (state.expandedQuotations.has(id)) {
        state.expandedQuotations.delete(id);
      } else {
        state.expandedQuotations.add(id);
      }

      renderResults();
      return;
    }

    if (button.dataset.toggle) {
      const id = button.dataset.toggle;

      if (state.expanded.has(id)) {
        state.expanded.delete(id);
      } else {
        state.expanded.add(id);
      }

      renderResults();
      return;
    }

    if (button.dataset.item && state.contextBoard === BOARD_ID) {
      monday
        .execute("openItemCard", {
          itemId: Number(button.dataset.item),
        })
        .catch((error) => {
          AM.reportApiFailure(error);
        });
    }
  });

  root.addEventListener("change", (event) => {
    if (event.target.id === "projectFilter") {
      state.project = event.target.value;
    } else if (event.target.id === "statusFilter") {
      state.status = event.target.value;
    } else {
      return;
    }

    expandMatches();
    renderResults();
  });

  root.addEventListener("input", (event) => {
    if (event.target.id !== "searchBox") return;

    state.search = event.target.value;

    expandMatches();
    renderResults();
  });
}

function expandMatches() {
  state.expanded = new Set(visibleScopes().map(({ scope }) => scope.id));
}
