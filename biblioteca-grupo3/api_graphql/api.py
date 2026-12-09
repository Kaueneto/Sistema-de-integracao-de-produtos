import os
from pathlib import Path
from threading import Thread

from flask import Flask, jsonify, request
from graphql import graphql_sync

from api_graphql.esquema import schema
from automacao_n8n.confirmacoes import confirmacoes_n8n
from dados.banco import inicializar
from mensageria.produtor import publicar_eventos


PASTA_WEB = Path(__file__).resolve().parents[1] / 'web'
app = Flask(__name__, static_folder=PASTA_WEB, static_url_path='/assets')
app.register_blueprint(confirmacoes_n8n)


@app.get('/')
def pagina():
    return app.send_static_file('index.html')


@app.post('/graphql')
def graphql():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict) or not isinstance(dados.get('query'), str):
        return jsonify(errors=[{'message': 'Envie uma operação GraphQL no campo query.'}]), 400
    variaveis = dados.get('variables')
    operacao = dados.get('operationName')
    if (variaveis is not None and not isinstance(variaveis, dict)) or (
        operacao is not None and not isinstance(operacao, str)
    ):
        return jsonify(errors=[{'message': 'Variáveis ou nome de operação inválidos.'}]), 400
    resultado = graphql_sync(schema, dados['query'], variable_values=variaveis, operation_name=operacao)
    return jsonify(resultado.formatted)


if __name__ == '__main__':
    inicializar()
    Thread(target=publicar_eventos, daemon=True, name='produtor-rabbitmq').start()
    app.run(host=os.environ.get('BIBLIOTECA_HOST', '127.0.0.1'), port=8000)
