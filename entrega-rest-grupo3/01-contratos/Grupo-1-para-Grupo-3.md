# Consulta de clientes do Grupo 1

O Grupo 3 consulta `GET /api/v1/clientes?pagina=1` na URL HTTPS fornecida pelo Grupo 1. A requisição usa o cabeçalho `X-API-Key` com a chave de leitura compartilhada em privado. A resposta HTTP 200 traz a lista em `dados` e as informações em `paginacao`. A integração percorre todas as páginas.

O sistema grava `id`, `nome`, `email`, `endereco.cidade`, `status` e `atualizado_em` em `clientes_integrados_rest`. Os estados `INATIVO` e `BLOQUEADO` são gravados com `ativo: false`. O ID da origem identifica os registros para sincronização sem duplicatas.
