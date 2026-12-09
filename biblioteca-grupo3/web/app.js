import { conectarIntegracoes } from './integracoes.js';

const porId = (id) => document.getElementById(id);
const seletorLeitor = porId('leitor');
const seletorLivro = porId('livro');
const tabela = porId('emprestimos');
const lista = porId('atividades');
const abas = Array.from(document.querySelectorAll('[role="tab"]'));
const horario = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
const etapas = {
  REGISTRADO: 'GraphQL',
  PUBLICADO: 'RabbitMQ',
  RECEBIDO: 'Consumidor',
  FILTRADO: 'Filtro',
  AGUARDANDO_N8N: 'Nova tentativa',
  AUTOMATIZADO: 'n8n',
};

function selecionarAba(abaSelecionada) {
  for (const aba of abas) {
    const selecionada = aba === abaSelecionada;
    aba.setAttribute('aria-selected', selecionada);
    aba.tabIndex = selecionada ? 0 : -1;
    porId(aba.getAttribute('aria-controls')).hidden = !selecionada;
  }
}

abas.forEach((aba, indice) => {
  aba.addEventListener('click', () => selecionarAba(aba));
  aba.addEventListener('keydown', (evento) => {
    let proxima;
    switch (evento.key) {
      case 'ArrowRight': proxima = (indice + 1) % abas.length; break;
      case 'ArrowLeft': proxima = (indice + abas.length - 1) % abas.length; break;
      case 'Home': proxima = 0; break;
      case 'End': proxima = abas.length - 1; break;
      default: return;
    }
    evento.preventDefault();
    selecionarAba(abas[proxima]);
    abas[proxima].focus();
  });
});

async function graphql(query, variables = {}) {
  const resposta = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const resultado = await resposta.json();
  if (resultado.errors?.length) throw new Error(resultado.errors[0].message);
  if (!resposta.ok) throw new Error('A API não conseguiu concluir a operação.');
  return resultado.data;
}

function mensagem(id, texto, erro = false) {
  const campo = porId(id);
  campo.textContent = texto;
  campo.dataset.erro = erro;
}

function opcoes(campo, dados, rotulo, escolha, vazio) {
  const valor = String(escolha ?? campo.value);
  campo.replaceChildren(new Option(vazio, ''));
  for (const item of dados) campo.add(new Option(rotulo(item), item.id));
  if (dados.some((item) => String(item.id) === valor)) campo.value = valor;
}

function linhaVazia(texto) {
  const linha = document.createElement('tr');
  const celula = linha.insertCell();
  celula.colSpan = 3;
  celula.textContent = texto;
  return linha;
}

async function carregarEmprestimos() {
  const leitorId = Number(seletorLeitor.value);
  if (!leitorId) {
    tabela.replaceChildren(linhaVazia('Selecione um leitor.'));
    return;
  }
  const dados = await graphql(`query Historico($leitorId: Int!) {
    emprestimosPorLeitor(leitorId: $leitorId) { id titulo devolvidoEm }
  }`, { leitorId });
  if (Number(seletorLeitor.value) !== leitorId) return;
  if (!dados.emprestimosPorLeitor.length) {
    tabela.replaceChildren(linhaVazia('Este leitor ainda não tem empréstimos.'));
    return;
  }
  const linhas = dados.emprestimosPorLeitor.map((emprestimo) => {
    const linha = document.createElement('tr');
    linha.insertCell().textContent = emprestimo.titulo;
    linha.insertCell().textContent = emprestimo.devolvidoEm ? 'Devolvido' : 'Em aberto';
    const acao = linha.insertCell();
    if (!emprestimo.devolvidoEm) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'secundario';
      botao.textContent = 'Devolver';
      botao.setAttribute('aria-label', `Devolver ${emprestimo.titulo}`);
      botao.addEventListener('click', () => executar(botao, 'status-movimentacoes', async () => {
        const { registrarDevolucao } = await graphql(`mutation Devolver($id: Int!) {
          registrarDevolucao(emprestimoId: $id) { id }
        }`, { id: emprestimo.id });
        return `Devolução do empréstimo #${registrarDevolucao.id} registrada.`;
      }));
      acao.append(botao);
    }
    return linha;
  });
  tabela.replaceChildren(...linhas);
}

async function carregarCadastros(leitorId) {
  const dados = await graphql(`query Opcoes {
    leitores { id nome }
    livros(somenteDisponiveis: true) { id titulo autor }
  }`);
  opcoes(seletorLeitor, dados.leitores, (leitor) => leitor.nome, leitorId,
    dados.leitores.length ? 'Selecione um leitor' : 'Cadastre um leitor');
  opcoes(seletorLivro, dados.livros, (livro) => `${livro.titulo} · ${livro.autor}`, undefined,
    dados.livros.length ? 'Selecione um livro' : 'Sem livros disponíveis');
  await carregarEmprestimos();
}

