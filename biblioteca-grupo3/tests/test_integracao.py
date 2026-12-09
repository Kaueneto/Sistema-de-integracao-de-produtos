import json
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import Mock, patch

import pika

from api_graphql.api import app
from dados.banco import DEVOLUCAO, EMPRESTIMO, inicializar
from mensageria.consumidor import processar_mensagem
from mensageria.produtor import publicar_pendentes


class TesteBiblioteca(unittest.TestCase):
    def setUp(self):
        pasta = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.dict('os.environ', {'BIBLIOTECA_DB': str(Path(pasta) / 'teste.sqlite3')}))
        inicializar()
        self.cliente = app.test_client()
        self.graphql('mutation { cadastrarLivro(titulo: "Livro", autor: "Autora") { id } }')
        self.graphql('mutation { cadastrarLeitor(nome: "Leitora") { id } }')

    def graphql(self, query, *, esperar_erro=False):
        resposta = self.cliente.post('/graphql', json={'query': query}).json
        self.assertEqual('errors' in resposta, esperar_erro, resposta)
        return resposta

    def emprestar(self):
        return self.graphql('mutation { registrarEmprestimo(livroId: 1, leitorId: 1) { id } }')['data']

    def test_validacao_e_disponibilidade_do_livro(self):
        self.graphql('mutation { registrarEmprestimo(livroId: 1, leitorId: 99) { id } }', esperar_erro=True)
        self.emprestar()
        self.graphql('mutation { registrarEmprestimo(livroId: 1, leitorId: 1) { id } }', esperar_erro=True)
        self.assertEqual(self.graphql('{ livros(somenteDisponiveis: true) { id } }')['data']['livros'], [])
        self.graphql('mutation { registrarDevolucao(emprestimoId: 1) { devolvidoEm } }')
        self.graphql('mutation { registrarDevolucao(emprestimoId: 1) { id } }', esperar_erro=True)
        self.assertEqual(self.graphql('{ livros(somenteDisponiveis: true) { id } }')['data']['livros'], [{'id': 1}])
        historico = self.graphql('{ emprestimosPorLeitor(leitorId: 1) { devolvidoEm } }')['data']
        self.assertTrue(historico['emprestimosPorLeitor'][0]['devolvidoEm'])

    def test_publicacao_filtro_e_retorno_do_workflow(self):
        self.emprestar()
        self.graphql('mutation { registrarDevolucao(emprestimoId: 1) { id } }')
        canal = Mock()

        @contextmanager
        def rabbitmq_de_teste():
            yield None, canal

        with patch('mensageria.produtor.canal_rabbitmq', rabbitmq_de_teste):
            canal.basic_publish.side_effect = pika.exceptions.AMQPConnectionError()
            with self.assertRaises(pika.exceptions.AMQPConnectionError):
                publicar_pendentes()
            canal.basic_publish.reset_mock(side_effect=True)
            publicar_pendentes()
            publicar_pendentes()

        eventos = [json.loads(chamada.kwargs['body']) for chamada in canal.basic_publish.call_args_list]
        self.assertEqual([evento['tipo'] for evento in eventos], [EMPRESTIMO, DEVOLUCAO])
        self.assertTrue(all(chamada.kwargs['mandatory'] for chamada in canal.basic_publish.call_args_list))

        def callback_n8n(evento):
            resposta = self.cliente.post('/integracoes/n8n/confirmacoes', json={
                **evento, 'detalhe': 'Confirmação de teste.',
            })
            self.assertEqual(resposta.status_code, 200, resposta.json)
            self.assertTrue(resposta.json['confirmado'])

        encaminhar = Mock(side_effect=callback_n8n)
        with self.assertRaises(RuntimeError):
            processar_mensagem(eventos[0], Mock(side_effect=OSError('n8n indisponível')))
        self.assertEqual(processar_mensagem(eventos[0], encaminhar), 'automatizado')
        self.assertEqual(processar_mensagem(eventos[0], encaminhar), 'já automatizado')
        self.assertEqual(processar_mensagem(eventos[1], encaminhar), 'filtrado')
        encaminhar.assert_called_once_with(eventos[0])
        atividades = self.graphql('{ atividades { tipo etapa livroTitulo leitorNome } }')['data']['atividades']
        self.assertEqual({(item['livroTitulo'], item['leitorNome']) for item in atividades}, {('Livro', 'Leitora')})
        self.assertEqual({(item['tipo'], item['etapa']) for item in atividades}, {
            (EMPRESTIMO, 'REGISTRADO'), (EMPRESTIMO, 'PUBLICADO'), (EMPRESTIMO, 'RECEBIDO'),
            (EMPRESTIMO, 'AGUARDANDO_N8N'), (EMPRESTIMO, 'AUTOMATIZADO'),
            (DEVOLUCAO, 'REGISTRADO'), (DEVOLUCAO, 'PUBLICADO'), (DEVOLUCAO, 'RECEBIDO'), (DEVOLUCAO, 'FILTRADO'),
        })
        self.assertEqual(len(atividades), 9)


if __name__ == '__main__':
    unittest.main()
