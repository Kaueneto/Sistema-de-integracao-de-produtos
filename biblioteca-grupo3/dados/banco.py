import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path


PASTA_DADOS = Path(__file__).resolve().parent
EMPRESTIMO = 'EMPRESTIMO_REGISTRADO'
DEVOLUCAO = 'DEVOLUCAO_REGISTRADA'


@contextmanager
def conectar():
    arquivo = Path(os.environ.get('BIBLIOTECA_DB', PASTA_DADOS.parent / 'biblioteca.sqlite3'))
    with closing(sqlite3.connect(arquivo, timeout=10)) as conexao:
        conexao.row_factory = sqlite3.Row
        conexao.execute('PRAGMA foreign_keys = ON')
        with conexao:
            yield conexao


def inicializar(demo=False):
    with conectar() as conexao:
        conexao.execute('PRAGMA journal_mode = WAL')
        conexao.executescript((PASTA_DADOS / 'schema.sql').read_text(encoding='utf-8'))
        if demo:
            conexao.executescript((PASTA_DADOS / 'dados-demo.sql').read_text(encoding='utf-8'))


def registrar_atividade(conexao, evento_id, etapa, detalhe):
    conexao.execute(
        '''INSERT INTO atividade (evento_id, etapa, detalhe) VALUES (?, ?, ?)
           ON CONFLICT (evento_id, etapa) DO NOTHING''',
        (evento_id, etapa, detalhe),
    )


def registrar_evento(conexao, emprestimo_id, tipo, detalhe):
    evento_id = conexao.execute(
        'INSERT INTO evento (emprestimo_id, tipo) VALUES (?, ?)', (emprestimo_id, tipo),
    ).lastrowid
    registrar_atividade(conexao, evento_id, 'REGISTRADO', detalhe)


if __name__ == '__main__':
    inicializar(demo=True)
    print('Dados de demonstração disponíveis.')
