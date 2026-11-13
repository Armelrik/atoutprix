import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { analyzeCsv } from "../src/features/imports/analyze";
const incoming = path.resolve("data/imports");
const reports = path.resolve("data/reports");
await mkdir(incoming, { recursive: true });
await mkdir(reports, { recursive: true });
const inventory: {
  file: string;
  status: string;
  report?: string;
  error?: string;
}[] = [];
async function scan(folder: string) {
  for (const entry of (await readdir(folder, { withFileTypes: true })).sort(
    (a, b) => a.name.localeCompare(b.name),
  )) {
    const source = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      await scan(source);
      continue;
    }
    if (!entry.isFile() || !/\.csv$/i.test(entry.name)) continue;
    const relative = path.relative(incoming, source);
    try {
      const analysis = analyzeCsv(await readFile(source), entry.name);
      const reportName = analysis.sha256 + ".json";
      await writeFile(
        path.join(reports, reportName),
        JSON.stringify(analysis, null, 2) + "\n",
        { mode: 0o600 },
      );
      inventory.push({
        file: relative,
        status: "analyzed",
        report: reportName,
      });
    } catch (error) {
      inventory.push({
        file: relative,
        status: "rejected",
        error: error instanceof Error ? error.message : "Erreur d’analyse",
      });
    }
  }
}
await scan(incoming);
await writeFile(
  path.join(reports, "inventory.json"),
  JSON.stringify(inventory, null, 2) + "\n",
  { mode: 0o600 },
);
const lines = [
  "# Correspondance des CSV déposés",
  "",
  `Fichiers détectés : ${inventory.length}. Aucun import métier effectué.`,
  "",
];
for (const item of inventory) {
  lines.push(
    `## ${item.file.replace(/[\r\n]/g, " ")}`,
    "",
    `Statut : ${item.status}`,
    "",
  );
  if (item.report) {
    const a = JSON.parse(
      await readFile(path.join(reports, item.report), "utf8"),
    ) as ReturnType<typeof analyzeCsv>;
    lines.push(
      `Encodage : ${a.encoding}. Séparateur : ${JSON.stringify(a.delimiter)}. Lignes : ${a.rowCount}. Doublons : ${a.duplicateCount}.`,
      "",
      "| Colonne | Table/champ candidat |",
      "|---|---|",
    );
    for (const m of a.mapping)
      lines.push(
        `| ${m.column.replace(/\|/g, "\\|")} | ${m.target ?? "À mapper manuellement"} |`,
      );
    lines.push(
      "",
      "Toutes les correspondances nécessitent une validation administrative.",
      "",
    );
  } else lines.push(item.error ?? "Erreur", "");
}
await writeFile(path.join(reports, "mapping.md"), lines.join("\n"), {
  mode: 0o600,
});
console.log(
  `${inventory.length} CSV analysé(s), ${inventory.filter((i) => i.status === "rejected").length} rejeté(s). Rapports privés : data/reports/.`,
);
if (inventory.some((i) => i.status === "rejected")) process.exitCode = 1;
