

      const monday = window.mondaySdk();
      try {
        monday.setApiVersion("2026-07");
      } catch (e) {}
      // Error monitoring lives in js/monitoring.js (loaded first in the page head).
      // If that file ever fails to load, these do-nothing stand-ins keep the board view working.
      const AM = window.AppMonitoring || {
        attach() {},
        wrapApiCall(p) {
          return p;
        },
        reportApiFailure(e) {
          return e;
        },
        reportLoadFailure() {},
        report() {},
      };
      AM.attach(monday);