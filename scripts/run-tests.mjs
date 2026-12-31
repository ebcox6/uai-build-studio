// Regression runner. Node built-ins plus the repo's own `typescript` and `yaml` packages.
// Transpiles src/, schema/, host/ and the YAML data files into a temp dir, then runs tests/*.test.mjs with node --test.
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requireFromRoot = createRequire(path.join(ROOT, "package.json"));
const extraDirs = (process.env.NODE_PATH || "").split(path.delimiter).filter(Boolean);

// Prefer the repo's own packages; fall back to NODE_PATH (for example a global typescript) only when missing.
function resolvePkg(name) {
  try { return requireFromRoot.resolve(name); } catch { /* not in repo */ }
  for (const dir of extraDirs) {
    const pkgDir = path.join(dir, name);
    if (fs.existsSync(path.join(pkgDir, "package.json"))) return createRequire(path.join(pkgDir, "x.js")).resolve(pkgDir);
  }
  throw new Error(`Cannot find package "${name}". Run npm install in new/, or set NODE_PATH to a folder that contains it.`);
}

const ts = requireFromRoot(resolvePkg("typescript"));
const yamlEntry = pathToFileURL(resolvePkg("yaml")).href;
const reactEntry = (() => { try { return pathToFileURL(resolvePkg("react")).href; } catch { return null; } })();

const SKIP = new Set(["node_modules", "dist", "tests", "scripts", ".git"]);
const BUILD = fs.mkdtempSync(path.join(os.tmpdir(), "uai-tests-"));
const ENV = { BASE_URL: "./", DEV: false, VITE_DEMO_MODE: "false", PROD: true, MODE: "test" };

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

// Relative specifier without extension -> real file (.ts, .tsx, /index.ts, /index.tsx) or null.
function resolveExtensionless(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const c of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    if (fs.existsSync(base + c) && fs.statSync(base + c).isFile()) return base + c;
  }
  return null;
}

function rewriteSpecifiers(code, fromFile) {
  // ?raw imports -> generated wrapper modules
  code = code.replace(/(["'])(\.{1,2}\/[^"']+?)\?raw\1/g, (_, q, spec) => {
    const src = path.resolve(path.dirname(fromFile), spec);
    return `${q}${path.relative(ROOT, src) ? "" : ""}${rawWrapperSpec(fromFile, spec)}${q}`;
  });
  // relative imports: add .mjs to the target (extensionless ones resolved against the source tree)
  code = code.replace(/(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}\/[^"']+)\2/g, (m, pre, q, spec) => {
    if (spec.endsWith(".mjs")) return m;
    if (/\.(ts|tsx|js)$/.test(spec)) return `${pre}${q}${spec.replace(/\.(ts|tsx|js)$/, "")}.mjs${q}`;
    if (/\.(yaml|md|css|svg|png)$/.test(spec)) return `${pre}${q}${spec}.mjs${q}`;
    const hit = resolveExtensionless(fromFile, spec);
    if (!hit) throw new Error(`Unresolved import "${spec}" in ${path.relative(ROOT, fromFile)}`);
    return `${pre}${q}${spec}.mjs${q}`;
  });
  // bare packages -> absolute entry points resolved from the repo (or NODE_PATH fallback)
  code = code.replace(/(\bfrom\s+|\bimport\s+)(["'])(yaml|react|react-dom\/client)\2/g, (m, pre, q, name) => {
    if (name === "yaml") return `${pre}${q}${yamlEntry}${q}`;
    if (name === "react" && reactEntry) return `${pre}${q}${reactEntry}${q}`;
    return m;
  });
  return code;
}

function rawWrapperSpec(fromFile, spec) {
  return `${spec}.mjs`; // the ?raw import is emitted as "<file>.mjs" wrapper; "x.yaml?raw" -> "x.yaml.mjs"
}

function main() {
  const files = walk(ROOT);
  // Assets referenced by import (css, svg, png) become empty stubs so the TS modules still load.
  for (const f of files) {
    if (/\.(svg|png)$/.test(f)) continue;
  }
  for (const f of files) {
    const rel = path.relative(ROOT, f);
    if (!/^(src|schema|host|scoring|questions|capabilities|connectors|patterns)\//.test(rel)) continue;
    const out = path.join(BUILD, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    if (/\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts") && !f.endsWith("vite-env.d.ts")) {
      const src = fs.readFileSync(f, "utf8");
      let js = ts.transpileModule(src, {
        fileName: f,
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: false },
        reportDiagnostics: false,
      }).outputText;
      js = js.replace(/import\.meta\.env/g, JSON.stringify(ENV));
      fs.writeFileSync(out.replace(/\.(ts|tsx)$/, "") + ".mjs", rewriteSpecifiers(js, f));
    } else if (/\.css$/.test(f)) {
      fs.writeFileSync(out + ".mjs", "export default \"\";\n"); // styles are not under test
    } else if (/\.(yaml|md|txt)$/.test(f)) {
      fs.writeFileSync(out + ".mjs", `export default ${JSON.stringify(fs.readFileSync(f, "utf8"))};\n`);
    }
  }
  // Rewrite ?raw import specifiers: "x.yaml?raw" was turned into "x.yaml.mjs" above by the .yaml rule, so nothing else is needed.
  // Ensure every "<file>.yaml?raw" resolved to a generated wrapper.
  const testsDir = path.join(ROOT, "tests");
  const tests = fs.existsSync(testsDir) ? fs.readdirSync(testsDir).filter((n) => n.endsWith(".test.mjs")).sort().map((n) => path.join(testsDir, n)) : [];
  if (!tests.length) { console.error("No tests/*.test.mjs found."); process.exit(1); }
  const env = { ...process.env, UAI_BUILD_DIR: BUILD, UAI_ROOT: ROOT };
  const r = spawnSync(process.execPath, ["--test", ...tests], { stdio: "inherit", env, cwd: ROOT });
  fs.rmSync(BUILD, { recursive: true, force: true });
  process.exit(r.status ?? 1);
}

main();
