import React, { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  Crown,
  KeyRound,
  AlertCircle,
  Loader2,
  Search,
} from 'lucide-react';
import { UserSession } from '../../types';
import { api } from '../../services/api';
import { storage } from '../../services/storage';

interface LoginPageProps {
  onLoginSuccess: (session: UserSession) => void;
  onOpenTracking?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess, onOpenTracking }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMessage('Username dan kata sandi wajib diisi.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await api.login(username.trim(), password);
      storage.saveUserSession(res.user, rememberMe);
      onLoginSuccess(res.user);
    } catch (err: any) {
      setErrorMessage(
        err.message || 'Username atau kata sandi salah. Periksa kembali data login Anda.'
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
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center p-4 antialiased">
      <div className="w-full max-w-sm">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <img
            src="/logo/logowashly.jpg"
            alt="Washly Laundry"
            className="h-16 w-auto object-contain mx-auto mb-3 rounded-lg border border-slate-200"
          />
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Washly Laundry POS
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Masuk untuk mengakses sistem kasir & operasional
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-6 sm:p-7">
          {/* Error Banner */}
          {errorMessage && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="admin atau kasir"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700 font-medium"
                  required
                  autoFocus
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700 font-medium"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 w-3.5 h-3.5"
                />
                <span className="text-xs text-slate-600">Ingat sesi saya</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60 mt-1 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-1"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Masuk ke Dashboard</span>
                </>
              )}
            </button>
          </form>

          {/* Quick Demo Login */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <p className="text-[10px] font-bold text-slate-400 text-center uppercase tracking-wider mb-2">
              Akun Bawaan (Klik Cepat)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('owner')}
                className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition-colors flex items-center gap-2"
              >
                <div className="w-6 h-6 rounded bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                  <Crown className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 leading-tight">Owner</p>
                  <p className="text-[10px] text-slate-400 leading-tight">Admin</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleQuickLogin('cashier')}
                className="p-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition-colors flex items-center gap-2"
              >
                <div className="w-6 h-6 rounded bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                  <User className="w-3.5 h-3.5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800 leading-tight">Kasir</p>
                  <p className="text-[10px] text-slate-400 leading-tight">POS</p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Customer Tracking Shortcut (No login required) */}
        {onOpenTracking && (
          <div className="mt-4 p-4 bg-white rounded-xl border border-slate-200 text-center shadow-xs space-y-2">
            <p className="text-xs text-slate-500 font-medium">
              Pelanggan ingin cek progres cucian?
            </p>
            <button
              type="button"
              onClick={onOpenTracking}
              className="w-full py-2.5 px-3 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-teal-700" />
              <span>Lacak Status Cucian (Tanpa Login)</span>
            </button>
          </div>
        )}

        {/* Footer */}
        <p className="text-[11px] text-slate-400 text-center mt-5">
          Washly Laundry System &bull; Versi 2026
        </p>
      </div>
    </div>
  );
};