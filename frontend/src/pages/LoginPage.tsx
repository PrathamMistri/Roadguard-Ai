import React, { useState } from 'react';
import {
  ShieldAlert,
  Lock,
  Mail,
  LogIn,
  Loader2,
  UserCheck,
  Ambulance,
  User as UserIcon,
  UserPlus,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration fields (Name, Email, Password, Role = Operator or Driver)
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regRole, setRegRole] = useState<'OPERATOR' | 'AMBULANCE_DRIVER'>('OPERATOR');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError('Please enter both email/username and password.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const res = await login(identifier, password);
    setIsSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Authentication failed');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !regEmail.trim() || !regPassword) {
      setError('Please enter your name, email, and password.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    const res = await register({
      full_name: fullName.trim(),
      email: regEmail.trim(),
      password: regPassword,
      role: regRole,
    });
    setIsSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Registration failed');
    }
  };

  const handleDemoLogin = async (username: string) => {
    setError(null);
    setIsSubmitting(true);
    const res = await login(username, 'RoadGuard@2026');
    setIsSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Demo login failed. Ensure backend server is running.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#131b2e] border border-[#1f2d4a] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-6 bg-[#090d16] border-b border-[#1f2d4a] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-[0_0_20px_rgba(239,68,68,0.4)]">
            <ShieldAlert className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-wider font-mono">
              ROADGUARD<span className="text-red-500">.AI</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              Emergency Command & AI Accident Detection Portal
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Sign In / Register Switcher */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#0b1120] p-1 rounded-xl border border-[#1f2d4a]">
            <button
              type="button"
              onClick={() => {
                setMode('LOGIN');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                mode === 'LOGIN'
                  ? 'bg-red-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('REGISTER');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                mode === 'REGISTER'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Register Staff
            </button>
          </div>

          {mode === 'LOGIN' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Email ID or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter email or username"
                    autoComplete="username"
                    className="w-full bg-[#0b1120] border border-[#1f2d4a] focus:border-red-500/60 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full bg-[#0b1120] border border-[#1f2d4a] focus:border-red-500/60 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 p-0.5 rounded transition-colors"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs px-3.5 py-2.5 rounded-xl font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 disabled:opacity-50 text-white font-bold py-2.5 rounded-xl text-xs shadow-lg transition-all"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                {isSubmitting ? 'Authenticating...' : 'Sign In to Command Center'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Select Role
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegRole('OPERATOR')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      regRole === 'OPERATOR'
                        ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                        : 'bg-[#0b1120] border-[#1f2d4a] text-slate-400 hover:text-white'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                    Operator
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegRole('AMBULANCE_DRIVER')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      regRole === 'AMBULANCE_DRIVER'
                        ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                        : 'bg-[#0b1120] border-[#1f2d4a] text-slate-400 hover:text-white'
                    }`}
                  >
                    <Ambulance className="w-3.5 h-3.5 text-emerald-400" />
                    Driver
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full bg-[#0b1120] border border-[#1f2d4a] focus:border-blue-500/60 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Email ID
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#0b1120] border border-[#1f2d4a] focus:border-blue-500/60 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-[#0b1120] border border-[#1f2d4a] focus:border-blue-500/60 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword(!showRegPassword)}
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 p-0.5 rounded transition-colors"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="bg-red-500/15 border border-red-500/40 text-red-300 text-xs px-3.5 py-2.5 rounded-xl font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600 disabled:opacity-50 text-white font-bold py-2.5 rounded-xl text-xs shadow-lg transition-all"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                {isSubmitting
                  ? 'Creating Account...'
                  : `Register & Sign In as ${regRole === 'OPERATOR' ? 'Operator' : 'Driver'}`}
              </button>
            </form>
          )}

          {/* Restricted Staff Quick Access (Operators & Drivers only - Admin requires owner credentials) */}
          <div className="pt-4 border-t border-[#1f2d4a] space-y-2.5">
            <p className="text-[11px] text-slate-400 text-center">
              Quick Demo Access (Restricted Roles Only)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleDemoLogin('operator')}
                className="flex items-center justify-center gap-1.5 bg-[#0b1120] hover:bg-[#18233c] border border-[#1f2d4a] text-slate-200 py-2 px-3 rounded-xl text-xs font-semibold transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                Demo Operator
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleDemoLogin('driver')}
                className="flex items-center justify-center gap-1.5 bg-[#0b1120] hover:bg-[#18233c] border border-[#1f2d4a] text-slate-200 py-2 px-3 rounded-xl text-xs font-semibold transition-colors"
              >
                <Ambulance className="w-3.5 h-3.5 text-emerald-400" />
                Demo Driver
              </button>
            </div>
            <p className="text-[10px] text-slate-500 text-center">
              Admin Operator access requires authorized administrator credentials and cannot be registered here.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
