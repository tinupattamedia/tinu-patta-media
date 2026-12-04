// Membuat manifest rilis (SHA-256 file yang disetujui) untuk tests/consent/prod-check.cjs.
//   node tests/consent/make-manifest.cjs <versi> [--root dir] [--out file]
// Default: root = repo, out = docs/claude/release/manifest-<versi>.json. Manifest harus dibuat ulang setiap kali
// salah satu file di bawah berubah, dan ikut direview (dual-agent) bersama rilis.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILES = ['index.html', 'shore-based/index.html', 'portal/index.html', 'consent.js'];
function build(version, read) {
  return { version, generatedFrom: 'tests/consent/make-manifest.cjs', files: Object.fromEntries(FILES.map(f => [f, crypto.createHash('sha256').update(read(f)).digest('hex')])) };
}
module.exports = { build, FILES };
if (require.main === module) {
  const a = process.argv.slice(2); const v = a[0];
  if (!v) { console.error('pakai: make-manifest.cjs <versi>'); process.exit(2); }
  const opt = k => { const i = a.indexOf(k); return i > -1 ? a[i + 1] : null; };
  const root = path.resolve(opt('--root') || path.join(__dirname, '..', '..'));
  const out = opt('--out') || path.join(__dirname, '..', '..', 'docs/claude/release', `manifest-${v}.json`);
  const m = build(v, f => fs.readFileSync(path.join(root, f)));
  fs.writeFileSync(out, JSON.stringify(m, null, 2) + '\n');
  console.log(out); console.log(JSON.stringify(m, null, 2));
}
