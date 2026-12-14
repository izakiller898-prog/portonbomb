import React, { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (password.length < 8) {
      setErrorMessage('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'Error al actualizar la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-4 text-[#593412]">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-elevated border border-[#EFE2D6] p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8C4400] to-[#593412] flex items-center justify-center text-[#FFE5CC] shadow-md mb-3">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#593412]">Restablecer Contraseña</h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Ingrese su nueva clave de acceso para su cuenta en PortonBomb
          </p>
        </div>

        {success ? (
          <div className="p-5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold">Contraseña actualizada exitosamente</p>
            <p className="text-xs text-emerald-700 leading-relaxed">
              Ya puede ingresar a la plataforma con su nueva contraseña.
            </p>
            <button
              onClick={() => navigate('/login')}
              className="mt-3 px-4 py-2 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold transition shadow-sm inline-block"
            >
              Ir a Iniciar Sesión
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl font-medium">
                {errorMessage}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#593412] mb-1.5">
                Nueva Contraseña (mínimo 8 caracteres)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/25 focus:border-[#8C4400] transition bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#593412] mb-1.5">
                Confirmar Nueva Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3.5 py-2.5 border border-[#EFE2D6] rounded-xl text-xs text-[#593412] placeholder:text-[#A89280] focus:outline-none focus:ring-2 focus:ring-[#8C4400]/25 focus:border-[#8C4400] transition bg-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold transition shadow-sm flex items-center justify-center disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Actualizando contraseña...
                </>
              ) : (
                'Guardar Nueva Contraseña'
              )}
            </button>

            <div className="text-center pt-2">
              <Link
                to="/login"
                className="inline-flex items-center text-xs font-semibold text-[#8C4400] hover:text-[#733700] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                Volver a Inicio de Sesión
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

