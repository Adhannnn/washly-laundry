import React, { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  Shirt,
  Sparkles,
  ShieldCheck,
  Crown,
  KeyRound,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { UserSession } from '../../types';
import { api } from '../../services/api';
import { storage } from '../../services/storage';

interface LoginPageProps {
  onLoginSuccess: (session: UserSession) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMessage('Username dan password wajib diisi.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      // 1. Try online login to PostgreSQL backend
      const res = await api.login(username.trim(), password);
      storage.saveUserSession(res.user, rememberMe);
      onLoginSuccess(res.user);
    } catch (err: any) {
      console.warn('Backend login failed, checking offline demo credentials:', err.message);

      // 2. Offline Fallback Credentials (allows POS to operate even if internet/backend drops)
      const cleanU = username.trim().toLowerCase();
      if (cleanU === 'admin' && password === 'washly123') {
        const fallbackSession: UserSession = {
          id: 'usr-admin-offline',
          username: 'admin',
          name: 'Owner Washly (Offline)',
          role: 'owner',
          token: 'offline-owner-token',
        };
        storage.saveUserSession(fallbackSession, rememberMe);
        onLoginSuccess(fallbackSession);
        return;
      }

      if (cleanU === 'kasir' && password === 'kasir123') {
        const fallbackSession: UserSession = {
          id: 'usr-kasir-offline',
          username: 'kasir',
          name: 'Kasir Outlet (Offline)',
          role: 'cashier',
          token: 'offline-cashier-token',
        };
        storage.saveUserSession(fallbackSession, rememberMe);
        onLoginSuccess(fallbackSession);
        return;
      }

      setErrorMessage(
        err.message || 'Username atau password salah. Periksa kembali data login Anda.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (role: 'owner' | 'cashier') => {
    if (role === 'owner') {
      setUsername('admin');
      setPassword('washly123');
    } else {
      setUsername('kasir');
      setPassword('kasir123');
    }
    setErrorMessage(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-950 flex flex-col items-center justify-center p-4 antialiased">
      {/* Background Decorative Rings */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Logo & Branding Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 text-white shadow-xl shadow-cyan-500/20 mb-4 border border-cyan-400/30">
            <Shirt className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center justify-center gap-2">
            Washly Laundry
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Smart POS & Dashboard Manajemen Terintegrasi
          </p>
        </div>

        {/* Card Form */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/80 p-8">
          <div className="mb-6">
            <h2 className="text-lg font-bold text-slate-800">Masuk ke Akun Anda</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Silakan login untuk mengakses kasir dan data operasional
            </p>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-700 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="admin atau kasir"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:bg-white text-slate-800 transition-all font-medium"
                  required
                  autoFocus
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:bg-white text-slate-800 transition-all font-medium"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 w-4 h-4"
                />
                <span className="text-xs text-slate-600 font-medium">Ingat Saya</span>
              </label>

              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Tersandi Aman
              </span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white font-semibold text-sm shadow-md shadow-cyan-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-70 mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memverifikasi...
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  Masuk ke Dashboard
                </>
              )}
            </button>
          </form>

          {/* Quick Login / Demo Helper */}
          <div className="mt-6 pt-6 border-t border-slate-100">
            <p className="text-[11px] font-semibold text-slate-400 text-center uppercase tracking-wider mb-3">
              Akun Default (Klik Cepat)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleQuickLogin('owner')}
                className="p-2.5 rounded-xl border border-purple-200 bg-purple-50/60 hover:bg-purple-100/70 text-left transition-colors flex items-center gap-2"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-purple-900 leading-tight">👑 Owner</p>
                  <p className="text-[10px] text-purple-600">Akses Penuh</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('cashier')}
                className="p-2.5 rounded-xl border border-cyan-200 bg-cyan-50/60 hover:bg-cyan-100/70 text-left transition-colors flex items-center gap-2"
              >
                <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-cyan-900 leading-tight">👤 Kasir</p>
                  <p className="text-[10px] text-cyan-600">POS & Cucian</p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="text-xs text-slate-500 text-center mt-6">
          © 2026 Washly Laundry System. Hak cipta dilindungi.
        </p>
      </div>
    </div>
  );
};