async function carregarAtividades() {
  const botao = porId('atualizar');
  if (botao.disabled) return;
  botao.disabled = true;
  porId('atualizar-integracao').disabled = true;
  try {
    const dados = await graphql(`query Atividades {
      atividades { eventoId emprestimoId livroTitulo leitorNome tipo etapa detalhe registradoEm }
    }`);
    const itens = dados.atividades.map((atividade) => {
      const item = document.createElement('li');
      const info = document.createElement('span');
      info.className = 'metadados';
      const etapa = document.createElement('span');
      etapa.className = 'etapa';
      etapa.dataset.etapa = atividade.etapa;
      etapa.textContent = etapas[atividade.etapa] ?? atividade.etapa;
      info.append(etapa, ` #${atividade.emprestimoId} · Evento ${atividade.eventoId} · ${horario.format(new Date(atividade.registradoEm))}`);

      const titulo = document.createElement('strong');
      titulo.className = 'atividade-titulo';
      const movimentacao = atividade.tipo === 'DEVOLUCAO_REGISTRADA' ? 'Devolução' : 'Empréstimo';
      titulo.textContent = `${movimentacao} de “${atividade.livroTitulo}”`;

      const leitor = document.createElement('p');
      leitor.className = 'atividade-leitor';
      leitor.textContent = `Leitor: ${atividade.leitorNome}`;

      const detalhe = document.createElement('p');
      detalhe.className = 'atividade-detalhe';
      detalhe.textContent = atividade.detalhe;

      item.append(info, titulo, leitor, detalhe);
      return item;
    });
    if (!itens.length) {
      const vazio = document.createElement('li');
      vazio.textContent = 'Os eventos aparecem aqui após o primeiro empréstimo.';
      itens.push(vazio);
    }
    lista.replaceChildren(...itens);
    atualizarIntegracoes(dados.atividades);
    mensagem('status-atividade', '');
    mensagem('status-integracao', '');
  } catch (erro) {
    mensagem('status-atividade', erro.message, true);
    mensagem('status-integracao', erro.message, true);
  } finally {
    botao.disabled = false;
    porId('atualizar-integracao').disabled = false;
  }
}

async function executar(botao, idStatus, operacao) {
  botao.disabled = true;
  mensagem(idStatus, '');
  try {
    const resultado = await operacao();
    const { texto, leitorId } = typeof resultado === 'string' ? { texto: resultado } : resultado;
    mensagem(idStatus, texto);
    try {
      await carregarCadastros(leitorId);
    } catch (erro) {
      mensagem(idStatus, `${texto} Erro ao atualizar a tela: ${erro.message}`, true);
    }
    await carregarAtividades();
  } catch (erro) {
    mensagem(idStatus, erro.message, true);
  } finally {
    botao.disabled = false;
  }
}

function formulario(id, status, operacao) {
  porId(id).addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const campos = Object.fromEntries(new FormData(form));
    executar(event.submitter ?? form.querySelector('button'), status, () => operacao(campos, form));
  });
}

formulario('form-livro', 'status-livro', async (campos, form) => {
  const { cadastrarLivro } = await graphql(`mutation Livro($titulo: String!, $autor: String!) {
    cadastrarLivro(titulo: $titulo, autor: $autor) { titulo }
  }`, campos);
  form.reset();
  return `Livro cadastrado: ${cadastrarLivro.titulo}.`;
});

formulario('form-leitor', 'status-leitor', async (campos, form) => {
  const { cadastrarLeitor } = await graphql(`mutation Leitor($nome: String!) {
    cadastrarLeitor(nome: $nome) { id nome }
  }`, campos);
  form.reset();
  return { texto: `Leitor cadastrado: ${cadastrarLeitor.nome}.`, leitorId: cadastrarLeitor.id };
});


formulario('form-emprestimo', 'status-movimentacoes', async (campos) => {
  const { registrarEmprestimo } = await graphql(`mutation Emprestar($leitorId: Int!, $livroId: Int!) {
    registrarEmprestimo(leitorId: $leitorId, livroId: $livroId) { id }
  }`, { leitorId: Number(campos.leitor), livroId: Number(campos.livro) });
  return `Empréstimo #${registrarEmprestimo.id} registrado.`;
});

seletorLeitor.addEventListener('change', () => carregarEmprestimos().catch((erro) => {
  mensagem('status-movimentacoes', erro.message, true);
}));
porId('atualizar').addEventListener('click', carregarAtividades);
const atualizarIntegracoes = conectarIntegracoes(carregarAtividades);
carregarCadastros().catch((erro) => mensagem('status-movimentacoes', erro.message, true));
carregarAtividades();
