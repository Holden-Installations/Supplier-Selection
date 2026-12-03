

      /* ------------------------------ mutations ------------------------------ */
      async function changeCols(itemId, columnValues) {
        const cv = JSON.stringify(JSON.stringify(columnValues));
        const q = `mutation { change_multiple_column_values(board_id: ${state.boardId}, item_id: ${itemId}, column_values: ${cv}, create_labels_if_missing: false) { id } }`;
        const res = await AM.wrapApiCall(monday.api(q));
        // monday reports a refused change as an "errors" reply, not as a rejected promise. Without this
        // check the screens said "RFQ approved" / "Awarded" even when monday had refused the change.
        if (
          res &&
          res.errors &&
          res.errors.length &&
          !(res.data && res.data.change_multiple_column_values)
        ) {
          throw AM.reportApiFailure(
            new Error(
              "monday refused the change: " +
                res.errors.map((e) => e.message).join("; "),
            ),
          );
        }
        return res;
      }

      async function confirmBox(message) {
        try {
          const r = await monday.execute("confirm", {
            message,
            confirmButton: "Confirm",
            cancelButton: "Cancel",
          });
          return r && r.data && r.data.confirm;
        } catch (e) {
          return window.confirm(message);
        }
      }
      function toast(message, type) {
        try {
          monday.execute("notice", {
            message,
            type: type || "success",
            timeout: 4000,
          });
        } catch (e) {}
      }

      // Send RFQ = flip every not-yet-sent Supplier Bid under this scope to
      // "Approved to send" on both status columns — the n8n webhook does the rest
      // (email + Status="Sent") once automation picks it up.
      async function sendRfq(pkg, scope) {
        const targets = scope.bids.filter((b) => b.notSent);
        if (!targets.length) return;
        if (!scope.specs.length) {
          toast(
            'Attach bid specs to "' + scope.name + '" before sending.',
            "error",
          );
          return;
        }
        const ok = await confirmBox(
          "Send RFQ to " +
            targets.length +
            " supplier" +
            (targets.length === 1 ? "" : "s") +
            ' for "' +
            scope.name +
            '"? The RFQ email is sent automatically with the attached bid specs.',
        );
        if (!ok) return;
        state.busy[scope.id] = true;
        render();
        try {
          for (const b of targets)
            await changeCols(b.id, {
              [COLS.status]: { label: "Approved to send" },
              color_mm71fab2: { label: "Approved to send" },
            });
          toast(
            "RFQ approved to send for " +
              targets.length +
              " supplier" +
              (targets.length === 1 ? "" : "s") +
              ".",
          );
        } catch (e) {
          toast("Send failed: " + (e.message || e), "error");
        }
        delete state.busy[scope.id];
        await loadBoard();
      }

      async function award(pkg, scope, bid) {
        const ok = await confirmBox(
          'Award "' +
            scope.name +
            '" to ' +
            bid.supplier +
            " for " +
            (bid.amount != null ? money(bid.amount) : "the quoted amount") +
            "?",
        );
        if (!ok) return;
        state.busy[bid.id] = true;
        render();
        try {
          await changeCols(bid.id, {
            [COLS.selected]: { checked: "true" },
            [COLS.status]: { label: "Selected" },
          });
          for (const other of scope.bids.filter(
            (b) => b.id !== bid.id && b.won,
          )) {
            await changeCols(other.id, {
              [COLS.selected]: { checked: "false" },
            });
          }
          toast("Awarded to " + bid.supplier + ".");
          state.drawer = null;
        } catch (e) {
          toast("Award failed: " + (e.message || e), "error");
        }
        delete state.busy[bid.id];
        await loadBoard();
      }

      // File columns can't be written from a board-view iframe without a raised
      // token, so attaching specs opens the scope's item card on the Files column.
      function attachSpec(scope) {
        monday.execute("openItemCard", { itemId: Number(scope.id) });
        toast(
          'Attach the bid spec to the "Bid Specs" column, then refresh.',
          "info",
        );
      }
      function openItem(id) {
        monday.execute("openItemCard", { itemId: Number(id) });
      }