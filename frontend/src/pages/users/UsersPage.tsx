import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { Modal } from '../../components/common/Modal';
import { Users, UserPlus, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

export const UsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<'admin' | 'technician' | 'auditor'>('technician');
  const [phone, setPhone] = useState('');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => api.users.list(),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      api.users.invite({
        email,
        first_name: firstName,
        last_name: lastName,
        role,
        phone: phone || undefined,
      }),
    onSuccess: () => {
      setIsInviteModalOpen(false);
      setEmail('');
      setFirstName('');
      setLastName('');
      setPhone('');
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err: any) => {
      setInviteError(err.message || 'Error al invitar usuario');
    },
  });

  const changeRoleMutation = useMutation({
    mutationFn: ({ id, newRole }: { id: string; newRole: string }) =>
      api.users.updateRole(id, newRole),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      api.users.updateStatus(id, is_active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  const getRoleBadge = (r: string) => {
    switch (r) {
      case 'admin':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFE5CC] text-[#8C4400] border border-[#FFCA99]">
            👑 Administrador
          </span>
        );
      case 'technician':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF3E8] text-[#F2A761] border border-[#FFCA99]">
            🔧 Técnico
          </span>
        );
      case 'auditor':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFDFB] text-[#593412] border border-[#EFE2D6]">
            📋 Auditor
          </span>
        );
      default:
        return r;
    }
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Administración de Usuarios y Roles
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Control de acceso basado en roles (RBAC) para el personal de supervisión de PortonBomb
          </p>
        </div>

        <button
          onClick={() => {
            setInviteError(null);
            setIsInviteModalOpen(true);
          }}
          className="inline-flex items-center px-4 py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition self-start"
        >
          <UserPlus className="w-4 h-4 mr-1.5" />
          Invitar Nuevo Usuario
        </button>
      </div>

      {isLoading ? (
        <LoadingSpinner message="Cargando usuarios..." />
      ) : (
        <div className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFFDFB] text-[#8C7B70] font-bold border-b border-[#EFE2D6] uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-5">Nombre y Apellido</th>
                  <th className="py-3.5 px-4">Correo Electrónico</th>
                  <th className="py-3.5 px-4">Teléfono</th>
                  <th className="py-3.5 px-4">Rol Asignado</th>
                  <th className="py-3.5 px-3">Estado</th>
                  <th className="py-3.5 px-5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE2D6]">
                {(users || []).map((u: any) => {
                  const isSelf = u.id === user?.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#FFE5CC]/20 transition">
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-[#593412] flex items-center">
                          {u.first_name} {u.last_name}
                          {isSelf && (
                            <span className="ml-2 text-[10px] bg-[#FFE5CC] text-[#8C4400] font-bold px-1.5 py-0.5 rounded-full border border-[#FFCA99]">
                              Tú
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[#8C7B70]">{u.email}</td>

                      <td className="py-3.5 px-4 text-[#8C7B70]">{u.phone || '—'}</td>

                      <td className="py-3.5 px-4">
                        {isSelf ? (
                          getRoleBadge(u.role)
                        ) : (
                          <select
                            value={u.role}
                            onChange={(e) =>
                              changeRoleMutation.mutate({ id: u.id, newRole: e.target.value })
                            }
                            className="px-2.5 py-1 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-xs text-[#593412] font-semibold focus:outline-none focus:ring-1 focus:ring-[#8C4400]"
                          >
                            <option value="admin">Administrador</option>
                            <option value="technician">Técnico</option>
                            <option value="auditor">Auditor</option>
                          </select>
                        )}
                      </td>

                      <td className="py-3.5 px-3">
                        {u.is_active ? (
                          <span className="inline-flex items-center text-emerald-800 font-bold text-[11px] bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-red-800 font-bold text-[11px] bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                            <XCircle className="w-3.5 h-3.5 mr-1 text-red-600" />
                            Desactivado
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        {!isSelf && (
                          <button
                            onClick={() =>
                              toggleStatusMutation.mutate({ id: u.id, is_active: !u.is_active })
                            }
                            className={`px-3 py-1 text-[11px] font-bold rounded-xl border transition shadow-soft ${
                              u.is_active
                                ? 'border-red-200 text-red-700 bg-white hover:bg-red-50'
                                : 'border-emerald-200 text-emerald-700 bg-white hover:bg-emerald-50'
                            }`}
                          >
                            {u.is_active ? 'Desactivar Cuenta' : 'Reactivar'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Invite User Modal */}
      <Modal isOpen={isInviteModalOpen} onClose={() => setIsInviteModalOpen(false)} title="Invitar Nuevo Usuario">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            inviteMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          {inviteError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl font-medium">
              {inviteError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Nombre *</label>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Carlos"
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Apellido *</label>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Mendoza"
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Correo Electrónico *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tecnico@empresa.cl"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Rol Asignado *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as any)}
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              >
                <option value="technician">Técnico (Supervisa portones asignados)</option>
                <option value="admin">Administrador (Gestión total)</option>
                <option value="auditor">Auditor (Solo lectura e historial)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#593412] mb-1.5">Teléfono Móvil</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+56 9 8234 5678"
                className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsInviteModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={inviteMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold flex items-center disabled:opacity-40 shadow-sm"
            >
              {inviteMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Enviar Invitación
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
