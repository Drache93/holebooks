// Checks the server bundle the adapter writes to build/server (run after
// `npm run build`). The adapter keeps every package in "dependencies" outside
// the bundle, for Bare to load at run time. But a CommonJS package that esbuild
// bundles can't require() one of those from inside an ES module: it throws
// "Dynamic require of ... is not supported" as the app starts, and closes it.
// A pure JS package that bundled code requires belongs in devDependencies, so
// esbuild bundles it too.
import fs from "fs";
import path from "path";

const found = new Map();

for (const file of walk(path.join("build", "server"))) {
  if (!file.endsWith(".js")) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const [, name] of text.matchAll(/__require\("([^"]+)"\)/g)) {
    if (!found.has(name)) found.set(name, file);
  }
}

if (found.size) {
  for (const [name, file] of found)
    console.error(`${file} requires "${name}" at run time`);
  console.error(
    '\nThe app would stop as it starts. Move these from "dependencies" to "devDependencies" in package.json, so esbuild bundles them.',
  );
  process.exit(1);
}

console.log("The server bundle requires nothing at run time");

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else yield p;
  }
}
