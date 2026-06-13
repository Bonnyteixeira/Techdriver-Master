import React, { useState } from 'react';
import { LayoutDashboard, Car, Users, DollarSign } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Corridas from './pages/Corridas';
import Motoristas from './pages/Motoristas';
import Financeiro from './pages/Financeiro';
import { useAuth } from '../../contexts/AuthContext';

type Tab = 'dashboard' | 'corridas' | 'motoristas' | 'financeiro';

const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { id: 'corridas', label: 'Corridas', icon: <Car size={16} /> },
  { id: 'motoristas', label: 'Motoristas', icon: <Users size={16} /> },
  { id: 'financeiro', label: 'Financeiro', icon: <DollarSign size={16} /> },
];

const PortalFranqueado: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const { user } = useAuth();

  const tenantId = user?.tenantId ?? '';

  if (!tenantId) {
    return (
      <div className="p-8 text-white">
        <p className="text-neutral-400">Usuário sem tenant associado.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-white">
      <div className="border-b border-neutral-800 px-8">
        <nav className="flex gap-1">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'dashboard' && <Dashboard tenantId={tenantId} />}
      {activeTab === 'corridas' && <Corridas tenantId={tenantId} />}
      {activeTab === 'motoristas' && <Motoristas tenantId={tenantId} />}
      {activeTab === 'financeiro' && <Financeiro tenantId={tenantId} />}
    </div>
  );
};

export default PortalFranqueado;
