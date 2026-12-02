// Ajuda do gestor: o botão "?" no canto da tela abre as perguntas da tela atual.
// As explicações que antes ficavam em parágrafos sob os títulos vieram para cá. Uma entrada por tela (chave = trecho da rota).

export interface PerguntaAjuda {
  pergunta: string;
  /** Parágrafos da resposta. */
  resposta: string[];
  /** Link para outra tela do gestor. */
  link?: { rotulo: string; para: string };
  /** Arquivo que precisa de login para baixar (ex.: modelo de planilha). */
  baixar?: { rotulo: string; caminho: string; arquivo: string };
}

export interface AjudaTela {
  titulo: string;
  perguntas: PerguntaAjuda[];
}

export const AJUDA: Record<string, AjudaTela> = {
  painel: {
    titulo: 'Painel de controle',
    perguntas: [
      { pergunta: 'O que aparece no painel?', resposta: ['Um resumo da operação da distribuidora: pedidos que pedem atenção, estoque baixo, clientes novos e avisos. Clique num cartão para abrir a lista já filtrada.'] },
      { pergunta: 'De onde vêm os avisos do sino?', resposta: ['O sino junta o que precisa de alguém: pedidos novos ou parados, pedidos de nova senha, estoque baixo e produtos sem foto ou sem categoria.'] },
    ],
  },
  pedidos: {
    titulo: 'Pedidos',
    perguntas: [
      { pergunta: 'Como avanço um pedido?', resposta: ['Na lista, toque em "Avançar" e depois em "Confirmar". Ou abra o pedido e use o botão da próxima etapa (dá para escrever uma observação).', 'Depois de avançar, o gestor oferece avisar o cliente no WhatsApp.'] },
      { pergunta: 'Como cancelo um pedido?', resposta: ['Abra o pedido e use "Cancelar pedido". O motivo é obrigatório. O estoque dos itens volta automaticamente.'] },
      { pergunta: 'Para que serve a faixa de etapas?', resposta: ['Cada etapa mostra quantos pedidos estão nela no período escolhido. Toque numa etapa para ver só esses pedidos; toque de novo para ver todos.'] },
      { pergunta: 'O que é um pedido "parado"?', resposta: ['Um pedido que está há tempo demais na mesma etapa. O selo "Parados" filtra só esses.'] },
      { pergunta: 'Como imprimo a separação?', resposta: ['Use "Lista de separação" no topo da tela: ela junta os itens dos pedidos escolhidos numa folha para o estoque.'] },
    ],
  },
  produtos: {
    titulo: 'Produtos',
    perguntas: [
      { pergunta: 'Desativar apaga o produto?', resposta: ['Não. O produto só sai da vitrine; o histórico e os pedidos continuam. Logo depois de desativar aparece "Desfazer".', 'A linha fica na lista, esmaecida e com "Inativo", até você recarregar ou mudar o filtro.'] },
      { pergunta: 'Como ajusto o estoque?', resposta: ['Use o ícone da caixa na linha do produto. O ícone do relógio mostra quem mexeu no estoque e quando.'] },
      { pergunta: 'O que é "Últimas unidades"?', resposta: ['O estoque está igual ou abaixo do mínimo cadastrado no produto. O chip "Repor estoque" mostra só esses.'] },
      { pergunta: 'Como coloco fotos em vários produtos de uma vez?', resposta: ['Em "Fotos em lote", envie um ZIP com as fotos nomeadas pelo SKU ou pelo código de barras (ex.: 7896007554560.jpg).'] },
      { pergunta: 'O que são "categoria do sistema da empresa" e "fabricante do sistema da empresa"?', resposta: ['São os nomes como vieram da planilha da empresa. Ficam no cadastro só para consulta: o site usa a categoria e a marca escolhidas aqui.'] },
    ],
  },
  importacao: {
    titulo: 'Importação de produtos',
    perguntas: [
      {
        pergunta: 'Como preparo a planilha?',
        resposta: ['Use o modelo: uma linha por produto, com o SKU, o nome, a categoria, o fabricante e o código de barras. Não mude os nomes das colunas.', 'Depois de enviar, o site mostra uma prévia antes de gravar qualquer coisa.'],
        baixar: { rotulo: 'Baixar o modelo da planilha', caminho: '/importacoes/modelos/completo.xlsx', arquivo: 'modelo-planilha-completa.xlsx' },
      },
      { pergunta: 'Como devo nomear as fotos?', resposta: ['Pelo SKU ou pelo código de barras do produto, por exemplo 7896007554560.jpg. Junte todas num ZIP e envie com a planilha.'] },
      { pergunta: 'E o produto que ficar sem foto?', resposta: ['Ele entra com a imagem padrão e aparece nos avisos da importação, para você mandar a foto depois.'] },
      { pergunta: 'E o produto sem categoria?', resposta: ['Ele é publicado assim mesmo e fica marcado como "sem categoria" no painel e na lista de produtos, para você escolher depois.'] },
      { pergunta: 'O que o "Desfazer" desfaz?', resposta: ['Só o catálogo: volta os produtos como estavam antes da importação. O estoque nunca é mexido pelo desfazer.'] },
      { pergunta: 'O que são as "traduções do sistema da empresa"?', resposta: ['A planilha usa os nomes de categoria e de fabricante do sistema da empresa. A tradução diz para onde cada um vai no site (ex.: "HIG PESSOAL" vai para Higiene > Sabonetes). Uma vez traduzido, vale para as próximas importações.'], link: { rotulo: 'Abrir as traduções', para: '/gestor/importacao?aba=mapas' } },
      { pergunta: 'O que são as "marcas por palavra"?', resposta: ['Uma regra simples: se o nome do produto tem a palavra, ele vai para a marca escolhida. Ex.: "HUGGIES" no nome leva para a marca Huggies.', 'Se o nome tiver duas palavras com regra, vale a de prioridade maior. Depois de criar ou mudar uma regra, toque em "Aplicar aos produtos" para atualizar os que já existem.'], link: { rotulo: 'Abrir as marcas por palavra', para: '/gestor/importacao?aba=mapas&tipo=marcas-nome' } },
      { pergunta: 'De onde vem a marca na prévia?', resposta: ['Embaixo da marca aparece a origem: "da planilha", "pela palavra no nome" (uma regra de marcas por palavra) ou "pelo fabricante" (tradução do fabricante).'] },
      { pergunta: 'Quais são os limites?', resposta: ['Planilha de até 10 MB. ZIP de fotos de até 200 MB, com no máximo 5.000 fotos.'] },
    ],
  },
  clientes: {
    titulo: 'Clientes',
    perguntas: [
      { pergunta: 'O que posso fazer com um cliente?', resposta: ['Editar dados operacionais, bloquear ou liberar o acesso (chave "Ativo") e definir uma senha temporária. As ações ficam no menu "⋯" de cada linha.'] },
      { pergunta: 'O que é "Sem CNPJ validado"?', resposta: ['O cliente se cadastrou com um CNPJ que não passou na validação. Confira com ele e corrija no cadastro.'] },
      { pergunta: 'Como atendo um pedido de nova senha?', resposta: ['Quando houver pedidos, aparece um aviso no topo com "Ver pedidos". Lá você gera um link de redefinição e envia ao cliente.'] },
      { pergunta: 'Bloquear apaga o cliente?', resposta: ['Não. Ele só não consegue entrar. Os pedidos e o cadastro continuam. Logo depois de bloquear aparece "Desfazer".'] },
    ],
  },
  carrinhos: {
    titulo: 'Carrinhos abandonados',
    perguntas: [
      { pergunta: 'O que entra nesta lista?', resposta: ['Clientes com itens no carrinho parados há alguns dias e sem pedido depois disso.'] },
      { pergunta: 'O que faço com isso?', resposta: ['Abra o carrinho para ver os itens e chame o cliente no WhatsApp com a mensagem pronta.'] },
    ],
  },
  cms: {
    titulo: 'Conteúdo',
    perguntas: [
      { pergunta: 'Em que ordem os banners aparecem?', resposta: ['Na ordem da lista. Use as setas para subir ou descer. Sem nenhum banner no ar, a página inicial mostra a abertura padrão.'] },
      { pergunta: 'Para onde um banner pode levar?', resposta: ['Para uma categoria, uma marca, um produto, uma campanha ou uma busca. Sem destino, o banner não é clicável.'] },
      { pergunta: 'O que é o pop-up?', resposta: ['Uma janela que aparece uma vez para quem entra na loja. Ligue e desligue pela chave "Ligado".'] },
      { pergunta: 'Como mudo os textos da página inicial?', resposta: ['Na aba "Página inicial": abertura, faixa e benefícios. Campo vazio usa o texto padrão. "Restaurar padrão" volta a seção ao original.'] },
    ],
  },
  campanhas: {
    titulo: 'Campanhas',
    perguntas: [
      { pergunta: 'O que é uma campanha?', resposta: ['Um selo de texto (ex.: "Leve 8 pague 6") com período e produtos. Ele aparece nos produtos da campanha.'] },
      { pergunta: 'A campanha dá desconto?', resposta: ['Não. O site não trabalha com valores: o selo só comunica a condição combinada com a equipe.'] },
      { pergunta: 'Como encerro antes do fim?', resposta: ['Use "Encerrar agora" no cartão da campanha. Logo depois aparece "Desfazer".'] },
    ],
  },
  metricas: {
    titulo: 'Métricas',
    perguntas: [
      { pergunta: 'Com o que a variação é comparada?', resposta: ['Com o período anterior de mesma duração, logo antes do escolhido. Passe o mouse sobre "vs. período anterior" para ver as datas.'] },
      { pergunta: 'Tem algum valor em dinheiro aqui?', resposta: ['Não. As métricas mostram só o uso da loja: visitas, buscas, pedidos e unidades.'] },
      { pergunta: 'O que consigo exportar?', resposta: ['Pelo menu "Exportar": clientes sem comprar, produtos parados, buscas sem resultado e produtos mais pedidos.'] },
      { pergunta: 'Para que servem "Buscas sem resultado"?', resposta: ['Mostram o que os clientes procuram e não encontram: oportunidades de catálogo ou de sinônimos.'] },
      { pergunta: 'O que é um "produto parado"?', resposta: ['Um produto ativo sem nenhum pedido no período escolhido: candidato a campanha ou a revisão no catálogo.'] },
    ],
  },
  equipe: {
    titulo: 'Equipe',
    perguntas: [
      { pergunta: 'Quem pode criar contas?', resposta: ['Quem tem "Gerencia a equipe" ligado pode criar, editar e desativar contas da equipe.'] },
      { pergunta: 'Desativar apaga a conta?', resposta: ['Não. A pessoa só perde o acesso. Dá para reativar a qualquer momento.'] },
    ],
  },
  atividade: {
    titulo: 'Atividade da equipe',
    perguntas: [
      { pergunta: 'O que aparece aqui?', resposta: ['O que foi alterado no sistema, por quem e quando. Os registros mais recentes vêm primeiro.'] },
    ],
  },
  saude: {
    titulo: 'Saúde do sistema',
    perguntas: [
      { pergunta: 'O que aparece aqui?', resposta: ['O estado da API, do banco de dados e dos jobs automáticos (catálogo à meia-noite e estoque a cada 30 minutos).'] },
      { pergunta: 'Algo está vermelho. E agora?', resposta: ['Fale com a equipe técnica e informe o horário e o que aparece na tela.'] },
    ],
  },
  configuracoes: {
    titulo: 'Configurações',
    perguntas: [
      { pergunta: 'O que fica aqui?', resposta: ['As regras do sistema (como prazos e limites) e as informações públicas da loja, como contatos e o aviso do topo.'] },
    ],
  },
};

/** Chave da ajuda a partir da rota (ex.: /gestor/pedidos/12 → "pedidos"; /gestor → "painel"). */
export function chaveAjuda(pathname: string): string {
  const parte = pathname.replace(/^\/gestor\/?/, '').split('/')[0];
  return parte || 'painel';
}
