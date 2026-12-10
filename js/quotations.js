function emptyQuotationData() {
  return {
    version: 1,
    selectedQuoteId: null,
    quotations: [],
  };
}

function parseQuotationData(raw) {
  if (!raw?.trim()) {
    return {
      data: emptyQuotationData(),
      error: null,
    };
  }

  try {
    const data = JSON.parse(raw);

    if (data?.version !== 1 || !Array.isArray(data.quotations)) {
      throw new Error("Unsupported quotation data structure");
    }

    return { data, error: null };
  } catch (error) {
    return {
      data: null,
      error: error.message,
    };
  }
}

function quotationFilesOf(item, columnId = SUB_COLS.quotationFiles) {
  return (colOf(item, columnId).files || [])
    .filter((f) => f.__typename === "FileAssetValue")
    .map((f) => ({
      id: String(f.asset_id),
      name: f.name,
      url: f.asset?.url || "",
    }));
}

function quotationFileLink(file) {
  if (!file) return "File unavailable";

  if (!/^https:\/\//i.test(file.url)) {
    return esc(file.name);
  }

  return `<a href="${esc(file.url)}"
    target="_blank" rel="noopener noreferrer">
    ${esc(file.name)}
  </a>`;
}

async function fetchSupplierRegister() {
  const result = await queryMonday(`
    query {
      boards(ids: [${SUPPLIER_BOARD_ID}]) {
        items_page(limit: 100) {
          cursor
          items { id name }
        }
      }
    }
  `);

  let page = result?.boards?.[0]?.items_page;

  if (!page) throw new Error("Supplier Register unavailable.");

  const suppliers = [...page.items];

  while (page.cursor) {
    const next = await queryMonday(`
      query {
        next_items_page(
          limit: 100,
          cursor: ${JSON.stringify(page.cursor)}
        ) {
          cursor
          items { id name }
        }
      }
    `);

    page = next.next_items_page;
    suppliers.push(...page.items);
  }

  return suppliers.sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchQuotationItem(itemId) {
  const result = await queryMonday(`
    query {
      items(ids: [${JSON.stringify(itemId)}]) {
        id
        board { id }
        parent_item { id board { id } }
        column_values(ids: [
          "${SUB_COLS.quotations}",
          "${SUB_COLS.quotationFiles}",
          "${SUB_COLS.specificationFiles}",
          "${SUB_COLS.supplier}"
        ]) {
          id
          text
          ... on BoardRelationValue {
            linked_items { id name }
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
    }
  `);

  const item = result?.items?.[0];

  if (
    Number(item?.board?.id) !== SUBITEM_BOARD_ID ||
    Number(item?.parent_item?.board?.id) !== BOARD_ID
  ) {
    throw new Error("Invalid material record.");
  }

  return item;
}

async function saveQuotationData(itemId, data, originalRaw) {
  const latest = await fetchQuotationItem(itemId);
  const latestRaw = textOf(latest, SUB_COLS.quotations);

  if (latestRaw !== originalRaw) {
    throw new Error(
      "Quotations have changed. Reopen the editor before saving.",
    );
  }

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const raw = JSON.stringify(data);

  if (raw.length > 2000) {
    throw new Error("Quotation storage limit exceeded.");
  }

  const result = await queryMonday(`
    mutation {
      change_simple_column_value(
        board_id: ${SUBITEM_BOARD_ID}
        item_id: ${JSON.stringify(itemId)}
        column_id: "${SUB_COLS.quotations}"
        value: ${JSON.stringify(raw)}
      ) {
        id
      }
    }
  `);

  if (!result?.change_simple_column_value) {
    throw new Error("Quotation save was not confirmed.");
  }

  const saved = await fetchQuotationItem(itemId);

  if (textOf(saved, SUB_COLS.quotations) !== raw) {
    throw new Error(
      "Unable to verify saved quotations. Refresh before retrying.",
    );
  }
}
