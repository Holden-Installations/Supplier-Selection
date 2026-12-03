

      /* ------------------------------ view model ----------------------------- */
      function scopeState(sc) {
        const rec = sc.bids.filter((b) => b.received);
        const won = sc.bids.find((b) => b.won);
        if (won) return { status: "Awarded", tone: "green" };
        if (!sc.bids.length) return { status: "No suppliers", tone: "grey" };
        if (sc.bids.every((b) => b.notSent))
          return { status: "Not sent", tone: "grey" };
        if (!rec.length) return { status: "Awaiting bids", tone: "blue" };
        if (rec.length < sc.bids.length)
          return { status: "Partial", tone: "orange" };
        return { status: "Ready to award", tone: "orange" };
      }

      function bidStatusView(b) {
        if (b.won) return { label: "Awarded", tone: "green" };
        if (b.received) return { label: "Bid received", tone: "blue" };
        if (b.rawStatus === "Approved to send")
          return { label: "Approved to send", tone: "gold" };
        if (b.rawStatus === "Sent") return { label: "RFQ sent", tone: "grey" };
        if (b.rawStatus === "No response")
          return { label: "No response", tone: "orange" };
        return { label: "Not sent", tone: "grey" };
      }