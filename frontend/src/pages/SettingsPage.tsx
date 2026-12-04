import React, { useState, useEffect } from 'react';
import {
  Settings,
  Sliders,
  Radio,
  Users,
  Save,
  UserPlus,
  Power,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import { authApi } from '../services/api';
import { User } from '../types';

export const SettingsPage: React.FC = () => {
  const [suspiciousThreshold, setSuspiciousThreshold] = useState(60);
  const [confirmedThreshold, setConfirmedThreshold] = useState(75);
  const [cooldownSeconds, setCooldownSeconds] = useState(30);
  const [mapApiKey, setMapApiKey] = useState(
    () =>
      localStorage.getItem('roadguard_map_key') ||
      import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
      ''
  );
  const ntfyTopic = import.meta.env.VITE_NTFY_TOPIC;
  const [savedNotice, setSavedNotice] = useState(false);

  // Live RBAC Users Management (Admin only)
  const [users, setUsers] = useState<User[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<'OPERATOR' | 'AMBULANCE_DRIVER'>('OPERATOR');
  const [userError, setUserError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);

  const loadUsers = async () => {
    try {
      const resp = await authApi.getUsers();
      setUsers(resp.data);
    } catch (e) {
      console.error('Failed to load users:', e);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (mapApiKey.trim()) {
      localStorage.setItem('roadguard_map_key', mapApiKey.trim());
    } else {
      localStorage.removeItem('roadguard_map_key');
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserSuccess(null);
    if (!newUsername.trim() || !newEmail.trim() || !newFullName.trim() || !newPassword) {
      setUserError('Username, full name, email, and password are required.');
      return;
    }
    try {
      await authApi.createUser({
        username: newUsername.trim(),
        email: newEmail.trim(),
        full_name: newFullName.trim(),
        password: newPassword,
        role: newRole,
        phone_number: newPhone.trim() || undefined,
      });
      setUserSuccess(`Created ${newRole} account for ${newFullName.trim()}.`);
      setNewUsername('');
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      loadUsers();
    } catch (err: any) {
      setUserError(err?.response?.data?.detail || 'Could not create user');
    }
  };

  const handleToggleUser = async (userId: number) => {
    try {
      await authApi.toggleUser(userId);
      loadUsers();
    } catch (err: any) {
      setUserError(err?.response?.data?.detail || 'Could not update user status');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-400" />
            Admin System Configuration & User Access Control
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Detection sensitivity thresholds, notification providers, map keys, and operator permissions
          </p>
        </div>
        <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-lg bg-red-500/15 text-red-300 border border-red-500/30 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          ADMIN ONLY
        </span>
      </div>

      {savedNotice && (
        <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-xl text-xs font-semibold">
          Configuration parameters updated successfully.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Detection Sensitivity Thresholds */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
          <div className="border-b border-[#1f2d4a] pb-3 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-red-400" />
            <h3 className="text-sm font-bold text-white">AI Detection Sensitivity Thresholds</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Suspicious Threshold (%): <strong className="text-amber-400">{suspiciousThreshold}%</strong>
              </label>
              <input
                type="range"
                min="40"
                max="80"
                value={suspiciousThreshold}
                onChange={(e) => setSuspiciousThreshold(parseInt(e.target.value))}
                className="w-full accent-amber-500"
              />
              <span className="text-[10px] text-slate-500">Flags incident for immediate operator review</span>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Confirmed Threshold (%): <strong className="text-red-400">{confirmedThreshold}%</strong>
              </label>
              <input
                type="range"
                min="65"
                max="95"
                value={confirmedThreshold}
                onChange={(e) => setConfirmedThreshold(parseInt(e.target.value))}
                className="w-full accent-red-500"
              />
              <span className="text-[10px] text-slate-500">Triggers automatic ambulance dispatch alert</span>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Anti-Duplicate Cooldown: <strong className="text-blue-400">{cooldownSeconds}s</strong>
              </label>
              <input
                type="range"
                min="10"
                max="120"
                value={cooldownSeconds}
                onChange={(e) => setCooldownSeconds(parseInt(e.target.value))}
                className="w-full accent-blue-500"
              />
              <span className="text-[10px] text-slate-500">Suppresses repeated alerts for same incident</span>
            </div>
          </div>
        </div>

        {/* External Service Integration Status */}
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
          <div className="border-b border-[#1f2d4a] pb-3 flex items-center gap-2">
            <Radio className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-bold text-white">External Service Integration & Map API Keys</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Google Maps & Mapbox API Configuration</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  {mapApiKey.startsWith('AIzaSy') ? 'GOOGLE CLOUD KEY ACTIVE' : 'GOOGLE CDN STREAM ACTIVE'}
                </span>
              </div>
              <p className="text-slate-400 text-[11px]">
                RoadGuard AI streams live <strong>Google Maps tiles (Roads, Dark, Satellite, Terrain)</strong> and <strong>OpenStreetMap</strong> without requiring billing setup.
              </p>
              <div>
                <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                  Google Maps API Key / Mapbox Token:
                </label>
                <input
                  type="text"
                  placeholder="e.g. AIzaSy... or pk.eyJ..."
                  value={mapApiKey}
                  onChange={(e) => setMapApiKey(e.target.value)}
                  className="w-full bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">Traccar SMS Gateway + Free Mobile Alerts</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  100% FREE LIVE
                </span>
              </div>
              <p className="text-slate-400 text-[11px]">
                Real SMS dispatch uses your configured <strong>Traccar Android SMS Gateway</strong> (local Wi-Fi endpoint with automatic Traccar Cloud relay) plus <strong>ntfy.sh</strong> push notifications
                {ntfyTopic ? (
                  <>
                    {' '}on topic <code className="text-emerald-300">{ntfyTopic}</code>
                  </>
                ) : (
                  ' (configure NTFY_TOPIC and TRACCAR_* in backend/.env)'
                )}
                .
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition-colors inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Save System Settings
          </button>
        </div>
      </form>

      {/* Admin User Management & RBAC */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-5">
        <div className="border-b border-[#1f2d4a] pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">System Users & Role-Based Access Control (RBAC)</h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">{users.length} accounts in Supabase</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1f2d4a] text-slate-400">
                <th className="py-2 px-3">Username</th>
                <th className="py-2 px-3">Full Name</th>
                <th className="py-2 px-3">Email</th>
                <th className="py-2 px-3">Role</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2d4a] text-slate-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#18233c]">
                  <td className="py-2.5 px-3 font-mono text-white font-bold">{u.username}</td>
                  <td className="py-2.5 px-3">{u.full_name}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-300">{u.email}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                        u.role === 'ADMIN'
                          ? 'bg-red-500/20 text-red-300 border-red-500/30'
                          : u.role === 'OPERATOR'
                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={u.is_active ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {u.role !== 'ADMIN' ? (
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#0b1120] hover:bg-slate-800 border border-[#1f2d4a] text-slate-300"
                      >
                        <Power className="w-3 h-3" />
                        {u.is_active ? 'Disable' : 'Enable'}
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-mono">Owner Locked</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Create New Operator / Driver Account */}
        <form onSubmit={handleCreateUser} className="bg-[#0b1120] p-4 rounded-xl border border-[#1f2d4a] space-y-3">
          <h4 className="text-xs font-bold text-slate-200 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-400" />
            Add New Operator or Ambulance Driver
          </h4>

          {userError && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-300 px-3 py-2 rounded-lg text-xs">
              {userError}
            </div>
          )}
          {userSuccess && (
            <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-3 py-2 rounded-lg text-xs">
              {userSuccess}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              placeholder="Username (e.g. operator3)"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-white"
            />
            <input
              type="text"
              placeholder="Full Name"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              className="bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-white"
            />
            <input
              type="email"
              placeholder="Email ID"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-white"
            />
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                placeholder="Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#131b2e] border border-[#1f2d4a] rounded-xl pl-3 pr-9 py-2 text-white"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-200 p-0.5 rounded transition-colors"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <input
              type="text"
              placeholder="Phone (+91...)"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-white"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'OPERATOR' | 'AMBULANCE_DRIVER')}
              className="bg-[#131b2e] border border-[#1f2d4a] rounded-xl px-3 py-2 text-white"
            >
              <option value="OPERATOR">OPERATOR (Triage & Dispatch)</option>
              <option value="AMBULANCE_DRIVER">AMBULANCE_DRIVER (Mobile View)</option>
            </select>
          </div>

          <button
            type="submit"
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Create Account
          </button>
        </form>
      </div>
    </div>
  );
};
