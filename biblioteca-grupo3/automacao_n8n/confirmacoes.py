from flask import Blueprint, jsonify, request

from dados.banco import EMPRESTIMO, conectar, registrar_atividade


confirmacoes_n8n = Blueprint('confirmacoes_n8n', __name__, url_prefix='/integracoes/n8n')


@confirmacoes_n8n.post('/confirmacoes')
def confirmar_automacao():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        return jsonify(erro='Confirmação inválida.'), 400
    evento_id = dados.get('eventoId')
    emprestimo_id = dados.get('emprestimoId')
    detalhe = dados.get('detalhe')
    if type(evento_id) is not int or type(emprestimo_id) is not int or not isinstance(detalhe, str):
        return jsonify(erro='Confirmação inválida.'), 400
    detalhe = detalhe.strip()
    if not (0 < evento_id <= 2**63 - 1 and 0 < emprestimo_id <= 2**63 - 1 and 1 <= len(detalhe) <= 250):
        return jsonify(erro='Confirmação inválida.'), 400

    with conectar() as conexao:
        evento = conexao.execute(
            'SELECT 1 FROM evento WHERE id = ? AND emprestimo_id = ? AND tipo = ?',
            (evento_id, emprestimo_id, EMPRESTIMO),
        ).fetchone()
        if evento is None:
            return jsonify(erro='Evento de empréstimo não encontrado.'), 404
        registrar_atividade(conexao, evento_id, 'AUTOMATIZADO', detalhe)
    return jsonify(eventoId=evento_id, confirmado=True)
