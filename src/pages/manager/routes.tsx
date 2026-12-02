import { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

// Cada tela do gestor é um arquivo separado no build (React.lazy): quem só usa a loja não baixa o painel.
// O carregamento aparece pelo <Suspense> do ManagerLayout.
const AbandonedCarts = lazy(() => import('./AbandonedCarts'));
const Campaigns = lazy(() => import('./Campaigns'));
const Cms = lazy(() => import('./Cms'));
const Configuracoes = lazy(() => import('./Configuracoes'));
const Customers = lazy(() => import('./Customers'));
const Imports = lazy(() => import('./Imports'));
const Metrics = lazy(() => import('./Metrics'));
const Orders = lazy(() => import('./Orders'));
const Overview = lazy(() => import('./Overview'));
const Products = lazy(() => import('./Products'));
const SystemHealth = lazy(() => import('./SystemHealth'));
const Team = lazy(() => import('./Team'));
const TeamActivity = lazy(() => import('./TeamActivity'));

// "Equipe" só para quem tem pode_gerenciar_equipe (o back responde 403 para os demais).
function TeamGuard() {
  const { user } = useAuth();
  return user?.pode_gerenciar_equipe ? <Team /> : <Navigate to="/gestor" replace />;
}

export const managerRoutes: RouteObject[] = [
  { index: true, element: <Overview /> },
  { path: 'pedidos', element: <Orders /> },
  { path: 'produtos', element: <Products /> },
  { path: 'importacao', element: <Imports /> },
  { path: 'clientes', element: <Customers /> },
  { path: 'carrinhos', element: <AbandonedCarts /> },
  { path: 'cms', element: <Cms /> },
  { path: 'campanhas', element: <Campaigns /> },
  { path: 'metricas', element: <Metrics /> },
  { path: 'equipe', element: <TeamGuard /> },
  { path: 'atividade', element: <TeamActivity /> },
  { path: 'saude', element: <SystemHealth /> },
  { path: 'configuracoes', element: <Configuracoes /> },
  { path: '*', element: <Navigate to="/gestor" replace /> },
];

// Telas de impressão: sem o menu do gestor (só a folha), mas ainda só para a equipe.
const PrintOrder = lazy(() => import('./PrintOrder'));
const PickList = lazy(() => import('./PickList'));

export const managerPrintRoutes: RouteObject[] = [
  { path: 'pedidos/lista-separacao', element: <PickList /> },
  { path: 'pedidos/:id/imprimir', element: <PrintOrder /> },
];
