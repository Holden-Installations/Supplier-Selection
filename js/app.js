wireEvents();

function applyContext(context) {
  const boardId = Number(context?.boardId || context?.boardIds?.[0]);

  if (!boardId || boardId === state.contextBoard) return;

  state.contextBoard = boardId;
  state.error = null;

  if (boardId !== BOARD_ID) {
    state.loading = false;
    render();
    return;
  }

  loadBoard();
}

monday.listen("context", (res) => {
  applyContext(res?.data);
});

monday
  .get("context")
  .then((res) => {
    if (state.contextBoard == null) {
      applyContext(res?.data);
    }

    if (state.contextBoard == null) {
      state.error = "Unable to identify the current board.";
      render();
    }
  })
  .catch((error) => {
    if (state.contextBoard == null) {
      state.error = "Could not retrieve board context.";
      AM.reportLoadFailure(error, state.error);
      render();
    }
  });

let refreshTimer;

monday.listen("events", ({ data } = {}) => {
  const boardId = Number(data?.boardId || 0);
  if (boardId === SUPPLIER_BOARD_ID || !boardId) commercialCache.delete("suppliers");
  if (boardId === COMMERCIAL.materialBoard || !boardId) commercialCache.delete("materials");
  if (boardId && ![BOARD_ID, SUBITEM_BOARD_ID, SUPPLIER_BOARD_ID, COMMERCIAL.materialBoard].includes(boardId)) return;
  if (document.hidden || state.contextBoard !== BOARD_ID) return;

  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(loadBoard, 1000);
});

setInterval(() => {
  if (!document.hidden && state.contextBoard === BOARD_ID) {
    loadBoard();
  }
}, 60000);

render();
