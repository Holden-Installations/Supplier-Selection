function quotationPanel(child) {
  if (child.quotationError) {
    return `
      <div class="error">
        Unable to read quotation data.
        ${esc(child.quotationError)}
      </div>
    `;
  }

  const data = child.quotationData || emptyQuotationData();
  const quotes = data.quotations;

  return `
    <div class="quotation-panel">
      <div class="quotation-header">
        <div>
          <h3>Supplier Quotations</h3>
          <span class="muted">
            ${quotes.length} recorded offers
          </span>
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
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            ${quotes.map((q) => quotationRow(q, data)).join("")}
          </tbody>
        </table>
      `
          : `
        <div class="quotation-empty">
          No competing quotations recorded.
        </div>
      `
      }
    </div>
  `;
}

function quotationRow(quote, data) {
  if (!quote || typeof quote !== "object") {
    return `<tr><td colspan="6">Invalid quotation record</td></tr>`;
  }

  const selected = quote.id === data.selectedQuoteId;

  return `
    <tr class="${selected ? "selected-quotation" : ""}">
      <td>${esc(quote.supplierName || quote.supplierId || "Unknown supplier")}</td>
      <td>${esc(fmtDate(quote.rfqIssued))}</td>
      <td>${esc(fmtDate(quote.quotationReceived))}</td>
      <td>${esc(money(quote.quotedValue))}</td>
      <td>
        ${quote.leadTimeDays == null ? "—" : esc(quote.leadTimeDays) + " days"}
      </td>
      <td>
        ${statusLabel(selected ? "Selected" : quote.status)}
      </td>
    </tr>
  `;
}
