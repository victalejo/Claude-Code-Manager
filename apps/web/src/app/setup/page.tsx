'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function SetupPage() {
  const router = useRouter();
  const [step, setStep] = useState<'user' | 'qr' | 'verify'>('user');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [userId, setUserId] = useState('');
  const [qrCode, setQrCode] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);

  useEffect(() => {
    const checkSetup = async () => {
      try {
        const status = await api.getSetupStatus();
        if (!status.needsSetup) {
          router.replace('/login');
        }
      } catch {
        // Si hay error, continuar con setup
      } finally {
        setCheckingSetup(false);
      }
    };
    checkSetup();
  }, [router]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      return;
    }

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres');
      return;
    }

    setIsLoading(true);

    try {
      const result = await api.createUser(username, password);

      if (!result.success) {
        setError(result.error || 'Error al crear usuario');
        return;
      }

      setUserId(result.userId!);
      setQrCode(result.qrCode!);
      setTotpSecret(result.totpSecret!);
      setStep('qr');
    } catch (err) {
      setError('Error de conexión');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const result = await api.verifySetupTotp(userId, totpCode);

      if (!result.success) {
        setError(result.error || 'Código inválido');
        return;
      }

      router.replace('/');
    } catch (err) {
      setError('Error de conexión');
    } finally {
      setIsLoading(false);
    }
  };

  if (checkingSetup) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-800 rounded-lg shadow-xl p-8">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-bold text-white">Claude Code Manager</h1>
            <p className="text-gray-400 mt-2">
              {step === 'user' && 'Configuración inicial'}
              {step === 'qr' && 'Configura autenticación 2FA'}
              {step === 'verify' && 'Verifica tu código'}
            </p>
          </div>

          {/* Progress indicator */}
          <div className="flex justify-center mb-6">
            <div className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded-full ${step === 'user' ? 'bg-blue-500' : 'bg-green-500'}`} />
              <div className={`w-8 h-0.5 ${step !== 'user' ? 'bg-green-500' : 'bg-gray-600'}`} />
              <div className={`w-3 h-3 rounded-full ${step === 'qr' ? 'bg-blue-500' : step === 'verify' ? 'bg-green-500' : 'bg-gray-600'}`} />
              <div className={`w-8 h-0.5 ${step === 'verify' ? 'bg-blue-500' : 'bg-gray-600'}`} />
              <div className={`w-3 h-3 rounded-full ${step === 'verify' ? 'bg-blue-500' : 'bg-gray-600'}`} />
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/50 rounded-lg text-red-400 text-sm">
              {error}
            </div>
          )}

          {step === 'user' && (
            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-gray-300 mb-1">
                  Usuario
                </label>
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Elige un nombre de usuario"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-300 mb-1">
                  Contraseña
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Mínimo 8 caracteres"
                  required
                  minLength={8}
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-300 mb-1">
                  Confirmar contraseña
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Repite tu contraseña"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white font-medium rounded-lg transition-colors"
              >
                {isLoading ? 'Creando...' : 'Crear usuario'}
              </button>
            </form>
          )}

          {step === 'qr' && (
            <div className="space-y-4">
              <div className="text-center">
                <p className="text-gray-300 mb-4">
                  Escanea este código QR con tu app de autenticación (Google Authenticator, Authy, etc.)
                </p>
                <div className="bg-white p-4 rounded-lg inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrCode} alt="Código QR para 2FA" className="w-48 h-48" />
                </div>
              </div>

              <div className="text-center">
                <p className="text-sm text-gray-400 mb-2">
                  Si no puedes escanear el código, usa esta clave:
                </p>
                <code className="text-xs bg-gray-700 px-3 py-1 rounded text-green-400 select-all">
                  {totpSecret}
                </code>
              </div>

              <button
                onClick={() => setStep('verify')}
                className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors"
              >
                Ya escaneé el código
              </button>
            </div>
          )}

          {step === 'verify' && (
            <form onSubmit={handleVerifyTotp} className="space-y-4">
              <div>
                <label htmlFor="totp" className="block text-sm font-medium text-gray-300 mb-1">
                  Código de verificación
                </label>
                <input
                  id="totp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-2xl tracking-widest"
                  placeholder="000000"
                  required
                  autoFocus
                />
                <p className="mt-2 text-sm text-gray-400">
                  Ingresa el código de 6 dígitos que muestra tu app
                </p>
              </div>

              <button
                type="submit"
                disabled={isLoading || totpCode.length !== 6}
                className="w-full py-2 px-4 bg-green-600 hover:bg-green-700 disabled:bg-green-600/50 text-white font-medium rounded-lg transition-colors"
              >
                {isLoading ? 'Verificando...' : 'Completar configuración'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('qr');
                  setTotpCode('');
                  setError('');
                }}
                className="w-full py-2 px-4 text-gray-400 hover:text-white transition-colors"
              >
                Volver al código QR
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
