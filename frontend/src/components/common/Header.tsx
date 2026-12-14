import React, { useState } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import {
  LayoutDashboard,
  Bell,
  Cpu,
  LineChart,
  ClipboardList,
  Building2,
  Users,
  History,
  Settings,
  ShieldCheck,
  Volume2,
  VolumeX,
  Radio,
  LogOut,
  Zap,
  User as UserIcon,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';

interface HeaderProps {
  onOpenSimulator: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSimulator }) => {
  const { user, signOut, isDemoMode, switchDemoRole } = useAuth();
  const { status, soundEnabled, setSoundEnabled } = useRealtime();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const isAdmin = user?.role === 'admin';
  const isAuditor = user?.role === 'auditor';

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Administrador';
      case 'technician':
        return 'Técnico';
      case 'auditor':
        return 'Auditor';
      default:
        return role;
    }
  };

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/alerts', label: 'Alertas', icon: Bell },
    { to: '/gates', label: 'Portones', icon: ShieldCheck },
    { to: '/devices', label: 'Dispositivos', icon: Cpu },
    { to: '/telemetry', label: 'Telemetría', icon: LineChart },
    { to: '/work-orders', label: 'Órdenes', icon: ClipboardList },
    { to: '/sites', label: 'Sedes', icon: Building2 },
    ...(isAdmin ? [{ to: '/users', label: 'Usuarios', icon: Users }] : []),
    ...(isAdmin || isAuditor ? [{ to: '/audit', label: 'Auditoría', icon: History }] : []),
    { to: '/settings', label: 'Configuración', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#EFE2D6] shadow-[0_2px_12px_rgba(89,52,18,0.04)]">
      {/* Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left: Brand Identity */}
          <div className="flex items-center space-x-3">
            <button
              onClick={() => navigate('/')}
              className="flex items-center space-x-2.5 group focus:outline-none"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8C4400] to-[#593412] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
                {/* Custom Gate / IoT Icon */}
                <svg
                  className="w-5 h-5 text-[#FFE5CC]"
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
                  <circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" />
                </svg>
              </div>
              <div className="flex flex-col text-left">
                <span className="text-xl font-black tracking-tight text-[#593412] leading-none">
                  porton<span className="text-[#8C4400]">bomb</span>
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F2A761] leading-tight mt-0.5">
                  Monitoreo IoT
                </span>
              </div>
            </button>

            {/* Company Badge */}
            {user?.company_name && (
              <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FFE5CC]/50 text-[#593412] border border-[#FFCA99]/60 ml-2">
                {user.company_name}
              </span>
            )}
          </div>

          {/* Center / Navigation Links (Desktop) */}
          <nav className="hidden lg:flex items-center space-x-1 xl:space-x-1.5 overflow-x-auto py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={`flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#FFE5CC] text-[#8C4400] font-bold shadow-sm'
                      : 'text-[#593412]/80 hover:text-[#593412] hover:bg-[#FFE5CC]/40'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 mr-1.5 ${isActive ? 'text-[#8C4400]' : 'text-[#8C4400]/70'}`} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right: Controls & User Profile */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* Realtime Status Indicator */}
            <div
              className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs bg-[#FFFDFB] border border-[#EFE2D6]"
              title={`Estado conexión Realtime: ${status}`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  status === 'connected'
                    ? 'bg-emerald-500 animate-pulse'
                    : status === 'connecting'
                    ? 'bg-[#F2A761] animate-ping'
                    : 'bg-[#A89280]'
                }`}
              />
              <Radio className="w-3.5 h-3.5 text-[#8C4400]" />
              <span className="text-[#593412] text-[11px] font-medium hidden md:inline">
                {status === 'connected' ? 'En Vivo' : status === 'connecting' ? 'Reconectando...' : 'Desconectado'}
              </span>
            </div>

            {/* Sound Toggle */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2 rounded-lg border transition ${
                soundEnabled
                  ? 'bg-[#FFE5CC] border-[#FFCA99] text-[#8C4400]'
                  : 'bg-white border-[#EFE2D6] text-[#A89280] hover:text-[#593412]'
              }`}
              title={soundEnabled ? 'Avisos sonoros activados' : 'Avisos sonoros silenciados (activar)'}
              aria-label="Alternar avisos sonoros"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* ESP32 Simulator Launcher */}
            <button
              onClick={onOpenSimulator}
              className="inline-flex items-center px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FFE5CC]/80 border border-[#FFCA99] text-[#8C4400] hover:bg-[#FFE5CC] transition shadow-sm"
              title="Abrir simulador de eventos ESP32"
            >
              <Zap className="w-3.5 h-3.5 mr-1 text-[#8C4400]" />
              <span className="hidden sm:inline">Simulador ESP32</span>
            </button>

            {/* User Profile Pill & Dropdown */}
            <div className="relative">
              <button
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="flex items-center space-x-2 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-[#EFE2D6] hover:bg-[#FFE5CC]/30 transition"
              >
                <div className="w-7 h-7 rounded-full bg-[#FFE5CC] text-[#8C4400] flex items-center justify-center font-bold text-xs">
                  {user?.first_name ? user.first_name[0] : <UserIcon className="w-3.5 h-3.5" />}
                </div>
                <div className="hidden md:flex flex-col text-left">
                  <span className="text-xs font-bold text-[#593412] leading-none">
                    {user ? `${user.first_name} ${user.last_name}` : 'Usuario'}
                  </span>
                  <span className="text-[10px] text-[#8C4400] font-semibold leading-none mt-0.5">
                    {user ? getRoleLabel(user.role) : ''}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#593412]/60 hidden md:inline" />
              </button>

              {/* Dropdown Menu */}
              {userDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setUserDropdownOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-elevated border border-[#EFE2D6] p-2 z-40 text-xs">
                    <div className="px-3 py-2 border-b border-[#EFE2D6]/60">
                      <div className="font-bold text-[#593412]">
                        {user ? `${user.first_name} ${user.last_name}` : 'Usuario'}
                      </div>
                      <div className="text-[11px] text-[#8C7B70] truncate">{user?.email}</div>
                      <div className="mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-[#FFE5CC] text-[#8C4400]">
                        {user ? getRoleLabel(user.role) : ''}
                      </div>
                    </div>

                    {/* Role switcher for demo testing */}
                    {isDemoMode && (
                      <div className="py-2 border-b border-[#EFE2D6]/60">
                        <div className="px-3 text-[10px] uppercase font-bold text-[#A89280] mb-1">
                          Cambiar Rol (Demo)
                        </div>
                        <div className="grid grid-cols-3 gap-1 px-2">
                          <button
                            onClick={() => {
                              switchDemoRole('admin');
                              setUserDropdownOpen(false);
                            }}
                            className={`px-1.5 py-1 rounded text-[11px] font-semibold text-center ${
                              user?.role === 'admin' ? 'bg-[#8C4400] text-white' : 'bg-[#FFFDFB] text-[#593412] hover:bg-[#FFE5CC]'
                            }`}
                          >
                            Admin
                          </button>
                          <button
                            onClick={() => {
                              switchDemoRole('technician');
                              setUserDropdownOpen(false);
                            }}
                            className={`px-1.5 py-1 rounded text-[11px] font-semibold text-center ${
                              user?.role === 'technician' ? 'bg-[#8C4400] text-white' : 'bg-[#FFFDFB] text-[#593412] hover:bg-[#FFE5CC]'
                            }`}
                          >
                            Técnico
                          </button>
                          <button
                            onClick={() => {
                              switchDemoRole('auditor');
                              setUserDropdownOpen(false);
                            }}
                            className={`px-1.5 py-1 rounded text-[11px] font-semibold text-center ${
                              user?.role === 'auditor' ? 'bg-[#8C4400] text-white' : 'bg-[#FFFDFB] text-[#593412] hover:bg-[#FFE5CC]'
                            }`}
                          >
                            Auditor
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-1">
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          signOut();
                        }}
                        className="w-full flex items-center px-3 py-2 rounded-lg text-red-700 hover:bg-red-50 transition font-medium"
                      >
                        <LogOut className="w-3.5 h-3.5 mr-2" />
                        Cerrar Sesión
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg border border-[#EFE2D6] text-[#593412] hover:bg-[#FFE5CC]/40 transition"
              aria-label="Abrir menú de navegación"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer / Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#EFE2D6] bg-white px-4 pt-3 pb-4 space-y-1 shadow-lg animate-in slide-in-from-top-2 duration-150">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[#FFE5CC] text-[#8C4400] font-bold'
                    : 'text-[#593412] hover:bg-[#FFE5CC]/30'
                }`}
              >
                <Icon className={`w-4 h-4 mr-3 ${isActive ? 'text-[#8C4400]' : 'text-[#8C4400]/70'}`} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          <div className="pt-2 border-t border-[#EFE2D6] flex items-center justify-between">
            <span className="text-xs text-[#593412] font-medium">Estado: {status}</span>
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                signOut();
              }}
              className="text-xs font-semibold text-red-700 hover:underline flex items-center"
            >
              <LogOut className="w-3.5 h-3.5 mr-1" />
              Salir
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
