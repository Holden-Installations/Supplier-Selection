function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );
}

function colOf(item, id) {
  return item.column_values?.find((c) => c.id === id) || {};
}

function textOf(item, id) {
  return colOf(item, id).text || "";
}

function numOf(item, id) {
  const value = textOf(item, id);
  if (!value.trim()) return null;

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function money(value) {
  if (value == null) return "—";

  return value.toLocaleString("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  });
}

function fmtDate(value) {
  if (!value) return "—";

  const date = new Date(value + "T00:00:00");

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}
