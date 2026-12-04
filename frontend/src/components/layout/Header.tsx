import React, { useState } from 'react';
import {
  Zap,
  Radio,
  LogOut,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface HeaderProps {
  onSimulateAccident: () => void;
  isSimulating: boolean;
  wsConnected: boolean;
  activeAlertTicker?: string;
}

export const Header: React.FC<HeaderProps> = ({
  onSimulateAccident,
  isSimulating,
  wsConnected,
  activeAlertTicker,
}) => {
  const { user, logout } = useAuth();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const canSimulate = user?.role === 'ADMIN' || user?.role === 'OPERATOR';

  return (
    <header className="h-16 bg-[#0b1120]/95 backdrop-blur-md border-b border-[#1f2d4a] px-6 flex items-center justify-between fixed top-0 right-0 left-64 z-30">
      {/* Left: Active Emergency Alert Ticker */}
      <div className="flex items-center gap-3 overflow-hidden max-w-xl">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono font-semibold uppercase shrink-0">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          ALERT STREAM
        </div>
        <p className="text-xs text-slate-300 font-medium truncate">
          {activeAlertTicker ||
            'System active: Monitoring CCTV feeds across Mumbai metropolitan corridors...'}
        </p>
      </div>

      {/* Right Controls: Simulate Accident + Demo Badge + WS + Account Profile */}
      <div className="flex items-center gap-3">
        {canSimulate && (
          <button
            onClick={onSimulateAccident}
            disabled={isSimulating}
            className="relative group flex items-center gap-2 bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white font-bold text-xs uppercase px-4 py-2 rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.45)] transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed border border-red-400/40"
          >
            <Zap className={`w-4 h-4 ${isSimulating ? 'animate-spin' : 'animate-bounce'}`} />
            <span>{isSimulating ? 'SIMULATING...' : 'SIMULATE ACCIDENT'}</span>
          </button>
        )}

        {/* DEMO MODE INDICATOR */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          DEMO MODE
        </div>

        {/* Live WebSocket Indicator */}
        <div
          title={wsConnected ? 'Connected to Real-Time WebSocket' : 'Reconnecting to WebSocket...'}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono ${
            wsConnected
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 ${wsConnected ? 'animate-pulse text-emerald-400' : 'text-slate-500'}`} />
          <span className="font-semibold">{wsConnected ? 'LIVE WS' : 'OFFLINE'}</span>
        </div>

        {/* Authenticated User Profile Menu */}
        <div className="relative">
          <button
            onClick={() => setProfileMenuOpen(!profileMenuOpen)}
            className="flex items-center gap-2 bg-[#131b2e] hover:bg-[#18233c] border border-[#1f2d4a] rounded-xl px-3 py-1.5 text-xs text-slate-200 transition-colors"
          >
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold ${
                user?.role === 'ADMIN'
                  ? 'bg-red-500/20 text-red-400'
                  : 'bg-blue-500/20 text-blue-400'
              }`}
            >
              {user?.full_name?.charAt(0).toUpperCase() || user?.username?.charAt(0).toUpperCase()}
            </div>
            <div className="text-left hidden md:block">
              <span className="block font-semibold leading-tight">{user?.full_name || user?.username}</span>
              <span className="text-[10px] text-slate-400 block leading-tight">
                {user?.role === 'ADMIN' ? 'ADMIN OPERATOR' : user?.role?.replace('_', ' ')}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {profileMenuOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-[#131b2e] border border-[#1f2d4a] rounded-xl shadow-2xl p-3 z-50 text-left space-y-3">
              <div className="border-b border-[#1f2d4a] pb-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{user?.full_name}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${
                      user?.role === 'ADMIN'
                        ? 'bg-red-500/20 text-red-300 border-red-500/40'
                        : 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                    }`}
                  >
                    {user?.role}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono truncate">{user?.email}</p>
                <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 pt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {user?.role === 'ADMIN'
                      ? 'Full Command Center Access'
                      : user?.role === 'OPERATOR'
                      ? 'Incident & Dispatch Operator Access'
                      : 'Ambulance Driver Mobile Access'}
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  setProfileMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center justify-center gap-2 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-300 font-semibold py-2 rounded-lg text-xs transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out / Switch Account
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
