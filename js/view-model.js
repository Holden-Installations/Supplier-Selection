function scopeMetrics(scope) {
  const priced = scope.children.filter((c) => c.value != null);

  return {
    total: scope.children.length,
    assigned: scope.children.filter((c) => c.supplier).length,
    priced: priced.length,
    value: priced.length ? priced.reduce((sum, c) => sum + c.value, 0) : null,
  };
}

function visibleScopes() {
  const q = state.search.trim().toLowerCase();

  return state.scopes
    .filter(
      (scope) => state.project === "All" || scope.project === state.project,
    )
    .map((scope) => {
      const scopeMatch = scope.name.toLowerCase().includes(q);

      const children = scope.children.filter((child) => {
        const statusMatch =
          state.status === "All" ||
          (child.status || "Not recorded") === state.status;

        const searchMatch =
          scopeMatch ||
          child.name.toLowerCase().includes(q) ||
          child.supplier.toLowerCase().includes(q);

        return statusMatch && searchMatch;
      });

      return { scope, children };
    })
    .filter(
      ({ scope, children }) =>
        children.length > 0 ||
        (state.status === "All" &&
          scope.children.length === 0 &&
          scope.name.toLowerCase().includes(q)),
    );
}
