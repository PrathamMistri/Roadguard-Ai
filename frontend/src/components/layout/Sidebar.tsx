import React from 'react';
import {
  LayoutDashboard,
  Video,
  AlertTriangle,
  Ambulance,
  Bell,
  BarChart3,
  Settings,
  ShieldAlert,
  Activity,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  activeIncidentsCount: number;
  availableAmbulancesCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  activeIncidentsCount,
  availableAmbulancesCount,
}) => {
  const { user } = useAuth();

  const role = user?.role || 'OPERATOR';

  const allNavigation = [
    { id: 'dashboard', name: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'OPERATOR', 'AMBULANCE_DRIVER'] },
    { id: 'detection', name: 'Live Detection', icon: Video, badge: 'AI', roles: ['ADMIN', 'OPERATOR'] },
    {
      id: 'accidents',
      name: 'Accidents',
      icon: AlertTriangle,
      badge: activeIncidentsCount > 0 ? `${activeIncidentsCount}` : undefined,
      badgeColor: 'bg-red-500 text-white',
      roles: ['ADMIN', 'OPERATOR'],
    },
    {
      id: 'ambulances',
      name: role === 'AMBULANCE_DRIVER' ? 'My Dispatch' : 'Ambulances',
      icon: Ambulance,
      badge: `${availableAmbulancesCount} avail`,
      badgeColor: 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30',
      roles: ['ADMIN', 'OPERATOR', 'AMBULANCE_DRIVER'],
    },
    { id: 'alerts', name: 'Emergency Alerts', icon: Bell, roles: ['ADMIN', 'OPERATOR'] },
    { id: 'analytics', name: 'Analytics', icon: BarChart3, roles: ['ADMIN'] },
    { id: 'settings', name: 'Settings', icon: Settings, roles: ['ADMIN'] },
  ];

  const navigation = allNavigation.filter((item) => item.roles.includes(role));

  return (
    <aside className="w-64 bg-[#090d16] border-r border-[#1f2d4a] flex flex-col justify-between h-screen fixed left-0 top-0 z-40 select-none">
      <div>
        {/* Brand Header */}
        <div className="p-5 border-b border-[#1f2d4a] flex items-center gap-3 bg-[#0b1120]">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-[0_0_15px_rgba(239,68,68,0.4)]">
            <ShieldAlert className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-white tracking-wider font-mono">
              ROADGUARD<span className="text-red-500">.AI</span>
            </h1>
            <p className="text-[10px] uppercase tracking-widest text-slate-400 font-medium">
              Emergency Command
            </p>
          </div>
        </div>

        {/* Current Operator Role Banner */}
        <div className="px-4 py-3 bg-[#0f172a] border-b border-[#1f2d4a] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs text-slate-300 font-medium truncate max-w-[130px]">
              {user?.full_name || 'Operator'}
            </span>
          </div>
          <span className="text-[10px] font-mono uppercase bg-slate-800 text-blue-400 px-2 py-0.5 rounded border border-slate-700 font-bold">
            {user?.role?.replace('_', ' ') || 'OPERATOR'}
          </span>
        </div>

        {/* Navigation Items */}
        <nav className="p-3 space-y-1 mt-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-red-500/15 text-white border border-red-500/40 shadow-[0_0_12px_rgba(239,68,68,0.15)]'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#131b2e]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-red-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                      item.badgeColor || 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* System Telemetry Footer */}
      <div className="p-4 border-t border-[#1f2d4a] bg-[#0b1120] text-xs text-slate-400 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="text-[11px] text-slate-300">Mumbai Grid</span>
          </div>
          <span className="text-[10px] font-mono text-emerald-400">100% ONLINE</span>
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
          <span>AI Vision: YOLOv8</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </aside>
  );
};
