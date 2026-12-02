import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import type { AvisoGestor, TipoAviso } from '../../types';
import Icon from '../Icon';
import type { IconName } from '../Icon';
import { ErrorState, Loading } from '../State';
import Badge from './Badge';
import { avisoConhecido, avisosAtivos, fraseAviso, lerAvisos, lerAvisosVistos, marcarAvisosVistos, rotaAviso, temAvisoNovo } from '../../utils/avisos';
import { plural } from '../../utils/plural';

export const ICONE_AVISO: Record<TipoAviso, IconName> = {
  estoque_baixo: 'box',
  pedido_parado: 'orders',
  novos_cadastros: 'users',
  redefinicao_senha: 'shield',
  produto_sem_foto: 'image',
  produto_sem_categoria: 'tag',
  mapa_pendente: 'sliders',
  importacao_aguardando: 'upload',
  contas_exemplo: 'users',
  contatos_exemplo: 'whatsapp',
};

// Cor do ícone: vermelho para o que pede ação logo; âmbar para cadastro incompleto; azul da marca para tarefas da importação.
const COR_AVISO: Partial<Record<TipoAviso, string>> = {
  produto_sem_foto: 'bg-amber-100 text-amber-800',
  produto_sem_categoria: 'bg-amber-100 text-amber-800',
  mapa_pendente: 'bg-brand/10 text-brand',
  importacao_aguardando: 'bg-brand/10 text-brand',
  contas_exemplo: 'bg-amber-100 text-amber-800',
  contatos_exemplo: 'bg-amber-100 text-amber-800',
};

// Lista de avisos (usada no painel do sino e no card "Avisos" do Painel). Cada linha traz o número e o motivo
// ("13 produtos para repor estoque") e leva para a tela que mostra exatamente esses itens.
export function ListaAvisos({ avisos, onEscolher }: { avisos: AvisoGestor[]; onEscolher?: () => void }) {
  const ativos = avisosAtivos(avisos);
  if (ativos.length === 0) return <p className="py-4 text-center text-sm text-muted">Nenhum aviso agora. Tudo em dia.</p>;
  return (
    <ul className="grid gap-1">
      {ativos.map((a, i) => (
        <li key={`${a.tipo}-${i}`}>
          <Link to={rotaAviso(a)} onClick={onEscolher}
            className="flex min-h-11 items-start gap-3 rounded-box p-2 text-left transition hover:bg-surface focus-visible:outline-2 focus-visible:outline-brand">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-box ${avisoConhecido(a.tipo) ? COR_AVISO[a.tipo] ?? 'bg-accent/10 text-accent' : 'bg-surface text-muted'}`}>
              <Icon name={avisoConhecido(a.tipo) ? ICONE_AVISO[a.tipo] : 'alert'} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-ink">{fraseAviso(a)}</b>
              {a.detalhe && <span className="block text-sm text-muted">{a.detalhe.replace(/\bdo ERP\b/g, 'do sistema da empresa')}</span>}
            </span>
            <Icon name="right" className="mt-2 h-4 w-4 shrink-0 text-muted" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Sino do cabeçalho do gestor. O número é a quantidade de avisos (linhas), de /painel/contadores (avisos_total).
// "Marcar como vistos" esconde o selo até surgir um aviso novo (ou um aviso crescer), guardado no navegador por usuário.
export default function AvisosBell({ total, idUsuario }: { total: number | undefined; idUsuario?: number }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const painelId = useId();
  const { pathname, search } = useLocation();
  const [vistos, setVistos] = useState(() => lerAvisosVistos(idUsuario));
  useEffect(() => setVistos(lerAvisosVistos(idUsuario)), [idUsuario]);
  // A lista é buscada ao abrir; com "vistos" guardado, também quando o número muda (para saber se há aviso novo).
  const avisos = useApi(() => api.get<unknown>('/painel/avisos').then(lerAvisos), [aberto, total, !!vistos], aberto || (!!vistos && !!total));

  // Fecha ao trocar de página, ao clicar fora e com ESC.
  useEffect(() => setAberto(false), [pathname, search]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      window.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const n = total ?? 0;
  const escondido = !!vistos && (!avisos.data || !temAvisoNovo(avisos.data.avisos, vistos));
  const mostrar = n > 0 && !escondido;
  const texto = plural(n, 'aviso', 'avisos');
  const rotulo = n > 0 ? `Avisos: ${texto}${escondido ? ' (já vistos)' : ''}` : 'Avisos: nenhum';
  const marcar = () => {
    if (!avisos.data) return;
    marcarAvisosVistos(idUsuario, avisos.data.avisos);
    setVistos(lerAvisosVistos(idUsuario));
  };
  return (
    <div ref={caixa} className="relative">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} aria-controls={painelId} aria-label={rotulo}
        title={n > 0 ? texto : 'Nenhum aviso'}
        className="relative grid h-11 w-11 place-items-center rounded-full transition hover:bg-surface">
        <Icon name="bell" />
        {mostrar && <Badge n={n} rotulo={texto} className="absolute right-0 top-0.5 ring-2 ring-white dark:ring-[#141a3f]" />}
      </button>
      {aberto && (
        <div id={painelId} role="dialog" aria-label="Avisos"
          className="fixed inset-x-3 top-16 z-40 max-h-[75vh] overflow-y-auto rounded-card border border-black/10 bg-white p-3 shadow-2xl md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-96">
          <div className="mb-2 flex items-center justify-between gap-2 px-2">
            <p className="font-extrabold">Avisos{n > 0 && <span className="font-medium text-muted"> · {texto}</span>}</p>
            {avisos.data && avisosAtivos(avisos.data.avisos).length > 0 && (
              <button type="button" onClick={marcar} disabled={escondido}
                className="min-h-11 rounded-control px-2 text-sm font-extrabold text-brand hover:bg-surface disabled:font-medium disabled:text-muted md:min-h-9">
                {escondido ? 'Vistos' : 'Marcar como vistos'}
              </button>
            )}
          </div>
          {avisos.loading && !avisos.data && <Loading className="py-6" />}
          {avisos.error && <ErrorState error={avisos.error} onRetry={avisos.reload} className="py-4" />}
          {avisos.data && <ListaAvisos avisos={avisos.data.avisos} onEscolher={() => setAberto(false)} />}
        </div>
      )}
    </div>
  );
}
