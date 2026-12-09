INSERT OR IGNORE INTO livro (titulo, autor) VALUES
    ('Capitães da Areia', 'Jorge Amado'),
    ('A Hora da Estrela', 'Clarice Lispector');

INSERT INTO leitor (nome) SELECT 'Marina Duarte' WHERE NOT EXISTS (
    SELECT 1 FROM leitor WHERE nome = 'Marina Duarte'
);
