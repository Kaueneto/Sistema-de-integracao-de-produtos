import { Router } from "express";
import { db } from "../db/database.js";
import {
  createProduct,
  deactivateProduct,
  getProduct,
  listProducts,
  updateProduct,
} from "../services/product.service.js";

export const productsRouter = Router();

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// GET /api/produtos — lista os produtos.
productsRouter.get("/", async (_request, response) => {
  response.json(await listProducts());
});

// GET /api/produtos/:id — consulta um produto pelo ID.
productsRouter.get("/:id", async (request, response) => {
  const id = validId(request.params.id);
  if (!id)
    return response.status(400).json({ message: "ID de produto inválido." });
  const product = await getProduct(id);
  return product
    ? response.json(product)
    : response.status(404).json({ message: "Produto não encontrado." });
});

// POST /api/produtos — cadastra um produto com os dados enviados no json
productsRouter.post("/", async (request, response) => {
  const product = await createProduct(request.body);
  response.status(201).json(product);
});

// PUT /api/produtos/:id — atualiza os dados de um produto cadastrado
productsRouter.put("/:id", async (request, response) => {
  const id = validId(request.params.id);
  if (!id)
    return response.status(400).json({ message: "ID de produto inválido." });
  const product = await updateProduct(id, request.body);
  return product
    ? response.json(product)
    : response.status(404).json({ message: "Produto não encontrado." });
});


// PATCH /api/produtos/:id/desativar — desativa o produto e mantém o registro.
productsRouter.patch("/:id/desativar", async (request, response) => {
  const id = validId(request.params.id);
  if (!id) {
    return response.status(400).json({ message: "ID de produto inválido." });
  }
  const product = await deactivateProduct(id);
  return product
    ? response.json(product)
    : response.status(404).json({ message: "Produto não encontrado." });
});

// DELETE /api/produtos/:id — remove o produto definitivamente do banco.
productsRouter.delete("/:id", async (request, response) => {
  const id = validId(request.params.id);
  if (!id) {
    return response.status(400).json({ message: "ID de produto inválido." });
  }

  const result = await db.query(
    "DELETE FROM produtos WHERE id_produto = $1",
    [id],
  );

  if (result.rowCount === 0) {
    return response.status(404).json({ message: "Produto não encontrado." });
  }

  return response.status(200).json({ message: "Produto excluído com sucesso." });
});
