import { useState } from 'react';
import { api } from '../api';

export default function AuthView({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot antispam
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await api.register({ name, email, password, website });
        onAuthSuccess(res);
      } else if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthSuccess(res);
      } else if (mode === 'forgot') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al solicitar recuperación');
        setInfo(data.message);
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, new_password: password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Token inválido o caducado');
        setInfo(data.message);
        setPassword('');
        setMode('login');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F2F4F8] flex items-center justify-center p-4">
      <div className="soft-card w-full max-w-md p-7 space-y-6">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="CasaGastos" className="w-11 h-11 rounded-2xl shadow-sm" />
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">CasaGastos</h1>
            <p className="text-xs text-[#64748B]">Control compartido de hogar e invernadero</p>
          </div>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F4F8] rounded-2xl">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setInfo(''); }}
              className={`py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Crear cuenta
            </button>
          </div>
        )}

        {error && <p className="text-sm text-[#EF4444] bg-red-50 p-3 rounded-2xl">{error}</p>}
        {info && <p className="text-sm text-[#0D9488] bg-emerald-50 p-3 rounded-2xl">{info}</p>}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Honeypot anti-bots */}
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
          />

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Tu nombre</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Óscar"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F2F4F8] text-sm"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F2F4F8] text-sm"
              />
            </div>
          )}

          {mode === 'reset' && (
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">Código de recuperación</label>
              <input
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Pega el código recibido"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F2F4F8] text-sm"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <div>
              <label className="block text-xs font-medium text-[#64748B] mb-1">
                {mode === 'reset' ? 'Nueva contraseña' : 'Contraseña'}
              </label>
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#F2F4F8] text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-2xl text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            style={{ background: 'linear-gradient(145deg, #0A66C2 0%, #2563EB 100%)' }}
          >
            {loading
              ? 'Procesando...'
              : mode === 'register'
              ? 'Crear cuenta'
              : mode === 'forgot'
              ? 'Enviar código'
              : mode === 'reset'
              ? 'Cambiar contraseña'
              : 'Entrar'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] pt-1">
          {mode === 'login' ? (
            <button type="button" onClick={() => { setMode('forgot'); setError(''); }} className="hover:underline cursor-pointer">
              ¿Olvidaste tu contraseña?
            </button>
          ) : (
            <button type="button" onClick={() => { setMode('login'); setError(''); }} className="hover:underline cursor-pointer">
              Volver a iniciar sesión
            </button>
          )}
          <div className="flex gap-2">
            <a href="https://everfolk-studio.github.io/casa-gastos/privacy.html" target="_blank" rel="noreferrer" className="hover:underline">
              Privacidad
            </a>
            <span>·</span>
            <a href="https://everfolk-studio.github.io/casa-gastos/terms.html" target="_blank" rel="noreferrer" className="hover:underline">
              Términos
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
