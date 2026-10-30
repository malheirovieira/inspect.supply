// Cria a primeira empresa e o primeiro administrador do Supply.
//
//   npm run first-admin -- --empresa "Nome da empresa" --nome "Nome da pessoa" --email pessoa@empresa.com.br
//
// Usa o .env.local: SUPABASE_SERVICE_ROLE_KEY (cria o login no Supabase Auth)
// e DIRECT_URL (grava empresa e usuário). Gera uma senha temporária,
// mostrada UMA vez no terminal; no primeiro acesso o sistema pede a troca.
// Se a gravação no banco falhar, o login criado é apagado.
const crypto = require("node:crypto");
const { config } = require("dotenv");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

config({ path: ".env.local", quiet: true });

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? (process.argv[i + 1] ?? "").trim() : "";
}

const slugify = (text) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "empresa";

async function main() {
  const companyName = arg("empresa");
  const name = arg("nome");
  const email = arg("email").toLowerCase();
  if (!companyName || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Uso: npm run first-admin -- --empresa "Nome da empresa" --nome "Nome da pessoa" --email pessoa@empresa.com.br');
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const directUrl = process.env.DIRECT_URL;
  if (!url || !serviceKey || !directUrl || directUrl.includes("preencher")) {
    console.error("Preencha NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DIRECT_URL no .env.local.");
    process.exit(1);
  }

  const password = `Sp-${crypto.randomBytes(9).toString("base64url")}`;
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) {
    console.error(`Não foi possível criar o login: ${error?.message ?? "sem resposta"}`);
    process.exit(1);
  }

  let db;
  try {
    db = new Client({ connectionString: directUrl });
    await db.connect();
  } catch (err) {
    await supabase.auth.admin.deleteUser(data.user.id).catch(() => {});
    console.error(`Não foi possível conectar ao banco (o login foi desfeito): ${err.message}`);
    process.exitCode = 1;
    return;
  }
  try {
    await db.query("begin");
    const { rows } = await db.query(
      "insert into public.companies (name, slug) values ($1, $2 || '-' || substr(md5(random()::text), 1, 6)) returning id",
      [companyName, slugify(companyName)]
    );
    await db.query(
      "insert into public.users (id, company_id, name, email, role, must_change_password) values ($1, $2, $3, $4, 'ADMIN', true)",
      [data.user.id, rows[0].id, name, email]
    );
    await db.query("commit");
  } catch (err) {
    await db.query("rollback").catch(() => {});
    await supabase.auth.admin.deleteUser(data.user.id).catch(() => {});
    console.error(`Não foi possível gravar no banco (o login foi desfeito): ${err.message}`);
    process.exitCode = 1;
    return;
  } finally {
    await db.end();
  }

  console.log("Empresa e administrador criados.");
  console.log(`  E-mail: ${email}`);
  console.log(`  Senha temporária (aparece só agora): ${password}`);
  console.log("No primeiro acesso o Supply pede uma senha nova.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
