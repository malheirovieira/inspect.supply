// Redefine o e-mail e a senha de um administrador do Supply (papel ADMIN, o
// maior do sistema) e garante que ele está ativo.
//
//   npm run reset-admin -- --novo-email pessoa@empresa.com.br
//   npm run reset-admin -- --atual admin@antigo.com.br --novo-email pessoa@empresa.com.br
//
// Sem --atual, usa o único ADMIN do banco (com mais de um, lista e pede --atual).
// A senha nova é digitada no terminal (não aparece na tela nem fica no histórico).
// Usa o .env.local: SUPABASE_SERVICE_ROLE_KEY (login no Supabase Auth) e
// DIRECT_URL (cadastro em public.users). Se o Supabase recusar, o banco é desfeito.
const { config } = require("dotenv");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

config({ path: ".env.local", quiet: true });

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? (process.argv[i + 1] ?? "").trim().toLowerCase() : "";
}

const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Lê a senha sem mostrar o que é digitado.
function askHidden(question) {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    if (!stdin.isTTY) {
      let data = "";
      stdin.on("data", (c) => (data += c)).on("end", () => resolve(data.split(/\r?\n/)[0]));
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (ch) => {
      if (ch === "\r" || ch === "\n" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(value);
      } else if (ch === "\u0003") {
        process.stdout.write("\n");
        process.exit(1);
      } else if (ch === "\u0008" || ch === "\u007f") {
        value = value.slice(0, -1);
      } else {
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

// Lê postgresql://usuario:senha@servidor:porta/banco?... sem depender de URL:
// a senha pode ter @ # / ? sem codificar. O servidor vem depois do ÚLTIMO @.
function parseDbUrl(raw) {
  const unescape = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  let rest = raw.slice(raw.indexOf("://") + 3);
  const at = rest.lastIndexOf("@");
  const userInfo = at >= 0 ? rest.slice(0, at) : "";
  rest = at >= 0 ? rest.slice(at + 1) : rest;
  const q = rest.indexOf("?");
  if (q >= 0) rest = rest.slice(0, q);
  const slash = rest.indexOf("/");
  const database = slash >= 0 ? rest.slice(slash + 1) : "";
  const hostPort = slash >= 0 ? rest.slice(0, slash) : rest;
  const colon = hostPort.lastIndexOf(":");
  const sep = userInfo.indexOf(":");
  return {
    host: colon >= 0 ? hostPort.slice(0, colon) : hostPort,
    port: colon >= 0 ? Number(hostPort.slice(colon + 1)) || 5432 : 5432,
    database: unescape(database) || "postgres",
    user: unescape(sep >= 0 ? userInfo.slice(0, sep) : userInfo),
    password: sep >= 0 ? unescape(userInfo.slice(sep + 1)) : undefined,
  };
}

async function main() {
  const current = arg("atual");
  const newEmail = arg("novo-email");
  if (!validEmail(newEmail) || (current && !validEmail(current))) {
    console.error("Uso: npm run reset-admin -- [--atual admin@antigo.com.br] --novo-email pessoa@empresa.com.br");
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const directUrl = process.env.DIRECT_URL;
  if (!url || !serviceKey || !directUrl) {
    console.error("Preencha NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DIRECT_URL no .env.local.");
    process.exit(1);
  }

  const db = new Client({ ...parseDbUrl(directUrl), ssl: { rejectUnauthorized: false } });
  try {
    await db.connect();
  } catch (err) {
    console.error(`Não foi possível conectar ao banco (DIRECT_URL do .env.local): ${err.message}${err.code ? ` [${err.code}]` : ""}`);
    process.exitCode = 1;
    return;
  }
  try {
    // Qual administrador.
    const { rows: admins } = await db.query(
      current
        ? "select u.id, u.email, u.name, c.name as company from public.users u join public.companies c on c.id = u.company_id where lower(u.email) = $1"
        : "select u.id, u.email, u.name, c.name as company from public.users u join public.companies c on c.id = u.company_id where u.role = 'ADMIN' order by u.created_at",
      current ? [current] : []
    );
    if (admins.length === 0) {
      console.error(current ? `Nenhum usuário com o e-mail ${current}.` : "Nenhum administrador encontrado.");
      process.exitCode = 1;
      return;
    }
    if (admins.length > 1) {
      console.error("Há mais de um administrador. Rode de novo com --atual <e-mail> de um destes:");
      for (const a of admins) console.error(`  ${a.email}  (${a.name}, ${a.company})`);
      process.exitCode = 1;
      return;
    }
    const admin = admins[0];

    // O novo e-mail não pode ser de outra pessoa.
    const { rows: taken } = await db.query("select 1 from public.users where lower(email) = $1 and id <> $2", [newEmail, admin.id]);
    if (taken.length > 0) {
      console.error(`O e-mail ${newEmail} já pertence a outro usuário do Supply.`);
      process.exitCode = 1;
      return;
    }

    console.log(`Administrador: ${admin.name} <${admin.email}> (${admin.company})`);
    console.log(`Novo e-mail:   ${newEmail}`);
    const password = await askHidden("Nova senha (mín. 8 caracteres): ");
    const confirm = await askHidden("Repita a nova senha: ");
    if (password.length < 8) { console.error("A senha precisa ter pelo menos 8 caracteres."); process.exitCode = 1; return; }
    if (password !== confirm) { console.error("As senhas não são iguais."); process.exitCode = 1; return; }

    await db.query("begin");
    await db.query(
      "update public.users set email = $1, role = 'ADMIN', active = true, must_change_password = false, updated_at = now() where id = $2",
      [newEmail, admin.id]
    );
    const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await supabase.auth.admin.updateUserById(admin.id, { email: newEmail, password, email_confirm: true });
    if (error) {
      await db.query("rollback");
      console.error(`O Supabase recusou a alteração (nada foi mudado): ${error.message}`);
      process.exitCode = 1;
      return;
    }
    await db.query("commit");
    console.log("Pronto. Entre no Supply com o novo e-mail e a nova senha.");
  } catch (err) {
    await db.query("rollback").catch(() => {});
    console.error(`Não foi possível concluir (nada foi mudado no banco): ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(`Erro: ${err.message}${err.code ? ` [${err.code}]` : ""}`);
  process.exit(1);
});
