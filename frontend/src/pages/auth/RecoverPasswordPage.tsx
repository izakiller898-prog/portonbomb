import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';

export const RecoverPasswordPage: React.FC = () => {
  const { resetPasswordForEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    const { error } = await resetPasswordForEmail(email);
    setLoading(false);

    if (error) {
      setErrorMessage(error.message);
    } else {
      setSubmitted(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-4 text-[#593412]">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-elevated border border-[#EFE2D6] p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8C4400] to-[#593412] flex items-center justify-center text-[#FFE5CC] shadow-md mb-3">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 20V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v15" />
              <path d="M9 10v6" />
              <path d="M15 10v6" />
              <path d="M4 12h16" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-[#593412]">Recuperación de Contraseña</h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Ingrese su correo corporativo para recibir las instrucciones seguras
          </p>
        </div>

        {submitted ? (
          <div className="p-5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-bold">Correo de recuperación enviado</p>
            <p className="text-xs text-emerald-700 leading-relaxed">
              Si existe una cuenta asociada a <strong>{email}</strong>, recibirá un enlace seguro para restablecer su contraseña.
            </p>
            <Link
              to="/login"
              className="inline-block mt-3 text-xs font-bold text-emerald-800 underline hover:text-emerald-900"
            >
              Volver a Iniciar Sesión
            </Link>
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
                Correo Electrónico Registrado
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#A89280] absolute left-3.5 top-3.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@empresa.cl"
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
                  Enviando enlace...
                </>
              ) : (
                'Enviar Enlace de Recuperación'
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
