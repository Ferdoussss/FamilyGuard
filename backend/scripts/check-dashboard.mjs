import { DASHBOARD_HTML } from "../legacy-v02/ui/shell.js";

const blocks = [...DASHBOARD_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (!blocks.length) throw new Error("No inline scripts found in the dashboard");
for (const [index, code] of blocks.entries()) {
  try {
    new Function(code);
  } catch (error) {
    throw new Error(`Inline script ${index + 1} does not parse: ${error.message}`);
  }
}
if (!DASHBOARD_HTML.includes('id="app"')) throw new Error("Dashboard shell is missing its mount point");
console.log(`dashboard ok: ${blocks.length} inline scripts, ${DASHBOARD_HTML.length} bytes`);
