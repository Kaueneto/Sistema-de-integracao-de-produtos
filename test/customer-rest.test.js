import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchRestCustomers } from "../src/services/customer-rest.service.js";

const env = {
  GRUPO1_REST_URL: "https://clientes.example/api/v1/clientes",
  GRUPO1_REST_API_KEY: "chave-ficticia",
};
const cliente = {
  id: 42,
  nome: "Ana",
  email: "ana@example.com",
  endereco: { cidade: "Recife" },
  status: "ATIVO",
  atualizado_em: "2026-11-12T12:00:00Z",
};

test("consome o contrato do Grupo 1 em múltiplas páginas", async () => {
  const pages = [
    [cliente],
    [
      { ...cliente, id: 43, status: "BLOQUEADO", endereco: null },
      { ...cliente, id: 44, status: "inválido" },
      cliente,
    ],
  ];
  const requested = [];
  const result = await fetchRestCustomers(env, async (url, options) => {
    assert.equal(options.headers["X-API-Key"], env.GRUPO1_REST_API_KEY);
    const page = Number(url.searchParams.get("pagina"));
    requested.push(page);
    return Response.json({ dados: pages[page - 1], paginacao: { pagina: page, total_paginas: 2 } });
  });
  assert.deepEqual(requested, [1, 2]);
  assert.equal(result.total, 4);
  assert.deepEqual(result.customers.map((row) => row.slice(0, 5)), [
    ["42", "Ana", "ana@example.com", "Recife", true],
    ["43", "Ana", "ana@example.com", null, false],
  ]);
  assert.deepEqual(result.errors.map(({ linha }) => linha), [3, 4]);
});

test("distingue falha HTTP, lista incompatível e paginação inválida", async () => {
  await assert.rejects(fetchRestCustomers(env, async () => new Response(null, { status: 503 })), /HTTP 503/);
  await assert.rejects(fetchRestCustomers(env, async () => Response.json({ clientes: [] })), /lista de clientes/);
  await assert.rejects(fetchRestCustomers(env, async () => Response.json({ dados: [] })), /paginação inválida/);
});
