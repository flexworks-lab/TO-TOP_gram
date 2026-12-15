import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { cp, mkdir, rm } from "node:fs/promises";

const require = createRequire(import.meta.url);
const root = process.cwd();
const publicDir = join(root, "public");
const targets = [
  ["@mercuryworkshop/scramjet/path", "scram"],
  ["@mercuryworkshop/scramjet-controller", "controller"],
  ["@mercuryworkshop/scramjet-utils", "utils"],
  ["@mercuryworkshop/libcurl-transport", "libcurl"]
];

for (const [entry, target] of targets) {
  const source = dirname(require.resolve(entry));
  const destination = join(publicDir, target);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true });
  console.log(`Copied ${entry} -> public/${target}`);
}
