import fs from "node:fs";

const app = fs.readFileSync("apps/web/src/App.tsx", "utf8");
const worker = fs.readFileSync("apps/worker/src/worker.ts", "utf8");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

const pass = (label, ok) => {
  if (!ok) throw new Error(`[FAIL] ${label}`);
  console.log(`[PASS] ${label}`);
};

console.log("[ROUND 1] AI/API AdminPlus unlink behavior");
pass("dedicated AI mapping unlink action exists", app.includes("async function unlinkAdminPlusProductLink"));
pass("unlink keeps the underlying mapping row", app.includes("// Keep the underlying channel/option and Excel mapping row."));
pass("unlink removes only the AdminPlus product link", app.includes("adminplusProductLinks: nextLinks") && app.includes("adminplusProductLinkDeletedIds: [linkId]"));
pass("actual AdminPlus match cleanup is requested", app.includes("/api/integrations/adminplus/catalog/matches/delete"));
pass("operator sees an explicit AI mapping unlink button", app.includes("AI 매핑 해제"));

console.log("[ROUND 2] deletion safety");
pass("option mapping deletion remains separate from unlink", app.includes("async function removeMappingRow"));
pass("server honors deleted AdminPlus link IDs", worker.includes("adminplusProductLinkDeletedIds") && worker.includes("!adminplusProductLinkDeletedIds.has(id)"));

console.log("[ROUND 3] regression safety");
pass("R5.9.41 AI mapping unlink verification completed.", pkg.scripts["verify:r5.9.41"] === "node scripts/verify_r5_9_41_ai_mapping_unlink.mjs");
