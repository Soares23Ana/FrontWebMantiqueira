import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { toast, refreshCounters } = vi.hoisted(() => ({ toast: vi.fn(), refreshCounters: vi.fn() }));
vi.mock('../ManagerLayout', () => ({ useManager: () => ({ refreshCounters }) }));
vi.mock('../../../context/ToastContext', () => ({ useToast: () => toast }));

import type { ImportacaoCompleta } from '../../../types';
import Assistente from './Assistente';

// ---------- Estado de exemplo (formato do contrato GET /importacoes/:id) ----------

function estado(extra: Partial<ImportacaoCompleta> = {}): ImportacaoCompleta {
  return {
    id_importacao: 42, status: 'previa', criado_em: '2026-12-01T12:00:00.000Z', confirmado_em: null, concluido_em: null, desfeito_em: null,
    pode_desfazer: false, interpretacao_categoria: 'erp', colunas_reconhecidas: ['CODIGO', 'PRODUTO'], colunas_ignoradas: ['PRECO'],
    resumo: {
      linhas: 12, novos: 7, atualizados: 3, inalterados: 1, com_erro: 1, renomeados_por_sku_antigo: 0, produtos_sem_estoque_inicial: 7,
      fotos: { total_arquivos: 9, casadas: 8, ja_tem_foto: 1, sem_produto: 0, formato_invalido: 0, duplicadas: 0, produtos_sem_foto_apos: 2 },
    },
    pendencias: { categorias_erp: [], fabricantes: [], abreviacoes: [] },
    erros: [{ linha: 9, sku: '1234', campo: 'codigo_barras', mensagem: 'Código de barras com letras.' }],
    avisos: ['A coluna PRECO foi ignorada: valores financeiros não entram no site.'],
    progresso: null,
    ...extra,
  };
}

const LINHAS = {
  itens: [{
    linha: 2, sku: '110606', codigo_barras: '7896007554560', nome_erp: 'SAB. ROSA 90G', nome_gerado: 'Sabonete Rosa 90 g', abreviacoes_pendentes: [],
    categoria_final: 'Higiene', subcategoria_final: 'Sabonetes', marca_final: 'Granado', origem_categoria: 'mapa_erp', foto: 'casada', acao: 'criar', erros: [],
  }],
  paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 },
};

// ---------- API simulada: cada teste define as respostas; as chamadas ficam registradas ----------

type Resposta = { status?: number; corpo: unknown } | ((corpo: unknown) => { status?: number; corpo: unknown });
let rotas: Record<string, Resposta | Resposta[]> = {};
let chamadas: { metodo: string; caminho: string; query: string; corpo: unknown }[] = [];

function responder(metodo: string, caminho: string, corpo: unknown) {
  const r = rotas[`${metodo} ${caminho}`];
  if (!r) return { status: 404, corpo: { mensagem: `Rota ausente no teste: ${metodo} ${caminho}`, codigo: 'NAO_ENCONTRADO' } };
  const atual = Array.isArray(r) ? (r.length > 1 ? r.shift()! : r[0]) : r;
  return typeof atual === 'function' ? atual(corpo) : atual;
}

beforeEach(() => {
  rotas = { 'GET /importacoes': { corpo: { importacoes: [], paginacao: { total: 0, pagina: 1, limite: 10, total_paginas: 1 } } } };
  chamadas = [];
  toast.mockReset();
  refreshCounters.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, 'http://localhost');
    const caminho = u.pathname.replace('/api/v1', '');
    const metodo = init?.method ?? 'GET';
    const corpo = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null;
    chamadas.push({ metodo, caminho, query: u.search, corpo });
    const r = responder(metodo, caminho, corpo);
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 });
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

