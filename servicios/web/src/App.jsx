import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import RequireRole from './components/RequireRole.jsx';
import Cartelera from './pages/Cartelera.jsx';
import EventDetail from './pages/EventDetail.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import MyOrders from './pages/cliente/MyOrders.jsx';
import OrderDetail from './pages/cliente/OrderDetail.jsx';
import MyTickets from './pages/cliente/MyTickets.jsx';
import OrganizerEvents from './pages/organizador/OrganizerEvents.jsx';
import EventForm from './pages/organizador/EventForm.jsx';
import EventSales from './pages/organizador/EventSales.jsx';
import Gate from './pages/portero/Gate.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* Públicas */}
        <Route index element={<Cartelera />} />
        <Route path="eventos/:eventId" element={<EventDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="registro" element={<Register />} />

        {/* Cliente */}
        <Route path="mis-compras" element={<RequireRole roles={['cliente']}><MyOrders /></RequireRole>} />
        <Route path="mis-compras/:orderId" element={<RequireRole roles={['cliente']}><OrderDetail /></RequireRole>} />
        {/* El correo de confirmación enlaza a esta ruta (contrato de notifications) */}
        <Route path="mis-entradas" element={<RequireRole roles={['cliente']}><MyTickets /></RequireRole>} />

        {/* Organizador */}
        <Route path="organizador" element={<RequireRole roles={['organizador']}><OrganizerEvents /></RequireRole>} />
        <Route path="organizador/eventos/nuevo" element={<RequireRole roles={['organizador']}><EventForm /></RequireRole>} />
        <Route path="organizador/eventos/:eventId/editar" element={<RequireRole roles={['organizador']}><EventForm /></RequireRole>} />
        <Route path="organizador/eventos/:eventId/ventas" element={<RequireRole roles={['organizador']}><EventSales /></RequireRole>} />

        {/* Portero */}
        <Route path="porteria" element={<RequireRole roles={['portero']}><Gate /></RequireRole>} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
