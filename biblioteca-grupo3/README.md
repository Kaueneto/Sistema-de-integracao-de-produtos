# Biblioteca · Grupo 3

Trabalho Prático Integrador da disciplina de Integração de Aplicações.

## Integrantes

- **Kauê** — apresenta a API GraphQL e a interface.
- **Samuel** — apresenta a mensageria RabbitMQ e o Message Filter.
- **Köhler** — apresenta o workflow no n8n.

## Cenário

Uma biblioteca precisa registrar a circulação dos livros e compartilhar informações sobre os empréstimos com o atendimento. A aplicação permite cadastrar livros e leitores, registrar empréstimos e devoluções e consultar o histórico por leitor. Cada livro cadastrado representa um exemplar. As movimentações são publicadas em uma fila, e os empréstimos geram uma confirmação automática.

## Tecnologias

- **Cliente GraphQL** — HTML, CSS e JavaScript no navegador.
- **Servidor GraphQL** — Python 3.12, Flask e graphql-core.
- **Mensageria** — RabbitMQ e a biblioteca Python Pika.
- **Automação** — n8n com os nós Webhook, Edit Fields e HTTP Request.
- **Persistência e execução** — SQLite e Docker Compose.

## Como executar

1. Abra o Docker Desktop. No terminal, entre na pasta que contém [`compose.yaml`](compose.yaml) e execute:

   ```sh
   docker compose up -d --build
   ```

2. Abra o [n8n local](http://localhost:5678). No primeiro acesso, crie o usuário administrador da instalação. No editor, use **Import from File** com [`automacao_n8n/workflow-n8n.json`](automacao_n8n/workflow-n8n.json). Clique em **Publish** para habilitar o webhook que o consumidor usa.
3. Abra a [interface da biblioteca](http://localhost:8000). Para testar com dados fictícios já preparados, rode `docker compose exec api python -m dados.banco`. O comando cadastra dois livros e um leitor de demonstração e pode ser executado novamente.

O Compose inicia o servidor Flask, o consumidor Python, o RabbitMQ e o n8n. O SQLite é inicializado pela API e persiste em um volume local. Para encerrar os serviços preservando os dados, execute `docker compose down`.

## Roteiro para avaliação

| Ação | Resultado esperado |
| --- | --- |
| Abra **Cadastro de livro** e **Cadastro de leitor**. Crie um registro em cada aba. | A interface envia duas mutations e permite selecionar os registros em **Movimentações**. |
| Em **Movimentações**, selecione o leitor e o livro disponível. Registre o empréstimo e anote o número que aparece na tela. | A API valida e salva o empréstimo. O livro sai da lista de disponíveis e aparece no histórico do leitor. A lista de livros e o histórico são consultas GraphQL. |
| Clique em **Atualizar** no painel **Atividade recente** e abra **Executions** no n8n. | O painel mostra a publicação, o recebimento e a confirmação do empréstimo. Na execução do n8n, o primeiro nó exibe o mesmo `emprestimoId` e os três nós aparecem como executados. |
| Devolva o mesmo livro pela tabela de empréstimos do leitor e atualize o painel. | O livro volta à lista de disponíveis. A mensagem da devolução chega ao consumidor e termina com a etapa **Filtro**. A confirmação do n8n permanece associada somente ao evento de empréstimo. |

Em **Atividade recente**, abra **Mensagens RabbitMQ** para escolher um evento e conferir o JSON e as etapas registradas. **Fluxo n8n** mostra os três nós do workflow e as confirmações registradas na biblioteca.

Para conferir também as mensagens no terminal, execute:

```sh
docker compose logs --tail 50 api consumidor
```

A fila `biblioteca.movimentacoes` também pode ser consultada no [painel do RabbitMQ](http://localhost:15672) com o usuário `biblioteca` e a senha `biblioteca-demo` da instalação local.

## Como as integrações funcionam

1. **GraphQL.** O cliente HTML e JavaScript envia consultas e alterações para `POST /graphql`. O Flask recebe a requisição, o graphql-core executa a operação e o código da biblioteca lê ou atualiza o SQLite. As consultas são `livros`, `leitores`, `emprestimosPorLeitor` e `atividades`. As alterações são `cadastrarLivro`, `cadastrarLeitor`, `registrarEmprestimo` e `registrarDevolucao`.
2. **RabbitMQ.** A API salva a movimentação e o evento na mesma transação. O produtor Python publica o evento pendente na fila usando Pika. O consumidor recebe a mensagem e verifica o campo `tipo`.
3. **n8n.** O **Webhook** recebe a mensagem, **Edit Fields** monta a confirmação e **HTTP Request** envia o resultado de volta à API. A API guarda a confirmação no SQLite, e a interface a exibe consultando o histórico via GraphQL.

## Padrão EIP — Message Filter

O consumidor aplica o filtro na fila `biblioteca.movimentacoes`. Eventos `EMPRESTIMO_REGISTRADO` seguem para o webhook do n8n. Eventos `DEVOLUCAO_REGISTRADA` são registrados como filtrados e encerram o processamento no consumidor. A disponibilidade do livro é atualizada pela API ao registrar a devolução.

Exemplo de mensagem enviada para a fila:

```json
{"eventoId": 1, "emprestimoId": 1, "tipo": "EMPRESTIMO_REGISTRADO"}
```

## Onde encontrar cada parte do código

| Caminho | Responsabilidade |
| --- | --- |
| [`api_graphql/schema.graphql`](api_graphql/schema.graphql) | Tipos, consultas e mutations oferecidos à interface. |
| [`api_graphql/api.py`](api_graphql/api.py) | Inicialização do Flask, entrega da interface e rota HTTP `/graphql`. |
| [`api_graphql/esquema.py`](api_graphql/esquema.py) e [`biblioteca.py`](api_graphql/biblioteca.py) | Ligações entre as operações GraphQL e as regras de cadastro, empréstimo e devolução. |
| [`web/app.js`](web/app.js) | Cliente GraphQL que envia as operações quando o professor interage com a tela. |
| [`mensageria/produtor.py`](mensageria/produtor.py) e [`consumidor.py`](mensageria/consumidor.py) | Publicação no RabbitMQ, consumo e aplicação do Message Filter. |
| [`automacao_n8n/workflow-n8n.json`](automacao_n8n/workflow-n8n.json) e [`confirmacoes.py`](automacao_n8n/confirmacoes.py) | Workflow importável e rota da API que recebe a confirmação. |
| [`dados/schema.sql`](dados/schema.sql) e [`dados-demo.sql`](dados/dados-demo.sql) | Criação do banco SQLite e dados fictícios para a demonstração. |
| [`tests/test_integracao.py`](tests/test_integracao.py) | Testes das validações, da publicação, do filtro e da confirmação. |

## Verificações e solução de problemas

- Se o painel mostrar **Nova tentativa**, confirme que o workflow do n8n está publicado. Dentro da rede Docker, o HTTP Request do workflow deve apontar para `http://api:8000/integracoes/n8n/confirmacoes`.
- Para executar os testes automatizados com o projeto em execução, rode `docker compose exec api python -m unittest discover -s tests -v`. Eles usam um banco temporário e simulam o RabbitMQ e o n8n. O roteiro acima testa os serviços reais.
- Ao alterar a pasta `web/`, salve e recarregue a página. Ao alterar Python ou o schema GraphQL, rode `docker compose up -d --build` para carregar a nova versão.
