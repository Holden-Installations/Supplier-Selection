

      /* ------------------------------- helpers ------------------------------- */
      function esc(s) {
        return String(s == null ? "" : s).replace(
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
      function money(n) {
        return "\u20ac" + Math.round(n).toLocaleString("en-IE");
      }
      function fmtShort(iso) {
        if (!iso) return null;
        const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
        if (isNaN(d)) return null;
        return d.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
        });
      }
      function parseFiles(colValue) {
        if (!colValue) return [];
        try {
          return (JSON.parse(colValue).files || []).map((f) => ({
            name: f.name,
            assetId: f.assetId,
          }));
        } catch (e) {
          return [];
        }
      }
      function colOf(item, id) {
        return (item.column_values || []).find((c) => c.id === id) || {};
      }
      function textOf(item, id) {
        const c = colOf(item, id);
        return c.text || "";
      }
      // Status column on this board is rollup-enabled -> comes back as BatteryValue,
      // not plain text. Leaf items (actual Supplier Bids) carry one battery_value
      // entry representing their own status; decode its key via STATUS_LABELS.
      // Falls back to plain .text for any item where it isn't a rollup value.
      function statusOf(item, id) {
        const c = colOf(item, id);
        if (c.battery_value && c.battery_value.length) {
          const key = Number(c.battery_value[0].key);
          return STATUS_LABELS[key] || "";
        }
        return c.text || "";
      }
      function displayOf(item, id) {
        const c = colOf(item, id);
        return c.display_value || c.text || "";
      }
      function numOf(item, id) {
        const t = textOf(item, id);
        const n = parseFloat(t);
        return isFinite(n) ? n : null;
      }
      function checkedOf(item, id) {
        const c = colOf(item, id);
        if (c.text === "v") return true;
        try {
          return !!(c.value && JSON.parse(c.value).checked);
        } catch (e) {
          return false;
        }
      }