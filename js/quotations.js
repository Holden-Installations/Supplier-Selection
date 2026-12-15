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
          "${SUB_COLS.supplier}",
          "${SUB_COLS.value}",
          "${SUB_COLS.status}"
        ]) {
          id
          text
          ... on BoardRelationValue {
            linked_items { id name }
            linked_item_ids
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
    throw new Error("Quotations have changed. Reopen the editor.");
  }

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const raw = JSON.stringify(data);

  if (raw.length > 2000) {
    throw new Error("Quotation storage limit exceeded.");
  }

  const columns = {
    [SUB_COLS.quotations]: { text: raw },
  };

  const currentStatus = textOf(latest, SUB_COLS.status);

  const selected = data.quotations.find((q) => q.id === data.selectedQuoteId);

  if (data.selectedQuoteId && !selected) {
    throw new Error("Selected quotation is invalid.");
  }

  const previous = parseQuotationData(latestRaw);

  if (previous.error) {
    throw new Error(previous.error);
  }

  const previousSelected = previous.data.quotations.find(
    (q) => q.id === previous.data.selectedQuoteId,
  );

  if (previousSelected && !selected) {
    throw new Error("Cannot remove the selected quotation.");
  }

  if (["Order Placed", "Blocked"].includes(currentStatus)) {
    const commercialFields = (q) =>
      JSON.stringify(
        q ? [q.id, q.supplierId, q.quotedValue, q.leadTimeDays] : null,
      );

    if (commercialFields(previousSelected) !== commercialFields(selected)) {
      throw new Error("Selected supplier information is locked.");
    }
  }

  if (selected) {
    if (
      !selected.supplierId ||
      !selected.quotationReceived ||
      !Number.isFinite(selected.quotedValue) ||
      selected.quotedValue < 0 ||
      !Number.isInteger(selected.leadTimeDays) ||
      selected.leadTimeDays < 0
    ) {
      throw new Error("Selected quotation is incomplete.");
    }

    const supplierId = Number(selected.supplierId);

    if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
      throw new Error("Invalid supplier identifier.");
    }

    if (!["Order Placed", "Blocked"].includes(currentStatus)) {
      columns[SUB_COLS.supplier] = {
        item_ids: [supplierId],
      };

      columns[SUB_COLS.value] = String(selected.quotedValue);

      columns[SUB_COLS.status] = {
        label: "Supplier Selected",
      };
    }
  } else {
    const linkedSuppliers = colOf(latest, SUB_COLS.supplier).linked_items;

    if (
      Array.isArray(linkedSuppliers) &&
      linkedSuppliers.length === 0 &&
      !["Order Placed", "Blocked"].includes(currentStatus)
    ) {
      let status = "Not Started";

      if (data.quotations.some((q) => q.quotationReceived)) {
        status = "Under Review";
      } else if (data.quotations.some((q) => q.rfqIssued)) {
        status = "Awaiting Quotation";
      }

      columns[SUB_COLS.status] = {
        label: status,
      };
    }
  }

  const result = await queryMonday(`
    mutation {
      change_multiple_column_values(
        board_id: ${SUBITEM_BOARD_ID}
        item_id: ${JSON.stringify(String(itemId))}
        column_values: ${JSON.stringify(JSON.stringify(columns))}
        create_labels_if_missing: false
      ) {
        id
      }
    }
  `);

  if (String(result?.change_multiple_column_values?.id) !== String(itemId)) {
    throw new Error("Quotation save was not confirmed.");
  }

  const saved = await fetchQuotationItem(itemId);

  if (textOf(saved, SUB_COLS.quotations) !== raw) {
    throw new Error("Unable to verify saved quotations.");
  }

  if (columns[SUB_COLS.supplier]) {
    const linked = colOf(saved, SUB_COLS.supplier).linked_items || [];

    if (
      linked.length !== 1 ||
      String(linked[0].id) !== String(selected.supplierId) ||
      numOf(saved, SUB_COLS.value) !== selected.quotedValue ||
      textOf(saved, SUB_COLS.status) !== "Supplier Selected"
    ) {
      throw new Error(
        "Unable to verify supplier selection. Refresh the board.",
      );
    }
  }
}

const selectingSuppliers = new Set();

async function selectSupplier(itemId, quoteId) {
  if (state.contextBoard !== BOARD_ID || selectingSuppliers.has(itemId)) {
    return;
  }

  selectingSuppliers.add(itemId);

  try {
    const item = await fetchQuotationItem(itemId);
    const raw = textOf(item, SUB_COLS.quotations);
    const parsed = parseQuotationData(raw);

    if (parsed.error) {
      throw new Error(parsed.error);
    }

    const data = parsed.data;
    const quote = data.quotations.find((q) => q.id === quoteId);

    if (!quote) {
      throw new Error("Quotation no longer exists.");
    }

    const status = textOf(item, SUB_COLS.status);

    if (["Order Placed", "Blocked"].includes(status)) {
      throw new Error("Supplier selection is locked for this sub-scope.");
    }

    if (quote.status !== "Received" || !quote.quotationReceived) {
      throw new Error("Receive the quotation before selecting a supplier.");
    }

    if (!Number.isFinite(quote.quotedValue) || quote.quotedValue < 0) {
      throw new Error("Enter a valid quotation value.");
    }

    if (!Number.isInteger(quote.leadTimeDays) || quote.leadTimeDays < 0) {
      throw new Error("Enter a valid lead time.");
    }

    const suppliers = await fetchSupplierRegister();

    const supplier = suppliers.find(
      (s) => String(s.id) === String(quote.supplierId),
    );

    if (!supplier) {
      throw new Error("Supplier no longer exists.");
    }

    const updated = {
      ...data,
      selectedQuoteId: quote.id,
      quotations: data.quotations.map((q) => ({
        ...q,
        status:
          q.id === quote.id
            ? "Selected"
            : q.quotationReceived
              ? "Received"
              : q.rfqIssued
                ? "Requested"
                : "Not Requested",
      })),
    };

    await saveQuotationData(itemId, updated, raw);

    await loadBoard();

    monday.execute("notice", {
      message: `${supplier.name} selected successfully.`,
      type: "success",
    });
  } catch (error) {
    AM.reportApiFailure(error);

    monday.execute("notice", {
      message: error.message || String(error),
      type: "error",
    });
  } finally {
    selectingSuppliers.delete(itemId);
  }
}
