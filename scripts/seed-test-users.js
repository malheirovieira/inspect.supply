// Cria (ou atualiza) as 5 contas de teste do fluxo de compra da EngeBag.
//
//   npm run seed:test-users
//
// Contas (logins fictícios, domínio reservado example.com, que não recebe e-mail):
//   comprador.teste@example.com     Comprador Teste       Comprador: comprar e receber na EngeBag
//   emilson.teste@example.com       Emilson Teste         Diretoria da EngeBag
//   amilton.teste@example.com       Amilton Teste         Diretoria da EngeBag
//   solicitante.ti.teste@example.com Solicitante TI Teste Pede na EngeBag e cria no setor TI
//   gestor.ti.teste@example.com     Gestor TI Teste       Gestor do setor TI
//
// Pode rodar quantas vezes quiser: não duplica contas; acerta o papel, as permissões e a senha.
// O setor TI (ligado à EngeBag) é reaproveitado se existir e criado se não existir.
//
// Usa o .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DIRECT_URL. A senha das
// 5 contas vem de SUPPLY_TEST_PASSWORD; se faltar, o script gera uma e grava no .env.local
// (fora do Git). A senha nunca aparece no terminal.
const crypto = require("node:crypto");
const fs = require("node:fs");
const { config } = require("dotenv");
const { Client } = require("pg");
const { createClient } = require("@supabase/supabase-js");

const ENV_FILE = ".env.local";
config({ path: ENV_FILE, quiet: true });

const UNIT_PREFIX = "ENG";
const SECTOR = "TI";
const ACCOUNTS = [
  { email: "comprador.teste@example.com", name: "Comprador Teste", role: "BUYER", unit: { canRequest: false, canBuy: true, canReceive: true, isDirector: false } },
  { email: "emilson.teste@example.com", name: "Emilson Teste", role: "REQUESTER", unit: { canRequest: false, canBuy: false, canReceive: false, isDirector: true } },
  { email: "amilton.teste@example.com", name: "Amilton Teste", role: "REQUESTER", unit: { canRequest: false, canBuy: false, canReceive: false, isDirector: true } },
  {
    email: "solicitante.ti.teste@example.com", name: "Solicitante TI Teste", role: "REQUESTER",
    unit: { canRequest: true, canBuy: false, canReceive: false, isDirector: false },
    sector: { canCreate: true, canViewSector: false, isManager: false },
  },
  {
    email: "gestor.ti.teste@example.com", name: "Gestor TI Teste", role: "REQUESTER",
    sector: { canCreate: false, canViewSector: true, isManager: true },
  },
];

// Senha das contas de teste: a do .env.local ou uma nova, gravada lá.
function testPassword() {
  const current = (process.env.SUPPLY_TEST_PASSWORD ?? "").trim();
  if (current.length >= 10) return { password: current, created: false };
  const password = `Teste-${crypto.randomBytes(9).toString("base64url")}`;
  const text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8") : "";
  const line = `SUPPLY_TEST_PASSWORD=${password}`;
  const next = /^SUPPLY_TEST_PASSWORD=.*$/m.test(text)
    ? text.replace(/^SUPPLY_TEST_PASSWORD=.*$/m, line)
    : `${text}${text.endsWith("\n") || text.length === 0 ? "" : "\n"}\n# Senha das contas de teste (npm run seed:test-users)\n${line}\n`;
  fs.writeFileSync(ENV_FILE, next);
  return { password, created: true };
}

