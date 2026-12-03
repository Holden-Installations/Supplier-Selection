function quotationPanel(child) {
  if (child.quotationError) {
    return `
      <div class="error">
        ${esc(child.quotationError)}
      </div>
    `;
  }

  const data = child.quotationData || emptyQuotationData();
  const quotes = data.quotations;
  const files = child.quotationFiles || [];

  const assignedIds = new Set(
    quotes.flatMap((q) => (q.assetIds || []).map(String)),
  );

  const unassigned = files.filter((f) => !assignedIds.has(f.id));

  return `
    <div class="quotation-panel">

      <div class="quotation-header">
        <div>
          <h3>Supplier Quotations</h3>
          <span class="muted">${quotes.length} offers</span>
        </div>

        <div class="row-actions">
          <button data-item="${esc(child.id)}">
            Manage Files
          </button>

          <button class="primary-btn"
            data-add-quote="${esc(child.id)}">
            + Add Supplier
          </button>
        </div>
      </div>

      ${
        quotes.length
          ? `
        <table class="quotation-table">
          <thead>
            <tr>
              <th>Supplier</th>
              <th>RFQ Issued</th>
              <th>Received</th>
              <th>Quoted Value</th>
              <th>Lead Time</th>
              <th>Documents</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            ${quotes.map((q) => quotationRow(q, data, child)).join("")}
          </tbody>
        </table>
      `
          : `
        <div class="quotation-empty">
          No competing quotations recorded.
        </div>
      `
      }

      ${
        unassigned.length
          ? `
        <div class="unassigned-files">
          <strong>Unassigned quotation files</strong>
          ${unassigned
            .map(
              (f) => `
            <div>${quotationFileLink(f)}</div>
          `,
            )
            .join("")}
        </div>
      `
          : ""
      }

    </div>
  `;
}

function quotationRow(quote, data, child) {
  const files = child.quotationFiles || [];
  const selected = quote.id === data.selectedQuoteId;

  return `
    <tr class="${selected ? "selected-quotation" : ""}">
      <td>
        <strong>${esc(quote.supplierName || quote.supplierId)}</strong>
        <small>${esc(quote.comments || "")}</small>
      </td>

      <td>${esc(fmtDate(quote.rfqIssued))}</td>

      <td>${esc(fmtDate(quote.quotationReceived))}</td>

      <td>${esc(money(quote.quotedValue))}</td>

      <td>${
        quote.leadTimeDays == null ? "—" : esc(quote.leadTimeDays) + " days"
      }</td>

      <td>
        ${
          (quote.assetIds || [])
            .map(
              (id) => `
          <div>${quotationFileLink(
            files.find((f) => f.id === String(id)),
          )}</div>
        `,
            )
            .join("") || "—"
        }
      </td>

      <td>
        ${statusLabel(selected ? "Selected" : quote.status)}
      </td>

      <td>
        <button
          data-edit-quote="${esc(quote.id)}"
          data-quote-item="${esc(child.id)}">
          Edit
        </button>
      </td>
    </tr>
  `;
}
