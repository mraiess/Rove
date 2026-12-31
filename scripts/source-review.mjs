import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
const git = (...args) => execFileSync("git", args, { maxBuffer: 48 * 1024 * 1024 });
const names = git("ls-files", "-z").toString().split("\0").filter(Boolean);
const files = [],
  controls = [],
  routes = [],
  hits = [],
  review = [];
const needles = [
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /(?:gh[pousr]_[a-zA-Z0-9]{32,}|github_pat_[a-zA-Z0-9_]{55,}|AKIA[0-9A-Z]{16}|sk-(?:proj-)?[a-zA-Z0-9_-]{25,})/,
  /(?:https?|postgres(?:ql)?):\/\/[^\s/:$]+:[^$\s'"]{6,}@/,
  /(?:SESSION_SECRET|API_KEY|ACCESS_TOKEN|PRIVATE_KEY)\s*[:=]\s*['"][\w+/=-]{20,}/i,
];
const check = (data, file) => {
  if (/(^|\/)(\.env(?:\.local)?|.*\.(?:pem|p12|dump|sqlite|key))$/.test(file))
    hits.push([file, "sensitive path"]);
  if (!data.includes(0))
    needles.forEach((r, i) => {
      if (r.test(data.toString())) hits.push([file, i]);
    });
};
let blobs = 0;
for (const obj of git("rev-list", "--objects", "--all").toString().trim().split("\n")) {
  const [id, ...rest] = obj.split(" ");
  if (!rest.length || git("cat-file", "-t", id).toString().trim() !== "blob") continue;
  check(git("cat-file", "blob", id), id.slice(0, 8) + "/" + rest.join(" "));
  blobs++;
}
for (const file of names) {
  const data = readFileSync(file);
  check(data, file);
  const record = { file, bytes: data.length };
  files.push(record);
  if (data.includes(0)) continue;
  const text = data.toString();
  record.lines = text.split("\n").length;
  if (!/\.(?:tsx?|mjs)$/.test(file)) continue;
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  record.functions = [];
  const walk = (node) => {
    const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
    if (ts.isFunctionDeclaration(node) && node.name) record.functions.push(node.name.text);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(src);
      if (
        ["button", "input", "select", "form", "textarea", "a", "Link", "dialog", "summary"].includes(
          name,
        )
      )
        controls.push([file, line, name, node.getText(src).replace(/\s+/g, " ").slice(0, 125)]);
    }
    if (ts.isCaseClause(node) && file === "lib/desk.ts") routes.push(node.expression.getText(src));
    if (
      ts.isCallExpression(node) &&
      /\.query$/.test(node.expression.getText(src)) &&
      node.arguments.length &&
      ts.isTemplateExpression(node.arguments[0])
    )
      review.push([
        file,
        line,
        node.arguments[0].templateSpans.map((e) => e.expression.getText(src)),
      ]);
    ts.forEachChild(node, walk);
  };
  walk(src);
}
console.log(
  JSON.stringify(
    {
      commits: git("rev-list", "--all", "--count").toString().trim(),
      blobs,
      hits,
      files,
      controls,
      routes,
      review,
    },
    null,
    2,
  ),
);
if (hits.length) process.exitCode = 1;
