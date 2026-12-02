import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import Icon from '../../components/Icon';
import SectionHeader from '../../components/manager/SectionHeader';
import { useApi } from '../../hooks/useApi';
import type { Paginacao } from '../../types';
import { plural } from '../../utils/plural';
import Assistente from './importacao/Assistente';
import Historico from './importacao/Historico';
import MapasErp, { TIPO_DA_URL } from './importacao/MapasErp';

type Visao = 'importar' | 'mapas' | 'historico';
// ?aba= continua valendo (links dos avisos do painel e do README): mapas e historico abrem essas telas; o resto, a importação.
const VISAO_DA_URL: Record<string, Visao> = { mapas: 'mapas', historico: 'historico' };
const TITULO: Record<Visao, string> = { importar: 'Importação de produtos', mapas: 'Traduções do sistema da empresa', historico: 'Importações anteriores' };

const LINK = 'inline-flex min-h-11 items-center gap-1 rounded-control px-2 font-extrabold text-brand underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand';

// /gestor/importacao: uma tela guiada (1 Enviar, 2 Conferir, 3 Ajustar, 4 Concluir). As traduções e as importações
// anteriores ficam em links no rodapé.
export default function Imports() {
  const [params, setParams] = useSearchParams();
  const visao: Visao = VISAO_DA_URL[params.get('aba') ?? ''] ?? 'importar';
  // Lote aberto pelas importações anteriores: o assistente continua de onde ele parou.
  const [idAberto, setIdAberto] = useState<number | null>(null);
  const ir = (v: Visao) => {
    const p = new URLSearchParams(params);
    if (v === 'importar') p.delete('aba');
    else p.set('aba', v);
    setParams(p);
    window.scrollTo({ top: 0 });
  };
  // Categorias do sistema da empresa que ainda não têm lugar no site.
  const pendentes = useApi(() => api.get<{ paginacao: Paginacao }>('/mapas/categorias-erp', { pendentes: true, pagina: 1, limite: 1 }), [visao]);
  const nPendentes = pendentes.data?.paginacao.total ?? 0;

  return (
    <>
      <SectionHeader title={TITULO[visao]} />
      <div className="space-y-6">
        {nPendentes > 0 && visao !== 'mapas' && (
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-amber-300 bg-amber-50 px-4 py-2 text-amber-900 dark:border-amber-600/50 dark:bg-amber-900/20 dark:text-amber-100">
            <Icon name="alert" className="h-5 w-5 shrink-0" />
            <p className="min-w-0 flex-1 font-medium">
              {nPendentes === 1 ? '1 categoria ainda sem lugar no site.' : `${plural(nPendentes, 'categoria', 'categorias')} ainda sem lugar no site.`}
            </p>
            <Link to="/gestor/importacao?aba=mapas" className={LINK}>Resolver</Link>
          </div>
        )}

        {visao !== 'importar' && (
          <button type="button" onClick={() => ir('importar')} className={LINK}>
            <Icon name="left" className="h-4 w-4" />Voltar para a importação
          </button>
        )}

        {visao === 'importar' && <Assistente idInicial={idAberto} />}
        {visao === 'mapas' && <MapasErp onMudou={pendentes.reload} tipoInicial={TIPO_DA_URL[params.get('tipo') ?? ''] ?? 'Categorias'} />}
        {visao === 'historico' && <Historico onAbrir={(id) => { setIdAberto(id); ir('importar'); }} />}

        {visao === 'importar' && (
          <nav aria-label="Mais da importação" className="flex flex-wrap gap-x-4 gap-y-1 border-t border-black/10 pt-4 text-sm">
            <button type="button" onClick={() => ir('mapas')} className={LINK}>Traduções do sistema da empresa</button>
            <button type="button" onClick={() => ir('historico')} className={LINK}>Importações anteriores</button>
          </nav>
        )}
      </div>
    </>
  );
}
