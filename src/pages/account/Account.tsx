import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationsContext';
import Addresses from './Addresses';
import MyOrderDetail from './MyOrderDetail';
import MyOrders from './MyOrders';
import Notifications from './Notifications';
import Password from './Password';
import Profile from './Profile';

const tabs = [
  { to: 'pedidos', label: 'Meus pedidos' },
  { to: 'notificacoes', label: 'Notificações' },
  { to: 'perfil', label: 'Perfil' },
  { to: 'enderecos', label: 'Endereços' },
  { to: 'senha', label: 'Senha' },
];

export default function Account() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { naoLidas } = useNotifications();
  return (
    <section className="mx-auto max-w-5xl px-5 py-12">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">Minha conta</h2>
          <p className="text-muted">Olá, {user?.nome}.</p>
        </div>
        <button onClick={() => { logout(); navigate('/'); }} className="rounded-cta bg-white px-5 py-2 font-extrabold text-accent ring-1 ring-black/10 hover:bg-accent/5">
          Sair
        </button>
      </div>
      <nav aria-label="Minha conta" className="sem-barra mb-6 flex gap-1 overflow-x-auto overflow-y-hidden rounded-card bg-white p-1.5">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to}
            className={({ isActive }) => `flex min-h-11 items-center gap-2 whitespace-nowrap rounded-box px-4 py-2 font-medium md:min-h-0 ${isActive ? 'bg-brand text-white' : 'hover:bg-surface'}`}>
            {t.label}
            {t.to === 'notificacoes' && naoLidas > 0 && (
              <span role="img" aria-label={`${naoLidas} não lidas`} className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-extrabold text-white">
                {naoLidas > 99 ? '99+' : naoLidas}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="pedidos" replace />} />
        <Route path="pedidos" element={<MyOrders />} />
        <Route path="pedidos/:id" element={<MyOrderDetail />} />
        <Route path="notificacoes" element={<Notifications />} />
        <Route path="perfil" element={<Profile />} />
        <Route path="enderecos" element={<Addresses />} />
        <Route path="senha" element={<Password />} />
        <Route path="*" element={<Navigate to="pedidos" replace />} />
      </Routes>
    </section>
  );
}
