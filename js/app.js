

      /* --------------------------------- boot -------------------------------- */
      monday.listen("context", (res) => {
        const ctx = (res && res.data) || {};
        const bid = ctx.boardId || (ctx.boardIds && ctx.boardIds[0]);
        if (bid && Number(bid) !== Number(state.boardId)) {
          state.boardId = Number(bid);
          loadBoard();
        }
      });
      // events: re-pull when the board changes (n8n writes land live)
      try {
        monday.listen("events", () => loadBoard());
      } catch (e) {}
      setInterval(() => {
        if (!document.hidden && !state.drawer) loadBoard();
      }, 60000);
      loadBoard();
    