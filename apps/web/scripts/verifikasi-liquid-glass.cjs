// Kontrak warna bersama; tidak menggunakan sesi atau database produksi.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const read = (path) => readFileSync(resolve(__dirname, "../src", path), "utf8");
const theme = read("app/liquid-glass.css");
const auth = read("app/akses-kaca.css");
const layout = read("app/layout.tsx");
const imports = [...layout.matchAll(/import "\.\/([^"]+\.css)";/g)].map((m) => m[1]);
assert.equal(imports.at(-1), "liquid-glass.css", "Token bersama harus menang atas CSS UI lama");
const blocks = [
  theme.match(/:root\s*\{([^}]+)\}/)[1],
  theme.match(/html\[data-tema="gelap"\]\s*\{([^}]+)\}/)[1],
];
const colors = blocks.map(block => Object.fromEntries([...block.matchAll(/(--liquid-[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()])));
for (const [i, expected] of [
  ["#163b32", "#44635a", "linear-gradient(155deg, #fcfefdd9, #eff6f0c7)"],
  ["#e1eee4", "#c0d2c9", "linear-gradient(155deg, #192e28dc, #11261ed3)"],
].entries()) {
  assert.deepEqual(["--liquid-ink", "--liquid-muted", "--liquid-panel"].map(k => colors[i][k]), expected);
}
for (const [alias, value] of Object.entries({
  "--akses-panel-kaca": "--liquid-panel",
  "--akses-ink": "--liquid-ink",
  "--akses-muted": "--liquid-muted",
  "--akses-kaca-input": "--liquid-input",
  "--akses-kaca-garis": "--liquid-input-edge",
  "--akses-kaca-bingkai": "--liquid-rim",
})) assert.ok(auth.includes(alias + ": var(" + value + ");"), alias);
assert.ok(auth.includes("backdrop-filter: var(--liquid-blur);"));
assert.ok(theme.includes("--ui-card-fill: var(--liquid-panel);"));
assert.ok(theme.includes("backdrop-filter: var(--liquid-blur);"));
assert.ok(theme.includes("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))"));
// Kontras palet pada permukaan solid dan permukaan terkomposit perkiraan.
const lum = hex => {
  const rgb = hex.slice(1,7).match(/.{2}/g).map(x => parseInt(x,16)/255).map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
};
const contrast = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
for(const [i, surfaces] of [["#eff6f0","#d7e9df"],["#192e28","#213e36"]].entries()){
  for(const token of ["--liquid-ink","--liquid-muted"]) for(const surface of surfaces)
    assert.ok(contrast(colors[i][token],surface)>=4.5, token+" / "+surface);
}
console.log("Lulus: token Liquid Glass terang/gelap, login, kerangka, fallback, dan kontras palet.");
