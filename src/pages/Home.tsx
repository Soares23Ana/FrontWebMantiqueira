import { Link } from 'react-router-dom';
import { api } from '../api/client';
import BannerCarousel from '../components/BannerCarousel';
import Benefits from '../components/Benefits';
import BrandPanels from '../components/BrandPanels';
import Hero from '../components/Hero';
import PopupCms from '../components/PopupCms';
import ProductGrid from '../components/ProductGrid';
import Reveal from '../components/Reveal';
import { ErrorState, Loading } from '../components/State';
import ZoomBanner from '../components/ZoomBanner';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useApi } from '../hooks/useApi';
import { formatDate } from '../utils/format';
import { track } from '../utils/events';
import type { BannerPublico, Paginacao, Produto } from '../types';

// A abertura (Hero) fica sempre no topo. Logo abaixo, o conteúdo vem do CMS: banners, campanhas ativas e aviso do topo.
export default function Home() {
  const { user } = useAuth();
  const { campanhas } = useStore();
  const banners = useApi(() => api.get<{ banners: BannerPublico[] }>('/cms'), []);
  const destaques = useApi(
    () => api.get<{ produtos: Produto[]; paginacao: Paginacao }>('/produtos', { disponibilidade: 'em_estoque', ordenar: 'recentes', limite: 8 }),
    [user?.id],
  );
  const isCliente = user?.tipo === 'cliente';
  // Atalho para recompra: só para cliente logado e só aparece se ele já comprou algo.
  const meusMaisPedidos = useApi(
    () => api.get<{ produtos: Produto[]; paginacao: Paginacao }>('/produtos', { ordenar: 'meus_mais_pedidos', ja_comprei: true, limite: 8 }),
    [user?.id],
    isCliente,
  );
  const meus = isCliente ? meusMaisPedidos.data?.produtos ?? [] : [];
  const hasBanners = (banners.data?.banners.length ?? 0) > 0;

  return (
    <>
      <PopupCms />
      <Hero />
      {/* Esta seção sobe e cobre o Hero (efeito "uma seção engole a outra"); os banners do CMS abrem a seção. */}
      <div className="relative z-10 -mt-10 rounded-t-section bg-surface pt-4">
        {hasBanners && <BannerCarousel banners={banners.data!.banners} />}
        {meus.length > 0 && (
          <section aria-labelledby="meus-mais-pedidos" className="mx-auto max-w-6xl px-5 pt-16">
            <Reveal>
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="meus-mais-pedidos" className="text-3xl font-extrabold tracking-tight md:text-4xl">Seus mais pedidos</h2>
                  <p className="text-muted">Os produtos que você mais compra, para repetir rápido.</p>
                </div>
                <Link to="/produtos?ja_comprei=true&ordenar=meus_mais_pedidos" className="inline-flex min-h-11 items-center font-extrabold text-brand hover:underline md:min-h-0">
                  Ver todos
                </Link>
              </div>
            </Reveal>
            <ProductGrid products={meus} emptyMessage="" />
          </section>
        )}
        {campanhas.map((c) => (
          <section key={c.id_campanha} className="mx-auto max-w-6xl px-5 pt-16">
            <Reveal>
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  {c.selo && <span className="rounded-pill bg-accent px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white">{c.selo}</span>}
                  <h2 className="mt-3 text-3xl font-extrabold tracking-tight md:text-4xl">{c.titulo}</h2>
                  <p className="text-muted">Até {formatDate(c.fim_em)}</p>
                </div>
              </div>
            </Reveal>
            <div onClickCapture={() => track({ tipo: 'campanha_clique', id_campanha: c.id_campanha })}>
              <ProductGrid products={c.produtos.slice(0, 8)} emptyMessage="" />
            </div>
          </section>
        ))}

        <section id="produtos" className="mx-auto max-w-6xl scroll-mt-32 px-5 py-20">
          <Reveal>
            {/* Só o título: as categorias ficam na barra do topo (o único filtro da loja). */}
            <h2 className="mb-8 text-3xl font-extrabold tracking-tight md:text-5xl">Destaques</h2>
          </Reveal>
          {destaques.loading && <Loading />}
          {destaques.error && <ErrorState error={destaques.error} onRetry={destaques.reload} />}
          {destaques.data && <ProductGrid products={destaques.data.produtos} emptyMessage="Nenhum produto disponível no momento." />}
          {destaques.data && destaques.data.paginacao.total > destaques.data.produtos.length && (
            <div className="mt-10 text-center">
              <Link to="/produtos" className="inline-block rounded-cta bg-brand px-8 py-3 font-extrabold text-white hover:bg-brand-dark">
                Ver todos os {destaques.data.paginacao.total} produtos
              </Link>
            </div>
          )}
        </section>
      </div>
      <ZoomBanner />
      <BrandPanels />
      <Benefits />
    </>
  );
}
