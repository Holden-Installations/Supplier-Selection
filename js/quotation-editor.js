function isProtectedQuotation(item, data, quote) {
  const suppliers = colOf(item, SUB_COLS.supplier).linked_items;

  if (!Array.isArray(suppliers)) {
    throw new Error("Unable to verify assigned suppliers.");
  }

  return (
    data.selectedQuoteId === quote.id ||
    quote.status === "Selected" ||
    suppliers.some((s) => String(s.id) === String(quote.supplierId))
  );
}

function documentOptions(files, name, selected, assigned) {
  if (!files.length) {
    return '<p class="muted">No files uploaded.</p>';
  }

  return files
    .map(
      (f) => `
    <label class="file-option">
      <input type="checkbox"
        name="${esc(name)}"
        value="${esc(f.id)}"
        ${selected.has(f.id) ? "checked" : ""}
        ${assigned.has(f.id) ? "disabled" : ""}>
      ${esc(f.name)}
      ${assigned.has(f.id) ? " — already assigned" : ""}
    </label>
  `,
    )
    .join("");
}

async function openQuotationEditor(itemId, quoteId = null) {
  if (document.getElementById("quotationEditor")) return;

  const dialog = document.createElement("dialog");

  dialog.id = "quotationEditor";
  dialog.className = "quotation-editor";
  dialog.innerHTML = "<p>Loading suppliers and documents...</p>";

  document.body.appendChild(dialog);

  dialog.addEventListener("close", () => dialog.remove(), {
    once: true,
  });

  dialog.showModal();

  try {
    const [item, suppliers] = await Promise.all([
      fetchQuotationItem(itemId),
      fetchSupplierRegister(),
    ]);

    if (!dialog.open) return;

    const raw = textOf(item, SUB_COLS.quotations);
    const parsed = parseQuotationData(raw);

    if (parsed.error) throw new Error(parsed.error);

    const data = parsed.data;

    const existing = data.quotations.find((q) => q.id === quoteId);

    if (quoteId && !existing) {
      throw new Error("Quotation no longer exists.");
    }

    const quote = existing || {
      supplierId: "",
      rfqIssued: "",
      quotationReceived: "",
      quotedValue: null,
      leadTimeDays: null,
      comments: "",
      assetIds: [],
      specificationAssetIds: [],
    };

    const otherQuotes = data.quotations.filter((q) => q.id !== quoteId);

    const usedSuppliers = new Set(otherQuotes.map((q) => String(q.supplierId)));

    const assignedQuotes = new Set(
      otherQuotes.flatMap((q) => (q.assetIds || []).map(String)),
    );

    // Specifications are scope documents and may be shared by suppliers.
    const assignedSpecs = new Set();

    dialog.innerHTML = `
      <form id="quotationForm">

        <h2>${existing ? "Edit Quotation" : "Add Supplier"}</h2>

        <label>Supplier</label>

        <select name="supplier" required>
          <option value="">Select supplier</option>

          ${suppliers
            .map(
              (s) => `
            <option value="${esc(s.id)}"
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}
              ${
                usedSuppliers.has(String(s.id)) &&
                String(s.id) !== String(quote.supplierId)
                  ? "disabled"
                  : ""
              }>
              ${esc(s.name)}
            </option>
          `,
            )
            .join("")}

        </select>

        <div class="quotation-fields">

          <label>
            RFQ Issued
            <input type="date" name="rfq"
              value="${esc(quote.rfqIssued || "")}">
          </label>

          <label>
            Quotation Received
            <input type="date" name="received"
              value="${esc(quote.quotationReceived || "")}">
          </label>

          <label>
            Quoted Value (€)
            <input type="number" name="value"
              min="0" step="0.01"
              value="${esc(quote.quotedValue ?? "")}">
          </label>

          <label>
            Lead Time (Days)
            <input type="number" name="lead"
              min="0" step="1"
              value="${esc(quote.leadTimeDays ?? "")}">
          </label>

        </div>

        <label>Commercial Comments</label>

        <textarea name="comments" rows="3"
          maxlength="250">${esc(quote.comments || "")}</textarea>

        <div class="document-header">
          <h3>Quotation Files</h3>

          <button type="button" id="uploadQuotation">
            + Upload Quotation
          </button>
        </div>

        <div id="quotationFiles"></div>

        <div class="document-header">
          <h3>Specification Files</h3>

          <button type="button" id="uploadSpecification">
            + Upload Specification
          </button>
        </div>

        <div id="specificationFiles"></div>

        <button type="button" id="refreshDocuments">
          Refresh Documents
        </button>

        <p class="muted">
          Select the documents to associate with this supplier explicitly. Refresh Documents after uploading if needed.
        </p>

        <p id="quotationSaveError" role="alert"></p>

        <div class="editor-actions">

          <button type="button" id="cancelQuotation">
            Cancel
          </button>

          <button type="submit" class="primary-btn">
            Save Quotation
          </button>

        </div>

      </form>
    `;

    commercialAttachContacts(dialog, suppliers);
    const form = dialog.querySelector("form");
    const errorBox = dialog.querySelector("#quotationSaveError");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

    function setBusy(busy) {
      form.querySelectorAll("button").forEach((button) => {
        button.disabled = busy;
      });
    }

    function renderDocuments(latest, quoteIds, specIds) {
      dialog.querySelector("#quotationFiles").innerHTML = documentOptions(
        quotationFilesOf(latest),
        "assets",
        new Set(quoteIds.map(String)),
        assignedQuotes,
      );

      dialog.querySelector("#specificationFiles").innerHTML = documentOptions(
        quotationFilesOf(latest, SUB_COLS.specificationFiles),
        "specAssets",
        new Set(specIds.map(String)),
        assignedSpecs,
      );
    }

    renderDocuments(
      item,
      quote.assetIds || [],
      quote.specificationAssetIds || [],
    );

    const pendingUploads = new Map();

    let documentRefresh = Promise.resolve();
    let openingUpload = false;

    function refreshDocuments() {
      const next = documentRefresh
        .catch(() => {})
        .then(async () => {
          const latest = await fetchQuotationItem(itemId);

          if (textOf(latest, SUB_COLS.quotations) !== raw) {
            throw new Error("Quotations have changed. Reopen the editor.");
          }

          const fields = new FormData(form);

          const quoteIds = new Set(fields.getAll("assets"));
          const specIds = new Set(fields.getAll("specAssets"));

          const columns = [
            {
              id: SUB_COLS.quotationFiles,
              selected: quoteIds,
              assigned: assignedQuotes,
            },
            {
              id: SUB_COLS.specificationFiles,
              selected: specIds,
              assigned: assignedSpecs,
            },
          ];

          for (const column of columns) {
            const knownFiles = pendingUploads.get(column.id);

            if (!knownFiles) continue;

            const files = quotationFilesOf(latest, column.id);

            for (const file of files) {
              // Do not attribute uploads automatically: another user may have uploaded them.
              knownFiles.add(file.id);
            }
          }

          if (dialog.open) {
            renderDocuments(latest, [...quoteIds], [...specIds]);
          }

          return latest;
        });

      documentRefresh = next;

      return next;
    }
    let documentRefreshTimer;

    const unsubscribeDocuments = monday.listen("events", ({ data }) => {
      if (
        !dialog.open ||
        submit.disabled ||
        !pendingUploads.size ||
        data?.type !== "change_column_value" ||
        String(data.itemId) !== String(itemId)
      ) {
        return;
      }

      clearTimeout(documentRefreshTimer);

      documentRefreshTimer = setTimeout(() => {
        refreshDocuments().catch((error) => {
          errorBox.textContent = error.message;
        });
      }, 750);
    });

    dialog.addEventListener(
      "close",
      () => {
        clearTimeout(documentRefreshTimer);
        if (typeof unsubscribeDocuments === "function") unsubscribeDocuments();
      },
      { once: true },
    );

    async function uploadDocuments(columnId) {
      if (submit.disabled || openingUpload) return;

      errorBox.textContent = "";
      openingUpload = true;
      setBusy(true);

      try {
        if (state.contextBoard !== BOARD_ID) {
          throw new Error("Board context has changed.");
        }

        const latest = await refreshDocuments();

        if (!dialog.open) return;

        const existingFiles = quotationFilesOf(latest, columnId);

        pendingUploads.set(
          columnId,
          new Set(existingFiles.map((file) => file.id)),
        );

        await monday
          .execute("triggerFilesUpload", {
            boardId: SUBITEM_BOARD_ID,
            itemId: Number(itemId),
            columnId,
          })
          .then(() => {
            if (dialog.open) {
              return refreshDocuments();
            }
          })
          .catch((error) => {
            errorBox.textContent = error.message || String(error);
          });
      } catch (error) {
        errorBox.textContent = error.message || String(error);
      } finally {
        openingUpload = false;
        setBusy(false);
      }
    }

    dialog.querySelector("#uploadQuotation").onclick = () =>
      uploadDocuments(SUB_COLS.quotationFiles);

    dialog.querySelector("#uploadSpecification").onclick = () =>
      uploadDocuments(SUB_COLS.specificationFiles);

    dialog.querySelector("#refreshDocuments").onclick = async () => {
      setBusy(true);
      errorBox.textContent = "";

      try {
        await refreshDocuments();
      } catch (error) {
        errorBox.textContent = error.message;
      } finally {
        setBusy(false);
      }
    };

    cancel.onclick = () => dialog.close();

    dialog.addEventListener("cancel", (event) => {
      if (submit.disabled) event.preventDefault();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (submit.disabled) return;

      setBusy(true);
      errorBox.textContent = "";

      try {
        await refreshDocuments();

        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) {
          throw new Error("Select a supplier.");
        }

        const supplierChanged =
          !existing || String(existing.supplierId) !== String(supplier.id);

        if (supplierChanged && usedSuppliers.has(String(supplier.id))) {
          throw new Error("Supplier already exists.");
        }

        const latest = await fetchQuotationItem(itemId);

        if (
          existing &&
          supplierChanged &&
          isProtectedQuotation(latest, data, existing)
        ) {
          throw new Error("Cannot replace a selected supplier.");
        }

        const assetIds = fields.getAll("assets");
        const specificationAssetIds = fields.getAll("specAssets");

        const latestQuotes = quotationFilesOf(latest);

        const latestSpecs = quotationFilesOf(
          latest,
          SUB_COLS.specificationFiles,
        );

        if (
          assetIds.some((id) => !latestQuotes.some((f) => f.id === id)) ||
          specificationAssetIds.some(
            (id) => !latestSpecs.some((f) => f.id === id),
          )
        ) {
          throw new Error("Documents have changed. Refresh documents.");
        }

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;

        const next = {
          ...quote,
          id: existing?.id || crypto.randomUUID(),
          supplierId: String(supplier.id),
          supplierName: supplier.name,
          rfqIssued: rfq,
          quotationReceived: received,
          quotedValue:
            fields.get("value") === "" ? null : Number(fields.get("value")),
          leadTimeDays:
            fields.get("lead") === "" ? null : Number(fields.get("lead")),
          comments: fields.get("comments").trim(),
          assetIds,
          specificationAssetIds,
          status:
            existing?.status === "Selected"
              ? "Selected"
              : received
                ? "Received"
                : rfq
                  ? "Requested"
                  : "Not Requested",
        };

        if (!specificationAssetIds.length) {
          delete next.specificationAssetIds;
        }

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw, commercialAwardSnapshot(item));

        dialog.close();
        await loadBoard();
      } catch (error) {
        errorBox.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });
  } catch (error) {
    dialog.innerHTML = `
      <p>${esc(error.message)}</p>
      <button type="button">Close</button>
    `;

    dialog.querySelector("button").onclick = () => dialog.close();
  }
}

