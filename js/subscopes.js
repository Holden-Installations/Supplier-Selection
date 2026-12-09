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


const SUBSCOPE_STATUSES = [
  "Not Started",
  "Awaiting Quotation",
  "Under Review",
  "Supplier Selected",
  "Order Placed",
  "Blocked",
];

async function readSubscopeForEdit(itemId) {
  const data = await queryMonday(`
    query {
      items(ids: [${JSON.stringify(String(itemId))}]) {
        id
        name
        board { id }
        parent_item {
          id
          board { id }
          subitems { id name }
        }
        updates(limit: 1) { id }
        column_values {
          id
          text
          value
          ... on BoardRelationValue {
            linked_item_ids
          }
          ... on FileValue {
            files { __typename }
          }
        }
      }
    }
  `);

  const item = data?.items?.[0];

  if (
    !item ||
    Number(item.board?.id) !== SUBITEM_BOARD_ID ||
    Number(item.parent_item?.board?.id) !== BOARD_ID
  ) {
    throw new Error("Invalid sub-scope record.");
  }

  return item;
}

function subscopeEditSnapshot(item) {
  return JSON.stringify({
    name: item.name,
    value: numOf(item, SUB_COLS.value),
    status: textOf(item, SUB_COLS.status),
  });
}

async function updateSubscope(itemId, values, original) {
  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const latest = await readSubscopeForEdit(itemId);

  if (subscopeEditSnapshot(latest) !== original) {
    throw new Error(
      "This sub-scope has changed. Close and reopen the editor."
    );
  }

  const name = values.name.trim();

  if (!name) {
    throw new Error("Enter a sub-scope name.");
  }

  if (
    latest.parent_item.subitems.some(
      (child) =>
        String(child.id) !== String(itemId) &&
        child.name.trim().toLowerCase() === name.toLowerCase()
    )
  ) {
    throw new Error("This sub-scope name already exists.");
  }

  if (
    values.value !== null &&
    (!Number.isFinite(values.value) || values.value < 0)
  ) {
    throw new Error("Enter a valid agreed value.");
  }

  if (
    values.status &&
    !SUBSCOPE_STATUSES.includes(values.status)
  ) {
    throw new Error("Invalid status.");
  }

  const columns = {};

  if (name !== latest.name) {
    columns.name = name;
  }

  if (values.value !== numOf(latest, SUB_COLS.value)) {
    columns[SUB_COLS.value] =
      values.value === null ? "" : String(values.value);
  }

  if (values.status !== textOf(latest, SUB_COLS.status)) {
    columns[SUB_COLS.status] = values.status
      ? { label: values.status }
      : null;
  }

  if (!Object.keys(columns).length) return;

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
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

  if (
    String(result?.change_multiple_column_values?.id) !==
    String(itemId)
  ) {
    throw new Error("Update was not confirmed.");
  }

  const saved = await readSubscopeForEdit(itemId);

  if (
    saved.name !== name ||
    numOf(saved, SUB_COLS.value) !== values.value ||
    textOf(saved, SUB_COLS.status) !== values.status
  ) {
    throw new Error("Unable to verify saved values. Refresh the board.");
  }
}

function subscopeArchiveBlockers(item) {
  const blockers = [];

  const status = textOf(item, SUB_COLS.status);

  if (status && status !== "Not Started") {
    blockers.push("Procurement has started");
  }

  if (textOf(item, SUB_COLS.value).trim()) {
    blockers.push("Agreed value");
  }

  if (textOf(item, "date0").trim()) {
    blockers.push("Recorded date");
  }

  const parsed = parseQuotationData(
    textOf(item, SUB_COLS.quotations)
  );

  if (
    parsed.error ||
    parsed.data?.quotations?.length ||
    parsed.data?.selectedQuoteId
  ) {
    blockers.push("Supplier quotations");
  }

  const relations = [
    [SUB_COLS.supplier, "Supplier connection"],
    ["board_relation_mm9p9v9y", "Material Order connections"],
  ];

  for (const [id, label] of relations) {
    const column = colOf(item, id);

    if (
      !Array.isArray(column.linked_item_ids) ||
      column.linked_item_ids.length
    ) {
      blockers.push(label);
    }
  }

  const fileColumns = [
    [SUB_COLS.quotationFiles, "Quotation files"],
    ["file_mm9pee7y", "Specification files"],
  ];

  for (const [id, label] of fileColumns) {
    const column = colOf(item, id);

    if (!Array.isArray(column.files) || column.files.length) {
      blockers.push(label);
    }
  }

  if (!Array.isArray(item.updates) || item.updates.length) {
    blockers.push("Existing updates");
  }

  return blockers;
}