// XMLHttpRequest falso: o envio da prévia usa XHR para mostrar o progresso.
class XhrFalso {
  static ultimo: XhrFalso | null = null;
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = '';
  metodo = '';
  url = '';
  cabecalhos: Record<string, string> = {};
  enviado: FormData | null = null;
  constructor() { XhrFalso.ultimo = this; }
  open(metodo: string, url: string) { this.metodo = metodo; this.url = url; }
  setRequestHeader(k: string, v: string) { this.cabecalhos[k] = v; }
  send(form: FormData) { this.enviado = form; }
  abort() { this.onabort?.(); }
  progredir(fracao: number) { this.upload.onprogress?.({ lengthComputable: true, loaded: fracao * 100, total: 100 }); }
  responder(status: number, corpo: unknown) { this.status = status; this.responseText = JSON.stringify(corpo); this.onload?.(); }
}

const abrir = (props: Parameters<typeof Assistente>[0] = {}) => render(<MemoryRouter><Assistente intervaloMs={10} {...props} /></MemoryRouter>);
const planilha = () => new File(['CODIGO;PRODUTO'], 'catalogo.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

async function enviarArquivos(resposta: ImportacaoCompleta) {
  vi.stubGlobal('XMLHttpRequest', XhrFalso);
  await userEvent.upload(await screen.findByLabelText('Planilha (.xlsx ou .csv)'), planilha());
  await userEvent.upload(screen.getByLabelText('Fotos (.zip) - opcional'), new File(['zip'], 'fotos.zip', { type: 'application/zip' }));
  await userEvent.click(screen.getByRole('button', { name: 'Analisar arquivos' }));
  const xhr = XhrFalso.ultimo!;
  return { xhr, terminar: () => xhr.responder(201, resposta) };
}

describe('Importação completa: assistente', () => {
  it('fluxo feliz: envia com progresso, mostra a prévia, edita um nome, confirma, acompanha o andamento e conclui', async () => {
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['PATCH /importacoes/42/linhas/2'] = { corpo: { mensagem: 'ok' } };
    rotas['POST /importacoes/42/confirmar'] = { status: 202, corpo: { mensagem: 'Importação iniciada.' } };
    rotas['GET /importacoes/42'] = [
      { corpo: estado({ status: 'processando', progresso: { etapa: 'produtos', feito: 5, total: 10 } }) },
      { corpo: estado({ status: 'concluida', concluido_em: '2026-12-01T12:05:00.000Z', pode_desfazer: true }) },
    ];
    abrir();

    expect(await screen.findByRole('heading', { name: '1. Enviar' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Passos da importação' })).toHaveTextContent(/Enviar.*Conferir.*Ajustar.*Concluir/);
    const { xhr, terminar } = await enviarArquivos(estado());
    expect(xhr.metodo).toBe('POST');
    expect(xhr.url).toMatch(/\/api\/v1\/importacoes\/previa$/);
    expect((xhr.enviado!.get('planilha') as File).name).toBe('catalogo.xlsx');
    expect((xhr.enviado!.get('zip') as File).name).toBe('fotos.zip');
    expect(xhr.enviado!.get('substituir_fotos')).toBe('false');
    xhr.progredir(0.5);
    expect(await screen.findByText('Enviando os arquivos... 50%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Envio dos arquivos' })).toHaveAttribute('aria-valuenow', '50');
    terminar();

    // Passo 2: prévia
    expect(await screen.findByRole('heading', { name: '2. Conferir' })).toBeInTheDocument();
    expect(screen.getByText('Nada foi gravado ainda.')).toBeInTheDocument();
    // Semáforo: 11 produtos entram (7 novos + 3 atualizados + 1 sem mudança), 5 pontos de atenção e 1 linha com problema.
    const resumo = screen.getByRole('group', { name: 'Resumo da prévia' });
    const ok = within(resumo).getByRole('button', { name: 'Tudo certo (11)' });
    expect(within(resumo).getByRole('button', { name: 'Atenção (5)' })).toBeInTheDocument();
    expect(within(resumo).getByRole('button', { name: 'Precisa de você (1)' })).toBeInTheDocument();
    // Detalhes recolhidos até o clique.
    expect(ok).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('7 produtos novos')).not.toBeVisible();
    await userEvent.click(ok);
    expect(ok).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('7 produtos novos')).toBeVisible();
    expect(screen.getByText('2 produtos ficarão sem foto (entram com a imagem padrão)')).toBeInTheDocument();
    expect(screen.getByText('7 produtos novos entrarão sem estoque, indisponíveis, até a planilha de estoque')).toBeInTheDocument();
    expect(screen.getByText(/Código de barras com letras/)).toHaveTextContent('Linha 9');
    expect(screen.getByText(/valores financeiros não entram/)).toBeInTheDocument();
    expect(screen.getByText(/foram ignoradas\): PRECO/)).toBeInTheDocument();

    const nome = await screen.findByRole('textbox', { name: 'Nome no site da linha 2' });
    expect(screen.getByText('pela tradução do sistema da empresa')).toBeInTheDocument();
    expect(screen.getByText('Higiene > Sabonetes')).toBeInTheDocument();
    await userEvent.clear(nome);
    await userEvent.type(nome, 'Sabonete Rosa Granado 90 g{Enter}');
    await vi.waitFor(() => expect(chamadas.find((c) => c.metodo === 'PATCH')).toMatchObject({ caminho: '/importacoes/42/linhas/2', corpo: { nome: 'Sabonete Rosa Granado 90 g' } }));

    // Filtro de linhas vai para a API
    await userEvent.click(screen.getByRole('button', { name: 'Sem foto' }));
    await vi.waitFor(() => expect(chamadas.some((c) => c.caminho === '/importacoes/42/linhas' && c.query.includes('filtro=sem_foto'))).toBe(true));

    // Sem pendências: vai direto para confirmar
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para concluir' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Importar agora' }));
    expect(chamadas.some((c) => c.metodo === 'POST' && c.caminho === '/importacoes/42/confirmar')).toBe(true);
    expect(await screen.findByText('Gravando os produtos: 5 de 10')).toBeInTheDocument();
    expect(screen.getByText(/Pode sair desta tela, a importação continua/)).toBeInTheDocument();

    expect(await screen.findByRole('heading', { name: 'Importação concluída' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver produtos sem foto' })).toHaveAttribute('href', '/gestor/produtos?atencao=sem_foto');
    expect(screen.getByRole('link', { name: 'Ver produtos sem categoria' })).toHaveAttribute('href', '/gestor/produtos?atencao=sem_categoria');
    expect(screen.getByRole('button', { name: 'Baixar relatório' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer esta importação' })).toBeInTheDocument();
    expect(refreshCounters).toHaveBeenCalled();
  });

  it('cancelar o envio para o XHR e avisa que nada foi gravado', async () => {
    abrir();
    const { xhr } = await enviarArquivos(estado());
    xhr.progredir(0.2);
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar envio' }));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Envio cancelado. Nada foi gravado.'));
    expect(screen.getByRole('button', { name: 'Analisar arquivos' })).toBeInTheDocument();
  });

  it('recusa planilha que não é .xlsx/.csv e mostra o erro da API se a análise falhar', async () => {
    abrir();
    await userEvent.upload(await screen.findByLabelText('Planilha (.xlsx ou .csv)'), new File(['x'], 'catalogo.xls'), { applyAccept: false });
    expect(screen.getByText(/Use uma planilha .xlsx ou um arquivo .csv/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analisar arquivos' })).toBeDisabled();

    vi.stubGlobal('XMLHttpRequest', XhrFalso);
    await userEvent.upload(screen.getByLabelText('Planilha (.xlsx ou .csv)'), planilha());
    await userEvent.click(screen.getByRole('button', { name: 'Analisar arquivos' }));
    XhrFalso.ultimo!.responder(422, { mensagem: 'A planilha não tem a coluna CÓDIGO.', codigo: 'VALIDACAO' });
    expect(await screen.findByText('A planilha não tem a coluna CÓDIGO.')).toBeInTheDocument();
  });

  it('categoria ambígua: pergunta ERP ou site e chama reanalisar com categoria_como', async () => {
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['POST /importacoes/42/reanalisar'] = { corpo: { mensagem: 'ok' } };
    rotas['GET /importacoes/42'] = { corpo: estado({ interpretacao_categoria: 'erp' }) };
    abrir();
    const { terminar } = await enviarArquivos(estado({ interpretacao_categoria: 'ambigua' }));
    terminar();

    const pergunta = await screen.findByRole('region', { name: 'Pergunta sobre a coluna CATEGORIA' });
    expect(within(pergunta).getByText('A coluna CATEGORIA é a do sistema da empresa ou a do site?')).toBeInTheDocument();
    await userEvent.click(within(pergunta).getByRole('button', { name: 'Do sistema da empresa' }));
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: 'Pergunta sobre a coluna CATEGORIA' })).not.toBeInTheDocument());
    expect(chamadas.find((c) => c.caminho === '/importacoes/42/reanalisar')?.corpo).toEqual({ categoria_como: 'erp' });
  });

  it('pendências: cada escolha salva na hora nos mapas e "Terminei" refaz a prévia', async () => {
    const comPendencias = estado({
      pendencias: {
        categorias_erp: [{ id: 11, nome_erp: 'HIG. PESSOAL', quantidade_produtos: 4 }],
        fabricantes: [{ id: 21, nome_erp: 'GRANADO PHARM', quantidade_produtos: 2 }],
        abreviacoes: [{ palavra: 'RP.', quantidade: 3, exemplos: ['RP. ADULTO G'] }],
      },
    });
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['GET /categorias'] = { corpo: { categorias: [{ id_categoria: 1, nome: 'Higiene', slug: 'higiene', subcategorias: [{ id_categoria: 5, nome: 'Sabonetes', slug: 'sabonetes' }] }] } };
    rotas['GET /marcas'] = { corpo: { marcas: [{ id_marca: 3, nome: 'Granado', slug: 'granado' }] } };
    rotas['PUT /mapas/categorias-erp/11'] = { corpo: { atualizados: 4 } };
    rotas['PUT /mapas/fabricantes/21'] = { corpo: { atualizados: 2 } };
    rotas['POST /mapas/abreviacoes'] = { status: 201, corpo: { mensagem: 'ok' } };
    rotas['POST /importacoes/42/reanalisar'] = { corpo: { mensagem: 'ok' } };
    rotas['GET /importacoes/42'] = { corpo: estado({ pendencias: { ...comPendencias.pendencias, categorias_erp: [] } }) };
    abrir();
    const { terminar } = await enviarArquivos(comPendencias);
    terminar();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar: ajustar (3)' }));

    expect(screen.getByText('Você pode confirmar sem resolver tudo; produtos sem categoria ficam avisados no painel.')).toBeInTheDocument();
    const categorias = screen.getByRole('region', { name: /Categorias do sistema da empresa/ });
    const seletor = await within(categorias).findByRole('combobox', { name: 'Categoria do site para HIG. PESSOAL' });
    await userEvent.type(within(categorias).getByRole('searchbox'), 'sabon');
    expect(within(seletor).getAllByRole('option').map((o) => o.textContent)).toEqual(['Escolha a categoria do site', 'Higiene > Sabonetes']);
    await userEvent.selectOptions(seletor, '1-5'); // valor da opção "Higiene > Sabonetes"
    expect(await within(categorias).findByText('Salvo: Higiene > Sabonetes')).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === '/mapas/categorias-erp/11')).toMatchObject({ metodo: 'PUT', corpo: { id_categoria: 1, id_subcategoria: 5, aplicar_aos_produtos: true } });

    const fabricantes = screen.getByRole('region', { name: /Fabricantes sem marca/ });
    await userEvent.selectOptions(within(fabricantes).getByRole('combobox', { name: 'Marca do site para GRANADO PHARM' }), 'Granado');
    expect(await within(fabricantes).findByText('Salvo: Granado')).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === '/mapas/fabricantes/21')?.corpo).toEqual({ id_marca: 3, aplicar_aos_produtos: true });

    const abreviacoes = screen.getByRole('region', { name: /Abreviações para revisar/ });
    await userEvent.type(within(abreviacoes).getByRole('textbox', { name: /quer dizer/ }), 'Fralda Geriátrica');
    await userEvent.click(within(abreviacoes).getByRole('button', { name: 'Salvar' }));
    expect(await within(abreviacoes).findByText('Salvo: “RP.” = “Fralda Geriátrica”')).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === '/mapas/abreviacoes')?.corpo).toEqual({ palavra: 'RP.', expansao: 'Fralda Geriátrica', tipo: 'expandir' });

    await userEvent.click(within(categorias).getByRole('button', { name: 'Terminei este bloco: atualizar a prévia' }));
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: /Categorias do sistema da empresa/ })).not.toBeInTheDocument());
    expect(chamadas.some((c) => c.metodo === 'POST' && c.caminho === '/importacoes/42/reanalisar')).toBe(true);
    expect(screen.getByRole('button', { name: 'Pular e ir para confirmar' })).toBeInTheDocument();
  });

  it('pendências: criar marca nova manda nome_marca_nova', async () => {
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['GET /categorias'] = { corpo: { categorias: [] } };
    rotas['GET /marcas'] = { corpo: { marcas: [] } };
    rotas['PUT /mapas/fabricantes/21'] = { corpo: { atualizados: 2 } };
    abrir();
    const { terminar } = await enviarArquivos(estado({ pendencias: { categorias_erp: [], fabricantes: [{ id: 21, nome_erp: 'ACME IND', quantidade_produtos: 2 }], abreviacoes: [] } }));
    terminar();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar: ajustar (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Criar marca nova' }));
    const campo = screen.getByRole('textbox', { name: 'Nome da marca nova' });
    await userEvent.clear(campo);
    await userEvent.type(campo, 'Acme');
    await userEvent.click(screen.getByRole('button', { name: 'Criar e usar' }));
    expect(await screen.findByText('Salvo: Acme (marca nova)')).toBeInTheDocument();
    expect(chamadas.find((c) => c.caminho === '/mapas/fabricantes/21')?.corpo).toEqual({ nome_marca_nova: 'Acme', aplicar_aos_produtos: true });
  });

  it('análise anterior em prévia: oferece continuar ou descartar (POST /cancelar)', async () => {
    rotas['GET /importacoes'] = { corpo: { importacoes: [{ id_importacao: 42, status: 'previa' }], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } } };
    rotas['GET /importacoes/42'] = { corpo: estado() };
    rotas['POST /importacoes/42/cancelar'] = { corpo: { mensagem: 'ok' } };
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    abrir();
    const caixa = await screen.findByRole('region', { name: 'Análise anterior' });
    expect(within(caixa).getByRole('button', { name: 'Continuar a análise anterior' })).toBeInTheDocument();
    await userEvent.click(within(caixa).getByRole('button', { name: 'Descartar' }));
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: 'Análise anterior' })).not.toBeInTheDocument());
    expect(chamadas.some((c) => c.metodo === 'POST' && c.caminho === '/importacoes/42/cancelar')).toBe(true);
    expect(toast).toHaveBeenCalledWith('Análise descartada. Nada foi gravado.');
  });

  it('continuar a análise anterior abre a prévia daquele lote', async () => {
    rotas['GET /importacoes'] = { corpo: { importacoes: [{ id_importacao: 42, status: 'previa' }], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } } };
    rotas['GET /importacoes/42'] = { corpo: estado() };
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar a análise anterior' }));
    expect(await screen.findByRole('heading', { name: '2. Conferir' })).toBeInTheDocument();
  });

  it('desfazer: pede confirmação com o texto claro e mostra o motivo do 409', async () => {
    rotas['GET /importacoes/42'] = { corpo: estado({ status: 'concluida', pode_desfazer: true }) };
    rotas['POST /importacoes/42/desfazer'] = { status: 409, corpo: { mensagem: 'Já existem pedidos com produtos criados por esta importação.', codigo: 'CONFLITO' } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer esta importação' }));
    const modal = screen.getByRole('dialog', { name: 'Desfazer esta importação?' });
    expect(within(modal).getByText('Volta os dados do catálogo e remove produtos e fotos criados por ela. O estoque não é alterado.')).toBeInTheDocument();
    await userEvent.click(within(modal).getByRole('button', { name: 'Sim, desfazer' }));
    expect(await within(modal).findByText('Já existem pedidos com produtos criados por esta importação.')).toBeInTheDocument();
  });

  it('desfazer com sucesso mostra "Importação desfeita" e some o botão', async () => {
    rotas['GET /importacoes/42'] = [
      { corpo: estado({ status: 'concluida', pode_desfazer: true }) },
      { corpo: estado({ status: 'desfeita', pode_desfazer: false, desfeito_em: '2026-12-01T13:00:00.000Z' }) },
    ];
    rotas['POST /importacoes/42/desfazer'] = { corpo: { mensagem: 'ok' } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer esta importação' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, desfazer' }));
    expect(await screen.findByRole('heading', { name: 'Importação desfeita' })).toBeInTheDocument();
    expect(screen.getByText(/O estoque não foi alterado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer esta importação' })).not.toBeInTheDocument();
  });

  it('confirmar com 409 (importação em andamento) mostra o motivo', async () => {
    rotas['GET /importacoes/42'] = { corpo: estado() };
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['POST /importacoes/42/confirmar'] = { status: 409, corpo: { mensagem: 'Já há uma importação em andamento. Aguarde terminar.', codigo: 'CONFLITO' } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar para concluir' }));
    await userEvent.click(screen.getByRole('button', { name: 'Importar agora' }));
    expect(await screen.findByText('Já há uma importação em andamento. Aguarde terminar.')).toBeInTheDocument();
  });

  it('confirmar com 422 CATEGORIA_AMBIGUA: pergunta ERP ou site, reanalisa com categoria_como e só então libera "Importar agora"', async () => {
    rotas['GET /importacoes/42'] = [{ corpo: estado() }, { corpo: estado({ interpretacao_categoria: 'site' }) }];
    rotas['GET /importacoes/42/linhas'] = { corpo: LINHAS };
    rotas['POST /importacoes/42/confirmar'] = { status: 422, corpo: { mensagem: 'Diga se a coluna CATEGORIA é do ERP ou do site.', codigo: 'CATEGORIA_AMBIGUA' } };
    rotas['POST /importacoes/42/reanalisar'] = { corpo: { mensagem: 'ok' } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar para concluir' }));
    await userEvent.click(screen.getByRole('button', { name: 'Importar agora' }));
    const pergunta = await screen.findByRole('region', { name: 'Pergunta sobre a coluna CATEGORIA' });
    expect(within(pergunta).getByText('A coluna CATEGORIA é a do sistema da empresa ou a do site?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importar agora' })).toBeDisabled();
    await userEvent.click(within(pergunta).getByRole('button', { name: 'Do site' }));
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: 'Pergunta sobre a coluna CATEGORIA' })).not.toBeInTheDocument());
    expect(chamadas.find((c) => c.caminho === '/importacoes/42/reanalisar')?.corpo).toEqual({ categoria_como: 'site' });
    expect(screen.getByRole('button', { name: 'Importar agora' })).toBeEnabled();
  });

  it('desfazer mostra o bloco "resultado": restaurados, removidos, desativados por pedido e avisos', async () => {
    rotas['GET /importacoes/42'] = { corpo: estado({ status: 'concluida', pode_desfazer: true }) };
    rotas['POST /importacoes/42/desfazer'] = { corpo: { ...estado({ status: 'desfeita', pode_desfazer: false, desfeito_em: '2026-12-01T13:00:00.000Z' }),
      resultado: { restaurados: 3, removidos: 5, desativados_com_pedido: ['110606', '220707'], avisos: ['Uma foto não pôde ser apagada.'] } } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Desfazer esta importação' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, desfazer' }));
    const bloco = await screen.findByRole('list', { name: 'Resultado do desfazer' });
    expect(within(bloco).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '3produtos restaurados', '5produtos removidos', '2desativados por já terem pedido',
    ]);
    expect(screen.getByText('Desativados (SKU): 110606, 220707.')).toBeInTheDocument();
    expect(screen.getByText(/fotos gravadas por esta importação que nenhum produto usa mais foram apagadas/)).toBeInTheDocument();
    expect(screen.getByText('Uma foto não pôde ser apagada.')).toBeInTheDocument();
  });

  it('prévia: marcas criadas, fotos grandes demais, nome escolhido, categoria "já tinha" e dados do sistema da empresa', async () => {
    rotas['GET /importacoes/42'] = { corpo: estado({
      resumo: { ...estado().resumo, marcas_criadas: 2, fotos: { ...estado().resumo.fotos, formato_invalido: 1, grande_demais: 1 } },
    }) };
    rotas['GET /importacoes/42/linhas'] = { corpo: { ...LINHAS, itens: [{
      ...LINHAS.itens[0], acao: 'inalterado', origem_categoria: 'planilha', nome_definido: true,
      categoria_erp: 'HIG. PESSOAL', fabricante_erp: 'GRANADO PHARM',
    }] } };
    abrir({ idInicial: 42 });
    // Só o número (sem marcas_criadas_nomes): "N marcas novas".
    expect(await screen.findByText('2 marcas novas')).toBeInTheDocument();
    expect(screen.getByText(/grandes demais \(mais de 5 MB\)/)).toBeInTheDocument();
    expect(await screen.findByText('Nome escolhido pela equipe')).toBeInTheDocument();
    expect(screen.getByText('já tinha')).toBeInTheDocument();
    expect(screen.getByText('No sistema da empresa: HIG. PESSOAL')).toBeInTheDocument();
    expect(screen.getByText('No sistema da empresa: GRANADO PHARM')).toBeInTheDocument();
    expect(screen.queryByText(/\bERP\b/)).not.toBeInTheDocument();
  });

  it('prévia: origem_marca do contrato (planilha, regra_nome, mapa_fabricante, fabricante e o antigo palavra_nome) e os nomes das marcas novas', async () => {
    rotas['GET /importacoes/42'] = { corpo: estado({ resumo: { ...estado().resumo, marcas_criadas: 2, marcas_criadas_nomes: ['Huggies', 'Bic'] } }) };
    const base = LINHAS.itens[0];
    rotas['GET /importacoes/42/linhas'] = { corpo: { ...LINHAS, itens: [
      { ...base, linha: 2, sku: 'A1', marca_final: 'Granado', origem_marca: 'planilha' },
      { ...base, linha: 3, sku: 'A2', marca_final: 'Huggies', origem_marca: 'regra_nome' },
      { ...base, linha: 4, sku: 'A3', marca_final: 'Bic', origem_marca: 'mapa_fabricante', fabricante_erp: 'BIC BRASIL' },
      { ...base, linha: 5, sku: 'A4', marca_final: 'Baruel', origem_marca: 'fabricante' },
      { ...base, linha: 6, sku: 'A5', marca_final: 'Phebo', origem_marca: 'palavra_nome' },
      { ...base, linha: 7, sku: 'A6', marca_final: 'Colgate' },
    ] } };
    abrir({ idInicial: 42 });
    expect(await screen.findByText('2 marcas novas: Huggies e Bic')).toBeInTheDocument();
    const celula = async (sku: string) => (await screen.findByText(sku)).closest('tr')!;
    expect(within(await celula('A1')).getByText('da planilha')).toBeInTheDocument();
    expect(within(await celula('A2')).getByText('pela palavra no nome')).toBeInTheDocument();
    expect(within(await celula('A3')).getByText('pelo fabricante')).toBeInTheDocument();
    expect(within(await celula('A3')).getByText('No sistema da empresa: BIC BRASIL')).toBeInTheDocument();
    expect(within(await celula('A4')).getByText('pelo fabricante')).toBeInTheDocument();
    expect(within(await celula('A5')).getByText('pela palavra no nome')).toBeInTheDocument();
    // Sem origem_marca: só a marca, sem rótulo inventado.
    const semOrigem = await celula('A6');
    expect(within(semOrigem).getByText('Colgate')).toBeInTheDocument();
    expect(within(semOrigem).queryByText(/da planilha|pela palavra|pelo fabricante/)).not.toBeInTheDocument();
  });

  it('prévia: categoria do ERP sem mapa pode ser mapeada na própria linha (PUT no mapa + reanalisar)', async () => {
    const pend = { categorias_erp: [{ id: 11, nome_erp: 'HIG. PESSOAL', quantidade_produtos: 1 }], fabricantes: [], abreviacoes: [] };
    rotas['GET /importacoes/42'] = [{ corpo: estado({ pendencias: pend }) }, { corpo: estado() }];
    rotas['GET /importacoes/42/linhas'] = { corpo: { ...LINHAS, itens: [{ ...LINHAS.itens[0], categoria_final: null, subcategoria_final: null, origem_categoria: 'sem_categoria', categoria_erp: 'hig. pessoal' }] } };
    rotas['GET /categorias'] = { corpo: { categorias: [{ id_categoria: 1, nome: 'Higiene', slug: 'higiene', subcategorias: [{ id_categoria: 5, nome: 'Sabonetes', slug: 'sabonetes' }] }] } };
    rotas['PUT /mapas/categorias-erp/11'] = { corpo: { atualizados: 1 } };
    rotas['POST /importacoes/42/reanalisar'] = { corpo: { mensagem: 'ok' } };
    abrir({ idInicial: 42 });
    await userEvent.click(await screen.findByRole('button', { name: 'Escolher onde “HIG. PESSOAL” entra' }));
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Categoria do site para HIG. PESSOAL' }), '1-5');
    await vi.waitFor(() => expect(chamadas.some((c) => c.caminho === '/importacoes/42/reanalisar')).toBe(true));
    expect(chamadas.find((c) => c.caminho === '/mapas/categorias-erp/11')).toMatchObject({ metodo: 'PUT', corpo: { id_categoria: 1, id_subcategoria: 5, aplicar_aos_produtos: true } });
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('“HIG. PESSOAL” agora entra em “Higiene > Sabonetes”. Prévia atualizada.'));
  });

  it('um lote em andamento ao abrir a tela vai direto para o progresso', async () => {
    rotas['GET /importacoes'] = { corpo: { importacoes: [{ id_importacao: 42, status: 'processando' }], paginacao: { total: 1, pagina: 1, limite: 10, total_paginas: 1 } } };
    rotas['GET /importacoes/42'] = { corpo: estado({ status: 'processando', progresso: { etapa: 'fotos', feito: 3, total: 8 } }) };
    abrir();
    expect(await screen.findByText('Colocando as fotos: 3 de 8')).toBeInTheDocument();
  });

  it('se a API ainda não tem as rotas, o passo 1 continua utilizável (tolerante)', async () => {
    rotas = {};
    abrir();
    expect(await screen.findByRole('button', { name: 'Analisar arquivos' })).toBeDisabled();
  });

  it('os modelos de planilha são baixados com o token (fetch + blob)', async () => {
    localStorage.setItem('mantiqueira.token', 'tok');
    rotas['GET /importacoes/modelos/completo.xlsx'] = { corpo: 'x' };
    const criar = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: criar, revokeObjectURL: vi.fn() }));
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar modelo de planilha completa' }));
    await vi.waitFor(() => expect(criar).toHaveBeenCalled());
    const [, init] = vi.mocked(fetch).mock.calls.find(([url]) => String(url).endsWith('/importacoes/modelos/completo.xlsx'))!;
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    localStorage.clear();
  });
});
