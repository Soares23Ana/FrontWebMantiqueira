import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { ErrorState, Loading } from '../../components/State';
import { useApi } from '../../hooks/useApi';
import { formatDateOnly, formatDateTime, formatPhone } from '../../utils/format';
import type { Pedido } from '../../types';

/** Barra de ações da tela de impressão (não sai no papel). */
export function BarraImpressao({ voltar, children }: { voltar: string; children?: ReactNode }) {
  return (
    <div className="sem-impressao mb-6 flex flex-wrap items-center gap-2">
      <Link to={voltar} className="rounded-cta bg-[#eef0f5] px-5 py-2.5 font-extrabold text-[#2b3990]">← Voltar</Link>
      {children}
      <button type="button" onClick={() => window.print()} className="rounded-cta bg-[#3b3b98] px-5 py-2.5 font-extrabold text-white">
        Imprimir ou salvar em PDF
      </button>
    </div>
  );
}

// Pedido individual para imprimir (ou salvar em PDF pelo navegador): sem menu, sem cores, só o que a separação precisa.
export default function PrintOrder() {
  const { id = '' } = useParams();
  const { data, loading, error, reload } = useApi(() => api.get<{ pedido: Pedido }>(`/pedidos/${encodeURIComponent(id)}`), [id]);
  const impresso = useRef(false);

  // Abre a janela de impressão uma vez, assim que o pedido carrega.
  useEffect(() => {
    if (!data || impresso.current) return;
    impresso.current = true;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [data]);

  return (
    <main className="impressao mx-auto min-h-screen max-w-3xl p-6 print:max-w-none print:p-0">
      <BarraImpressao voltar={`/gestor/pedidos?pedido=${id}`} />
      {loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (() => {
        const p = data.pedido;
        const c = p.cliente;
        const e = p.endereco_entrega;
        return (
          <article>
            <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#111] pb-3">
              <div>
                <p className="text-sm uppercase tracking-widest">Mantiqueira Distribuidora</p>
                <h1 className="text-3xl font-extrabold">Pedido #{p.id_pedido}</h1>
              </div>
              <div className="text-right text-sm">
                <p>Feito em {formatDateTime(p.data_pedido)}</p>
                <p>Status: <b>{p.status}</b></p>
              </div>
            </header>

            <section className="mt-4 grid gap-4 text-sm sm:grid-cols-2 print:grid-cols-2">
              <div>
                <h2 className="mb-1 font-extrabold uppercase tracking-wide">Cliente</h2>
                <p className="text-base font-extrabold">{c?.nome_exibicao ?? '—'}</p>
                <p>CNPJ: {c?.cnpj ?? '—'}</p>
                <p>Telefone: {c?.telefone ? formatPhone(c.telefone) : '—'}</p>
              </div>
              <div>
                <h2 className="mb-1 font-extrabold uppercase tracking-wide">Entrega</h2>
                {e ? (
                  <>
                    <p>{e.logradouro}, {e.numero}{e.complemento ? ` – ${e.complemento}` : ''}</p>
                    <p>{e.bairro} · {e.cidade}/{e.estado} · CEP {e.cep}</p>
                    {e.referencia && <p>Ref.: {e.referencia}</p>}
                  </>
                ) : <p>Sem endereço informado.</p>}
                <p className="mt-1">Data desejada: <b>{formatDateOnly(p.data_entrega_desejada)}</b></p>
              </div>
            </section>

            {p.observacao && (
              <section className="mt-4 rounded-lg border border-[#999] p-3 text-sm">
                <h2 className="font-extrabold uppercase tracking-wide">Observação do cliente</h2>
                <p className="whitespace-pre-line">{p.observacao}</p>
              </section>
            )}

            <table className="mt-5 w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-[#111]">
                  <th className="w-8 py-2" aria-label="Separado" />
                  <th className="py-2 pr-2 font-extrabold">SKU</th>
                  <th className="py-2 pr-2 font-extrabold">Produto</th>
                  <th className="py-2 text-right font-extrabold">Quantidade</th>
                </tr>
              </thead>
              <tbody>
                {p.itens.map((i) => (
                  <tr key={i.id_produto} className="border-b border-[#bbb] break-inside-avoid">
                    <td className="py-2"><span aria-hidden="true" className="inline-block h-4 w-4 border-2 border-[#111]" /></td>
                    <td className="py-2 pr-2 font-mono">
                      {i.sku ?? '—'}
                      {i.codigo_barras && <span className="block text-xs">EAN {i.codigo_barras}</span>}
                    </td>
                    <td className="py-2 pr-2">{i.nome}</td>
                    <td className="py-2 text-right text-base font-extrabold">{i.quantidade}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="pt-2 font-extrabold">Total de unidades</td>
                  <td className="pt-2 text-right font-extrabold">{p.total_itens}</td>
                </tr>
              </tfoot>
            </table>

            <footer className="mt-10 grid gap-6 text-sm sm:grid-cols-2 print:grid-cols-2">
              <p>Separado por: ________________________</p>
              <p>Conferido por: ________________________</p>
            </footer>
          </article>
        );
      })()}
    </main>
  );
}