async function archiveSubscope(itemId, original) {
  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const latest = await readSubscopeForEdit(itemId);

  if (subscopeEditSnapshot(latest) !== original) {
    throw new Error(
      "This sub-scope has changed. Reopen the editor."
    );
  }

  const blockers = subscopeArchiveBlockers(latest);

  if (blockers.length) {
    throw new Error(
      "Cannot archive: " + blockers.join(", ") + "."
    );
  }

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const result = await queryMonday(`
    mutation {
      archive_item(
        item_id: ${JSON.stringify(String(itemId))}
      ) {
        id
      }
    }
  `);

  if (String(result?.archive_item?.id) !== String(itemId)) {
    throw new Error("Archive was not confirmed.");
  }
}

async function openSubscopeEditor(itemId) {
  if (
    state.contextBoard !== BOARD_ID ||
    document.getElementById("subscopeEditor")
  ) {
    return;
  }

  const dialog = document.createElement("dialog");

  dialog.id = "subscopeEditor";
  dialog.className = "quotation-editor";
  dialog.innerHTML = "<p>Loading sub-scope...</p>";

  document.body.appendChild(dialog);

  dialog.addEventListener(
    "close",
    () => dialog.remove(),
    { once: true }
  );

  dialog.showModal();

  try {
    const item = await readSubscopeForEdit(itemId);

    if (!dialog.open) return;

    const original = subscopeEditSnapshot(item);
    const value = numOf(item, SUB_COLS.value);
    const status = textOf(item, SUB_COLS.status);

    const statuses = [
      "",
      ...new Set([
        ...SUBSCOPE_STATUSES,
        ...(status ? [status] : []),
      ]),
    ];

    dialog.innerHTML = `
      <form id="subscopeEditForm">

        <h2>Edit Sub-scope</h2>

        <label for="subscopeName">Sub-scope name</label>
        <input
          id="subscopeName"
          name="name"
          value="${esc(item.name)}"
          required
        >

        <label for="subscopeValue">Agreed value (€)</label>
        <input
          id="subscopeValue"
          name="value"
          type="number"
          min="0"
          step="0.01"
          value="${esc(value ?? "")}"
        >

        <label for="subscopeStatus">Status</label>
        <select id="subscopeStatus" name="status">
          ${statuses.map((s) => `
            <option value="${esc(s)}"
              ${s === status ? "selected" : ""}>
              ${esc(s || "Not recorded")}
            </option>
          `).join("")}
        </select>

        <p id="subscopeEditError" role="alert"
          style="color:#b8324a;margin:0"></p>

        <div class="editor-actions">

          <button type="button" id="archiveSubscope"
            style="color:#b8324a;margin-right:auto">
            Archive
          </button>

          <button type="button" id="cancelSubscopeEdit">
            Cancel
          </button>

          <button type="submit" class="primary-btn">
            Save Changes
          </button>

        </div>

      </form>
    `;

    const form = dialog.querySelector("form");
    const save = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelSubscopeEdit");
    const archive = dialog.querySelector("#archiveSubscope");
    const errorBox = dialog.querySelector("#subscopeEditError");

    let busy = false;
    let archiveArmed = false;

    function setBusy(value) {
      busy = value;
      save.disabled = value;
      archive.disabled = value;
      cancel.disabled = value;
    }

    cancel.onclick = () => dialog.close();

    dialog.addEventListener("cancel", (event) => {
      if (busy) event.preventDefault();
    });

    form.addEventListener("input", () => {
      archiveArmed = false;
      archive.textContent = "Archive";
      errorBox.textContent = "";
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (busy) return;

      setBusy(true);
      errorBox.textContent = "";

      try {
        const fields = new FormData(form);

        await updateSubscope(
          itemId,
          {
            name: String(fields.get("name")),
            value: fields.get("value") === ""
              ? null
              : Number(fields.get("value")),
            status: String(fields.get("status")),
          },
          original
        );

        dialog.close();

        await loadBoard();

        monday.execute("notice", {
          message: "Sub-scope updated.",
          type: "success",
        });
      } catch (error) {
        errorBox.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });

    archive.onclick = async () => {
      if (busy) return;

      if (!archiveArmed) {
        archiveArmed = true;
        archive.textContent = "Confirm Archive";
        errorBox.textContent =
          "Archive this empty sub-scope? Unsaved edits will be discarded. Click Confirm Archive to continue.";
        return;
      }

      setBusy(true);

      try {
        await archiveSubscope(itemId, original);

        dialog.close();

        await loadBoard();

        monday.execute("notice", {
          message: "Sub-scope archived.",
          type: "success",
        });
      } catch (error) {
        errorBox.textContent = error.message;
        archiveArmed = false;
        archive.textContent = "Archive";
      } finally {
        setBusy(false);
      }
    };

  } catch (error) {
    dialog.innerHTML = `
      <p>${esc(error.message)}</p>
      <button type="button">Close</button>
    `;

    dialog.querySelector("button").onclick = () => dialog.close();
  }
}
