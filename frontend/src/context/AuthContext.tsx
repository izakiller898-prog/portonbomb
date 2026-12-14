import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseFrontendConfigured } from '../lib/supabase';

export interface UserProfile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: 'admin' | 'technician' | 'auditor';
  company_id: string;
  company_name?: string;
  is_active: boolean;
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<{ error: Error | null }>;
  switchDemoRole: (role: 'admin' | 'technician' | 'auditor') => void;
  isDemoMode: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEMO_PROFILES: Record<string, UserProfile> = {
  admin: {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    email: 'admin@protec-demo.cl',
    first_name: 'Carlos',
    last_name: 'Mendoza',
    role: 'admin',
    company_id: '11111111-1111-1111-1111-111111111111',
    company_name: 'Industrias Protec Chile SpA',
    is_active: true,
  },
  technician: {
    id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    email: 'tecnico@protec-demo.cl',
    first_name: 'Ana',
    last_name: 'Valenzuela',
    role: 'technician',
    company_id: '11111111-1111-1111-1111-111111111111',
    company_name: 'Industrias Protec Chile SpA',
    is_active: true,
  },
  auditor: {
    id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    email: 'auditor@protec-demo.cl',
    first_name: 'Roberto',
    last_name: 'Soto',
    role: 'auditor',
    company_id: '11111111-1111-1111-1111-111111111111',
    company_name: 'Industrias Protec Chile SpA',
    is_active: true,
  },
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const isDemo = !isSupabaseFrontendConfigured();

  useEffect(() => {
    if (isDemo) {
      // In demo mode without configured Supabase keys, default to admin profile
      const savedRole = (localStorage.getItem('demo_role') as 'admin' | 'technician' | 'auditor') || 'admin';
      setUser(DEMO_PROFILES[savedRole]);
      localStorage.setItem('demo_token', `demo-${savedRole}-token`);
      setLoading(false);
      return;
    }

    // Real Supabase session initialization
    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          await loadUserProfile(session.user.id, session.user.email || '');
        } else {
          setUser(null);
        }
      } catch (err) {
        console.error('Error al inicializar sesión:', err);
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        await loadUserProfile(session.user.id, session.user.email || '');
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [isDemo]);

  const loadUserProfile = async (userId: string, email: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          first_name,
          last_name,
          role,
          company_id,
          is_active,
          company:companies (name)
        `)
        .eq('id', userId)
        .single();

      if (error || !data) {
        console.error('Error cargando perfil:', error);
        setUser(null);
        return;
      }

      if (!data.is_active) {
        await supabase.auth.signOut();
        setUser(null);
        alert('Su cuenta ha sido desactivada por el administrador.');
        return;
      }

      const companyData = Array.isArray(data.company) ? data.company[0] : data.company;

      setUser({
        id: data.id,
        email,
        first_name: data.first_name,
        last_name: data.last_name,
        role: data.role as 'admin' | 'technician' | 'auditor',
        company_id: data.company_id,
        company_name: companyData?.name || 'Empresa Principal',
        is_active: data.is_active,
      });
    } catch (err) {
      console.error('Excepción al cargar perfil de usuario:', err);
      setUser(null);
    }
  };

  const signIn = async (email: string, password: string) => {
    if (isDemo) {
      // In demo mode, sign in matching email or role
      if (email.includes('tecnico')) {
        switchDemoRole('technician');
      } else if (email.includes('auditor')) {
        switchDemoRole('auditor');
      } else {
        switchDemoRole('admin');
      }
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Return clear, user-friendly message without revealing account existence
        return { error: new Error('Correo electrónico o contraseña incorrectos.') };
      }

      if (data.user) {
        await loadUserProfile(data.user.id, data.user.email || '');
      }

      return { error: null };
    } catch (err: any) {
      return { error: new Error(err.message || 'Error de conexión al iniciar sesión.') };
    }
  };

  const signOut = async () => {
    localStorage.removeItem('demo_role');
    localStorage.removeItem('demo_token');
    if (!isDemo) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  const resetPasswordForEmail = async (email: string) => {
    if (isDemo) {
      return { error: null };
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      return { error: null };
    } catch (err: any) {
      return { error: err };
    }
  };

  const switchDemoRole = (role: 'admin' | 'technician' | 'auditor') => {
    localStorage.setItem('demo_role', role);
    localStorage.setItem('demo_token', `demo-${role}-token`);
    setUser(DEMO_PROFILES[role]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signOut,
        resetPasswordForEmail,
        switchDemoRole,
        isDemoMode: isDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider');
  }
  return context;
};

