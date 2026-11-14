import express from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "./db/database.js";

const digest = (value) => createHash("sha256").update(value).digest();

export function createProductsApi(token) {
  if (!token?.trim()) throw new Error("Configure GRUPO5_REST_TOKEN.");
  const api = express();
  const expected = digest("Bearer " + token);
  api.use((request, response, next) => {
    if (
      !timingSafeEqual(digest(request.get("Authorization") ?? ""), expected)
    ) {
      return response
        .set("WWW-Authenticate", "Bearer")
        .status(401)
        .json({ message: "Token inválido ou ausente." });
    }
    next();
  });
  const path = "/api/v1/produtos";
  const query =
    "SELECT id_produto, nome, descricao, categoria, preco, unidade_medida, ativo, atualizado_em FROM public.vw_integracao_produtos";
  api.get(path, async (_request, response) => {
    response.json((await db.query(query + " ORDER BY id_produto")).rows);
  });
  api.get(path + "/:id", async (request, response) => {
    const id = Number(request.params.id);
    if (
      !/^[1-9]\d*$/.test(request.params.id) ||
      !Number.isInteger(id) ||
      id > 2147483647
    ) {
      return response.status(400).json({ message: "ID de produto inválido." });
    }
    const product = (await db.query(query + " WHERE id_produto=$1", [id]))
      .rows[0];
    return product
      ? response.json(product)
      : response.status(404).json({ message: "Produto não encontrado." });
  });
  api.all([path, path + "/:id"], (_request, response) => {
    response
      .set("Allow", "GET, HEAD")
      .status(405)
      .json({ message: "A integração permite somente consulta." });
  });
  api.use((_request, response) =>
    response.status(404).json({ message: "Rota não encontrada." }),
  );
  api.use((_error, _request, response, _next) => {
    response
      .status(500)
      .json({ message: "Não foi possível consultar o catálogo." });
  });
  return api;
}
