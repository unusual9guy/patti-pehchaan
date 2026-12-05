// Fails when docs/diagrams/er-diagram.md drifts from the migrations (tables, column names, order).
import { readdirSync, readFileSync } from "node:fs";

const dir = "supabase/migrations/";
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(dir + f, "utf8")).join("\n");
const md = readFileSync("docs/diagrams/er-diagram.md", "utf8");
let bad = 0;
const tables = [...sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)];
for (const [, table, body] of tables) {
  const cols = body.split("\n").map((l) => l.trim())
    .filter((l) => l && !l.startsWith("unique") && !l.startsWith("--"))
    .map((l) => l.split(/\s+/)[0]);
  const block = md.match(new RegExp(`\\n  ${table} \\{\\n([\\s\\S]*?)\\n  \\}`));
  if (!block) { console.error(`missing entity: ${table}`); bad++; continue; }
  const docCols = block[1].split("\n").map((l) => l.trim().split(/\s+/)[1]);
  if (cols.join() !== docCols.join()) {
    console.error(`${table}: migration [${cols}] vs diagram [${docCols}]`);
    bad++;
  }
}
const entities = [...md.matchAll(/\n {2}(\w+) \{\n/g)].length;
if (entities !== tables.length) { console.error(`diagram has ${entities} entities, migration ${tables.length} tables`); bad++; }
if (bad) process.exit(1);
console.log(`er-diagram matches ${tables.length} tables`);
