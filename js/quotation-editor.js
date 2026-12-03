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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
      status: "Not Requested",
      comments: "",
      assetIds: [],
    };

    const files = quotationFilesOf(item);

    const assignedElsewhere = new Set(
      data.quotations
        .filter((q) => q.id !== quoteId)
        .flatMap((q) => (q.assetIds || []).map(String)),
    );

    const selectedFiles = new Set((quote.assetIds || []).map(String));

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
              ${String(s.id) === String(quote.supplierId) ? "selected" : ""}>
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

        <h3>Associate Quotation Files</h3>

        ${
          files.length
            ? files
                .map(
                  (f) => `
            <label class="file-option">
              <input type="checkbox" name="assets"
                value="${esc(f.id)}"
                ${selectedFiles.has(f.id) ? "checked" : ""}
                ${assignedElsewhere.has(f.id) ? "disabled" : ""}>
              ${esc(f.name)}
              ${assignedElsewhere.has(f.id) ? " — already assigned" : ""}
            </label>
          `,
                )
                .join("")
            : `<p class="muted">
              No files uploaded. Use Manage Files
              on the quotation panel.
            </p>`
        }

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

    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const cancel = dialog.querySelector("#cancelQuotation");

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
        const fields = new FormData(form);

        const supplier = suppliers.find(
          (s) => String(s.id) === fields.get("supplier"),
        );

        if (!supplier) throw new Error("Select a supplier.");

        const received = fields.get("received") || null;
        const rfq = fields.get("rfq") || null;
        const assetIds = fields.getAll("assets");

        const latest = await fetchQuotationItem(itemId);
        const latestFiles = quotationFilesOf(latest);

        if (assetIds.some((id) => !latestFiles.some((f) => f.id === id))) {
          throw new Error("Quotation files have changed.");
        }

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
          status: received ? "Received" : rfq ? "Requested" : "Not Requested",
        };

        const updated = {
          ...data,
          quotations: existing
            ? data.quotations.map((q) => (q.id === existing.id ? next : q))
            : [...data.quotations, next],
        };

        await saveQuotationData(itemId, updated, raw);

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
