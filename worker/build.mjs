// Makes the one file you paste into Cloudflare: the Worker code with the kit PDF inside it.
// Run from the bayzicks-website folder:  node worker/build.mjs
// The PDF and the finished file stay outside this repo, so the kit is never published with the site.
import fs from "node:fs";

const root = new URL("../../", import.meta.url);
const pdf = fs.readFileSync(new URL("kit/Remote-Ready-Kit-2027.pdf", root));
if (pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("The kit file is not a PDF");

const code = fs.readFileSync(new URL("index.js", import.meta.url), "utf8");
const slot = 'const KIT_PDF_BASE64 = "";';
if (code.split(slot).length !== 2) throw new Error("Could not find the place for the PDF in index.js");

const out = new URL("kit/paste-into-cloudflare.js", root);
fs.writeFileSync(out, code.replace(slot, `const KIT_PDF_BASE64 = "${pdf.toString("base64")}";`));
console.log("Made kit/paste-into-cloudflare.js,", Math.round(fs.statSync(out).size / 1024), "KB");
