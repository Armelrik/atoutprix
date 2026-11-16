import { describe, expect, it } from "vitest";
import { extractReports, summarize } from "@/lib/csp-report";

describe("rapports de violation CSP", () => {
  it("lit l'ancien format report-uri sans conserver les paramètres", () => {
    const [report] = extractReports({
      "csp-report": {
        "document-uri": "https://atoutprix.vercel.app/connexion?token=secret",
        "violated-directive": "script-src-elem",
        "blocked-uri": "https://tiers.example/x.js?id=42",
        "script-sample": "alert('donnée')",
      },
    });
    expect(summarize(report)).toEqual({
      directive: "script-src-elem",
      blocked: "https://tiers.example/x.js",
      document: "https://atoutprix.vercel.app/connexion",
      disposition: undefined,
    });
  });

  it("lit l'API Reporting et ignore les autres types", () => {
    const reports = extractReports([
      {
        type: "csp-violation",
        body: {
          documentURL: "https://atoutprix.vercel.app/#x",
          effectiveDirective: "img-src",
          blockedURL: "inline",
          disposition: "enforce",
        },
      },
      { type: "deprecation", body: { id: "x" } },
    ]);
    expect(reports.map(summarize)).toEqual([
      {
        directive: "img-src",
        blocked: "inline",
        document: "https://atoutprix.vercel.app/",
        disposition: "enforce",
      },
    ]);
  });

  it("rejette les charges inattendues", () => {
    expect(extractReports("x")).toEqual([]);
    expect(extractReports({ autre: 1 })).toEqual([]);
    expect(extractReports([1, null])).toEqual([]);
  });
});
