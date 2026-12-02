import { useState } from 'react';
import { api } from '../../api/client';
import { ErrorState, Loading } from '../../components/State';
import { useApi } from '../../hooks/useApi';
import { formatDateOnly, formatDateTime } from '../../utils/format';
import type { ListaSeparacao } from '../../types';
import { BarraImpressao } from './PrintOrder';

const STATUS = ['Aguardando Separação', 'Em Separação'] as const;
type Status = (typeof STATUS)[number];

// Lista de separação: soma, por produto, as quantidades de todos os pedidos no status escolhido. Pensada para o papel:
// uma caixa para marcar por item, a quantidade total em destaque e, em letra menor, de quais pedidos ela vem.
export default function PickList() {
  const [status, setStatus] = useState<Status[]>(['Aguardando Separação']);
  const chave = status.join(',');
  const { data, loading, error, reload } = useApi(
    () => api.get<ListaSeparacao>('/pedidos/lista-separacao', { status: chave }),
    [chave],
    status.length > 0,
  );

  const alternar = (s: Status) => setStatus((atual) => (atual.includes(s) ? atual.filter((x) => x !== s) : STATUS.filter((x) => x === s || atual.includes(x))));

  return (
    <main className="impressao mx-auto min-h-screen max-w-4xl p-6 print:max-w-none print:p-0">
      <BarraImpressao voltar="/gestor/pedidos">
        <fieldset className="flex flex-wrap items-center gap-3 rounded-pill border border-[#ccc] px-4 py-1.5 text-sm">
          <legend className="sr-only">Status dos pedidos</legend>
          {STATUS.map((s) => (
            <label key={s} className="flex min-h-9 cursor-pointer items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[#3b3b98]" checked={status.includes(s)} onChange={() => alternar(s)} />
              {s}
            </label>
          ))}
        </fieldset>
      </BarraImpressao>

      <header className="border-b-2 border-[#111] pb-3">
        <p className="text-sm uppercase tracking-widest">Mantiqueira Distribuidora</p>
        <h1 className="text-3xl font-extrabold">Lista de separação</h1>
        <p className="text-sm">
          Pedidos: {status.length ? status.join(' e ') : 'nenhum status escolhido'}
          {data && <> · {data.total_pedidos} {data.total_pedidos === 1 ? 'pedido' : 'pedidos'} · gerada em {formatDateTime(data.gerado_em)}</>}
        </p>
      </header>

      {status.length === 0 && <p className="sem-impressao py-10 text-center">Escolha ao menos um status.</p>}
      {status.length > 0 && loading && <Loading />}
      {status.length > 0 && error && <ErrorState error={error} onRetry={reload} />}
      {status.length > 0 && data && data.itens.length === 0 && <p className="py-10 text-center">Nenhum pedido para separar neste status.</p>}
      {status.length > 0 && data && data.itens.length > 0 && (
        <>
          <table className="mt-4 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-[#111]">
                <th className="w-8 py-2" aria-label="Separado" />
                <th className="py-2 pr-2 font-extrabold">SKU</th>
                <th className="py-2 pr-2 font-extrabold">Produto</th>
                <th className="py-2 text-right font-extrabold">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.itens.map((i) => (
                <tr key={i.sku} className="break-inside-avoid border-b border-[#bbb] align-top">
                  <td className="py-2"><span aria-hidden="true" className="mt-0.5 inline-block h-5 w-5 border-2 border-[#111]" /></td>
                  <td className="py-2 pr-2 font-mono">{i.sku}</td>
                  <td className="py-2 pr-2">
                    <span className="font-medium">{i.nome}</span>
                    {i.marca && <span> · {i.marca}</span>}
                    <span className="mt-0.5 block text-xs">
                      {i.multiplo_venda > 1 && <>Múltiplo de {i.multiplo_venda} · </>}
                      Pedidos: {i.pedidos.map((p) => `#${p.id_pedido} (${p.quantidade})`).join(', ')}
                    </span>
                  </td>
                  <td className="py-2 text-right text-lg font-extrabold">{i.quantidade_total}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <section className="mt-8 break-inside-avoid">
            <h2 className="mb-2 border-b-2 border-[#111] pb-1 font-extrabold uppercase tracking-wide">Pedidos desta lista</h2>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#111]">
                  <th className="py-1 pr-2">Pedido</th>
                  <th className="py-1 pr-2">Cliente</th>
                  <th className="py-1 pr-2">Data desejada</th>
                  <th className="py-1">Observação</th>
                </tr>
              </thead>
              <tbody>
                {data.pedidos.map((p) => (
                  <tr key={p.id_pedido} className="border-b border-[#ccc] align-top">
                    <td className="py-1 pr-2 font-extrabold">#{p.id_pedido}</td>
                    <td className="py-1 pr-2">{p.cliente}</td>
                    <td className="py-1 pr-2">{formatDateOnly(p.data_entrega_desejada)}</td>
                    <td className="py-1">{p.observacao ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="mt-10 grid gap-6 text-sm sm:grid-cols-2 print:grid-cols-2">
            <p>Separado por: ________________________</p>
            <p>Conferido por: ________________________</p>
          </footer>
        </>
      )}
    </main>
  );
}