async function findAuthUser(supabase, email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Não foi possível listar os logins: ${error.message}`);
    const found = data.users.find((u) => (u.email ?? "").toLowerCase() === email);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const directUrl = process.env.DIRECT_URL;
  if (!url || !serviceKey || !directUrl || directUrl.includes("preencher")) {
    console.error("Preencha NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DIRECT_URL no .env.local.");
    process.exit(1);
  }
  const { password, created } = testPassword();
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const db = new Client({ connectionString: directUrl, ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const unit = (await db.query("select id, company_id, name from public.business_units where prefix = $1", [UNIT_PREFIX])).rows[0];
    if (!unit) throw new Error(`Empresa com a sigla ${UNIT_PREFIX} não encontrada.`);
    const companyId = unit.company_id;

    // Setor TI: reaproveita o que existir (sem diferenciar maiúsculas) e garante o vínculo com a EngeBag.
    await db.query("begin");
    let sector = (await db.query("select id, name from public.departments where company_id = $1 and lower(name) = lower($2)", [companyId, SECTOR])).rows[0];
    const sectorCreated = !sector;
    if (!sector) sector = (await db.query("insert into public.departments (company_id, name) values ($1, $2) returning id, name", [companyId, SECTOR])).rows[0];
    await db.query(
      `insert into public.department_business_units (department_id, business_unit_id, company_id)
       select $1, $2, $3 where not exists (select 1 from public.department_business_units where department_id = $1 and business_unit_id = $2)`,
      [sector.id, unit.id, companyId]);
    await db.query("commit");

    const report = [];
    for (const account of ACCOUNTS) {
      // Login no Supabase Auth: cria ou acerta a senha (e-mail já confirmado).
      let authUser = await findAuthUser(supabase, account.email);
      let action = "atualizada";
      if (!authUser) {
        const { data, error } = await supabase.auth.admin.createUser({ email: account.email, password, email_confirm: true, user_metadata: { name: account.name } });
        if (error || !data.user) throw new Error(`Não foi possível criar o login de ${account.email}: ${error?.message ?? "sem resposta"}`);
        authUser = data.user;
        action = "criada";
      } else {
        const { error } = await supabase.auth.admin.updateUserById(authUser.id, { password, email_confirm: true, ban_duration: "none" });
        if (error) throw new Error(`Não foi possível atualizar o login de ${account.email}: ${error.message}`);
      }

      await db.query("begin");
      try {
        const other = (await db.query("select id from public.users where company_id = $1 and lower(email) = $2 and id <> $3", [companyId, account.email, authUser.id])).rows[0];
        if (other) throw new Error(`O e-mail ${account.email} já está em outro usuário do Supply.`);
        await db.query(
          `insert into public.users (id, company_id, name, email, role, active, must_change_password)
           values ($1, $2, $3, $4, $5, true, false)
           on conflict (id) do update set name = excluded.name, role = excluded.role, active = true, must_change_password = false,
             access_until = null, blocked_at = null, blocked_reason = null, blocked_by = null, updated_at = now()`,
          [authUser.id, companyId, account.name, account.email, account.role]);
        // Permissões na EngeBag e no setor TI: exatamente as da conta (o que sobrar é apagado).
        if (account.unit) {
          await db.query(
            `insert into public.business_unit_members (business_unit_id, user_id, company_id, can_request, can_buy, can_receive, is_director)
             values ($1, $2, $3, $4, $5, $6, $7)
             on conflict (business_unit_id, user_id) do update set can_request = excluded.can_request, can_buy = excluded.can_buy,
               can_receive = excluded.can_receive, is_director = excluded.is_director`,
            [unit.id, authUser.id, companyId, account.unit.canRequest, account.unit.canBuy, account.unit.canReceive, account.unit.isDirector]);
        } else {
          await db.query("delete from public.business_unit_members where business_unit_id = $1 and user_id = $2", [unit.id, authUser.id]);
        }
        if (account.sector) {
          await db.query(
            `insert into public.department_members (department_id, user_id, company_id, can_create, can_view_sector, is_manager)
             values ($1, $2, $3, $4, $5, $6)
             on conflict (department_id, user_id) do update set can_create = excluded.can_create, can_view_sector = excluded.can_view_sector,
               is_manager = excluded.is_manager`,
            [sector.id, authUser.id, companyId, account.sector.canCreate, account.sector.canViewSector, account.sector.isManager]);
        } else {
          await db.query("delete from public.department_members where department_id = $1 and user_id = $2", [sector.id, authUser.id]);
        }
        await db.query("commit");
      } catch (err) {
        await db.query("rollback").catch(() => {});
        throw err;
      }
      report.push({ conta: account.name, login: account.email, situacao: action });
    }

    console.log(`Setor ${sector.name} ${sectorCreated ? "criado" : "reaproveitado"} na ${unit.name}.`);
    console.table(report);
    console.log(created
      ? "Senha das 5 contas: gerada agora e gravada no .env.local (SUPPLY_TEST_PASSWORD)."
      : "Senha das 5 contas: a de SUPPLY_TEST_PASSWORD no .env.local.");
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(String(err?.message ?? err).replace(/postgres(ql)?:\/\/\S+/g, "[url]"));
  process.exit(1);
});
