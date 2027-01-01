import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { posix, relative, resolve, sep } from "node:path";
import ts from "typescript";

const root = process.cwd();
// Match the slash-delimited rule paths and graph keys on Windows as well.
const { dirname, join } = posix;
const workspaces = ["apps", "packages"].flatMap((parent) =>
  readdirSync(parent, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(parent, entry.name, "package.json")) &&
        existsSync(join(parent, entry.name, "src")),
    )
    .map((entry) => join(parent, entry.name)),
);
const manifests = new Map(
  workspaces.map((path) => [
    path,
    JSON.parse(readFileSync(join(path, "package.json"), "utf8")),
  ]),
);
const byName = new Map(
  [...manifests].map(([path, manifest]) => [manifest.name, path]),
);
function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? files(path)
      : /\.tsx?$/.test(path)
        ? [path]
        : [];
  });
}
function owner(path) {
  return workspaces.find((workspace) => path.startsWith(workspace + "/"));
}
function violation(from, specifier, to) {
  const source = owner(from),
    target = to && owner(to);
  if (
    (specifier === "node:sqlite" || specifier === "pg") &&
    source !== "packages/persistence" &&
    !from.endsWith(".test.ts")
  )
    return "Database drivers are infrastructure-only";
  if (
    source === "apps/backend" &&
    from.includes("/routes/") &&
    specifier === "zod"
  )
    return "Route schemas must live in boundary validators";
  if (
    (specifier === "openai" ||
      specifier === "@anthropic-ai/sdk" ||
      specifier === "ai" ||
      specifier.startsWith("@ai-sdk/")) &&
    source !== "packages/clients"
  )
    return "Provider SDKs belong in the shared agent client";
  if (specifier === "fastify" && source !== "apps/backend")
    return "Fastify is transport-only";
  if (source === "packages/contracts" && target && target !== source)
    return "Contracts must not depend on implementation";
  if (
    (source === "packages/user-preference-engine" ||
      source === "packages/knowledge-opportunity-engine" ||
      source === "packages/research-curation-engine" ||
      source === "packages/learning-session-engine") &&
    target &&
    target !== source &&
    target !== "packages/contracts"
  )
    return "Core must not depend on adapters";
  if (source === "packages/persistence" && target && target.startsWith("apps/"))
    return "Persistence must not depend on an app";
  if (
    source === "apps/frontend" &&
    target &&
    target !== source &&
    target !== "packages/contracts"
  )
    return "Frontend can only consume contracts";
  if (
    source === "apps/backend" &&
    (from.startsWith("apps/backend/src/http/") ||
      from.includes("/modules/user-preference-engine/routes/") ||
      from.includes("/modules/knowledge-opportunities/") ||
      from.includes("/modules/research-curation/") ||
      from.includes("/modules/learning-sessions/") ||
      from.includes("/modules/user-preference-engine/http/")) &&
    target === "packages/persistence"
  )
    return "HTTP routes must call application services";
  if (
    (source === "packages/user-preference-engine" ||
      source === "packages/knowledge-opportunity-engine" ||
      source === "packages/research-curation-engine" ||
      source === "packages/learning-session-engine") &&
    (from.endsWith(".policy.ts") ||
      ((from.endsWith(".validators.ts") || from.endsWith(".mappers.ts")) &&
        from.includes("/src/modules/"))) &&
    target === source &&
    to !== "packages/user-preference-engine/src/shared/canonical.ts" &&
    !to?.endsWith(".policy.ts") &&
    !to?.endsWith(".validators.ts") &&
    !to?.endsWith(".mappers.ts")
  )
    return "Domain policy may not depend on application or persistence";
  if (to?.startsWith("tests/"))
    return "Production source cannot depend on test code";
  if (specifier.startsWith(".") && target && source !== target)
    return "Cross-package relative import";
  return undefined;
}
assert.equal(
  violation(
    "packages/user-preference-engine/src/modules/preferences/preferences.service.ts",
    "@baymax/persistence/user-preference-engine",
    "packages/persistence/src/modules/user-preference-engine/postgres.ts",
  ),
  "Core must not depend on adapters",
);
assert.equal(
  violation("apps/backend/src/http/routes/topics.ts", "node:sqlite"),
  "Database drivers are infrastructure-only",
);
assert.equal(
  violation(
    "packages/user-preference-engine/src/modules/preferences/preferences.policy.ts",
    "./preferences.service.ts",
    "packages/user-preference-engine/src/modules/preferences/preferences.service.ts",
  ),
  "Domain policy may not depend on application or persistence",
);
assert.equal(
  violation(
    "packages/user-preference-engine/src/modules/preferences/preferences.policy.ts",
    "@baymax/contracts/user-preference-engine",
    "packages/contracts/src/user-preference-engine/index.ts",
  ),
  undefined,
);
assert.equal(
  violation(
    "apps/backend/src/modules/user-preference-engine/routes/preferences.ts",
    "zod",
  ),
  "Route schemas must live in boundary validators",
);
assert.equal(
  violation(
    "apps/backend/src/modules/user-preference-engine/routes/preferences.ts",
    "openai",
  ),
  "Provider SDKs belong in the shared agent client",
);
const graph = new Map();
const failures = [];
for (const workspace of workspaces) {
  const manifest = manifests.get(workspace);
  for (const path of files(join(workspace, "src"))) {
    if (/\.(test|spec)\.tsx?$/.test(path) || path.includes("/testkit/"))
      failures.push(path + ": tests belong under the root tests directory");
    const source = ts.createSourceFile(
      path,
      readFileSync(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const edges = [];
    const check = (specifier, typeOnly) => {
      let target;
      if (specifier.startsWith(".")) {
        const candidate = relative(root, resolve(dirname(path), specifier))
          .split(sep)
          .join("/");
        target = [
          candidate,
          candidate + ".ts",
          candidate + ".tsx",
          join(candidate, "index.ts"),
        ].find(existsSync);
      } else if (specifier.startsWith("@baymax/")) {
        const packageName = specifier.split("/").slice(0, 2).join("/");
        const targetWorkspace = byName.get(packageName);
        if (!targetWorkspace || !manifest.dependencies?.[packageName])
          failures.push(
            path + ": undeclared workspace dependency " + packageName,
          );
        if (targetWorkspace) {
          const exports = manifests.get(targetWorkspace).exports;
          const key =
            specifier === packageName
              ? "."
              : "." + specifier.slice(packageName.length);
          let entry = exports?.[key];
          if (!entry)
            for (const [pattern, value] of Object.entries(exports ?? {}))
              if (pattern.endsWith("*") && key.startsWith(pattern.slice(0, -1)))
                entry = value.replace("*", key.slice(pattern.length - 1));
          if (typeof entry !== "string")
            failures.push(path + ": private or missing export " + specifier);
          else target = join(targetWorkspace, entry);
        }
      }
      const issue = violation(path, specifier, target);
      if (issue) failures.push(path + ": " + issue + " (" + specifier + ")");
      if (!typeOnly && target && /\.tsx?$/.test(target)) edges.push(target);
    };
    function checkNetwork(node) {
      if (ts.isCallExpression(node)) {
        const expression = node.expression;
        const directFetch =
          ts.isIdentifier(expression) && expression.text === "fetch";
        const globalFetch =
          ts.isPropertyAccessExpression(expression) &&
          ts.isIdentifier(expression.expression) &&
          expression.expression.text === "globalThis" &&
          expression.name.text === "fetch";
        if (
          (directFetch || globalFetch) &&
          path !== "packages/clients/src/http/http.service.ts" &&
          path !== "apps/frontend/src/services/api.service.ts"
        )
          failures.push(
            path + ": direct network calls belong in the client service",
          );
      }
      ts.forEachChild(node, checkNetwork);
    }
    checkNetwork(source);
    for (const statement of source.statements) {
      if (
        (ts.isImportDeclaration(statement) ||
          ts.isExportDeclaration(statement)) &&
        statement.moduleSpecifier &&
        ts.isStringLiteral(statement.moduleSpecifier)
      ) {
        // Type-only imports are checked for direction, but not runtime cycles.
        check(
          statement.moduleSpecifier.text,
          statement.importClause?.isTypeOnly || statement.isTypeOnly,
        );
      }
    }
    graph.set(path, edges);
  }
}
const active = new Set(),
  visited = new Set();
function visit(path) {
  if (active.has(path)) {
    failures.push("Runtime dependency cycle at " + path);
    return;
  }
  if (visited.has(path)) return;
  active.add(path);
  for (const next of graph.get(path) ?? []) visit(next);
  active.delete(path);
  visited.add(path);
}
for (const path of graph.keys()) visit(path);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "Architecture boundaries passed (" + graph.size + " source modules)",
  );
