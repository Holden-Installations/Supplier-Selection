
      /* =========================================================================
   Holden — Commercial | Supplier Selection  (monday.com Board View app)

   Board model (multi-level board, item terminology "Packages"):
     level 1  Package        -> group "topics" (Active) / "group_mm5zx8vr" (Closed)
     level 2  Scope/Trade    -> subitem of Package (carries Bid Specs file + Date Quote Reqd)
     level 3  Supplier Bid   -> subitem of Scope (carries Status, Bid Amount, Confidence, dates)

   Backend contract (n8n):
     - Setting a Supplier Bid's Status to "Approved to send" fires the monday
       webhook -> "Holden - RFQ Send on Approval": it walks UP the parent chain
       for the Bid Specs file, emails the RFQ, then sets Status="Sent" + RFQ Sent date.
     - "Holden - Supplier Bid Poll & Capture" polls Status="Sent" items every
       15 min, reads the newest supplier update, Gemini-extracts the price and
       writes Bid Amount, Status="Received", Date Received, Bid Capture Confidence.

   So this app only ever writes:
     - Status -> "Approved to send"  (Send RFQ)
     - Selected checkbox + Status -> "Selected"  (Award)
   Everything else is read-only and driven by the automations.
   ========================================================================= */

      const COLS = {
        bidSpecs: "file_mm5z30aq",
        supplier: "board_relation_mm5zt5hb",
        contacts: "lookup_mm5zne0d",
        rfqSent: "date_mm5zwzgf",
        quoteReqd: "date_mm6hfwrm",
        received: "date_mm5zw9dc",
        status: "color_mm6hhv2y",
        pkgBudget: "lookup_mm5zhake",
        quoteFile: "file_mm5zk3m2",
        bidAmount: "numeric_mm5z75jd",
        selected: "boolean_mm5zjgjm",
        confidence: "numeric_mm5zcf3a",
      };
      const CLOSED_GROUP_ID = "group_mm5zx8vr";
      const DEFAULT_BOARD_ID = 5101746025;