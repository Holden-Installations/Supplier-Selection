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
