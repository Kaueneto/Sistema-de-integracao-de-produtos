const horario = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
const nomesEtapas = {
  PUBLICADO: 'Publicado no RabbitMQ',
  RECEBIDO: 'Recebido pelo consumidor',
  FILTRADO: 'Devolução filtrada',
  AGUARDANDO_N8N: 'Aguardando confirmação do n8n',
  AUTOMATIZADO: 'Confirmação gravada pelo n8n',
};
const ordemEtapas = Object.keys(nomesEtapas);

function registro(titulo, detalhe) {
  const item = document.createElement('li');
  const rotulo = document.createElement('strong');
  const texto = document.createElement('span');
  rotulo.textContent = titulo;
  texto.textContent = detalhe;
  item.append(rotulo, texto);
  return item;
}

export function conectarIntegracoes(atualizar) {
  const porId = (id) => document.getElementById(id);
  const dialogo = porId('integracao');
  const seletor = porId('evento-rabbitmq');
  let eventos = new Map();

  function mostrarMensagem() {
    const etapas = eventos.get(Number(seletor.value));
    porId('mensagem-rabbitmq').hidden = !etapas;
    porId('mensagens-vazias').hidden = Boolean(etapas);
    if (!etapas) return;

    const { eventoId, emprestimoId, tipo } = etapas[0];
    porId('evento-json').textContent = JSON.stringify({ eventoId, emprestimoId, tipo }, null, 2);
    const linhas = etapas
      .slice()
      .sort((a, b) => ordemEtapas.indexOf(a.etapa) - ordemEtapas.indexOf(b.etapa))
      .map((atividade) => registro(nomesEtapas[atividade.etapa], horario.format(new Date(atividade.registradoEm))));
    porId('etapas-rabbitmq').replaceChildren(...linhas);
  }

  function abrir(painel) {
    const rabbitmq = painel === 'rabbitmq';
    porId('titulo-integracao').textContent = rabbitmq ? 'Mensagens RabbitMQ' : 'Fluxo n8n';
    porId('integracao-rabbitmq').hidden = !rabbitmq;
    porId('integracao-n8n').hidden = rabbitmq;
    dialogo.showModal();
    atualizar();
  }

  seletor.addEventListener('change', mostrarMensagem);
  porId('ver-rabbitmq').addEventListener('click', () => abrir('rabbitmq'));
  porId('ver-n8n').addEventListener('click', () => abrir('n8n'));
  porId('atualizar-integracao').addEventListener('click', atualizar);

  return (atividades) => {
    const selecionado = seletor.value;
    eventos = new Map();
    for (const atividade of atividades) {
      if (!ordemEtapas.includes(atividade.etapa)) continue;
      if (!eventos.has(atividade.eventoId)) eventos.set(atividade.eventoId, []);
      eventos.get(atividade.eventoId).push(atividade);
    }

    const opcoes = Array.from(eventos.values(), ([atividade]) => {
      const { eventoId, emprestimoId, livroTitulo, tipo } = atividade;
      const acao = tipo === 'DEVOLUCAO_REGISTRADA' ? 'Devolução' : 'Empréstimo';
      return new Option(`Evento ${eventoId} · ${acao} #${emprestimoId} · ${livroTitulo}`, eventoId);
    });
    seletor.replaceChildren(...opcoes);
    if (eventos.has(Number(selecionado))) seletor.value = selecionado;
    mostrarMensagem();

    const confirmacoes = atividades.filter((atividade) => atividade.etapa === 'AUTOMATIZADO').slice(0, 5);
    const linhas = confirmacoes.map(({ emprestimoId, livroTitulo, leitorNome, eventoId, registradoEm }) => registro(
      `Empréstimo #${emprestimoId} · ${livroTitulo}`,
      `${leitorNome} · Evento ${eventoId} · ${horario.format(new Date(registradoEm))}`,
    ));
    if (!linhas.length) {
      const vazio = document.createElement('li');
      vazio.textContent = 'Nenhuma confirmação do n8n registrada até o momento.';
      linhas.push(vazio);
    }
    porId('confirmacoes-n8n').replaceChildren(...linhas);
  };
}
