const creatingSubscopes = new Set();

async function addSubscope(scopeId) {
  if (state.contextBoard !== BOARD_ID || creatingSubscopes.has(scopeId)) return;

  const scope = state.scopes.find((s) => s.id === scopeId);
  if (!scope) return;

  const input = document.getElementById(`subscope-${scopeId}`);
  const name = input?.value.trim();

  if (!name) {
    input?.focus();
    return;
  }

  if (
    scope.children.some(
      (c) => c.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    monday.execute("notice", {
      message: "This sub-scope already exists.",
      type: "error",
    });
    return;
  }

  creatingSubscopes.add(scopeId);

  try {
    const data = await queryMonday(`
      mutation {
        create_subitem(
          parent_item_id: ${JSON.stringify(scopeId)}
          item_name: ${JSON.stringify(name)}
        ) {
          id
          name
        }
      }
    `);

    if (!data?.create_subitem?.id) {
      throw new Error("Sub-scope creation was not confirmed.");
    }

    state.expanded.add(scopeId);

    await loadBoard();

    monday.execute("notice", {
      message: "Sub-scope created.",
      type: "success",
    });
  } catch (error) {
    AM.reportApiFailure(error);

    monday.execute("notice", {
      message: error.message,
      type: "error",
    });
  } finally {
    creatingSubscopes.delete(scopeId);
  }
}
