import { useState } from 'react';
import type { ReactNode } from 'react';
import { api, errorMessage } from '../../../api/client';
import Button from '../../../components/Button';
import CategoriaPicker from '../../../components/manager/CategoriaPicker';
import { ErrorState, FormError, Loading } from '../../../components/State';
import { useToast } from '../../../context/ToastContext';
import { useApi } from '../../../hooks/useApi';
import { opcoesDeCategoria, totalPendencias } from '../../../utils/importacao';
import type { OpcaoCategoria } from '../../../utils/importacao';
import type { Categoria, ImportacaoCompleta, Marca } from '../../../types';
import { reanalisar, Rodape } from './comum';
import { plural } from '../../../utils/plural';

interface Props {
  estado: ImportacaoCompleta;
  onAtualizado: (e: ImportacaoCompleta) => void;
  onVoltar: () => void;
  onAvancar: () => void;
}

type Bloco = 'categorias' | 'fabricantes' | 'abreviacoes';

// Passo 3: categorias do ERP, fabricantes e abreviações sem mapa. Cada escolha é salva na hora nos mapas do ERP;
// ao terminar um bloco, a prévia é refeita (POST /importacoes/:id/reanalisar). Dá para pular.
export default function Pendencias({ estado, onAtualizado, onVoltar, onAvancar }: Props) {
  const toast = useToast();
  const categorias = useApi(() => api.get<{ categorias: Categoria[] }>('/categorias'), []);
  const marcas = useApi(() => api.get<{ marcas: Marca[] }>('/marcas'), []);
  const [atualizando, setAtualizando] = useState<Bloco | null>(null);
  const [erroBloco, setErroBloco] = useState<Partial<Record<Bloco, string>>>({});
  const p = estado.pendencias ?? { categorias_erp: [], fabricantes: [], abreviacoes: [] };

  const terminarBloco = async (b: Bloco) => {
    setAtualizando(b);
    setErroBloco((e) => ({ ...e, [b]: '' }));
    try {
      onAtualizado(await reanalisar(estado.id_importacao));
      toast('Prévia atualizada com as suas escolhas.');
    } catch (e) {
      setErroBloco((x) => ({ ...x, [b]: errorMessage(e) }));
    } finally {
      setAtualizando(null);
    }
  };

  const opcoes = opcoesDeCategoria(categorias.data?.categorias ?? []);
  return (
    <section aria-labelledby="titulo-pendencias" className="space-y-6 rounded-card border border-black/10 bg-white p-5">
      <div>
        <h3 id="titulo-pendencias" className="text-lg font-extrabold">3. Ajustar</h3>
        <p className="mt-1 text-sm text-muted">
          O site não sabe onde colocar alguns nomes que vieram do sistema da empresa. Cada escolha fica guardada e vale também para as próximas importações.
        </p>
        <p className="mt-2 rounded-box bg-brand/5 p-3 text-sm font-medium text-ink">
          Você pode confirmar sem resolver tudo; produtos sem categoria ficam avisados no painel.
        </p>
      </div>
      {totalPendencias(estado) === 0 && <p className="rounded-box bg-green-50 p-4 font-medium text-green-800">Nenhuma pendência. Pode seguir para confirmar.</p>}

      {p.categorias_erp.length > 0 && (
        <BlocoPendencia titulo={`Categorias do sistema da empresa sem lugar no site (${p.categorias_erp.length})`}
          ajuda="Escolha em qual categoria do site cada uma entra, ou crie uma categoria nova. Os produtos dessa categoria são atualizados junto."
          erro={erroBloco.categorias} atualizando={atualizando === 'categorias'} onTerminar={() => terminarBloco('categorias')}>
          {categorias.error ? <ErrorState error={categorias.error} onRetry={categorias.reload} className="py-6" />
            : categorias.loading && !categorias.data ? <Loading className="py-6" />
              : p.categorias_erp.map((c) => (
                <CategoriaPendente key={c.id} item={c} opcoes={opcoes} categorias={categorias.data?.categorias ?? []} onCriada={categorias.reload} />
              ))}
        </BlocoPendencia>
      )}

      {p.fabricantes.length > 0 && (
        <BlocoPendencia titulo={`Fabricantes sem marca no site (${p.fabricantes.length})`}
          ajuda="Escolha a marca do site de cada fabricante, ou crie uma marca nova com esse nome."
          erro={erroBloco.fabricantes} atualizando={atualizando === 'fabricantes'} onTerminar={() => terminarBloco('fabricantes')}>
          {marcas.error ? <ErrorState error={marcas.error} onRetry={marcas.reload} className="py-6" />
            : p.fabricantes.map((f) => <FabricantePendente key={f.id} item={f} marcas={marcas.data?.marcas ?? []} onCriada={marcas.reload} />)}
        </BlocoPendencia>
      )}

      {p.abreviacoes.length > 0 && (
        <BlocoPendencia titulo={`Abreviações para revisar (${p.abreviacoes.length})`}
          ajuda="Os nomes do sistema da empresa vêm abreviados. Diga o que cada abreviação quer dizer, por exemplo “RP.” = “Fralda Geriátrica”."
          erro={erroBloco.abreviacoes} atualizando={atualizando === 'abreviacoes'} onTerminar={() => terminarBloco('abreviacoes')}>
          {p.abreviacoes.map((a) => <AbreviacaoPendente key={a.palavra} item={a} />)}
        </BlocoPendencia>
      )}

      <Rodape>
        <Button variant="ghost" onClick={onVoltar}>Voltar para a prévia</Button>
        <Button variant="primary" onClick={onAvancar}>{totalPendencias(estado) > 0 ? 'Pular e ir para confirmar' : 'Ir para confirmar'}</Button>
      </Rodape>
    </section>
  );
}

