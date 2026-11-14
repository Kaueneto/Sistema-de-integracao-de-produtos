import { Router } from "express";
import { listProducts } from "../services/product.service.js";

export const productCsvRouter = Router();

function csvEscape(value) {
  const text = String(value ?? "");
  return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// GET /api/produtos/export/csv — baixa o catálogo em CSV.
productCsvRouter.get("/export/csv", async (_request, response) => {
  const products = await listProducts();
  const lines = [
    "id_produto;nome;descricao;categoria;preco;unidade_medida;ativo",
    ...products.map((product) =>
      [
        product.id_produto,
        product.nome,
        product.descricao,
        product.categoria,
        Number(product.preco).toFixed(2),
        product.unidade_medida,
        product.ativo ? "S" : "N",
      ]
        .map(csvEscape)
        .join(";"),
    ),
  ];
  response
    .attachment("produtos.csv")
    .type("text/csv; charset=utf-8")
    .send(lines.join("\n"));
});
