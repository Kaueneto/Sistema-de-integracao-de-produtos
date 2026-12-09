import sqlite3

from dados.banco import DEVOLUCAO, EMPRESTIMO, conectar, registrar_evento


LIVROS = '''
    SELECT l.id, l.titulo, l.autor, NOT EXISTS (
        SELECT 1 FROM emprestimo e WHERE e.livro_id = l.id AND e.devolvido_em IS NULL
    ) AS disponivel FROM livro l
'''

EMPRESTIMOS = '''
    SELECT e.id, e.leitor_id AS leitorId, e.livro_id AS livroId, l.titulo,
           e.registrado_em AS registradoEm, e.devolvido_em AS devolvidoEm
    FROM emprestimo e JOIN livro l ON l.id = e.livro_id
'''


def livros(somente_disponiveis=False):
    with conectar() as conexao:
        return [dict(livro) for livro in conexao.execute(
            f'SELECT * FROM ({LIVROS}) WHERE NOT ? OR disponivel ORDER BY titulo, id',
            (somente_disponiveis,),
        )]


def leitores():
    with conectar() as conexao:
        return [dict(leitor) for leitor in conexao.execute('SELECT * FROM leitor ORDER BY nome, id')]


def emprestimos_por_leitor(leitor_id):
    with conectar() as conexao:
        if not conexao.execute('SELECT 1 FROM leitor WHERE id = ?', (leitor_id,)).fetchone():
            raise ValueError('Leitor não encontrado.')
        return [dict(emprestimo) for emprestimo in conexao.execute(
            EMPRESTIMOS + ' WHERE e.leitor_id = ? ORDER BY e.id DESC', (leitor_id,),
        )]


def atividades():
    with conectar() as conexao:
        return [dict(atividade) for atividade in conexao.execute('''
            SELECT a.id, a.evento_id AS eventoId, e.emprestimo_id AS emprestimoId,
                   l.titulo AS livroTitulo, p.nome AS leitorNome,
                   e.tipo, a.etapa, a.detalhe, a.registrado_em AS registradoEm
            FROM atividade a
            JOIN evento e ON e.id = a.evento_id
            JOIN emprestimo m ON m.id = e.emprestimo_id
            JOIN livro l ON l.id = m.livro_id
            JOIN leitor p ON p.id = m.leitor_id
            ORDER BY e.id DESC, CASE a.etapa
                WHEN 'REGISTRADO' THEN 1
                WHEN 'PUBLICADO' THEN 2
                WHEN 'RECEBIDO' THEN 3
                WHEN 'AGUARDANDO_N8N' THEN 4
                ELSE 5
            END DESC, a.id DESC LIMIT 30
        ''')]


def texto(valor, campo):
    valor = valor.strip()
    if not 1 <= len(valor) <= 150:
        raise ValueError(f'{campo} deve ter de 1 a 150 caracteres.')
    return valor


def cadastrar_livro(titulo, autor):
    titulo = texto(titulo, 'Título')
    autor = texto(autor, 'Autor')
    with conectar() as conexao:
        try:
            livro_id = conexao.execute(
                'INSERT INTO livro (titulo, autor) VALUES (?, ?)', (titulo, autor),
            ).lastrowid
        except sqlite3.IntegrityError as erro:
            raise ValueError('Este livro já está cadastrado.') from erro
        return {'id': livro_id, 'titulo': titulo, 'autor': autor, 'disponivel': True}


def cadastrar_leitor(nome):
    nome = texto(nome, 'Nome')
    with conectar() as conexao:
        leitor_id = conexao.execute('INSERT INTO leitor (nome) VALUES (?)', (nome,)).lastrowid
        return {'id': leitor_id, 'nome': nome}


def emprestar(leitor_id, livro_id):
    with conectar() as conexao:
        conexao.execute('BEGIN IMMEDIATE')
        if not conexao.execute('SELECT 1 FROM leitor WHERE id = ?', (leitor_id,)).fetchone():
            raise ValueError('Leitor não encontrado.')
        livro = conexao.execute(LIVROS + ' WHERE l.id = ?', (livro_id,)).fetchone()
        if livro is None:
            raise ValueError('Livro não encontrado.')
        if not livro['disponivel']:
            raise ValueError('Este livro já está emprestado.')
        emprestimo_id = conexao.execute(
            'INSERT INTO emprestimo (leitor_id, livro_id) VALUES (?, ?)', (leitor_id, livro_id),
        ).lastrowid
        registrar_evento(conexao, emprestimo_id, EMPRESTIMO, 'Empréstimo registrado no SQLite.')
        return dict(conexao.execute(EMPRESTIMOS + ' WHERE e.id = ?', (emprestimo_id,)).fetchone())


def devolver(emprestimo_id):
    with conectar() as conexao:
        alteracao = conexao.execute('''
            UPDATE emprestimo SET devolvido_em = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE id = ? AND devolvido_em IS NULL
        ''', (emprestimo_id,))
        if not alteracao.rowcount:
            raise ValueError('Empréstimo ativo não encontrado.')
        registrar_evento(conexao, emprestimo_id, DEVOLUCAO, 'Devolução registrada no SQLite.')
        return dict(conexao.execute(EMPRESTIMOS + ' WHERE e.id = ?', (emprestimo_id,)).fetchone())
