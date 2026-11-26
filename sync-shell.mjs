// Keep the published HTML atomic while retaining the individual source files.
import { readFileSync, writeFileSync } from "node:fs";

const target = new URL("./index.html", import.meta.url);
const original = readFileSync(target, "utf8");
let html = original;
for (const [file, tag] of [
  ["styles.css", "style"], ["pwa-install.css", "style"],
  ["app.js", "script"], ["pwa-install.js", "script"]
]) {
  const source = readFileSync(new URL("./" + file, import.meta.url), "utf8").trimEnd();
  if (source.toLowerCase().includes("</" + tag)) {
    throw new Error("Unsafe closing tag in inline source: " + file);
  }
  const startMarker = "<!-- shell:" + file + ":start -->";
  const endMarker = "<!-- shell:" + file + ":end -->";
  const start = html.indexOf(startMarker);
  const end = html.indexOf(endMarker, start + startMarker.length);
  if (start < 0 || end < 0) throw new Error("Missing shell markers: " + file);
  html = html.slice(0, start) + startMarker + "\n<" + tag + ">\n" + source +
    "\n</" + tag + ">\n" + endMarker + html.slice(end + endMarker.length);
}
if (process.argv.includes("--check")) {
  if (html !== original) throw new Error("index.html is out of date. Run node sync-shell.mjs.");
} else {
  writeFileSync(target, html);
}
