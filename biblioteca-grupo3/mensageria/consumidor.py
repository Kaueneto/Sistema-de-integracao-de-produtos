import json
import os
import sqlite3
import time
from urllib.request import Request, urlopen

import pika

from dados.banco import DEVOLUCAO, EMPRESTIMO, conectar, registrar_atividade
from mensageria.rabbitmq import FILA, canal_rabbitmq


def enviar_ao_n8n(evento):
    url = os.environ.get('N8N_WEBHOOK_URL', 'http://localhost:5678/webhook/biblioteca-emprestimos')
    pedido = Request(
        url, data=json.dumps(evento).encode(), method='POST', headers={'Content-Type': 'application/json'},
    )
    with urlopen(pedido, timeout=15) as resposta:
        resultado = json.load(resposta)
    if not isinstance(resultado, dict) or resultado.get('confirmado') is not True or (
        resultado.get('eventoId') != evento['eventoId']
    ):
        raise ValueError('O workflow não devolveu a confirmação esperada.')


def processar_mensagem(evento, encaminhar=enviar_ao_n8n):
    if not isinstance(evento, dict):
        raise ValueError('Evento precisa ser um objeto JSON.')
    evento_id = evento.get('eventoId')
    emprestimo_id = evento.get('emprestimoId')
    tipo = evento.get('tipo')
    if (type(evento_id) is not int or not 0 < evento_id <= 2**63 - 1
            or type(emprestimo_id) is not int or not 0 < emprestimo_id <= 2**63 - 1
            or tipo not in (EMPRESTIMO, DEVOLUCAO)):
        raise ValueError('Evento com campos inválidos.')

    with conectar() as banco:
        registro = banco.execute(
            'SELECT 1 FROM evento WHERE id = ? AND emprestimo_id = ? AND tipo = ?',
            (evento_id, emprestimo_id, tipo),
        ).fetchone()
        if registro is None:
            raise ValueError('Evento não encontrado no SQLite.')
        registrar_atividade(banco, evento_id, 'RECEBIDO', 'Mensagem recebida pelo consumidor.')
        # Message Filter: só empréstimos continuam para a automação.
        if tipo == DEVOLUCAO:
            registrar_atividade(banco, evento_id, 'FILTRADO', 'Devolução filtrada. O n8n não foi acionado.')
            return 'filtrado'
        if banco.execute(
            "SELECT 1 FROM atividade WHERE evento_id = ? AND etapa = 'AUTOMATIZADO'", (evento_id,),
        ).fetchone():
            return 'já automatizado'

    try:
        encaminhar(evento)
    except (OSError, ValueError) as erro:
        with conectar() as banco:
            registrar_atividade(banco, evento_id, 'AGUARDANDO_N8N', 'Aguardando confirmação do n8n. O consumidor tentará novamente.')
        raise RuntimeError('Falha ao obter confirmação do n8n.') from erro
    return 'automatizado'


def consumir():
    while True:
        try:
            with canal_rabbitmq() as (conexao, canal):
                canal.basic_qos(prefetch_count=1)
                print(f'Aguardando mensagens em {FILA}.', flush=True)
                for entrega, _, corpo in canal.consume(FILA):
                    print(f'Recebido: {corpo.decode(errors="replace")}', flush=True)
                    try:
                        resultado = processar_mensagem(json.loads(corpo))
                    except ValueError as erro:
                        print(f'Mensagem rejeitada: {erro}', flush=True)
                        canal.basic_reject(entrega.delivery_tag, requeue=False)
                    except (RuntimeError, sqlite3.OperationalError) as erro:
                        print(f'Nova tentativa em alguns segundos: {erro}', flush=True)
                        conexao.sleep(3)
                        canal.basic_nack(entrega.delivery_tag, requeue=True)
                    else:
                        print(f'Resultado: {resultado}', flush=True)
                        canal.basic_ack(entrega.delivery_tag)
        except (pika.exceptions.AMQPError, OSError) as erro:
            print(f'Aguardando RabbitMQ: {erro}', flush=True)
            time.sleep(3)


if __name__ == '__main__':
    consumir()
