

      /* ------------------------------ data fetch ----------------------------- */
      // Confirmed on this account (API 2026-04, multi-level board): top-level
      // items_page items each expose `subitems` as a FLATTENED list of ALL
      // descendants (any depth), each with parent_item.id — so one scan plus a
      // parent-chain rebuild recovers the full Package > Scope > Bid tree.
      const COL_IDS = Object.values(COLS)
        .map((id) => '"' + id + '"')
        .join(",");
      // capabilities: [CALCULATED] is required on this multi-level board — without it,
      // any rollup-enabled column (Status, RFQ Sent, Date Quote Received, ...) comes
      // back as an empty array from column_values, silently, with no error. Rollup
      // status columns also resolve to BatteryValue instead of StatusValue, so text
      // is blank on them too; battery_value[].key must be decoded via STATUS_LABELS.
      const COL_FRAG = `column_values(ids: [${COL_IDS}], capabilities: [CALCULATED]) { id text value ... on MirrorValue { display_value } ... on BoardRelationValue { display_value } ... on BatteryValue { battery_value { key count } is_leaf } }`;
      // Label id -> text, copied from this board's Status column settings (same set
      // on both the live "Status" and legacy "Status(Old)" columns).
      const STATUS_LABELS = {
        0: "Not sent",
        1: "No response",
        2: "Received",
        3: "Sent",
        4: "Partial",
        6: "Selected",
        7: "Confirmed",
        8: "Approved to send",
      };

      function boardQuery(boardId) {
        if (Number(boardId) === 5109239190) {
          return `query {
      boards(ids: [${boardId}]) {
        id
        name
        items_page(limit: 100) {
          items {
            id name group { id title }
            subitems {
              id name
              parent_item { id }
              column_values(ids: ["board_relation_mm9pdewb"]) {
                id
                ... on BoardRelationValue {
                  display_value
                  linked_items { id name }
                }
              }
            }
          }
        }
      }
    }`;
        }
        return `query {
    boards(ids: [${boardId}]) {
      name
      items_page(limit: 100) {
        items {
          id name group { id }
          parent_item { id }
          ${COL_FRAG}
          subitems { id name parent_item { id } ${COL_FRAG} }
        }
      }
    }
  }`;
      }

      async function loadBoard() {
        state.loading = !state.firstLoadDone;
        state.error = null;
        render();
        try {
          const res = await AM.wrapApiCall(
            monday.api(boardQuery(state.boardId)),
          );
          const board = (((res || {}).data || {}).boards || [])[0];
          if (!board)
            throw new Error(
              "Board " +
                state.boardId +
                " not returned — check that the app has boards:read scope and access to this board.",
            );
          state.pkgs = buildTree(board);
          state.firstLoadDone = true;
          // default: expand first active package on first load
          if (Object.keys(state.open).length === 0 && state.pkgs.length)
            state.open[state.pkgs[0].id] = true;
        } catch (e) {
          AM.reportLoadFailure(e, "Couldn't load the board");
          state.error =
            e && e.message ? e.message : "Could not load the board.";
        }
        state.loading = false;
        render();
      }

      function buildTree(board) {
        if (Number(board.id) === 5109239190) {
          return (board.items_page?.items || []).map((p) => ({
            id: String(p.id),
            code: p.group?.title || "",
            name: p.name,
            closed: false,
            budget: null,
            isBulk: true,
            scopes: (p.subitems || []).map((sc) => ({
              id: String(sc.id),
              name: sc.name,
              suppliers:
                colOf(sc, "board_relation_mm9pdewb").linked_items || [],
              bids: [],
              specs: [],
              due: null,
            })),
          }));
        }
        const tops = (board.items_page && board.items_page.items) || [];
        const byId = {};
        const childrenOf = {};
        tops.forEach((it) => {
          byId[it.id] = it;
          (it.subitems || []).forEach((sub) => {
            byId[sub.id] = sub;
          });
        });
        Object.values(byId).forEach((it) => {
          const pid = it.parent_item ? String(it.parent_item.id) : null;
          if (pid) (childrenOf[pid] = childrenOf[pid] || []).push(it);
        });

        return tops
          .filter((it) => !it.parent_item)
          .map((p, i) => {
            const scopes = (childrenOf[p.id] || []).map((sc) => {
              const bids = (childrenOf[sc.id] || []).map((b) => bidModel(b));
              return {
                id: String(sc.id),
                name: sc.name,
                due: textOf(sc, COLS.quoteReqd) || null,
                specs: parseFiles(colOf(sc, COLS.bidSpecs).value),
                bids,
              };
            });
            const mirrorBudget = parseFloat(
              String(displayOf(p, COLS.pkgBudget)).replace(/[^0-9.\-]/g, ""),
            );
            const budget =
              isFinite(mirrorBudget) && mirrorBudget > 0
                ? mirrorBudget
                : numOf(p, COLS.bidAmount);
            return {
              id: String(p.id),
              code: "PKG-" + String(i + 1).padStart(2, "0"),
              name: p.name,
              closed: !!(p.group && p.group.id === CLOSED_GROUP_ID),
              budget: budget,
              scopes,
            };
          });
      }

      function bidModel(b) {
        const status = statusOf(b, COLS.status) || "Not sent";
        const conf = numOf(b, COLS.confidence);
        const won =
          checkedOf(b, COLS.selected) ||
          status === "Selected" ||
          status === "Confirmed";
        const supplier = displayOf(b, COLS.supplier) || b.name;
        const contact = displayOf(b, COLS.contacts);
        return {
          id: String(b.id),
          supplier,
          contact,
          amount: numOf(b, COLS.bidAmount),
          conf: conf,
          receivedOn: textOf(b, COLS.received) || null,
          sentOn: textOf(b, COLS.rfqSent) || null,
          rawStatus: status,
          received:
            status === "Received" ||
            status === "Selected" ||
            status === "Confirmed" ||
            (numOf(b, COLS.bidAmount) != null && status !== "Not sent"),
          pending: status === "Sent" || status === "Approved to send",
          notSent: status === "Not sent" || status === "",
          won,
        };
      }