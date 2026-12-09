import os
from contextlib import contextmanager

import pika


FILA = 'biblioteca.movimentacoes'


@contextmanager
def canal_rabbitmq():
    parametros = pika.URLParameters(os.environ.get(
        'AMQP_URL', 'amqp://biblioteca:biblioteca-demo@127.0.0.1:5672/%2F',
    ))
    parametros.socket_timeout = 5
    parametros.stack_timeout = 10
    parametros.blocked_connection_timeout = 10
    conexao = pika.BlockingConnection(parametros)
    try:
        canal = conexao.channel()
        canal.queue_declare(queue=FILA, durable=True)
        yield conexao, canal
    finally:
        if conexao.is_open:
            conexao.close()
