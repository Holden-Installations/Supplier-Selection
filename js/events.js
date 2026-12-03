

      /* -------------------------------- events ------------------------------- */
      function wireEvents() {
        document.querySelectorAll("[data-toggle]").forEach((el) =>
          el.addEventListener("click", () => {
            const id = el.getAttribute("data-toggle");
            state.open[id] = !state.open[id];
            render();
          }),
        );
        document.querySelectorAll("[data-filter]").forEach((el) =>
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            state.filter = el.getAttribute("data-filter");
            render();
          }),
        );
        const sb = document.getElementById("searchBox");
        if (sb)
          sb.addEventListener("input", () => {
            state.search = sb.value;
            clearTimeout(sb._t);
            sb._t = setTimeout(() => {
              const pos = sb.selectionStart;
              render();
              const n = document.getElementById("searchBox");
              if (n) {
                n.focus();
                n.setSelectionRange(pos, pos);
              }
            }, 250);
          });
        const rb = document.getElementById("refreshBtn");
        if (rb)
          rb.addEventListener("click", (e) => {
            e.stopPropagation();
            loadBoard();
          });

        document.querySelectorAll("[data-action]").forEach((el) =>
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            const parts = el.getAttribute("data-action").split("|");
            const kind = parts[0];
            if (kind === "open") {
              openItem(parts[1]);
              return;
            }
            const p = state.pkgs.find((x) => x.id === parts[1]);
            const sc = p && p.scopes.find((x) => x.id === parts[2]);
            if (!p || !sc) return;
            if (kind === "send") sendRfq(p, sc);
            else if (kind === "attach") attachSpec(sc);
            else if (kind === "drawer") {
              state.drawer = { pid: p.id, sid: sc.id };
              render();
            }
          }),
        );
        document.querySelectorAll("[data-attach]").forEach((el) =>
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            const [pid, sid] = el.getAttribute("data-attach").split("|");
            const p = state.pkgs.find((x) => x.id === pid);
            const sc = p && p.scopes.find((x) => x.id === sid);
            if (sc) attachSpec(sc);
          }),
        );
        document.querySelectorAll("[data-award]").forEach((el) =>
          el.addEventListener("click", () => {
            const [pid, sid, bidId] = el.getAttribute("data-award").split("|");
            const p = state.pkgs.find((x) => x.id === pid);
            const sc = p && p.scopes.find((x) => x.id === sid);
            const b = sc && sc.bids.find((x) => x.id === bidId);
            if (b) award(p, sc, b);
          }),
        );
        const ov = document.getElementById("drawerOverlay");
        if (ov)
          ov.addEventListener("click", () => {
            state.drawer = null;
            render();
          });
        const dc = document.getElementById("drawerClose");
        if (dc)
          dc.addEventListener("click", () => {
            state.drawer = null;
            render();
          });
      }