// Loads the transpiled product modules produced by scripts/run-tests.mjs.
import path from "node:path";
import { pathToFileURL } from "node:url";

const BUILD = process.env.UAI_BUILD_DIR;
if (!BUILD) throw new Error("Run the tests with: npm test (scripts/run-tests.mjs sets UAI_BUILD_DIR).");

export const load = (rel) => import(pathToFileURL(path.join(BUILD, rel.replace(/\.(ts|tsx)$/, "") + ".mjs")).href);
