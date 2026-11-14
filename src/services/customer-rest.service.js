import { db, withTransaction } from "../db/database.js";

const customerStatuses = new Set(["ATIVO", "INATIVO", "BLOQUEADO"]);

async function fetchCustomerPage(url, headers, page, fetcher) {
  url.searchParams.set("pagina", String(page));
  let response;
  try {
    response = await fetcher(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    throw new Error(
      "Não foi possível consultar a API do Grupo 1. Verifique a conexão e a disponibilidade.",
    );
  }
  if (!response.ok)
    throw new Error("A API do Grupo 1 retornou HTTP " + response.status + ".");
  const payload = await response.json().catch(() => {
    throw new Error("A API retornou JSON inválido ou demorou para responder.");
  });
  if (!Array.isArray(payload?.dados)) {
    throw new Error("Resposta incompatível: esperava uma lista de clientes em dados.");
  }
  const pagination = payload.paginacao;
  const totalPages = pagination?.total_paginas;
  if (pagination?.pagina !== page || !Number.isSafeInteger(totalPages) ||
      totalPages < 0 || (totalPages === 0 && payload.dados.length > 0) ||
      (totalPages > 0 && page > totalPages)) {
    throw new Error("Resposta incompatível: paginação inválida.");
  }
  return { rows: payload.dados, totalPages };
}

export async function fetchRestCustomers(env = process.env, fetcher = fetch) {
  if (!env.GRUPO1_REST_URL || !env.GRUPO1_REST_API_KEY?.trim()) {
    throw new Error("Configure GRUPO1_REST_URL e GRUPO1_REST_API_KEY antes de sincronizar.");
  }
  const url = URL.parse(env.GRUPO1_REST_URL);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Use uma URL HTTP(S) sem credenciais.");
  }
  const headers = {
    Accept: "application/json",
    "X-API-Key": env.GRUPO1_REST_API_KEY.trim(),
  };
  const first = await fetchCustomerPage(url, headers, 1, fetcher);
  const rows = first.rows;
  for (let page = 2; page <= first.totalPages; page += 1) {
    const next = await fetchCustomerPage(url, headers, page, fetcher);
    if (next.totalPages !== first.totalPages) {
      throw new Error("A paginação mudou durante a consulta. Execute a sincronização novamente.");
    }
    for (const row of next.rows) rows.push(row);
  }
  const seen = new Set();
  const customers = [];
  const errors = [];
  rows.forEach((row, index) => {
    const id = row?.id;
    const nome = row?.nome;
    const email = row?.email;
    const cidade = row?.endereco?.cidade ?? null;
    const status = row?.status;
    const rawDate = row?.atualizado_em;
    const date = typeof rawDate === "string" ? new Date(rawDate) : null;
    let reason;
    if (
      !(
        (typeof id === "number" && Number.isSafeInteger(id)) ||
        typeof id === "string"
      ) ||
      !/^[1-9]\d{0,18}$/.test(String(id)) ||
      BigInt(id) > 9223372036854775807n
    )
      reason = "Identificador inválido.";
    else if (
      typeof nome !== "string" ||
      nome.trim().length < 3 ||
      nome.trim().length > 120
    )
      reason = "Nome inválido.";
    else if (
      (typeof email !== "string" ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    )
      reason = "E-mail inválido.";
    else if (
      cidade !== null &&
      (typeof cidade !== "string" || cidade.length > 120)
    )
      reason = "Cidade inválida.";
    else if (!customerStatuses.has(status))
      reason = "Situação do cliente inválida.";
    else if (!date || !Number.isFinite(date.getTime()))
      reason = "Data de atualização inválida.";
    else if (seen.has(String(id)))
      reason = "Identificador repetido na resposta.";
    if (reason) errors.push({ linha: index + 1, motivo: reason });
    else {
      seen.add(String(id));
      customers.push([String(id), nome.trim(), email, cidade, status === "ATIVO", date]);
    }
  });
  return { customers, errors, total: rows.length };
}

async function saveRun(client, total, gravados, errors, falha = null) {
  return (
    await client.query(
      "INSERT INTO integracoes_clientes_rest (total, gravados, erros, falha) VALUES ($1,$2,$3,$4) RETURNING *",
      [total, gravados, JSON.stringify(errors), falha],
    )
  ).rows[0];
}

export async function syncRestCustomers() {
  let batch;
  try {
    batch = await fetchRestCustomers();
  } catch (error) {
    return saveRun(db, 0, 0, [], error.message);
  }
  try {
    return await withTransaction(async (client) => {
      let saved = 0;
      for (const customer of batch.customers) {
        const result = await client.query(
          `
          INSERT INTO clientes_integrados_rest (id_cliente_origem, nome, email, cidade, ativo, atualizado_em_origem)
          VALUES ($1,$2,$3,$4,$5,$6)
          ON CONFLICT (id_cliente_origem) DO UPDATE SET
            nome=EXCLUDED.nome, email=EXCLUDED.email, cidade=EXCLUDED.cidade, ativo=EXCLUDED.ativo,
            atualizado_em_origem=EXCLUDED.atualizado_em_origem, integrado_em=now()
          WHERE clientes_integrados_rest.atualizado_em_origem <= EXCLUDED.atualizado_em_origem
        `,
          customer,
        );
        saved += result.rowCount;
      }
      return saveRun(client, batch.total, saved, batch.errors);
    });
  } catch {
    return saveRun(
      db,
      batch.total,
      0,
      batch.errors,
      "Não foi possível gravar o lote no banco local.",
    );
  }
}
