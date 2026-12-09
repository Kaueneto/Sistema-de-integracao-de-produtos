CREATE TABLE IF NOT EXISTS livro (
    id INTEGER PRIMARY KEY,
    titulo TEXT NOT NULL,
    autor TEXT NOT NULL,
    UNIQUE (titulo, autor)
);

CREATE TABLE IF NOT EXISTS leitor (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS emprestimo (
    id INTEGER PRIMARY KEY,
    leitor_id INTEGER NOT NULL REFERENCES leitor(id),
    livro_id INTEGER NOT NULL REFERENCES livro(id),
    registrado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    devolvido_em TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS um_emprestimo_aberto_por_livro
    ON emprestimo(livro_id) WHERE devolvido_em IS NULL;

CREATE TABLE IF NOT EXISTS evento (
    id INTEGER PRIMARY KEY,
    emprestimo_id INTEGER NOT NULL REFERENCES emprestimo(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('EMPRESTIMO_REGISTRADO', 'DEVOLUCAO_REGISTRADA')),
    publicado INTEGER NOT NULL DEFAULT 0,
    UNIQUE (emprestimo_id, tipo)
);

CREATE TABLE IF NOT EXISTS atividade (
    id INTEGER PRIMARY KEY,
    evento_id INTEGER NOT NULL REFERENCES evento(id),
    etapa TEXT NOT NULL,
    detalhe TEXT NOT NULL,
    registrado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    UNIQUE (evento_id, etapa)
);
