const ITEM_FIELDS = `
  id
  name
  group { id title }
  column_values(
    ids: ${JSON.stringify(Object.values(SCOPE_COLS))}
  ) {
    id
    text
  }
  subitems {
    id
    name
    column_values(
      ids: ${JSON.stringify(Object.values(SUB_COLS))}
    ) {
      id
      text
      ... on BoardRelationValue {
  linked_items { id name }
  linked_item_ids
  display_value
}
... on FileValue {
  files {
    __typename
    ... on FileAssetValue {
      asset_id
      name
      asset { url }
    }
  }
}
    }
  }
`;

let requestInFlight = false;
let refreshPending = false;

async function queryMonday(query) {
  const res = await AM.wrapApiCall(monday.api(query));

  if (res?.errors?.length) {
    throw new Error(res.errors.map((e) => e.message).join("; "));
  }

  return res?.data;
}

async function fetchScopes() {
  const data = await queryMonday(`
    query {
      boards(ids: [${BOARD_ID}]) {
        id
        items_page(limit: 100) {
          cursor
          items { ${ITEM_FIELDS} }
        }
      }
    }
  `);

  const board = data?.boards?.[0];

  if (Number(board?.id) !== BOARD_ID) {
    throw new Error("Bulk Orders board could not be loaded.");
  }

  let page = board.items_page;
  if (!page) throw new Error("Missing board data.");

  const items = [...page.items];

  while (page.cursor) {
    const next = await queryMonday(`
      query {
        next_items_page(
          limit: 100,
          cursor: ${JSON.stringify(page.cursor)}
        ) {
          cursor
          items { ${ITEM_FIELDS} }
        }
      }
    `);

    page = next?.next_items_page;

    if (!page) throw new Error("Incomplete board data.");

    items.push(...page.items);
  }

  return items.map(scopeModel);
}

function scopeModel(item) {
  const project = item.group?.title || "Unassigned";
  const prefix = project + " - ";

  return {
    id: String(item.id),
    name: item.name.startsWith(prefix)
      ? item.name.slice(prefix.length)
      : item.name,
    project,
    projectId: String(item.group?.id || ""),
    due: textOf(item, SCOPE_COLS.due),
    budget: numOf(item, SCOPE_COLS.budget),
    status: textOf(item, SCOPE_COLS.status),
    children: (item.subitems || []).map(subScopeModel),
  };
}

function subScopeModel(item) {
  const supplierCol = colOf(item, SUB_COLS.supplier);

  const quotationRaw = textOf(item, SUB_COLS.quotations);
  const quotationData = parseQuotationData(quotationRaw);

  return {
    id: String(item.id),
    name: item.name,
    supplier:
      supplierCol.linked_items?.map((s) => s.name).join(", ") ||
      supplierCol.display_value ||
      "",
    value: numOf(item, SUB_COLS.value),
    status: textOf(item, SUB_COLS.status),
    quotationRaw,
    quotationData: quotationData.data,
    quotationError: quotationData.error,
    quotationFiles: quotationFilesOf(item),
    specificationFiles: quotationFilesOf(item, SUB_COLS.specificationFiles),
    supplierIds: (supplierCol.linked_items || []).map((s) => String(s.id)),
  };
}

async function loadBoard() {
  if (state.contextBoard !== BOARD_ID) return;

  if (requestInFlight) {
    refreshPending = true;
    return;
  }

  requestInFlight = true;
  state.loading = true;
  state.error = null;

  render();

  try {
    const scopes = await fetchScopes();

    if (state.contextBoard !== BOARD_ID) return;

    if (!state.lastLoaded && scopes.length) {
      state.expanded.add(scopes[0].id);
    }

    state.scopes = scopes;
    state.lastLoaded = new Date();
  } catch (error) {
    AM.reportLoadFailure(error, "Could not load Bulk Orders");
    state.error = error.message || String(error);
  } finally {
    requestInFlight = false;
    state.loading = false;

    render();

    if (refreshPending) {
      refreshPending = false;
      loadBoard();
    }
  }
}
