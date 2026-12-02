import { useId, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { api, ApiError, errorMessage, imageUrl } from '../../api/client';
import Button from '../../components/Button';
import { inputClass } from '../../components/Field';
import Icon from '../../components/Icon';
import DestinoFields, { DESTINO_VAZIO, destinoDeApi, destinoParaApi } from '../../components/manager/DestinoFields';
import type { DestinoValue } from '../../components/manager/DestinoFields';
import { IndicadorAcao } from '../../components/manager/ToggleSalvando';
import { ErrorState, FormError, Loading } from '../../components/State';
import { useToast } from '../../context/ToastContext';
import { useAcao } from '../../hooks/useAcao';
import type { EstadoAcao } from '../../hooks/useAcao';
import { useApi } from '../../hooks/useApi';
import {
  aberturaFinal, beneficiosFinal, CHAVES_HOME, faixaFinal, LIMITES, PADRAO_ABERTURA, PADRAO_BENEFICIOS, PADRAO_FAIXA,
} from '../../data/paginaInicial';
import type { ChaveHome, ConteudoAbertura, ConteudoBeneficios, ConteudoFaixa } from '../../data/paginaInicial';
import type { Marca, TipoDestino } from '../../types';
import { brands } from '../../data/brands';
import { classeCor, PALETA, padraoPainel } from '../../data/paletaMarcas';
import type { CorPainel, ItemMarcaHome } from '../../data/paletaMarcas';
import IconButton from '../../components/manager/IconButton';
import Toggle from '../../components/manager/Toggle';

interface BlocoApi {
  chave: string;
  ativo?: boolean;
  atualizado_em?: string;
  conteudo: unknown;
}

const TIPOS_IMAGEM = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 5;
const MAXIMO_PAINEIS = 12;
/** Só texto puro: o back recusa "<" e ">". */
const soTexto = (v: string, multilinha = false) => {
  const limpo = v.replace(/[<>]/g, '');
  return multilinha ? limpo : limpo.replace(/[\r\n\t]/g, ' ');
};

// Conteúdo > Página inicial: abertura (Hero), faixa "Tudo para a sua casa e a sua saúde" e benefícios.
// Cada seção salva sozinha (PUT /cms/blocos/home.*) e tem "Restaurar padrão" (DELETE). Campo vazio = texto/imagem padrão.
export default function CmsPaginaInicial() {
  const { data, loading, error, reload } = useApi(() => api.get<{ blocos: BlocoApi[] }>('/cms/blocos'), []);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const de = <T,>(chave: ChaveHome) => (data?.blocos.find((b) => b.chave === chave)?.conteudo ?? null) as Partial<T> | null;
  const existe = (chave: ChaveHome) => !!data?.blocos.some((b) => b.chave === chave);
  return (
    <div className="space-y-8">
      <SecaoAbertura inicial={de<ConteudoAbertura>(CHAVES_HOME.abertura)} existe={existe(CHAVES_HOME.abertura)} onMudou={reload} />
      <SecaoFaixa inicial={de<ConteudoFaixa>(CHAVES_HOME.faixa)} existe={existe(CHAVES_HOME.faixa)} onMudou={reload} />
      <SecaoBeneficios inicial={de<ConteudoBeneficios>(CHAVES_HOME.beneficios)} existe={existe(CHAVES_HOME.beneficios)} onMudou={reload} />
      <SecaoMarcas inicial={de<{ itens?: ItemMarcaHome[] }>(CHAVES_HOME.marcas)} existe={existe(CHAVES_HOME.marcas)} onMudou={reload} />
    </div>
  );
}

// ---------- Peças comuns ----------

function CampoTexto({ rotulo, valor, onChange, max, padrao, multilinha = false }: {
  rotulo: string; valor: string; onChange: (v: string) => void; max: number; padrao: string; multilinha?: boolean;
}) {
  const id = useId();
  const comum = {
    id, value: valor, maxLength: max, placeholder: padrao, 'aria-describedby': `${id}-dica`,
    className: `mt-1.5 ${inputClass}`,
  };
  return (
    <div className="mt-3">
      <label htmlFor={id} className="text-sm text-muted">{rotulo}</label>
      {multilinha
        ? <textarea rows={2} {...comum} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => onChange(soTexto(e.target.value, true))} />
        : <input type="text" {...comum} onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(soTexto(e.target.value))} />}
      <p id={`${id}-dica`} className="mt-1 flex justify-between gap-2 text-xs text-muted">
        <span>{valor.trim() ? 'Só texto, sem formatação.' : 'Vazio: usa o texto padrão.'}</span>
        <span aria-label={`${valor.length} de ${max} caracteres`}>{valor.length}/{max}</span>
      </p>
    </div>
  );
}

