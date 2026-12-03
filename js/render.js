

      /* -------------------------------- render ------------------------------- */
      const DEBUG_BUILD = "v7-approved-to-send-dual-status";
      function render() {
        const root = document.getElementById("app");
        const s = state;

        if (s.loading && !s.firstLoadDone) {
          root.innerHTML =
            '<div style="min-height:60vh; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:12px; color:#9699a6">' +
            '<div style="width:26px; height:26px; border:3px solid #e6e9ef; border-top-color:#0073ea; border-radius:50%; animation:spin .8s linear infinite"></div>' +
            '<span style="font-size:12.5px">Loading packages\u2026</span></div>';
          return;
        }
        if (s.error) {
          root.innerHTML =
            '<div style="max-width:640px; margin:60px auto; padding:20px; background:#fff; border:1px solid #e6e9ef; border-radius:10px">' +
            '<h3 style="margin:0 0 6px; font-size:15px; color:#b8324a">Could not load the board</h3>' +
            '<p style="margin:0 0 14px; font-size:12.5px; color:#676879; line-height:1.5">' +
            esc(s.error) +
            "</p>" +
            '<button onclick="loadBoard()" style="height:32px; padding:0 14px; border-radius:6px; border:none; background:#0073ea; color:#fff; font-size:12.5px; font-weight:600; cursor:pointer">Try again</button></div>';
          return;
        }

        const q = s.search.trim().toLowerCase();
        let awaiting = 0;
        s.pkgs.forEach((p) =>
          p.scopes.forEach((sc) =>
            sc.bids.forEach((b) => {
              if (b.received && !b.won && !sc.bids.some((x) => x.won))
                awaiting++;
            }),
          ),
        );

        const match = (p) =>
          !q ||
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.scopes.some(
            (sc) =>
              sc.name.toLowerCase().includes(q) ||
              sc.bids.some((b) => (b.supplier || "").toLowerCase().includes(q)),
          );

        const visible = s.pkgs.filter((p) => {
          if (s.filter === "Active" && p.closed) return false;
          if (s.filter === "Closed" && !p.closed) return false;
          if (s.filter === "Needs decision") {
            const has = p.scopes.some(
              (sc) =>
                sc.bids.some((b) => b.received && !b.won) &&
                !sc.bids.some((b) => b.won),
            );
            if (!has) return false;
          }
          return match(p);
        });

        const filters = ["Active", "Needs decision", "Closed", "All"]
          .map((f) => {
            const on = f === s.filter;
            return (
              '<button class="flt" data-filter="' +
              esc(f) +
              '" style="padding:5px 11px; border-radius:999px; border:1px solid ' +
              (on ? "#323338" : "#e6e9ef") +
              "; background:" +
              (on ? "#323338" : "#fff") +
              "; color:" +
              (on ? "#ffffff" : "#676879") +
              '; font-size:11.5px; font-weight:600; cursor:pointer; white-space:nowrap; flex-shrink:0">' +
              esc(f) +
              "</button>"
            );
          })
          .join("");

        const cards = visible.map((p) => packageCard(p)).join("");

        root.innerHTML =
          '<div style="min-height:100vh; background:#f6f7fb; padding-bottom:56px">' +
          '<div style="max-width:1400px; margin:0 auto; padding:20px 24px 0">' +
          '<div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin:0 2px 10px; flex-wrap:wrap">' +
          '<div style="display:flex; align-items:baseline; gap:10px">' +
          '<span style="font-size:11px; font-weight:700; letter-spacing:.07em; text-transform:uppercase; color:#676879">Packages</span>' +
          '<span style="font-size:11.5px; color:#9699a6">' +
          visible.length +
          " shown \u00b7 " +
          awaiting +
          " bids awaiting decision</span>" +
          "</div>" +
          '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">' +
          '<div style="display:flex; gap:6px; flex-wrap:wrap">' +
          filters +
          "</div>" +
          '<input id="searchBox" class="search" value="' +
          esc(s.search) +
          '" placeholder="Search packages, scopes, suppliers" style="height:30px; width:250px; padding:0 11px; border:1px solid #e6e9ef; border-radius:6px; background:#fff; color:#323338; font-size:12.5px" />' +
          '<button id="refreshBtn" class="flt" title="Refresh" style="height:30px; padding:0 11px; border-radius:6px; border:1px solid #e6e9ef; background:#fff; color:#676879; font-size:11.5px; font-weight:600; cursor:pointer">' +
          (s.loading ? "Refreshing\u2026" : "\u21bb Refresh") +
          "</button>" +
          "</div>" +
          "</div>" +
          '<div style="display:flex; flex-direction:column; gap:12px; margin-bottom:22px">' +
          cards +
          "</div>" +
          (visible.length === 0
            ? '<p style="margin:0 2px; font-size:12.5px; color:#9699a6">No packages match this view.</p>'
            : "") +
          "</div>" +
          drawerHtml() +
          '<div style="position:fixed; left:8px; bottom:6px; z-index:50; font-size:10px; color:#c3c6d4; font-family:monospace">' +
          DEBUG_BUILD +
          "</div>" +
          "</div>";

        wireEvents();
      }

      function packageCard(p) {
        if (p.isBulk) {
          const expanded = !!state.open[p.id];

          const rows = p.scopes
            .map((sc) => {
              const suppliers = sc.suppliers.map((s) => s.name).join(", ");

              return `
        <div style="display:flex;
                    justify-content:space-between;
                    padding:12px 18px;
                    border-top:1px solid #f0f2f7">
          <span>${esc(sc.name)}</span>
          <span style="color:#676879">
            ${esc(suppliers || "No supplier assigned")}
          </span>
        </div>`;
            })
            .join("");

          return `
      <div style="background:#fff;
                  border:1px solid #e6e9ef;
                  border-radius:10px">
        <div class="pkg-head"
             data-toggle="${p.id}"
             style="padding:14px 18px;cursor:pointer">
          ${expanded ? "▾" : "▸"} ${esc(p.name)}
        </div>
        ${expanded ? rows : ""}
      </div>`;
        }
        const s = state;
        const collapsed = !s.open[p.id];
        let inv = 0,
          rec = 0,
          lowSum = 0,
          covered = 0,
          nextDue = null;

        const scopeRows = p.scopes
          .map((sc) => {
            inv += sc.bids.length;
            const got = sc.bids.filter((b) => b.received && b.amount != null);
            rec += sc.bids.filter((b) => b.received).length;
            const won = sc.bids.find((b) => b.won);
            const low = got.length
              ? Math.min.apply(
                  null,
                  got.map((b) => b.amount),
                )
              : null;
            if (won && won.amount != null) {
              lowSum += won.amount;
              covered++;
            } else if (low != null) {
              lowSum += low;
              covered++;
            }
            if (sc.due && (nextDue == null || sc.due < nextDue))
              nextDue = sc.due;

            const st = scopeState(sc);
            const t = TONE[st.tone];
            const notSentBids = sc.bids.filter((b) => b.notSent);
            const canSend =
              notSentBids.length > 0 && !sc.bids.some((b) => b.won);
            const noBids = sc.bids.length === 0;
            const specs = sc.specs || [];
            const busy = !!s.busy[sc.id];

            const specChips =
              canSend || noBids
                ? '<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:6px">' +
                  specs
                    .map(
                      (sp) =>
                        '<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 8px; border-radius:5px; background:#eceff5; color:#676879; font-size:11px; font-weight:600; white-space:nowrap">\ud83d\udcce ' +
                        esc(sp.name) +
                        "</span>",
                    )
                    .join("") +
                  '<button class="attach-btn" data-attach="' +
                  p.id +
                  "|" +
                  sc.id +
                  '" style="padding:3px 9px; border-radius:5px; border:1px dashed #d0d4e4; background:transparent; color:#676879; font-size:11px; font-weight:600; cursor:pointer; white-space:nowrap">+ Attach bid specs</button>' +
                  (specs.length === 0
                    ? '<span style="font-size:11px; font-weight:600; color:#a8631a; white-space:nowrap">Specs required before sending</span>'
                    : "") +
                  "</div>"
                : "";

            let btnLabel, btnBg, btnColor, btnBorder, btnAction;
            if (noBids) {
              btnLabel = "Add suppliers";
              btnBg = "#fff";
              btnColor = "#323338";
              btnBorder = "#d0d4e4";
              btnAction = "open|" + sc.id;
            } else if (canSend) {
              const ready = specs.length > 0;
              btnLabel = busy
                ? "Sending\u2026"
                : "Send RFQ" +
                  (notSentBids.length < sc.bids.length
                    ? " (" + notSentBids.length + ")"
                    : "");
              btnBg = ready ? "#0073ea" : "#f6f7fb";
              btnColor = ready ? "#fff" : "#9699a6";
              btnBorder = ready ? "#0073ea" : "#e6e9ef";
              btnAction = ready
                ? "send|" + p.id + "|" + sc.id
                : "attach|" + p.id + "|" + sc.id;
            } else {
              const wonB = sc.bids.some((b) => b.won);
              btnLabel = wonB ? "View bids" : "Compare bids";
              btnBg = wonB ? "#fff" : "#0073ea";
              btnColor = wonB ? "#323338" : "#fff";
              btnBorder = wonB ? "#d0d4e4" : "#0073ea";
              btnAction = "drawer|" + p.id + "|" + sc.id;
            }

            const meta = sc.bids.length
              ? sc.bids.filter((b) => b.received).length +
                " of " +
                sc.bids.length +
                " bids in \u00b7 " +
                (won ? "awarded to " + esc(won.supplier) : "no award yet")
              : "No suppliers invited \u00b7 " +
                (specs.length
                  ? specs.length +
                    " spec" +
                    (specs.length === 1 ? "" : "s") +
                    " attached"
                  : "no specs attached");

            return (
              '<div style="display:grid; grid-template-columns:minmax(0,1fr) 125px 90px 100px 140px; gap:12px; align-items:center; padding:11px 0; border-bottom:1px solid #f0f2f7">' +
              '<div style="min-width:0">' +
              '<span style="display:block; font-size:13px; font-weight:600; color:#323338">' +
              esc(sc.name) +
              "</span>" +
              '<span style="display:block; margin-top:2px; font-size:11.5px; color:#9699a6">' +
              meta +
              "</span>" +
              specChips +
              "</div>" +
              '<span style="justify-self:start; padding:3px 9px; border-radius:999px; font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; background:' +
              t.bg +
              "; color:" +
              t.color +
              '">' +
              st.status +
              "</span>" +
              '<span style="font-size:12px; color:#676879; font-variant-numeric:tabular-nums">' +
              (fmtShort(sc.due) || "\u2014") +
              "</span>" +
              '<span style="text-align:right; font-size:13px; font-weight:600; color:#323338; font-variant-numeric:tabular-nums">' +
              (won && won.amount != null
                ? money(won.amount)
                : low != null
                  ? money(low)
                  : "\u2014") +
              "</span>" +
              '<div style="text-align:right"><button class="act-btn" data-action="' +
              btnAction +
              '" ' +
              (busy ? "disabled" : "") +
              ' style="height:28px; padding:0 12px; border-radius:6px; border:1px solid ' +
              btnBorder +
              "; background:" +
              btnBg +
              "; color:" +
              btnColor +
              '; font-size:12px; font-weight:600; cursor:pointer; white-space:nowrap">' +
              btnLabel +
              "</button></div>" +
              "</div>"
            );
          })
          .join("");

        const done =
          p.scopes.length > 0 &&
          p.scopes.every((sc) => sc.bids.some((b) => b.won));
        const decidable = p.scopes.some(
          (sc) =>
            sc.bids.some((b) => b.received && !b.won) &&
            !sc.bids.some((b) => b.won),
        );
        const st = done
          ? { l: "Awarded", t: "green" }
          : decidable
            ? { l: "Needs decision", t: "orange" }
            : inv
              ? { l: "Awaiting bids", t: "blue" }
              : { l: "Not sent", t: "grey" };
        const fullyPriced = covered === p.scopes.length && p.scopes.length > 0;
        const variance =
          fullyPriced && p.budget != null ? lowSum - p.budget : null;

        return (
          '<div style="background:#fff; border:1px solid #e6e9ef; border-radius:10px; box-shadow:0 1px 2px rgba(0,0,0,.04); overflow:hidden">' +
          '<div class="pkg-head" data-toggle="' +
          p.id +
          '" style="display:grid; grid-template-columns:16px minmax(0,1fr) 120px 110px 120px 70px; gap:12px; align-items:center; padding:14px 18px; cursor:pointer">' +
          '<span style="color:#9699a6; font-size:11px; font-weight:700">' +
          (collapsed ? "\u25B8" : "\u25BE") +
          "</span>" +
          '<div style="min-width:0">' +
          '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">' +
          '<span style="font-size:11px; font-weight:700; color:#9699a6; font-variant-numeric:tabular-nums">' +
          p.code +
          "</span>" +
          '<span style="font-size:14.5px; font-weight:600; color:#323338">' +
          esc(p.name) +
          "</span>" +
          '<span style="padding:2px 8px; border-radius:5px; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; background:' +
          TONE[st.t].bg +
          "; color:" +
          TONE[st.t].color +
          '">' +
          st.l +
          "</span>" +
          "</div>" +
          '<span style="display:block; margin-top:3px; font-size:11.5px; color:#9699a6">' +
          p.scopes.length +
          " scopes \u00b7 " +
          inv +
          " suppliers invited</span>" +
          "</div>" +
          "<div>" +
          '<div style="display:flex; justify-content:space-between; font-size:11px; color:#9699a6; margin-bottom:4px"><span>Bids in</span><span style="font-variant-numeric:tabular-nums">' +
          rec +
          "/" +
          inv +
          "</span></div>" +
          '<div style="height:6px; border-radius:3px; background:#eceff5; overflow:hidden"><div style="height:100%; width:' +
          (inv ? Math.round((rec / inv) * 100) : 0) +
          "%; background:" +
          (done ? TONE.green.accent : TONE.blue.accent) +
          '"></div></div>' +
          "</div>" +
          '<div style="text-align:right">' +
          '<div style="font-size:13.5px; font-weight:700; color:#323338; font-variant-numeric:tabular-nums">' +
          (p.budget != null ? money(p.budget) : "\u2014") +
          "</div>" +
          '<div style="font-size:11px; color:#9699a6">budget</div>' +
          "</div>" +
          '<div style="text-align:right">' +
          '<div style="font-size:13.5px; font-weight:700; color:' +
          (variance == null
            ? "#9699a6"
            : variance <= 0
              ? "#067a4a"
              : "#b8324a") +
          '; font-variant-numeric:tabular-nums">' +
          (covered ? money(lowSum) : "\u2014") +
          "</div>" +
          '<div style="font-size:11px; color:#9699a6">' +
          (variance == null
            ? covered
              ? "partial \u2014 " +
                covered +
                " of " +
                p.scopes.length +
                " priced"
              : "no bids yet"
            : variance <= 0
              ? money(Math.abs(variance)) + " under"
              : money(variance) + " over") +
          "</div>" +
          "</div>" +
          '<div style="text-align:right; font-size:11.5px; color:#9699a6; font-variant-numeric:tabular-nums">' +
          (fmtShort(nextDue) || "\u2014") +
          "</div>" +
          "</div>" +
          (collapsed
            ? ""
            : '<div style="border-top:1px solid #f0f2f7; background:#fafbfd; padding:4px 18px 12px">' +
              scopeRows +
              "</div>") +
          "</div>"
        );
      }

      function drawerHtml() {
        const s = state;
        if (!s.drawer) return "";
        const p = s.pkgs.find((x) => x.id === s.drawer.pid);
        const sc = p && p.scopes.find((x) => x.id === s.drawer.sid);
        if (!p || !sc) return "";

        const got = sc.bids.filter((b) => b.received && b.amount != null);
        const low = got.length
          ? Math.min.apply(
              null,
              got.map((b) => b.amount),
            )
          : null;
        const sorted = sc.bids
          .slice()
          .sort(
            (a, b) =>
              (a.amount == null) - (b.amount == null) || a.amount - b.amount,
          );

        const cards = sorted
          .map((b) => {
            const flag = b.received && b.conf != null && b.conf < 75;
            const delta =
              b.amount != null && low != null ? b.amount - low : null;
            const ct =
              b.conf == null ? TONE.grey : flag ? TONE.orange : TONE.green;
            const sv = bidStatusView(b);
            const stTone = TONE[sv.tone];
            const busy = !!s.busy[b.id];
            return (
              '<div style="border:1px solid ' +
              (b.won ? "#00c875" : "#e6e9ef") +
              "; border-radius:10px; background:" +
              (b.won ? "#f4fdf9" : "#fff") +
              '; padding:14px 16px">' +
              '<div style="display:flex; align-items:flex-start; justify-content:space-between; gap:12px">' +
              '<div style="min-width:0">' +
              '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">' +
              '<span style="font-size:14px; font-weight:700; color:#323338">' +
              esc(b.supplier) +
              "</span>" +
              (b.won
                ? '<span style="padding:2px 8px; border-radius:5px; font-size:10px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; background:#e6f9f1; color:#067a4a">Awarded</span>'
                : "") +
              "</div>" +
              '<span style="display:block; margin-top:2px; font-size:11.5px; color:#9699a6">' +
              esc(b.contact || "") +
              "</span>" +
              "</div>" +
              '<div style="text-align:right; flex-shrink:0">' +
              '<div style="font-size:20px; font-weight:700; color:#323338; font-variant-numeric:tabular-nums">' +
              (b.amount != null ? money(b.amount) : "No bid yet") +
              "</div>" +
              '<div style="font-size:11px; font-weight:600; color:' +
              (delta === 0 ? "#067a4a" : "#9699a6") +
              '; font-variant-numeric:tabular-nums">' +
              (delta == null
                ? ""
                : delta === 0
                  ? "lowest bid"
                  : "+" + money(delta) + " vs lowest") +
              "</div>" +
              "</div>" +
              "</div>" +
              '<div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:11px">' +
              '<span style="padding:3px 9px; border-radius:999px; font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:.04em; background:' +
              stTone.bg +
              "; color:" +
              stTone.color +
              '">' +
              sv.label +
              "</span>" +
              (b.conf != null
                ? '<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px; font-size:10.5px; font-weight:700; background:' +
                  ct.bg +
                  "; color:" +
                  ct.color +
                  '">' +
                  Math.round(b.conf) +
                  "% capture confidence</span>"
                : "") +
              '<span style="font-size:11.5px; color:#9699a6; font-variant-numeric:tabular-nums">' +
              (b.receivedOn
                ? "received " + fmtShort(b.receivedOn)
                : "awaiting response") +
              "</span>" +
              "</div>" +
              (flag
                ? '<div style="margin-top:10px; padding:9px 11px; border-radius:8px; background:#fef2e2; font-size:12px; line-height:1.5; color:#a8631a">Low confidence \u2014 the AI could not read the quote cleanly. Check the total and inclusions against the original PDF before awarding.</div>'
                : "") +
              (b.received && !b.won
                ? '<button class="award-btn" data-award="' +
                  p.id +
                  "|" +
                  sc.id +
                  "|" +
                  b.id +
                  '" ' +
                  (busy ? "disabled" : "") +
                  ' style="margin-top:12px; width:100%; height:32px; border:none; border-radius:6px; background:#0073ea; color:#fff; font-size:12.5px; font-weight:600; cursor:pointer">' +
                  (busy ? "Awarding\u2026" : "Award to " + esc(b.supplier)) +
                  "</button>"
                : "") +
              "</div>"
            );
          })
          .join("");

        return (
          '<div id="drawerOverlay" style="position:fixed; inset:0; z-index:19; background:rgba(0,0,0,.32)"></div>' +
          '<div style="position:fixed; top:0; right:0; bottom:0; width:560px; max-width:94vw; z-index:20; background:#fff; border-left:1px solid #e6e9ef; box-shadow:-8px 0 24px rgba(0,0,0,.08); display:flex; flex-direction:column">' +
          '<div style="padding:16px 20px; border-bottom:1px solid #e6e9ef; display:flex; align-items:flex-start; justify-content:space-between; gap:12px">' +
          '<div style="min-width:0">' +
          '<span style="display:block; font-size:11px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:#9699a6">' +
          p.code +
          " \u00b7 " +
          esc(p.name) +
          "</span>" +
          '<h3 style="margin:3px 0 0; font-size:16px; font-weight:700; color:#323338">' +
          esc(sc.name) +
          "</h3>" +
          '<span style="display:block; margin-top:3px; font-size:11.5px; color:#9699a6">' +
          sc.bids.length +
          " suppliers invited \u00b7 " +
          sc.bids.filter((b) => b.received).length +
          " bids in" +
          (sc.due ? " \u00b7 due " + fmtShort(sc.due) : "") +
          "</span>" +
          "</div>" +
          '<button id="drawerClose" class="x-btn" style="width:28px; height:28px; border:none; border-radius:6px; background:transparent; color:#676879; font-size:13px; cursor:pointer; flex-shrink:0">\u2715</button>' +
          "</div>" +
          '<div style="padding:16px 20px; overflow-y:auto; display:flex; flex-direction:column; gap:10px; flex:1">' +
          cards +
          "</div>" +
          "</div>"
        );
      }