async function removeQuotation(itemId, quoteId) {
  if (document.getElementById("quotationEditor")) return;

  const dialog = document.createElement("dialog");

  dialog.id = "quotationEditor";
  dialog.className = "quotation-editor";
  dialog.innerHTML = "<p>Loading quotation...</p>";

  document.body.appendChild(dialog);

  dialog.addEventListener("close", () => dialog.remove(), {
    once: true,
  });

  dialog.showModal();

  try {
    const item = await fetchQuotationItem(itemId);
    if (!dialog.open) return;

    const raw = textOf(item, SUB_COLS.quotations);
    const parsed = parseQuotationData(raw);

    if (parsed.error) throw new Error(parsed.error);

    const data = parsed.data;
    const quote = data.quotations.find((q) => q.id === quoteId);

    if (!quote) {
      throw new Error("Quotation no longer exists.");
    }

    if (isProtectedQuotation(item, data, quote)) {
      throw new Error("Cannot remove the selected supplier.");
    }

    dialog.innerHTML = `
      <form>
        <h2>Remove Supplier</h2>

        <p>Remove ${esc(quote.supplierName)} from this comparison?</p>

        <p class="muted">
          Uploaded files and the Supplier Register entry
          will be retained.
        </p>

        <p id="quotationSaveError" role="alert"></p>

        <div class="editor-actions">
          <button type="button" id="cancelRemoval">
            Cancel
          </button>
          <button type="submit" class="danger-btn">
            Remove Supplier
          </button>
        </div>
      </form>
    `;

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelRemoval");

    cancel.onclick = () => dialog.close();

    dialog.addEventListener("cancel", (event) => {
      if (submit.disabled) event.preventDefault();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (submit.disabled) return;

      submit.disabled = true;
      cancel.disabled = true;

      try {
        const latest = await fetchQuotationItem(itemId);

        if (textOf(latest, SUB_COLS.quotations) !== raw) {
          throw new Error("Quotations have changed. Reopen.");
        }

        if (isProtectedQuotation(latest, data, quote)) {
          throw new Error("Cannot remove the selected supplier.");
        }

        const updated = {
          ...data,
          quotations: data.quotations.filter((q) => q.id !== quoteId),
        };

        await saveQuotationData(itemId, updated, raw, commercialAwardSnapshot(item));

        dialog.close();
        await loadBoard();
      } catch (error) {
        dialog.querySelector("#quotationSaveError").textContent = error.message;
      } finally {
        submit.disabled = false;
        cancel.disabled = false;
      }
    });
  } catch (error) {
    dialog.innerHTML = `
      <p>${esc(error.message)}</p>
      <button type="button">Close</button>
    `;

    dialog.querySelector("button").onclick = () => dialog.close();
  }
}
