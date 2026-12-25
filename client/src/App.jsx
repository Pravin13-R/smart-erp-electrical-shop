import { Navigate, Route, Routes } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { UsersPage } from './pages/UsersPage.jsx';
import { ProductsPage } from './pages/ProductsPage.jsx';
import { StockMovementsPage } from './pages/StockMovementsPage.jsx';
import { SalesPage } from './pages/SalesPage.jsx';
import { InvoicePrintPage } from './pages/InvoicePrintPage.jsx';
import { PurchasesPage } from './pages/PurchasesPage.jsx';
import { AiAssistantPage } from './pages/AiAssistantPage.jsx';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute, RoleRoute } from './components/ProtectedRoute.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />

          <Route path="products" element={<ProductsPage />} />
          <Route path="stock-movements" element={<StockMovementsPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="sales/:id" element={<InvoicePrintPage />} />

          <Route element={<RoleRoute allowedRoles={['admin', 'manager']} />}>
            <Route path="purchases" element={<PurchasesPage />} />
            <Route path="ai" element={<AiAssistantPage />} />
          </Route>

          <Route element={<RoleRoute allowedRoles={['admin']} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
