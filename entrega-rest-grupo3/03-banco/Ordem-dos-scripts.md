# Preparação do PostgreSQL

1. No banco `postgres`, execute `00-create-role.sql` como administrador, habilite o login de `grupo3_app` e defina a senha.
2. No banco `postgres`, execute `00-create-database.sql` uma vez para criar `grupo3_db`.
3. No banco `grupo3_db`, execute `00-own-schema.sql` como administrador.
4. Conecte como `grupo3_app` e execute `01-schema.sql`. O servidor também aplica esse esquema ao iniciar.
5. Execute `03-seed.sql` em `grupo3_db` para carregar o catálogo de demonstração.

A sincronização REST usa `clientes_integrados_rest` e `integracoes_clientes_rest`. Para comprovar a persistência sem mostrar informações pessoais, execute:

```sql
SELECT count(*) AS clientes_gravados FROM clientes_integrados_rest;

SELECT id, total, gravados, jsonb_array_length(erros) AS rejeitados
FROM integracoes_clientes_rest
WHERE falha IS NULL
ORDER BY id DESC
LIMIT 1;
```
