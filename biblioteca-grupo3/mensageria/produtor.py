import json
import logging
import sqlite3
import time

import pika

from dados.banco import conectar, registrar_atividade
from mensageria.rabbitmq import FILA, canal_rabbitmq


def publicar_pendentes():
    with conectar() as banco:
        eventos = banco.execute('''
            SELECT id AS eventoId, emprestimo_id AS emprestimoId, tipo
            FROM evento WHERE publicado = 0 ORDER BY id LIMIT 25
        ''').fetchall()
    if not eventos:
        return

    with canal_rabbitmq() as (_, canal):
        canal.confirm_delivery()
        for evento in eventos:
            mensagem = json.dumps(dict(evento))
            canal.basic_publish(
                exchange='', routing_key=FILA, body=mensagem.encode(), mandatory=True,
                properties=pika.BasicProperties(content_type='application/json', delivery_mode=2),
            )
            with conectar() as banco:
                banco.execute('UPDATE evento SET publicado = 1 WHERE id = ?', (evento['eventoId'],))
                registrar_atividade(banco, evento['eventoId'], 'PUBLICADO', 'Mensagem publicada no RabbitMQ.')
            print(f'Publicado em {FILA}: {mensagem}', flush=True)


def publicar_eventos():
    while True:
        try:
            publicar_pendentes()
        except (pika.exceptions.AMQPError, OSError) as erro:
            logging.warning('RabbitMQ indisponível. O evento continua pendente no SQLite. %s', erro)
            time.sleep(4)
        except sqlite3.OperationalError as erro:
            logging.warning('Falha temporária ao consultar ou atualizar eventos no SQLite. %s', erro)
        time.sleep(1)