/** Três fotos: enviar, trocar e remover. Sem foto na posição, a loja usa a padrão. */
function Fotos({ rotulo, fotos, padrao, onChange }: { rotulo: string; fotos: (string | null)[]; padrao: string[]; onChange: (f: (string | null)[]) => void }) {
  const toast = useToast();
  const [enviando, setEnviando] = useState<number | null>(null);
  const [erro, setErro] = useState('');
  const enviar = async (i: number, arquivo: File | undefined) => {
    if (!arquivo) return;
    setErro('');
    if (!TIPOS_IMAGEM.includes(arquivo.type)) { setErro('Use uma imagem JPG, PNG ou WEBP.'); return; }
    if (arquivo.size > MAX_MB * 1024 * 1024) { setErro(`A imagem deve ter até ${MAX_MB} MB.`); return; }
    setEnviando(i);
    try {
      const fd = new FormData();
      fd.append('arquivo', arquivo);
      const r = await api.post<{ url: string }>('/cms/imagens', fd);
      const novas = [...fotos];
      novas[i] = r.url;
      onChange(novas);
      toast('Foto enviada. Salve a seção para publicar.');
    } catch (e) {
      setErro(e instanceof ApiError && e.status === 404 ? 'O servidor ainda não aceita fotos da página inicial (POST /cms/imagens).' : errorMessage(e));
    } finally {
      setEnviando(null);
    }
  };
  return (
    <fieldset className="mt-4">
      <legend className="text-sm text-muted">{rotulo}</legend>
      <ul className="mt-2 grid grid-cols-3 gap-2">
        {padrao.map((p, i) => {
          const propria = fotos[i];
          return (
            <li key={i} className="min-w-0">
              <div className="relative aspect-square overflow-hidden rounded-box border border-black/10 bg-[#fff]">
                <img src={imageUrl(propria || p)} alt={`Foto ${i + 1}${propria ? '' : ' (padrão)'}`} className={`h-full w-full object-contain p-1 ${propria ? '' : 'opacity-60'}`} />
                {!propria && <span className="absolute left-1 top-1 rounded-pill bg-white/90 px-1.5 text-[11px] font-medium text-muted ring-1 ring-black/10">Padrão</span>}
                {enviando === i && <span className="absolute inset-0 grid place-items-center bg-white/70"><IndicadorAcao estado="salvando" /></span>}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-2">
                <label className="inline-flex min-h-11 cursor-pointer items-center text-xs font-extrabold text-brand underline md:min-h-8">
                  {propria ? 'Trocar' : 'Enviar'}
                  <input type="file" accept={TIPOS_IMAGEM.join(',')} className="sr-only" disabled={enviando !== null}
                    aria-label={`${propria ? 'Trocar' : 'Enviar'} a foto ${i + 1} de ${rotulo.toLowerCase()}`}
                    onChange={(e) => { void enviar(i, e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {propria && (
                  <button type="button" onClick={() => { const n = [...fotos]; n[i] = null; onChange(n); }}
                    aria-label={`Remover a foto ${i + 1} de ${rotulo.toLowerCase()}`}
                    className="inline-flex min-h-11 items-center text-xs font-extrabold text-accent underline md:min-h-8">Remover</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {erro && <small role="alert" className="mt-1 block text-accent">{erro}</small>}
    </fieldset>
  );
}

const fotosIniciais = (imagens: string[] | undefined): (string | null)[] => [0, 1, 2].map((i) => imagens?.[i] ?? null);

/** Moldura de uma seção: formulário à esquerda e prévia ao lado (embaixo no celular). */
function Secao({ titulo, existe, onSalvar, onRestaurar, previa, erro, acaoEstado, children }: {
  titulo: string; existe: boolean; onSalvar: (e: FormEvent) => void; onRestaurar: () => void;
  previa: ReactNode; erro: string; acaoEstado: EstadoAcao | undefined; children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-card border border-black/10 bg-white p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-lg font-extrabold">{titulo}</h3>
        <span className={`rounded-pill px-2 py-0.5 text-xs font-medium ${existe ? 'bg-brand/10 text-brand' : 'bg-surface text-muted'}`}>{existe ? 'Personalizada' : 'Padrão'}</span>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <form onSubmit={onSalvar} noValidate aria-label={titulo} className="min-w-0">
          {children}
          <FormError message={erro} />
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={acaoEstado === 'salvando'} className="min-h-11 px-5 py-2 text-sm">
              {acaoEstado === 'salvando' ? 'Salvando...' : acaoEstado === 'ok' ? 'Salvo' : 'Salvar'}
            </Button>
            <IndicadorAcao estado={acaoEstado} />
            <Button type="button" variant="ghost" onClick={onRestaurar} className="min-h-11 px-4 py-2 text-sm">Restaurar padrão</Button>
          </div>
        </form>
        <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted">Prévia</p>
          {previa}
        </div>
      </div>
    </section>
  );
}

/** Salvar e restaurar uma seção, com o mesmo retorno visual das outras ações do gestor. */
function useSecao(chave: ChaveHome, onMudou: () => void) {
  const acao = useAcao();
  const toast = useToast();
  const [erro, setErro] = useState('');
  const salvar = (conteudo: Record<string, unknown>) => {
    setErro('');
    if (!confirm('Publicar esta seção na página inicial da loja agora?')) return;
    void acao.executar(chave, {
      chamada: () => api.put(`/cms/blocos/${chave}`, { conteudo, ativo: true }),
      sucesso: 'Página inicial atualizada',
      depois: onMudou,
    }).then((ok) => { if (!ok) setErro('Não foi possível salvar. Confira os campos e tente de novo.'); });
  };
  const restaurar = async (existe: boolean, limpar: () => void) => {
    if (!confirm('Voltar esta seção para o texto e as fotos padrão?')) return;
    try {
      if (existe) await api.del(`/cms/blocos/${chave}`);
      limpar();
      setErro('');
      toast('Seção de volta ao padrão.');
      onMudou();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  return { salvar, restaurar, erro, setErro, estado: acao.estado(chave) };
}

// ---------- Abertura ----------

function SecaoAbertura({ inicial, existe, onMudou }: { inicial: Partial<ConteudoAbertura> | null; existe: boolean; onMudou: () => void }) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [subtitulo, setSubtitulo] = useState(inicial?.subtitulo ?? '');
  const [botao, setBotao] = useState(inicial?.botao_texto ?? '');
  const d = inicial?.botao_destino;
  const [destino, setDestino] = useState<DestinoValue>(d ? destinoDeApi(d.tipo as TipoDestino, d.id, d.link) : DESTINO_VAZIO);
  const [fotos, setFotos] = useState(fotosIniciais(inicial?.imagens));
  const { salvar, restaurar, erro, setErro, estado } = useSecao(CHAVES_HOME.abertura, onMudou);

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const temDestino = destino.tipo !== 'nenhum';
    if (botao.trim() && !temDestino) { setErro('Escolha para onde o botão leva, ou deixe o texto do botão vazio (fica o padrão “Ver ofertas”).'); return; }
    if (temDestino && destino.tipo === 'link' && !destino.link.trim()) { setErro('Digite o endereço do link do botão.'); return; }
    if (temDestino && destino.tipo !== 'link' && !destino.id) { setErro('Escolha o destino do botão.'); return; }
    const api_ = destinoParaApi(destino);
    salvar({
      titulo: titulo.trim() || PADRAO_ABERTURA.titulo,
      subtitulo: subtitulo.trim() || null,
      botao_texto: temDestino ? (botao.trim() || PADRAO_ABERTURA.botao_texto) : null,
      botao_destino: { ...api_, ...(api_.id_destino ? { id_destino: Number(api_.id_destino) } : {}) },
      imagens: fotos.filter(Boolean),
    });
  };
  const limpar = () => { setTitulo(''); setSubtitulo(''); setBotao(''); setDestino(DESTINO_VAZIO); setFotos([null, null, null]); };

  const previa = aberturaFinal({ titulo, subtitulo, imagens: fotos.map((f) => f ?? '') });
  const textoBotao = destino.tipo !== 'nenhum' ? botao.trim() || PADRAO_ABERTURA.botao_texto : PADRAO_ABERTURA.botao_texto;
  return (
    <Secao titulo="Abertura (topo da página)" acaoEstado={estado} existe={existe} onSalvar={enviar} onRestaurar={() => restaurar(existe, limpar)} erro={erro}
      previa={(
        <div aria-label="Prévia da abertura" className="relative min-h-64 overflow-hidden rounded-card bg-gradient-to-br from-brand to-brand-dark p-5 text-white">
          <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full bg-accent/30 blur-2xl" />
          <div className="absolute right-2 top-3 grid gap-2">
            {previa.imagens.map((src, i) => (
              <img key={i} src={imageUrl(src)} alt="" style={{ transform: `rotate(${[-6, 5, 8][i]}deg)` }} className="h-14 w-14 rounded-box bg-[#fff] object-contain p-1 shadow-lg" />
            ))}
          </div>
          <div className="relative max-w-[70%]">
            <p className="break-words text-2xl font-extrabold leading-tight">{previa.titulo}</p>
            <p className="mt-2 whitespace-pre-line break-words text-sm opacity-90">{previa.subtitulo}</p>
            <span className="mt-4 inline-block rounded-cta bg-accent px-4 py-2 text-sm font-extrabold">{textoBotao}</span>
          </div>
        </div>
      )}>
      <CampoTexto rotulo="Título" valor={titulo} onChange={setTitulo} max={LIMITES.abertura.titulo} padrao={PADRAO_ABERTURA.titulo} />
      <CampoTexto rotulo="Subtítulo" valor={subtitulo} onChange={setSubtitulo} max={LIMITES.abertura.subtitulo} padrao={PADRAO_ABERTURA.subtitulo} multilinha />
      <CampoTexto rotulo="Texto do botão" valor={botao} onChange={setBotao} max={LIMITES.abertura.botao_texto} padrao={PADRAO_ABERTURA.botao_texto} />
      <div className="mt-1"><DestinoFields value={destino} onChange={setDestino} errors={{}} /></div>
      <p className="mt-1 text-xs text-muted">Sem destino, o botão continua “Ver ofertas” e leva aos produtos da página.</p>
      <Fotos rotulo="Fotos flutuantes" fotos={fotos} padrao={PADRAO_ABERTURA.imagens} onChange={setFotos} />
    </Secao>
  );
}

// ---------- Faixa ----------

function SecaoFaixa({ inicial, existe, onMudou }: { inicial: Partial<ConteudoFaixa> | null; existe: boolean; onMudou: () => void }) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [fotos, setFotos] = useState(fotosIniciais(inicial?.imagens));
  const { salvar, restaurar, erro, estado } = useSecao(CHAVES_HOME.faixa, onMudou);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    salvar({ titulo: titulo.trim() || PADRAO_FAIXA.titulo, imagens: fotos.filter(Boolean) });
  };
  const limpar = () => { setTitulo(''); setFotos([null, null, null]); };
  const previa = faixaFinal({ titulo, imagens: fotos.map((f) => f ?? '') });
  return (
    <Secao titulo="Faixa “Tudo para a sua casa e a sua saúde”" acaoEstado={estado} existe={existe} onSalvar={enviar} onRestaurar={() => restaurar(existe, limpar)} erro={erro}
      previa={(
        <div aria-label="Prévia da faixa" className="rounded-card bg-brand-dark p-5 text-center text-white">
          <p className="break-words text-xl font-extrabold leading-tight">{previa.titulo}</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {previa.imagens.map((src, i) => <img key={i} src={imageUrl(src)} alt="" className="aspect-square w-full rounded-box bg-[#fff] object-contain p-1" />)}
          </div>
        </div>
      )}>
      <CampoTexto rotulo="Título" valor={titulo} onChange={setTitulo} max={LIMITES.faixa.titulo} padrao={PADRAO_FAIXA.titulo} />
      <Fotos rotulo="Imagens da faixa" fotos={fotos} padrao={PADRAO_FAIXA.imagens} onChange={setFotos} />
    </Secao>
  );
}

// ---------- Benefícios ----------

function SecaoBeneficios({ inicial, existe, onMudou }: { inicial: Partial<ConteudoBeneficios> | null; existe: boolean; onMudou: () => void }) {
  const [itens, setItens] = useState(PADRAO_BENEFICIOS.map((_, i) => ({ titulo: inicial?.itens?.[i]?.titulo ?? '', texto: inicial?.itens?.[i]?.texto ?? '' })));
  const { salvar, restaurar, erro, estado } = useSecao(CHAVES_HOME.beneficios, onMudou);
  const mudar = (i: number, campo: 'titulo' | 'texto', v: string) => setItens((l) => l.map((x, j) => (j === i ? { ...x, [campo]: v } : x)));
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    salvar({ itens: itens.map((x, i) => ({ titulo: x.titulo.trim() || PADRAO_BENEFICIOS[i].titulo, texto: x.texto.trim() || null })) });
  };
  const limpar = () => setItens(PADRAO_BENEFICIOS.map(() => ({ titulo: '', texto: '' })));
  const previa = beneficiosFinal({ itens });
  return (
    <Secao titulo="Benefícios" acaoEstado={estado} existe={existe} onSalvar={enviar} onRestaurar={() => restaurar(existe, limpar)} erro={erro}
      previa={(
        <div aria-label="Prévia dos benefícios" className="grid gap-4 rounded-card bg-surface p-5">
          {previa.map((b, i) => (
            <div key={i}>
              <div className="mb-2 h-1 w-8 rounded bg-accent" />
              <p className="break-words font-extrabold">{b.titulo}</p>
              <p className="whitespace-pre-line break-words text-sm text-muted">{b.texto}</p>
            </div>
          ))}
        </div>
      )}>
      {itens.map((x, i) => (
        <fieldset key={i} className="mt-4 rounded-box border border-black/10 p-3">
          <legend className="px-1 text-sm font-extrabold">Benefício {i + 1}</legend>
          <CampoTexto rotulo={`Título do benefício ${i + 1}`} valor={x.titulo} onChange={(v) => mudar(i, 'titulo', v)} max={LIMITES.beneficio.titulo} padrao={PADRAO_BENEFICIOS[i].titulo} />
          <CampoTexto rotulo={`Texto do benefício ${i + 1}`} valor={x.texto} onChange={(v) => mudar(i, 'texto', v)} max={LIMITES.beneficio.texto} padrao={PADRAO_BENEFICIOS[i].texto} multilinha />
        </fieldset>
      ))}
      <p className="mt-2 flex items-center gap-1 text-xs text-muted"><Icon name="alert" className="h-4 w-4" />Campo vazio usa o texto padrão.</p>
    </Secao>
  );
}

// ---------- Painéis de marca ----------

interface PainelEditavel {
  marca_slug: string;
  nome: string;
  /** Vazio = texto padrão (src/data/brands.ts). */
  texto: string;
  cor: CorPainel;
  /** null = foto padrão. */
  imagem: string | null;
  ativo: boolean;
}

const painelPadrao = (slug: string, nome: string): PainelEditavel => ({ marca_slug: slug, nome, texto: '', cor: padraoPainel(slug).cor, imagem: null, ativo: true });
const paineisIniciais = (itens: ItemMarcaHome[] | undefined): PainelEditavel[] => (itens && itens.length > 0
  ? itens.map((i) => ({
    marca_slug: i.marca_slug, nome: i.marca?.nome ?? brands.find((b) => b.id === i.marca_slug)?.name ?? i.marca_slug,
    texto: i.texto ?? '', cor: i.cor, imagem: i.imagem, ativo: i.ativo !== false,
  }))
  : brands.map((b) => painelPadrao(b.id, b.name)));

/** Paleta fechada: um grupo de opção única com as amostras de cor. */
function EscolherCor({ valor, onChange, nome }: { valor: CorPainel; onChange: (c: CorPainel) => void; nome: string }) {
  return (
    <div role="radiogroup" aria-label={`Cor do painel de ${nome}`} className="mt-3 flex flex-wrap gap-2">
      {PALETA.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={valor === c.id} aria-label={c.nome} title={c.nome} onClick={() => onChange(c.id)}
          className={`grid h-11 w-11 place-items-center rounded-full ring-offset-2 transition focus-visible:outline-2 focus-visible:outline-brand ${valor === c.id ? 'ring-2 ring-ink' : 'ring-1 ring-black/10'}`}
          style={{ background: c.amostra }}>
          {valor === c.id && <Icon name="check" className="h-5 w-5 text-white" />}
        </button>
      ))}
    </div>
  );
}

/** Foto do painel: enviar, escolher a foto de um produto da própria marca, ou voltar para a padrão. */
function FotoPainel({ painel, onChange }: { painel: PainelEditavel; onChange: (url: string | null) => void }) {
  const toast = useToast();
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const produtos = useApi(
    () => api.get<{ produtos: { id_produto: number; nome: string; imagem_url: string | null; sem_foto?: boolean }[] }>('/produtos', { marca: painel.marca_slug, limite: 12 }),
    [painel.marca_slug, escolhendo], escolhendo,
  );
  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setErro('');
    if (!TIPOS_IMAGEM.includes(arquivo.type)) { setErro('Use uma imagem JPG, PNG ou WEBP.'); return; }
    if (arquivo.size > MAX_MB * 1024 * 1024) { setErro(`A imagem deve ter até ${MAX_MB} MB.`); return; }
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append('arquivo', arquivo);
      const r = await api.post<{ url: string }>('/cms/imagens', fd);
      onChange(r.url);
      toast('Foto enviada. Salve a seção para publicar.');
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setEnviando(false);
    }
  };
  const fotos = (produtos.data?.produtos ?? []).filter((p) => p.imagem_url && p.sem_foto !== true);
  return (
    <div className="mt-3">
      <p className="text-sm text-muted">Foto</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        <img src={imageUrl(painel.imagem ?? padraoPainel(painel.marca_slug).imagem)} alt="" className="h-16 w-16 rounded-box border border-black/10 bg-[#fff] object-contain p-1" />
        <div className="flex flex-wrap gap-x-3">
          <label className="inline-flex min-h-11 cursor-pointer items-center text-sm font-extrabold text-brand underline">
            {enviando ? 'Enviando...' : 'Enviar foto'}
            <input type="file" accept={TIPOS_IMAGEM.join(',')} className="sr-only" disabled={enviando} aria-label={`Enviar foto do painel de ${painel.nome}`}
              onChange={(e) => { void enviar(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button type="button" onClick={() => setEscolhendo((v) => !v)} aria-expanded={escolhendo}
            className="inline-flex min-h-11 items-center text-sm font-extrabold text-brand underline">Foto de um produto</button>
          {painel.imagem && (
            <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center text-sm font-extrabold text-muted underline">Usar a padrão</button>
          )}
        </div>
      </div>
      {escolhendo && (
        <div className="mt-2 rounded-box border border-black/10 p-2">
          {produtos.loading && <Loading className="py-4" />}
          {produtos.error && <ErrorState error={produtos.error} onRetry={produtos.reload} className="py-2" />}
          {produtos.data && fotos.length === 0 && <p className="p-2 text-sm text-muted">Nenhum produto desta marca com foto.</p>}
          <ul aria-label={`Fotos de produtos de ${painel.nome}`} className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {fotos.map((p) => (
              <li key={p.id_produto}>
                <button type="button" onClick={() => { onChange(p.imagem_url); setEscolhendo(false); }} aria-label={`Usar a foto de ${p.nome}`} title={p.nome}
                  className={`block aspect-square w-full overflow-hidden rounded-box border bg-[#fff] p-1 ${painel.imagem === p.imagem_url ? 'border-brand ring-2 ring-brand' : 'border-black/10 hover:border-brand'}`}>
                  <img src={imageUrl(p.imagem_url)} alt="" className="h-full w-full object-contain" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {erro && <small role="alert" className="mt-1 block text-accent">{erro}</small>}
    </div>
  );
}

/** Prévia pequena de um painel, com a cor, o nome, o texto e a foto escolhidos. */
export function PreviaPainel({ p }: { p: PainelEditavel }) {
  const padrao = padraoPainel(p.marca_slug);
  return (
    <div aria-label={`Prévia do painel ${p.nome}`} className={`flex items-center gap-3 rounded-card p-4 text-white ${classeCor(p.cor)} ${p.ativo ? '' : 'opacity-40'}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xl font-extrabold leading-tight">{p.nome}</p>
        <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs opacity-90">{p.texto.trim() || padrao.texto}</p>
      </div>
      <img src={imageUrl(p.imagem ?? padrao.imagem)} alt="" className="h-14 w-14 shrink-0 rounded-box bg-[#fff] object-contain p-1" />
    </div>
  );
}

function SecaoMarcas({ inicial, existe, onMudou }: { inicial: { itens?: ItemMarcaHome[] } | null; existe: boolean; onMudou: () => void }) {
  const [paineis, setPaineis] = useState<PainelEditavel[]>(() => paineisIniciais(inicial?.itens));
  const [aberto, setAberto] = useState<string | null>(null);
  const [nova, setNova] = useState('');
  const marcas = useApi(() => api.get<{ marcas: Marca[] }>('/marcas'), []);
  const { salvar, restaurar, erro, setErro, estado } = useSecao(CHAVES_HOME.marcas, onMudou);

  const mudar = (slug: string, campos: Partial<PainelEditavel>) => setPaineis((l) => l.map((p) => (p.marca_slug === slug ? { ...p, ...campos } : p)));
  const mover = (i: number, d: -1 | 1) => setPaineis((l) => {
    const j = i + d;
    if (j < 0 || j >= l.length) return l;
    const n = [...l];
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  });
  const cadastradas = marcas.data?.marcas?.filter((m) => m.ativo !== false);
  const disponiveis = (cadastradas ?? []).filter((m) => !paineis.some((p) => p.marca_slug === m.slug));
  const adicionar = () => {
    const m = disponiveis.find((x) => x.slug === nova);
    if (!m || paineis.length >= MAXIMO_PAINEIS) return;
    setPaineis((l) => [...l, painelPadrao(m.slug, m.nome)]);
    setAberto(m.slug);
    setNova('');
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    // Só marcas cadastradas e ativas entram (o back recusa as outras).
    const validos = cadastradas ? paineis.filter((p) => cadastradas.some((m) => m.slug === p.marca_slug)) : paineis;
    const fora = paineis.filter((p) => !validos.includes(p)).map((p) => p.nome);
    if (validos.length === 0) { setErro('Inclua pelo menos uma marca cadastrada.'); return; }
    if (fora.length > 0) setErro(`Fora da lista por não estarem cadastradas (ou ativas) no sistema: ${fora.join(', ')}.`);
    salvar({ itens: validos.map((p) => ({ marca_slug: p.marca_slug, texto: p.texto.trim() || null, cor: p.cor, imagem: p.imagem, ativo: p.ativo })) });
  };
  const limpar = () => { setPaineis(paineisIniciais(undefined)); setAberto(null); };

  return (
    <Secao titulo="Painéis de marca" existe={existe} acaoEstado={estado} onSalvar={enviar} onRestaurar={() => restaurar(existe, limpar)} erro={erro}
      previa={<div className="grid gap-2">{paineis.map((p) => <PreviaPainel key={p.marca_slug} p={p} />)}</div>}>
      <p className="text-sm text-muted">A ordem abaixo é a ordem na página. Desligue para esconder sem perder o que foi escrito.</p>
      <ol aria-label="Painéis de marca" className="mt-3 grid gap-2">
        {paineis.map((p, i) => {
          const editando = aberto === p.marca_slug;
          return (
            <li key={p.marca_slug} className={`rounded-box border border-black/10 ${p.ativo ? '' : 'bg-surface'}`}>
              <div className="flex flex-wrap items-center gap-2 p-2">
                <span aria-hidden="true" className="h-6 w-6 shrink-0 rounded-full" style={{ background: PALETA.find((c) => c.id === p.cor)?.amostra }} />
                <span className={`min-w-0 flex-1 truncate font-extrabold ${p.ativo ? '' : 'text-muted'}`}>{p.nome}</span>
                <Toggle checked={p.ativo} label={`Mostrar ${p.nome}`} onChange={(v) => mudar(p.marca_slug, { ativo: v })} />
                <IconButton icon="up" label={`Subir ${p.nome}`} title="Subir" onClick={() => mover(i, -1)} disabled={i === 0} />
                <IconButton icon="down" label={`Descer ${p.nome}`} title="Descer" onClick={() => mover(i, 1)} disabled={i === paineis.length - 1} />
                <button type="button" aria-expanded={editando} onClick={() => setAberto(editando ? null : p.marca_slug)}
                  className="min-h-11 rounded-control px-3 text-sm font-extrabold text-brand hover:bg-surface">{editando ? 'Fechar' : 'Editar'}</button>
              </div>
              {editando && (
                <div className="border-t border-black/10 p-3">
                  <CampoTexto rotulo={`Texto do painel de ${p.nome}`} valor={p.texto} onChange={(v) => mudar(p.marca_slug, { texto: v })}
                    max={LIMITES.marca.texto} padrao={padraoPainel(p.marca_slug).texto || 'Sem texto'} multilinha />
                  <EscolherCor nome={p.nome} valor={p.cor} onChange={(cor) => mudar(p.marca_slug, { cor })} />
                  <FotoPainel painel={p} onChange={(imagem) => mudar(p.marca_slug, { imagem })} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" className="min-h-11 px-3 py-1 text-sm"
                      onClick={() => mudar(p.marca_slug, { texto: '', cor: padraoPainel(p.marca_slug).cor, imagem: null })}>
                      Restaurar padrão deste painel
                    </Button>
                    <Button type="button" variant="ghost" className="min-h-11 px-3 py-1 text-sm text-accent"
                      onClick={() => setPaineis((l) => l.filter((x) => x.marca_slug !== p.marca_slug))}>
                      Tirar da página
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {paineis.length < MAXIMO_PAINEIS && disponiveis.length > 0 && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm text-muted">
            Adicionar marca
            <select value={nova} onChange={(e) => setNova(e.target.value)} className={inputClass}>
              <option value="">Escolha uma marca</option>
              {disponiveis.map((m) => <option key={m.slug} value={m.slug}>{m.nome}</option>)}
            </select>
          </label>
          <Button type="button" variant="ghost" disabled={!nova} onClick={adicionar} className="min-h-11 px-4 py-2 text-sm">Adicionar</Button>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Até {MAXIMO_PAINEIS} marcas. Texto ou foto vazios usam o padrão.</p>
    </Secao>
  );
}
