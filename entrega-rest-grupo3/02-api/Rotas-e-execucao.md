# Rotas e execução do Sistema de Produtos

## Como iniciar

1. Use Node.js 24 e PostgreSQL. Prepare o banco conforme a pasta `03-banco`.
2. No repositório, execute `npm ci` e copie `.env.example` para `.env`. Preencha as variáveis `PG*` com a conexão do banco.
3. Configure `GRUPO1_REST_URL` com a URL de Clientes terminada em `/api/v1/clientes` e `GRUPO1_REST_API_KEY` com a chave de leitura recebida. Defina `GRUPO5_REST_TOKEN` para ativar a API de consulta.
4. Execute `npm start`. O painel usa a porta 3000 e a API para o Grupo 5 usa a porta 3001 por padrão. Para acesso remoto ao catálogo, execute `cloudflared tunnel --url http://127.0.0.1:3001` e informe a URL HTTPS ao consumidor. Compartilhe o token por canal privado.

## API para o Grupo 5

Use a coleção do Postman desta pasta. Configure `baseUrl` com a URL do túnel ou `http://127.0.0.1:3001` no mesmo computador. No ambiente ativo, defina `grupo5Token` com o token configurado no servidor.

| Método e caminho | Resposta |
| --- | --- |
| `GET /api/v1/produtos` | 200 com lista JSON |
| `GET /api/v1/produtos/:id` | 200 com um produto JSON, 400 para ID inválido ou 404 para produto ausente |

As duas rotas usam `Authorization: Bearer <token>` e corpo vazio. Token ausente ou inválido retorna 401. Um método de escrita nessas rotas com token válido retorna 405. O JSON dos produtos está especificado no contrato do Grupo 5.

## API local para a apresentação

Use `http://127.0.0.1:3000` no Postman.

| Método e caminho | Corpo e resposta |
| --- | --- |
| `GET /api/produtos` | Sem corpo. 200 com a lista. |
| `GET /api/produtos/:id` | Sem corpo. 200 com o produto ou 404. |
| `POST /api/produtos` | JSON de produto. 201 com o cadastro e o ID gerado. |
| `PUT /api/produtos/:id` | JSON de produto. 200 com o produto atualizado ou 404. |
| `DELETE /api/produtos/:id` | Sem corpo. 200 com `{"message":"Produto excluído com sucesso."}` ou 404. Remove o produto do banco. |
| `PATCH /api/produtos/:id/desativar` | Sem corpo. 200 com o produto inativo ou 404. Mantém o registro. |
| `GET /api/produtos/export/csv` | 200 com o arquivo CSV da atividade anterior. |
| `POST /api/integracao-rest/clientes/executar` | Sem corpo. 201 com o resultado da sincronização, ou 503 com a falha registrada. |
| `GET /api/integracao-rest/clientes` | 200 com `clientes` e as últimas `execucoes`. |

Para cadastrar ou editar, selecione `Body → raw → JSON` e use uma categoria e unidade ativas. Exemplo com os dados do script inicial.

```json
{
  "nome": "Produto de demonstração",
  "descricao": "Cadastro de teste",
  "categoria": "Papelaria",
  "preco": "2.50",
  "unidade_medida": "UN",
  "ativo": true
}
```

Campos inválidos retornam 400. O ID vem na resposta do cadastro. Para editar ou excluir na apresentação, use esse ID de teste.
