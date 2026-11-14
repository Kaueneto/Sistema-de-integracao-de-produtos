# Contrato REST de Produtos — Grupo 3 → Grupo 5

| Item | Valor |
| --- | --- |
| Fornecedor | Grupo 3 — Sistema de Produtos |
| Consumidor | Grupo 5 — Sistema de Pedidos |
| Finalidade | Consultar produtos e preços para montar pedidos |
| Versão | 1.0, prefixo `/api/v1` |
| URL base | O Grupo 3 informa o endereço HTTPS para a integração. Para teste local no computador do Grupo 3, use `http://127.0.0.1:3001`. |
| Formato | `application/json` |
| Autenticação | Cabeçalho `Authorization: Bearer <token>`. O Grupo 3 compartilha o token por canal privado. |

| Método e rota | Resposta de sucesso |
| --- | --- |
| `GET /api/v1/produtos` | `200` com uma lista ordenada por `id_produto`. Sem produtos, retorna `[]`. A consulta atual retorna o catálogo completo, sem filtros ou paginação. |
| `GET /api/v1/produtos/{id}` | `200` com um objeto de produto. O parâmetro `id` aceita um inteiro decimal entre 1 e 2147483647. |

As duas consultas aceitam `Accept: application/json` e são feitas sem corpo. O Grupo 5 deve usar `id_produto` como referência no pedido. A lista inclui produtos desativados para que o Grupo 5 possa atualizar a situação no próprio sistema. Use apenas produtos com `ativo: true` em novos pedidos.

| Campo | Tipo JSON | Regra |
| --- | --- | --- |
| `id_produto` | inteiro | Identificador permanente do produto |
| `nome` | string | Nome do produto |
| `descricao` | string | Pode ser vazia |
| `categoria` | string | Nome da categoria |
| `preco` | string | Valor em reais com ponto decimal e duas casas, como `"129.90"` |
| `unidade_medida` | string | Código da unidade, como `UN`, `KG` ou `L` |
| `ativo` | booleano | `true` para ativo e `false` para desativado |
| `atualizado_em` | string | Data e hora em ISO 8601 UTC |

Exemplo de resposta para `GET /api/v1/produtos/101`.

```json
{
  "id_produto": 101,
  "nome": "Teclado USB",
  "descricao": "Teclado ABNT2",
  "categoria": "Periféricos",
  "preco": "129.90",
  "unidade_medida": "UN",
  "ativo": true,
  "atualizado_em": "2026-11-12T14:30:00.000Z"
}
```

| Código HTTP | Quando ocorre |
| --- | --- |
| `400` | ID fora do formato ou do intervalo aceito |
| `401` | Token ausente ou inválido |
| `404` | Produto ou rota não encontrado |
| `405` | Método indisponível para a rota de consulta |
| `500` | Falha interna na consulta |

Exemplo de corpo de erro.

```json
{"message":"Produto não encontrado."}
```

O consumidor deve validar os campos antes de usar a resposta, tratar falhas HTTP e de conexão e informar ao operador quando a consulta estiver indisponível. Ao calcular valores monetários, converta `preco` para um tipo decimal ou para centavos inteiros. Envie ao Grupo 3 qualquer incompatibilidade encontrada para combinar mudanças no contrato.
