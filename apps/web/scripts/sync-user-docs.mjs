import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(scriptDir, "../../../docs/USER_DOCS.json");
const targetPath = path.resolve(scriptDir, "../src/config/user-docs.generated.json");

const source = fs.readFileSync(sourcePath, "utf8");
const existing = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, "utf8") : null;

if (existing !== source) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, source, "utf8");
}
