// Tipos no formato da API (snake_case), conforme docs/API.md do back-end.

export type TipoUsuario = 'cliente' | 'equipe';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  tipo: TipoUsuario;
  pode_gerenciar_equipe: boolean;
  /** Pode excluir (com a senha). Contrato provisório: sem o campo, a tela mostra os botões e o back decide (403). */
  pode_excluir?: boolean;
}

export interface Paginacao {
  total: number;
  pagina: number;
  limite: number;
  total_paginas: number;
}

export type Disponibilidade = 'disponivel' | 'ultimas_unidades' | 'indisponivel';

export interface Categoria {
  id_categoria: number;
  nome: string;
  slug: string;
  /** Nulo nas categorias principais; o id da principal nas subcategorias (2 níveis). */
  id_pai?: number | null;
  ordem?: number;
  ativo?: boolean;
  total_produtos?: number;
  /** Só em GET /categorias (árvore): as subcategorias da principal. */
  subcategorias?: Categoria[];
}

export type FaixaCodigo = 'acima_do_limite' | 'disponivel' | 'ultimas_unidades' | 'indisponivel';

/** Faixa de estoque mostrada a visitantes e clientes (a quantidade exata só vai para a equipe). */
export interface FaixaEstoque {
  codigo: FaixaCodigo;
  rotulo: string;
}

export interface Marca {
  id_marca: number;
  nome: string;
  slug: string;
  ativo?: boolean;
  total_produtos?: number;
}