function BlocoPendencia({ titulo, ajuda, erro, atualizando, onTerminar, children }: {
  titulo: string; ajuda: string; erro?: string; atualizando: boolean; onTerminar: () => void; children: ReactNode;
}) {
  return (
    <div role="region" aria-label={titulo} className="rounded-card border border-black/10 p-4">
      <h4 className="font-extrabold">{titulo}</h4>
      <p className="mb-3 text-sm text-muted">{ajuda}</p>
      <div className="grid gap-3">{children}</div>
      <FormError message={erro ?? ''} />
      <div className="mt-4 flex justify-end">
        <Button variant="primary" disabled={atualizando} onClick={onTerminar}>{atualizando ? 'Atualizando a prévia...' : 'Terminei este bloco: atualizar a prévia'}</Button>
      </div>
    </div>
  );
}

function Salvo({ texto }: { texto: string }) {
  return <p role="status" className="text-sm font-medium text-green-800">Salvo: {texto}</p>;
}

const linha = 'grid gap-3 rounded-box bg-surface p-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:items-start';
const campo = 'min-h-11 w-full min-w-0 rounded-control border border-black/10 bg-white px-3 py-2 text-sm md:min-h-0';

function CategoriaPendente({ item, opcoes, categorias, onCriada }: {
  item: ImportacaoCompleta['pendencias']['categorias_erp'][number]; opcoes: OpcaoCategoria[]; categorias: Categoria[]; onCriada: () => void;
}) {
  const [escolha, setEscolha] = useState('');
  const [salvo, setSalvo] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState(item.nome_erp);
  const [dentroDe, setDentroDe] = useState('');

  const gravar = async (id_categoria: number, id_subcategoria: number | null, rotulo: string) => {
    setSalvando(true);
    setErro('');
    try {
      await api.put(`/mapas/categorias-erp/${item.id}`, { id_categoria, id_subcategoria, aplicar_aos_produtos: true });
      setSalvo(rotulo);
      return true;
    } catch (e) {
      setErro(errorMessage(e));
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const escolher = (o: OpcaoCategoria | null) => {
    setEscolha(o?.chave ?? '');
    if (o) gravar(o.id_categoria, o.id_subcategoria, o.rotulo);
  };

  // Categoria nova: principal, ou subcategoria de uma existente. Depois liga o mapa a ela.
  const criar = async () => {
    const nome = novoNome.trim();
    if (!nome) { setErro('Digite o nome da categoria nova.'); return; }
    setSalvando(true);
    setErro('');
    try {
      const pai = dentroDe ? Number(dentroDe) : null;
      const r = await api.post<{ categoria: Categoria }>('/categorias', { nome, ...(pai ? { id_pai: pai } : {}) });
      onCriada();
      const nomePai = categorias.find((c) => c.id_categoria === pai)?.nome;
      setSalvando(false);
      if (await gravar(pai ?? r.categoria.id_categoria, pai ? r.categoria.id_categoria : null, nomePai ? `${nomePai} > ${nome}` : nome)) setCriando(false);
    } catch (e) {
      setErro(errorMessage(e));
      setSalvando(false);
    }
  };

  return (
    <div className={linha}>
      <div>
        <p className="font-extrabold">{item.nome_erp}</p>
        <p className="text-xs text-muted">{plural(item.quantidade_produtos, 'produto', 'produtos')}</p>
      </div>
      <div className="grid min-w-0 gap-2">
        {!criando ? (
          <>
            <CategoriaPicker opcoes={opcoes} value={escolha} onChange={escolher} disabled={salvando} label={`Categoria do site para ${item.nome_erp}`} />
            <button type="button" onClick={() => setCriando(true)} className="justify-self-start text-sm font-medium text-brand underline">Criar categoria nova</button>
          </>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm text-muted">Nome da categoria nova
              <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} maxLength={80} className={campo} />
            </label>
            <label className="grid gap-1 text-sm text-muted">Fica dentro de
              <select value={dentroDe} onChange={(e) => setDentroDe(e.target.value)} className={campo}>
                <option value="">Nenhuma (categoria principal)</option>
                {categorias.map((c) => <option key={c.id_categoria} value={c.id_categoria}>{c.nome}</option>)}
              </select>
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="button" variant="primary" className="px-4 py-2 text-sm" disabled={salvando} onClick={criar}>{salvando ? 'Criando...' : 'Criar e usar'}</Button>
              <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={() => setCriando(false)}>Cancelar</Button>
            </div>
          </div>
        )}
        {salvo && <Salvo texto={salvo} />}
        {erro && <small role="alert" className="text-accent">{erro}</small>}
      </div>
    </div>
  );
}

function FabricantePendente({ item, marcas, onCriada }: {
  item: ImportacaoCompleta['pendencias']['fabricantes'][number]; marcas: Marca[]; onCriada: () => void;
}) {
  const [escolha, setEscolha] = useState('');
  const [salvo, setSalvo] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [criando, setCriando] = useState(false);
  const [novoNome, setNovoNome] = useState(item.nome_erp);

  const gravar = async (corpo: { id_marca: number } | { nome_marca_nova: string }, rotulo: string) => {
    setSalvando(true);
    setErro('');
    try {
      await api.put(`/mapas/fabricantes/${item.id}`, { ...corpo, aplicar_aos_produtos: true });
      setSalvo(rotulo);
      if ('nome_marca_nova' in corpo) { setCriando(false); onCriada(); }
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className={linha}>
      <div>
        <p className="font-extrabold">{item.nome_erp}</p>
        <p className="text-xs text-muted">{plural(item.quantidade_produtos, 'produto', 'produtos')}</p>
      </div>
      <div className="grid min-w-0 gap-2">
        {!criando ? (
          <>
            <label className="sr-only" htmlFor={`marca-${item.id}`}>Marca do site para {item.nome_erp}</label>
            <select id={`marca-${item.id}`} value={escolha} disabled={salvando} className={campo}
              onChange={(e) => {
                setEscolha(e.target.value);
                const m = marcas.find((x) => String(x.id_marca) === e.target.value);
                if (m) gravar({ id_marca: m.id_marca }, m.nome);
              }}>
              <option value="">Escolha a marca do site</option>
              {marcas.map((m) => <option key={m.id_marca} value={m.id_marca}>{m.nome}</option>)}
            </select>
            <button type="button" onClick={() => setCriando(true)} className="justify-self-start text-sm font-medium text-brand underline">Criar marca nova</button>
          </>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid min-w-0 flex-1 gap-1 text-sm text-muted">Nome da marca nova
              <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} maxLength={80} className={campo} />
            </label>
            <Button type="button" variant="primary" className="px-4 py-2 text-sm" disabled={salvando || !novoNome.trim()}
              onClick={() => gravar({ nome_marca_nova: novoNome.trim() }, `${novoNome.trim()} (marca nova)`)}>{salvando ? 'Criando...' : 'Criar e usar'}</Button>
            <Button type="button" variant="ghost" className="px-4 py-2 text-sm" onClick={() => setCriando(false)}>Cancelar</Button>
          </div>
        )}
        {salvo && <Salvo texto={salvo} />}
        {erro && <small role="alert" className="text-accent">{erro}</small>}
      </div>
    </div>
  );
}

function AbreviacaoPendente({ item }: { item: ImportacaoCompleta['pendencias']['abreviacoes'][number] }) {
  const [expansao, setExpansao] = useState('');
  const [salvo, setSalvo] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    const texto = expansao.trim();
    if (!texto) { setErro('Escreva o que a abreviação quer dizer.'); return; }
    setSalvando(true);
    setErro('');
    try {
      await api.post('/mapas/abreviacoes', { palavra: item.palavra, expansao: texto, tipo: 'expandir' });
      setSalvo(`“${item.palavra}” = “${texto}”`);
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className={linha}>
      <div>
        <p className="font-mono font-extrabold">{item.palavra}</p>
        <p className="text-xs text-muted">aparece em {plural(item.quantidade, 'produto', 'produtos')}</p>
      </div>
      <div className="grid min-w-0 gap-2">
        {item.exemplos?.length > 0 && <p className="text-xs text-muted">Ex.: {item.exemplos.slice(0, 3).join(' · ')}</p>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
          <label className="grid min-w-0 flex-1 gap-1 text-sm text-muted">“{item.palavra}” quer dizer
            <input value={expansao} onChange={(e) => setExpansao(e.target.value)} maxLength={80} placeholder="Ex.: Fralda Geriátrica" className={campo} />
          </label>
          <Button type="submit" variant="primary" className="px-4 py-2 text-sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</Button>
        </form>
        {salvo && <Salvo texto={salvo} />}
        {erro && <small role="alert" className="text-accent">{erro}</small>}
      </div>
    </div>
  );
}
