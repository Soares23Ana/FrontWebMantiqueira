import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

/** Telas em que a barra não aparece: o próprio carrinho e o checkout já mostram os itens. */
const ESCONDER_EM = ['/carrinho', '/checkout'];

/**
 * Barra fixa no rodapé, só no celular (some do md em diante), para o cliente logado com itens no carrinho.
 * Quando ela aparece, o botão do WhatsApp sobe para ficar acima dela (ver WhatsAppButton).
 */
export function useMostrarBarraCarrinho(): boolean {
  const { user } = useAuth();
  const { items } = useCart();
  const { pathname } = useLocation();
  return user?.tipo === 'cliente' && items.length > 0 && !ESCONDER_EM.includes(pathname);
}

export default function MobileCartBar() {
  const { items } = useCart();
  const mostrar = useMostrarBarraCarrinho();
  if (!mostrar) return null;
  const n = items.length;
  return (
    <>
      {/* Espaço no fim da página para a barra não cobrir o rodapé. */}
      <div aria-hidden="true" className="h-20 md:hidden" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-white px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:hidden">
      <Link to="/carrinho" className="flex min-h-12 items-center justify-center rounded-cta bg-accent px-5 font-extrabold text-white">
        Ver carrinho ({n} {n === 1 ? 'item' : 'itens'})
      </Link>
      </div>
    </>
  );
}
