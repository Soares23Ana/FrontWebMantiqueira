import { Suspense, useEffect, useState } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../../api/client';
import ErrorBoundary from '../../components/ErrorBoundary';
import AvisosBell from '../../components/manager/AvisosBell';
import { Loading } from '../../components/State';
import Logo from '../../components/Logo';
import ThemeToggle from '../../components/ThemeToggle';
import ManagerSidebar from '../../components/manager/ManagerSidebar';
import type { SidebarItem } from '../../components/manager/ManagerSidebar';
import { useAuth } from '../../context/AuthContext';
import { plural } from '../../utils/plural';
import { seloDesdeAVisita } from '../../utils/seloVisto';
import HelpButton from '../../components/manager/HelpButton';
import { AJUDA, chaveAjuda } from '../../data/ajuda';

interface Contadores {
  pedidos_pendentes: number;
  /** Pedidos que a equipe ainda não abriu (selo do menu). Ausente = nenhum novo. */
  pedidos_novos?: number;
  estoque_baixo: number;
  /** Clientes cadastrados nos últimos 7 dias (só informativo: não há aprovação de cadastro). */
  clientes_novos_7_dias: number;
  /** Carrinhos abandonados que ainda não receberam contato da equipe. */
  carrinhos_abandonados?: number;
  /** Clientes que pediram nova senha na tela de login e ainda não foram atendidos. */
  redefinicoes_pendentes?: number;
  /** Soma dos avisos da central (sino do cabeçalho). */
  avisos_total?: number;
  /** Pedidos sem andar há mais de `horas_pedido_parado` horas. */
  pedidos_parados?: number;
}

interface ManagerContext {
  /** Recarrega os números da barra lateral depois de uma ação (ex.: avançar pedido, ajustar estoque). */
  refreshCounters: () => void;
}

export const useManager = () => useOutletContext<ManagerContext>();

// Área do gestor: cabeçalho próprio (sem o menu da loja), barra lateral e conteúdo da rota.
export default function ManagerLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [contadores, setContadores] = useState<Contadores | null>(null);
  const [tick, setTick] = useState(0);
  const [rolou, setRolou] = useState(false);
  const ajuda = AJUDA[chaveAjuda(location.pathname)];
  useEffect(() => {
    const aoRolar = () => setRolou(window.scrollY > 4);
    aoRolar();
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, []);

  useEffect(() => {
    api.get<Contadores>('/painel/contadores').then(setContadores).catch(() => {});
  }, [location.pathname, tick]);

  // Produtos: vermelho só com novidade desde a última visita à tela (o total pendente fica no chip "Repor estoque").
  const repor = seloDesdeAVisita('repor-estoque', user?.id, contadores?.estoque_baixo, location.pathname.startsWith('/gestor/produtos'));
  const senhas = contadores?.redefinicoes_pendentes ?? 0;
  const carrinhos = contadores?.carrinhos_abandonados ?? 0;
  const novos = contadores?.pedidos_novos ?? 0;

  const groups: { title: string; items: SidebarItem[] }[] = [
    {
      title: 'Operação',
      items: [
        { to: '/gestor', label: 'Painel', icon: 'dashboard' },
        { to: '/gestor/pedidos', label: 'Pedidos', icon: 'orders', selo: { n: novos, rotulo: plural(novos, 'pedido novo', 'pedidos novos') } },
        { to: '/gestor/produtos', label: 'Produtos', icon: 'box', selo: { n: repor.n, texto: repor.texto,
          rotulo: repor.texto ? `${plural(repor.n, 'produto novo', 'produtos novos')} para repor estoque desde a sua última visita` : `${plural(repor.n, 'produto', 'produtos')} para repor estoque` } },
        { to: '/gestor/importacao', label: 'Importação', icon: 'upload' },
        { to: '/gestor/clientes', label: 'Clientes', icon: 'users', selo: { n: senhas, tom: 'pendencia', rotulo: plural(senhas, 'pedido de nova senha', 'pedidos de nova senha') } },
        { to: '/gestor/carrinhos', label: 'Carrinhos abandonados', icon: 'cart', selo: { n: carrinhos, tom: 'pendencia', rotulo: `${plural(carrinhos, 'carrinho abandonado', 'carrinhos abandonados')} sem contato` } },
      ],
    },
    {
      title: 'Vitrine',
      items: [
        { to: '/gestor/cms', label: 'Conteúdo (CMS)', icon: 'image' },
        { to: '/gestor/campanhas', label: 'Campanhas', icon: 'tag' },
        { to: '/gestor/metricas', label: 'Métricas', icon: 'chart' },
      ],
    },
    {
      title: 'Sistema',
      items: [
        ...(user?.pode_gerenciar_equipe ? [{ to: '/gestor/equipe', label: 'Equipe', icon: 'shield' as const }] : []),
        { to: '/gestor/atividade', label: 'Atividade da equipe', icon: 'history' },
        { to: '/gestor/configuracoes', label: 'Configurações', icon: 'sliders' },
        { to: '/gestor/saude', label: 'Saúde do sistema', icon: 'pulse' },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-surface font-sans text-ink">
      <header aria-label="Área do gestor" className={`sticky top-0 z-30 border-b border-black/10 bg-white transition-shadow ${rolou ? 'shadow-md' : ''}`}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2">
          <Link to="/gestor" aria-label="Painel do gestor"><Logo className="h-8 md:h-11" /></Link>
          <div className="ml-auto flex items-center gap-1 text-sm md:gap-2">
            <span className="hidden text-muted sm:inline">{user?.nome}</span>
            <AvisosBell total={contadores?.avisos_total} idUsuario={user?.id} />
            <ThemeToggle />
            <Link to="/" className="flex min-h-11 items-center rounded-control px-3 py-2 font-extrabold text-brand hover:bg-surface md:min-h-0 md:px-4">Ver loja</Link>
            <button onClick={() => { logout(); navigate('/entrar'); }} className="min-h-11 rounded-control px-3 py-2 font-extrabold text-accent hover:bg-accent/5 md:min-h-0 md:px-4">Sair</button>
          </div>
        </div>
      </header>
      <section className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <ManagerSidebar groups={groups} />
        <div className="min-w-0">
          <ErrorBoundary key={location.pathname}>
            <Suspense fallback={<Loading className="py-16" />}>
              <Outlet context={{ refreshCounters: () => setTick((n) => n + 1) } satisfies ManagerContext} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </section>
      {ajuda && <HelpButton ajuda={ajuda} />}
      <ScrollRestoration />
    </div>
  );
}
