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
    throw new Error("This sub-scope has changed. Reopen the editor.");
  }

  const name = values.name.trim();

  if (!name) {
    throw new Error("Enter a sub-scope name.");
  }

  if (
    latest.parent_item.subitems.some(
      (child) =>
        String(child.id) !== String(itemId) &&
        child.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new Error("This sub-scope name already exists.");
  }

  if (name === latest.name) return;

  if (state.contextBoard !== BOARD_ID) {
    throw new Error("Board context has changed.");
  }

  const result = await queryMonday(`
    mutation {
      change_multiple_column_values(
        board_id: ${SUBITEM_BOARD_ID}
        item_id: ${JSON.stringify(String(itemId))}
        column_values: ${JSON.stringify(JSON.stringify({ name }))}
      ) {
        id
      }
    }
  `);

  if (String(result?.change_multiple_column_values?.id) !== String(itemId)) {
    throw new Error("Name update was not confirmed.");
  }

  const saved = await readSubscopeForEdit(itemId);

  if (saved.name !== name) {
    throw new Error("Unable to verify saved name.");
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

  const parsed = parseQuotationData(textOf(item, SUB_COLS.quotations));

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
    throw new Error("This sub-scope has changed. Reopen the editor.");
  }

  const blockers = subscopeArchiveBlockers(latest);

  if (blockers.length) {
    throw new Error("Cannot archive: " + blockers.join(", ") + ".");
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

  dialog.addEventListener("close", () => dialog.remove(), { once: true });

  dialog.showModal();

  try {
    const item = await readSubscopeForEdit(itemId);

    if (!dialog.open) return;

    const original = subscopeEditSnapshot(item);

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

        <label>Specification files</label>

        <div id="subscopeSpecifications"></div>

        <button type="button" id="uploadSubscopeSpecification">
          + Attach Specification
        </button>

        <button type="button" id="refreshSubscopeSpecifications">
          Refresh Documents
        </button>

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
    const uploadSpecification = dialog.querySelector(
      "#uploadSubscopeSpecification",
    );

    const refreshSpecification = dialog.querySelector(
      "#refreshSubscopeSpecifications",
    );

    async function refreshSpecificationFiles() {
      const latest = await fetchQuotationItem(itemId);

      const files = quotationFilesOf(latest, SUB_COLS.specificationFiles);

      dialog.querySelector("#subscopeSpecifications").innerHTML = files.length
        ? files.map((file) => `<div>${quotationFileLink(file)}</div>`).join("")
        : '<p class="muted">No specification files.</p>';
    }

    uploadSpecification.onclick = () => {
      if (busy) return;

      errorBox.textContent = "";

      if (state.contextBoard !== BOARD_ID) {
        errorBox.textContent = "Board context has changed.";
        return;
      }

      monday
        .execute("triggerFilesUpload", {
          boardId: SUBITEM_BOARD_ID,
          itemId: Number(itemId),
          columnId: SUB_COLS.specificationFiles,
        })
        .then(() => {
          if (dialog.open && !busy) {
            return refreshSpecificationFiles();
          }
        })
        .catch((error) => {
          errorBox.textContent = error.message || String(error);
        });
    };

    refreshSpecification.onclick = async () => {
      if (busy) return;

      setBusy(true);
      errorBox.textContent = "";

      try {
        await refreshSpecificationFiles();
      } catch (error) {
        errorBox.textContent = error.message || String(error);
      } finally {
        setBusy(false);
      }
    };

    refreshSpecificationFiles().catch((error) => {
      errorBox.textContent = error.message || String(error);
    });

    function setBusy(value) {
      busy = value;
      save.disabled = value;
      archive.disabled = value;
      cancel.disabled = value;
      uploadSpecification.disabled = value;
      refreshSpecification.disabled = value;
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
          },
          original,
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
