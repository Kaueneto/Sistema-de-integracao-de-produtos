from pathlib import Path

from graphql import build_schema

from api_graphql import biblioteca


schema = build_schema(Path(__file__).with_name('schema.graphql').read_text(encoding='utf-8'))

consultas = schema.query_type.fields
consultas['livros'].resolve = lambda _, info, somenteDisponiveis=False: biblioteca.livros(somenteDisponiveis)
consultas['leitores'].resolve = lambda _, info: biblioteca.leitores()
consultas['emprestimosPorLeitor'].resolve = lambda _, info, leitorId: biblioteca.emprestimos_por_leitor(leitorId)
consultas['atividades'].resolve = lambda _, info: biblioteca.atividades()

mutacoes = schema.mutation_type.fields
mutacoes['cadastrarLivro'].resolve = lambda _, info, titulo, autor: biblioteca.cadastrar_livro(titulo, autor)
mutacoes['cadastrarLeitor'].resolve = lambda _, info, nome: biblioteca.cadastrar_leitor(nome)
mutacoes['registrarEmprestimo'].resolve = lambda _, info, leitorId, livroId: biblioteca.emprestar(leitorId, livroId)
mutacoes['registrarDevolucao'].resolve = lambda _, info, emprestimoId: biblioteca.devolver(emprestimoId)
