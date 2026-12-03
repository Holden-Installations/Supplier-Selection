

      const TONE = {
        green: { bg: "#e6f9f1", color: "#067a4a", accent: "#00c875" },
        orange: { bg: "#fef2e2", color: "#a8631a", accent: "#fdab3d" },
        red: { bg: "#fbe7ea", color: "#b8324a", accent: "#e2445c" },
        blue: { bg: "#e6f1fd", color: "#0058b8", accent: "#0073ea" },
        grey: { bg: "#eceff5", color: "#676879", accent: "#c3c6d4" },
        gold: { bg: "#faf3d1", color: "#8f7d13", accent: "#cab641" },
      };

      const state = {
        boardId: DEFAULT_BOARD_ID,
        loading: true,
        error: null,
        busy: {}, // itemId -> true while a mutation is in flight
        open: {}, // packageId -> expanded
        filter: "Active",
        search: "",
        drawer: null, // { pid, sid }
        pkgs: [],
        firstLoadDone: false,
      };