/* Runner staging khusus folder baru yang disiapkan oleh --prepare.
 * Tidak membaca .env, tidak link/reset/deploy, tidak menggunakan kredensial hosted.
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { randomUUID, randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const repo = path.resolve(__dirname, "../../..");
const prefix = path.join(fs.realpathSync(os.tmpdir()), "santri-qa-");
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
  !/^(SUPABASE|NEXT_PUBLIC_SUPABASE|PG|DATABASE_URL|DB_URL|SANTRI_STAGING)/i.test(k)));
const sqlFiles = fs.readdirSync(path.join(repo, "supabase/tests"))
  .filter(f => f.endsWith(".sql")).sort();
function command(name, args, cwd, options = {}) {
  const r = spawnSync(name, args, { cwd, env: cleanEnv, encoding: "utf8", timeout: 120000, ...options });
  if (r.status !== 0) throw new Error(`${name}: gagal (${r.status ?? r.error?.code ?? "timeout"}). Periksa log lokal.`);
  return (r.stdout ?? "").trim();
}
function localUrl(value, protocol, port) {
  const u = new URL(value);
  assert.ok(["localhost", "127.0.0.1"].includes(u.hostname), "URL harus loopback");
  assert.equal(u.protocol, protocol);
  assert.equal(u.port, port);
  assert.equal(u.search + u.hash, "");
  return u;
}
function prepare() {
  const folder = fs.mkdtempSync(prefix);
  fs.chmodSync(folder, 0o700);
  command("supabase", ["init"], folder);
  const migrations = path.join(folder, "supabase/migrations");
  fs.mkdirSync(migrations, { recursive: true });
  fs.cpSync(path.join(repo, "supabase/migrations"), migrations, { recursive: true });
  fs.writeFileSync(path.join(folder, ".santri-qa-local"), path.basename(folder), { flag: "wx" });
  console.log("Folder staging dummy:", folder);
  console.log("Di folder tersebut jalankan 'supabase start' (jangan link proyek hosted).");
  console.log("Kembali ke apps/web dan jalankan: node scripts/qa-staging-local.cjs --run " + JSON.stringify(folder));
}
async function run(folderArg, load = false) {
  const folder = fs.realpathSync(folderArg);
  assert.equal(path.dirname(folder), path.dirname(prefix), "Bukan folder QA temporer");
  assert.ok(folder.startsWith(prefix), "Bukan folder QA temporer");
  assert.equal(fs.readFileSync(path.join(folder, ".santri-qa-local"), "utf8"), path.basename(folder));
  // Status stack lokal dari folder baru, tidak pernah dari env.
  const status = JSON.parse(command("supabase", ["status", "--output", "json"], folder));
  const api = localUrl(status.API_URL, "http:", "54321");
  assert.equal(api.pathname, "/");
  assert.equal(api.username + api.password, "");
  const database = localUrl(status.DB_URL, "postgresql:", "54322");
  assert.equal(database.username, "postgres");
  assert.equal(database.password, "postgres");
  assert.equal(database.pathname, "/postgres");
  const anon = status.ANON_KEY ?? status.PUBLISHABLE_KEY;
  const service = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
  assert.ok(anon && service && anon !== service, "Kunci stack lokal belum tersedia");
  const pgEnv = { ...cleanEnv, PGHOST: database.hostname, PGPORT: database.port,
    PGUSER: database.username, PGPASSWORD: database.password, PGDATABASE: "postgres", PGCONNECT_TIMEOUT: "5", PGSSLMODE: "disable" };
  const psql = (args, options = {}) => command("psql", ["-X", "-v", "ON_ERROR_STOP=1", ...args], folder, { env: pgEnv, ...options });
  // Menolak DB yang sudah berisi akun, bahkan bila kebetulan port-nya sama.
  assert.equal(psql(["-Atc", "select count(*) from auth.users"]), "0", "DB tidak kosong; buat stack QA baru");
  assert.equal(psql(["-Atc", "select count(*) from public.santri where nis is null or nis not like 'CONTOH-%'"]), "0", "DB bukan data contoh");
  assert.equal(psql(["-Atc", "select count(*) from public.santri"]), "6", "Seed dummy wajib tersedia");
  const client = key => createClient(api.origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { timeout: 25_000, retry: false },
    global: { fetch: (input, init) => {
      const target = new URL(typeof input === "string" ? input : input.url ?? String(input));
      assert.equal(target.origin, api.origin, "Akses keluar dari stack QA ditolak");
      const timeout = AbortSignal.timeout(target.pathname.startsWith("/auth/") ? 12_000 : 25_000);
      const signal = init?.signal ? AbortSignal.any([init.signal,timeout]) : timeout;
      return fetch(input, { ...init, signal, redirect: "error" });
    }},
  });
  const admin = client(service);
  if (load) {
    // Do not let QA create notification jobs for a real service.
    psql(["-c", "update public.pengaturan_whatsapp set aktif=false where id"]);
    await require("./uji-beban-supabase-lokal.cjs").run({client: () => client(anon), admin});
    console.log("Skenario beban selesai. Akun/data fiktif tetap di stack terisolasi; hentikan stack khusus QA.");
    return;
  }
  const accounts = {};
  const loginDummy = [];
  const roles = ["admin", "pengajar_hifzh", "pengajar_diniyyah", "pengajar_ekstrakurikuler", "musyrif", "wali", "wali_lain"];
  const child = "d0000000-0000-4000-8000-000000000001";
  const other = "d0000000-0000-4000-8000-000000000002";
  const ok = ({error, data}, label) => { assert.ok(!error, label + " gagal"); return data; };
  for (const role of roles) {
    const email = `qa-${role}-${randomUUID().slice(0,8)}@example.test`;
    const password = "Qa!9" + randomBytes(16).toString("hex");
    const {user} = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true,
      app_metadata: { profil_dikelola_admin: true }, user_metadata: { nama: "QA " + role } }), "Buat Auth " + role);
    ok(await admin.from("profiles").insert({ id: user.id, nama: "QA " + role, peran: role === "wali_lain" ? "wali" : role }), "Profil " + role);
    if (role.startsWith("pengajar_") || role === "musyrif") ok(await admin.from("pengajar_kelas").insert({ profile_id: user.id, peran: role, kelas_id: "a0000000-0000-4000-8000-000000000001" }), "Tautan kelas " + role);
    if (role.startsWith("wali")) ok(await admin.from("wali_santri").insert({ profile_id: user.id, santri_id: role === "wali" ? child : other }), "Tautan wali");
    const supa = client(anon);
    const session = ok(await supa.auth.signInWithPassword({ email, password }), "Login " + role);
    assert.equal(session.user.id, user.id);
    accounts[role] = { client: supa, id: user.id };
    loginDummy.push({ role, email, password });
    const profile = ok(await supa.from("profiles").select("peran").eq("id", user.id).single(), "Baca profil");
    assert.equal(profile.peran, role === "wali_lain" ? "wali" : role);
    console.log("PASS login dan profil:", role);
  }
  const guest = await client(anon).from("santri").select("id");
  assert.ok(guest.error || guest.data?.length === 0, "Santri bocor ke anon");
  const archive = ok(await admin.from("arsip_kredensial").insert({
    nama: "QA arsip dummy", email: "qa-arsip@example.test", sandi: "DummyOnly!123",
    peran: "wali",
  }).select("id").single(), "Fixture arsip");
  for (const role of roles) {
    const result = await accounts[role].client.from("arsip_kredensial").select("id").eq("id", archive.id);
    if (role === "admin") assert.equal(ok(result, "Admin membaca arsip").length, 1);
    else assert.ok(result.error || result.data?.length === 0, "Arsip bocor ke " + role);
  }
  ok(await admin.from("arsip_kredensial").delete().eq("id", archive.id), "Hapus fixture arsip");
  console.log("PASS anon dan isolasi arsip kredensial");
  const a = accounts.wali, b = accounts.wali_lain;
  for (const [acct, own, foreign] of [[a, child, other], [b, other, child]]) {
    assert.equal(ok(await acct.client.from("santri").select("id").eq("id", own), "Baca anak sendiri").length, 1);
    assert.equal(ok(await acct.client.from("santri").select("id").eq("id", foreign), "Akses anak asing").length, 0);
  }
  // WebP kecil fiktif; actual Storage API, bukan hanya tabel metadata.
  const webp = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");
  const bucket = acct => acct.client.storage.from("foto-profil");
  const ownPath = a.id + "/avatar.webp", foreignPath = b.id + "/avatar.webp";
  ok(await bucket(a).upload(ownPath, webp, { contentType: "image/webp", upsert: true }), "Upload sendiri");
  assert.ok((await bucket(b).download(ownPath)).error, "Wali lain dapat mengambil foto!");
  assert.ok((await bucket(a).upload(foreignPath, webp, { contentType: "image/webp", upsert: true })).error, "Upload lintas akun lolos!");
  ok(await bucket(a).download(ownPath), "Unduh sendiri");
  ok(await bucket(a).remove([ownPath]), "Hapus sendiri");
  console.log("PASS isolasi wali dan Storage API foto profil");
  for (const file of sqlFiles) {
    psql(["-q", "-f", path.join(repo, "supabase/tests", file)], { stdio: ["ignore", "ignore", "inherit"] });
    console.log("PASS SQL:", file);
  }
  for (const role of roles) ok(await accounts[role].client.auth.signOut(), "Logout " + role);
  if (process.argv.includes("--browser-credentials")) {
    const file = path.join(folder, "qa-login-dummy.json");
    fs.writeFileSync(file, JSON.stringify(loginDummy, null, 2), { mode: 0o600, flag: "wx" });
    console.log("Kredensial fiktif disimpan HANYA di folder staging:", path.basename(file));
  }
  console.log("PASS suite staging lokal; akun dummy tetap di stack ini. Tidak ada deployment.");
}
(async () => {
  if (process.argv[2] === "--check") {
    const required = ["supabase", "docker", "psql"];
    let all = true;
    for (const executable of required) {
      const r = spawnSync(executable, ["--version"], { encoding: "utf8", timeout: 10000 });
      console.log(executable + ": " + (r.status === 0 ? "tersedia" : "BELUM TERSEDIA"));
      all &&= r.status === 0;
    }
    console.log(sqlFiles.length + " skrip SQL ditemukan; belum dijalankan.");
    process.exitCode = all ? 0 : 1;
  } else if (process.argv[2] === "--prepare") prepare();
  else if (["--run", "--load"].includes(process.argv[2]) && process.argv[3]) await run(process.argv[3], process.argv[2] === "--load");
  else throw new Error("Gunakan --check, --prepare, --run <folder QA baru>, atau --load <folder QA baru>.");
})().catch(error => {
  console.error("GAGAL QA staging:", error.message);
  process.exitCode = 1;
});