export interface Produto {
  id_produto: number;
  sku: string;
  nome: string;
  descricao: string | null;
  destaques: string[] | null;
  imagem_url: string | null;
  /** O produto não tem foto própria: o site mostra a imagem padrão (/img/sem-foto.svg). */
  sem_foto?: boolean;
  /** Só para a equipe: textos crus do ERP, informativos. */
  categoria_erp?: string | null;
  fabricante_erp?: string | null;
  /** EAN (8 a 14 dígitos). */
  codigo_barras?: string | null;
  categoria: Categoria | null;
  subcategoria?: Categoria | null;
  marca: Marca | null;
  multiplo_venda: number;
  disponibilidade: Disponibilidade;
  faixa_estoque?: FaixaEstoque;
  // Só para a equipe (visitante e cliente nunca recebem a quantidade exata):
  estoque?: number;
  estoque_minimo?: number;
  ativo?: boolean;
  /** false: o back já disse que não dá para excluir de vez (ex.: tem pedidos). Sem o campo, o botão aparece e o back responde 409. */
  pode_excluir_definitivo?: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface Sugestoes {
  produtos: { id_produto: number; sku: string; nome: string; imagem_url: string | null; sem_foto?: boolean; marca: string | null }[];
  categorias: { id_categoria: number; nome: string; slug: string }[];
  marcas: { id_marca: number; nome: string; slug: string }[];
}

export interface Filtros {
  categorias: (Omit<Categoria, 'subcategorias'> & { total: number; subcategorias?: (Omit<Categoria, 'subcategorias'> & { total: number })[] })[];
  marcas: (Marca & { total: number })[];
  disponibilidade: Record<Disponibilidade | 'em_estoque', number>;
}

export interface Endereco {
  id_endereco: number;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  estado: string;
  referencia: string | null;
  principal: boolean;
}

export type EnderecoInput = Omit<Endereco, 'id_endereco' | 'principal'> & { principal?: boolean };

export interface Conta {
  id_usuario: number;
  nome: string;
  email: string;
  telefone: string | null;
  tipo: TipoUsuario;
  razao_social: string | null;
  cnpj: string | null;
  cargo: string | null;
  criado_em: string;
  enderecos: Endereco[];
}

export const STATUS_FLUXO = ['Aguardando Separação', 'Em Separação', 'Saiu para Entrega', 'Entregue'] as const;
export type StatusPedido = (typeof STATUS_FLUXO)[number] | 'Cancelado';
export const TODOS_STATUS: StatusPedido[] = [...STATUS_FLUXO, 'Cancelado'];

export interface ItemPedido {
  id_produto: number;
  sku?: string;
  codigo_barras?: string | null;
  nome: string;
  imagem_url: string | null;
  quantidade: number;
}

export interface ClienteResumo {
  id_usuario: number;
  nome: string;
  razao_social: string | null;
  nome_exibicao: string;
  cnpj: string | null;
  email: string;
  telefone: string | null;
}

export interface HistoricoStatus {
  status_anterior: StatusPedido | null;
  status_novo: StatusPedido;
  observacao: string | null;
  data: string;
  usuario: { id_usuario: number; nome: string; tipo: TipoUsuario } | null;
}

export interface Pedido {
  id_pedido: number;
  status: StatusPedido;
  data_pedido: string;
  data_entrega_desejada: string | null;
  data_entrega: string | null;
  observacao: string | null;
  motivo_cancelamento: string | null;
  endereco_entrega: Omit<Endereco, 'id_endereco'> & { id_endereco?: number } | null;
  itens: ItemPedido[];
  total_itens: number;
  pode_cancelar?: boolean;
  /** A equipe já abriu o detalhe? Campo ausente (API antiga) conta como visto. */
  visto?: boolean;
  visto_em?: string | null;
  cliente?: ClienteResumo;
  funcionario?: { id_usuario: number; nome: string; cargo: string | null } | null;
  proximo_status?: StatusPedido | null;
  historico?: HistoricoStatus[];
  /** A equipe já abriu o WhatsApp do cliente para avisar da última mudança (POST /pedidos/:id/avisar-cliente). */
  cliente_avisado?: boolean;
  /** Pedido sem andar há mais de `horas_pedido_parado` horas (configuração do gestor). */
  parado?: boolean;
}

export interface ItemIndisponivel {
  id_produto: number;
  sku: string | null;
  nome: string | null;
  solicitado: number;
  multiplo_venda: number;
  /** A quantidade em estoque nunca é informada: só a situação do produto. */
  disponibilidade?: Disponibilidade;
  motivo: 'produto_inexistente' | 'produto_inativo' | 'multiplo_de_venda' | 'estoque_insuficiente';
}

export interface RepetirPedido {
  id_pedido_origem: number;
  itens: {
    id_produto: number;
    sku: string;
    nome: string;
    imagem_url: string | null;
    multiplo_venda: number;
    disponibilidade: Disponibilidade;
    faixa_estoque?: FaixaEstoque;
    quantidade_anterior: number;
    quantidade_sugerida: number;
    ajuste: null | 'ajustado_ao_multiplo' | 'estoque_parcial' | 'indisponivel' | 'produto_inativo';
  }[];
  itens_para_checkout: { id_produto: number; quantidade: number }[];
  itens_ajustados: number;
}

export interface Cliente extends ClienteResumo {
  cnpj_original?: string | null;
  ativo: boolean;
  /** Cidade do endereço principal (só na listagem). */
  cidade?: string | null;
  /** Pedidos não cancelados (só na listagem). */
  total_pedidos?: number;
  criado_em: string;
  enderecos?: Endereco[];
}

export type TipoDestino = 'nenhum' | 'produto' | 'categoria' | 'marca' | 'campanha' | 'link';

/** Destino de um banner ou do pop-up, com o link interno já resolvido pela API. */
export interface Destino {
  tipo: TipoDestino;
  id: number | null;
  link: string | null;
}

export interface BannerPublico {
  id_banner: number;
  titulo: string;
  link: string | null;
  imagem_url: string;
  ordem: number;
  destino?: Destino;
}

export interface PopupPublico {
  titulo: string;
  texto: string | null;
  imagem_url: string | null;
  destino: Destino;
  inicio_em: string | null;
  fim_em: string | null;
}

export type SituacaoBanner = 'no_ar' | 'agendado' | 'expirado' | 'inativo';

export interface Banner extends BannerPublico {
  tipo_destino?: TipoDestino;
  id_destino?: number | null;
  ativo: boolean;
  inicio_em: string | null;
  fim_em: string | null;
  situacao: SituacaoBanner;
}

export interface BlocoCms {
  id_bloco: number;
  chave: string;
  titulo: string;
  conteudo: string;
  ativo: boolean;
  atualizado_em: string;
}

export interface ConfiguracoesPublicas {
  whatsapp: string | null;
  telefone_contato: string | null;
  email_contato: string | null;
  horario_atendimento: string | null;
  aviso_topo: string | null;
  /** Opcionais do rodapé: só aparecem preenchidos (nome_empresa vazio = razão social padrão). */
  nome_empresa?: string | null;
  endereco_empresa?: string | null;
  cnpj_empresa?: string | null;
  instagram_url?: string | null;
}

export interface Configuracao {
  chave: string;
  valor: string | number | null;
  publica: boolean;
  descricao: string;
  atualizado_em: string | null;
}

export type SituacaoCampanha = 'agendada' | 'ativa' | 'encerrada';

export interface CampanhaAtiva {
  id_campanha: number;
  slug?: string;
  titulo: string;
  selo: string | null;
  inicio_em: string;
  fim_em: string;
  produtos: Produto[];
}

export interface Campanha {
  id_campanha: number;
  slug?: string;
  titulo: string;
  selo: string | null;
  inicio_em: string;
  fim_em: string;
  situacao: SituacaoCampanha;
  produtos: { id_produto: number; sku: string; nome: string; imagem_url: string | null; ativo: boolean }[];
  total_produtos: number;
}

export interface MembroEquipe {
  id_usuario: number;
  nome: string;
  email: string;
  tipo: TipoUsuario;
  pode_gerenciar_equipe: boolean;
  /** Pode excluir (com a senha). Contrato provisório. */
  pode_excluir?: boolean;
  cargo: string | null;
  telefone: string | null;
  ativo: boolean;
  criado_em: string;
}

export interface Movimentacao {
  id_movimentacao: number;
  tipo: 'ajuste' | 'pedido' | 'cancelamento' | 'importacao';
  quantidade: number;
  estoque_anterior: number;
  estoque_novo: number;
  observacao: string | null;
  id_pedido: number | null;
  criado_em: string;
  usuario: { id_usuario: number; nome: string } | null;
}

export interface ErroImportacao {
  linha: number;
  sku: string | null;
  campo: string | null;
  mensagem: string;
}

export interface Importacao {
  id_sincronizacao: number;
  tipo: string;
  origem: string;
  simulado: boolean;
  status: 'sucesso' | 'parcial' | 'falha' | 'em_andamento';
  linhas: number;
  criados: number;
  atualizados: number;
  inalterados: number;
  desativados: number;
  com_erro: number;
  movimentacoes_estoque: number;
  estoque_descontado?: number;
  mensagem: string | null;
  iniciado_em: string;
  finalizado_em: string | null;
  duracao_ms: number | null;
  usuario: { id_usuario: number; nome: string } | null;
  relatorio?: { erros: ErroImportacao[]; avisos: (string | ErroImportacao)[] };
}

/** Carrinho guardado na conta do cliente (GET/PUT /carrinho). */
export interface CarrinhoApi {
  itens: {
    id_produto: number;
    sku: string;
    nome: string;
    imagem_url: string | null;
    quantidade: number;
    multiplo_venda: number;
    ativo: boolean;
    disponibilidade: Disponibilidade;
    faixa_estoque?: FaixaEstoque;
  }[];
  total_itens: number;
  atualizado_em: string | null;
}

export interface CartItem {
  id_produto: number;
  quantidade: number;
  // Cópia do produto no momento em que foi adicionado (o carrinho mostra algo mesmo antes de recarregar da API).
  nome: string;
  imagem_url: string | null;
  multiplo_venda: number;
}

// ---------- Notificações do cliente (Minha conta) ----------

export interface Notificacao {
  id_notificacao: number;
  id_pedido: number | null;
  /** Ex.: 'status_pedido', 'pedido_cancelado'. O front só exibe a mensagem. */
  tipo?: string;
  titulo?: string | null;
  mensagem: string;
  lida: boolean;
  criado_em: string;
  lida_em?: string | null;
}

export interface NotificacoesResposta {
  notificacoes: Notificacao[];
  nao_lidas: number;
  paginacao: Paginacao;
}

/** POST /pedidos/:id/avisar-cliente: a equipe abre o WhatsApp do cliente com a mensagem pronta. */
export interface AvisoCliente {
  telefone_whatsapp: string;
  mensagem: string;
  link: string;
}

// ---------- Central de avisos do gestor ----------

export type TipoAviso = 'estoque_baixo' | 'pedido_parado' | 'novos_cadastros' | 'redefinicao_senha'
  | 'produto_sem_foto' | 'produto_sem_categoria' | 'mapa_pendente' | 'importacao_aguardando'
  | 'contas_exemplo' | 'contatos_exemplo';

export interface AvisoGestor {
  /** Tipo do aviso. O back pode mandar um tipo que o front ainda não conhece: aí vale o texto dele e o link vai ao Painel. */
  tipo: TipoAviso | (string & {});
  /** null quando o back não manda número (o aviso vale, sem contagem). */
  quantidade: number | null;
  titulo: string;
  detalhe: string;
  /** Caminho do próprio front (ex.: /gestor/pedidos?parado=true). */
  rota: string;
}

export interface AvisosGestor {
  total: number;
  avisos: AvisoGestor[];
}

// ---------- Datas de entrega (checkout) ----------

export interface DatasEntrega {
  prazo_minimo_dias_uteis: number;
  primeira_data: string;
  ultima_data: string;
  /** AAAA-MM-DD, só dias úteis dentro da janela. */
  datas: string[];
}

// ---------- Lista de separação (impressão do gestor) ----------

export interface ListaSeparacao {
  gerado_em: string;
  total_pedidos: number;
  itens: {
    sku: string;
    nome: string;
    marca: string | null;
    quantidade_total: number;
    multiplo_venda: number;
    pedidos: { id_pedido: number; quantidade: number }[];
  }[];
  pedidos: { id_pedido: number; cliente: string; data_entrega_desejada: string | null; observacao: string | null }[];
}

// ---------- Métricas: produtos parados ----------

export interface ProdutosParados {
  dias: number;
  produtos: {
    id_produto: number;
    sku: string;
    nome: string;
    marca?: string | null;
    estoque?: number;
    ultimo_pedido_em: string | null;
  }[];
  paginacao: Paginacao;
}

// ---------- Importação completa (planilha + ZIP de fotos), só para a equipe ----------

export type StatusImportacaoCompleta = 'previa' | 'processando' | 'concluida' | 'falha' | 'cancelada' | 'desfeita';
export type InterpretacaoCategoria = 'erp' | 'site' | 'ambigua';

export interface ResumoImportacao {
  linhas: number;
  novos: number;
  atualizados: number;
  inalterados: number;
  com_erro: number;
  renomeados_por_sku_antigo: number;
  produtos_sem_estoque_inicial: number;
  categorias_criadas?: number;
  /** Quantas marcas novas a importação cria. */
  marcas_criadas?: number;
  /** Nomes das marcas novas (opcional; sem ele, a tela mostra só o número). */
  marcas_criadas_nomes?: string[];
  /** Depois da confirmação. */
  desativados?: number;
  movimentacoes_estoque?: number;
  fotos: {
    total_arquivos: number;
    casadas: number;
    ja_tem_foto: number;
    sem_produto: number;
    /** Já somadas em formato_invalido. */
    formato_invalido: number;
    duplicadas: number;
    grande_demais?: number;
    produtos_sem_foto_apos: number;
    aplicadas?: number;
  };
}

/** Bloco "resultado" da resposta de POST /importacoes/:id/desfazer. */
export interface ResultadoDesfazer {
  restaurados: number;
  removidos: number;
  desativados_com_pedido: string[];
  avisos: string[];
  /** Não vem no contrato final; mostrado só se a API passar a mandar. */
  fotos_apagadas?: number;
}

export interface PendenciasImportacao {
  categorias_erp: { id: number; nome_erp: string; quantidade_produtos: number }[];
  fabricantes: { id: number; nome_erp: string; quantidade_produtos: number }[];
  abreviacoes: { palavra: string; quantidade: number; exemplos: string[] }[];
}

/** GET /importacoes/:id (e a resposta de POST /importacoes/previa). */
export interface ImportacaoCompleta {
  id_importacao: number;
  status: StatusImportacaoCompleta;
  criado_em: string;
  confirmado_em: string | null;
  concluido_em: string | null;
  desfeito_em: string | null;
  pode_desfazer: boolean;
  interpretacao_categoria: InterpretacaoCategoria;
  colunas_reconhecidas: string[];
  colunas_ignoradas: string[];
  resumo: ResumoImportacao;
  pendencias: PendenciasImportacao;
  erros: ErroImportacao[];
  /** O contrato não detalha o formato: aceitamos texto ou objeto com mensagem. */
  avisos: (string | { mensagem: string; linha?: number })[];
  progresso: { etapa: 'produtos' | 'fotos' | null; feito: number; total: number } | null;
  arquivo_planilha?: string | null;
  arquivo_zip?: string | null;
  /** Explica a falha (status "falha"). */
  mensagem?: string | null;
  /** Só na resposta do desfazer. */
  resultado?: ResultadoDesfazer;
}

export type FiltroLinhas = 'todas' | 'novos' | 'atualizados' | 'erros' | 'nome_pendente' | 'sem_foto';

export interface LinhaImportacao {
  linha: number;
  sku: string;
  codigo_barras: string | null;
  nome_erp: string | null;
  nome_gerado: string | null;
  /** true quando a equipe escolheu o nome (PATCH da linha). */
  nome_definido?: boolean;
  abreviacoes_pendentes: string[];
  categoria_erp?: string | null;
  fabricante_erp?: string | null;
  categoria_final: string | null;
  subcategoria_final: string | null;
  marca_final: string | null;
  /** De onde veio a marca final. */
  origem_marca?: OrigemMarca | null;
  /** "mantida": produto que já existia e ficou com a categoria que tinha. */
  origem_categoria: 'planilha' | 'mapa_erp' | 'mantida' | 'sem_categoria';
  foto: 'casada' | 'ja_tem' | 'sem';
  acao: 'criar' | 'atualizar' | 'inalterado' | 'erro';
  erros: (string | ErroImportacao)[];
}

// ---------- Mapas do ERP ----------

export interface MapaCategoriaErp {
  id: number;
  nome_erp: string;
  id_categoria: number | null;
  id_subcategoria: number | null;
  /** Nome da categoria/subcategoria do site (o contrato não diz se vem texto ou objeto: aceitamos os dois). */
  categoria: string | { nome: string } | null;
  subcategoria: string | { nome: string } | null;
  pendente: boolean;
  total_produtos: number;
  criado_em?: string;
  atualizado_em?: string;
}

export interface MapaFabricante {
  id: number;
  nome_erp: string;
  id_marca: number | null;
  marca: string | { nome: string } | null;
  pendente: boolean;
  total_produtos: number;
  criado_em?: string;
  atualizado_em?: string;
}

/** Origem da marca na prévia. "palavra_nome" é o nome antigo de "regra_nome" (ainda aceito). */
export type OrigemMarca = 'planilha' | 'regra_nome' | 'mapa_fabricante' | 'fabricante' | 'palavra_nome';

/** GET /mapas/marcas-nome: produto com esta palavra no nome vai para esta marca. */
export interface MarcaPorPalavra {
  id: number;
  palavra: string;
  id_marca: number | null;
  marca?: string | { nome: string } | null;
  /** Maior vence quando o nome tem mais de uma palavra com regra. */
  prioridade: number;
  ativo: boolean;
  total_produtos?: number;
  criado_em?: string;
  atualizado_em?: string;
}

export type TipoAbreviacao = 'expandir' | 'ambigua' | 'minuscula';

export interface Abreviacao {
  id: number;
  palavra: string;
  expansao: string | null;
  tipo: TipoAbreviacao;
  criado_em?: string;
  atualizado_em?: string;
}

/** GET /produtos/sem-foto */
export interface ProdutoSemFoto {
  id_produto: number;
  sku: string;
  codigo_barras: string | null;
  nome: string;
  marca: string | { nome: string } | null;
  categoria: string | { nome: string } | null;
  subcategoria?: string | { nome: string } | null;
  ativo: boolean;
}
