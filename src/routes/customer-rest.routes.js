import { Router } from "express";
import { db } from "../db/database.js";
import { syncRestCustomers } from "../services/customer-rest.service.js";

export const customerRestRouter = Router();

customerRestRouter.get("/", async (_request, response) => {
  const [customers, runs] = await Promise.all([
    db.query(
      "SELECT * FROM clientes_integrados_rest ORDER BY id_cliente_origem",
    ),
    db.query(
      "SELECT * FROM integracoes_clientes_rest ORDER BY id DESC LIMIT 20",
    ),
  ]);
  response.json({ clientes: customers.rows, execucoes: runs.rows });
});

customerRestRouter.post("/executar", async (_request, response) => {
  const result = await syncRestCustomers();
  response
    .status(result.falha ? 503 : 201)
    .json({ ...result, message: result.falha });
});
