import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { LoadingSpinner } from '../../components/common/LoadingSpinner';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';
import { Building2, Plus, Edit, ShieldCheck, MapPin, Loader2 } from 'lucide-react';

export const SitesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<any | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [timezone, setTimezone] = useState('America/Santiago');

  const { data: sites, isLoading } = useQuery({
    queryKey: ['sites'],
    queryFn: () => api.sites.list(),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { name, address, description, timezone };
      if (editingSite) {
        return api.sites.update(editingSite.id, payload);
      }
      return api.sites.create(payload);
    },
    onSuccess: () => {
      setIsModalOpen(false);
      setEditingSite(null);
      setName('');
      setAddress('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['sites'] });
    },
  });

  const handleOpenCreate = () => {
    setEditingSite(null);
    setName('');
    setAddress('');
    setDescription('');
    setTimezone('America/Santiago');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (site: any) => {
    setEditingSite(site);
    setName(site.name);
    setAddress(site.address || '');
    setDescription(site.description || '');
    setTimezone(site.timezone || 'America/Santiago');
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6 text-[#593412]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EFE2D6]">
        <div>
          <h1 className="text-2xl font-black text-[#593412] tracking-tight">
            Sedes y Sucursales
          </h1>
          <p className="text-xs text-[#8C7B70] mt-1">
            Centros logísticos, plantas industriales y edificios corporativos donde se ubican los portones
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center px-4 py-2.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl text-xs font-bold shadow-sm transition self-start"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Nueva Sede
          </button>
        )}
      </div>

      {isLoading ? (
        <LoadingSpinner message="Cargando sedes registradas..." />
      ) : !sites || sites.length === 0 ? (
        <EmptyState
          title="Sin sedes registradas"
          description="Cree una sede para comenzar a registrar portones y vincular nodos ESP32."
          icon={<Building2 className="w-8 h-8 text-[#8C4400]" />}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sites.map((site: any) => (
            <div
              key={site.id}
              className="bg-white rounded-2xl border border-[#EFE2D6] shadow-soft p-5 flex flex-col justify-between space-y-4 hover:border-[#FFCA99] transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-2.5 bg-[#FFE5CC] text-[#8C4400] rounded-xl border border-[#FFCA99]/60">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[#593412] leading-snug">{site.name}</h3>
                      <div className="text-[11px] text-[#8C7B70] font-mono">TZ: {site.timezone}</div>
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      onClick={() => handleOpenEdit(site)}
                      className="p-1.5 text-[#8C7B70] hover:text-[#8C4400] rounded-lg transition"
                      title="Editar sede"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="text-xs text-[#593412] flex items-start space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#8C4400] mt-0.5 flex-shrink-0" />
                  <span>{site.address || 'Sin dirección registrada'}</span>
                </div>

                {site.description && (
                  <p className="text-[11px] text-[#8C7B70] line-clamp-2 bg-[#FFFDFB] p-2.5 rounded-xl border border-[#EFE2D6] leading-relaxed">
                    {site.description}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#EFE2D6] flex items-center justify-between text-xs text-[#593412]">
                <span className="flex items-center font-bold">
                  <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#8C4400]" />
                  {site.gates_count || 0} {site.gates_count === 1 ? 'portón' : 'portones'} instalados
                </span>
                <span className="text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] border border-emerald-200">
                  Operativa
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingSite ? 'Editar Sede' : 'Registrar Nueva Sede'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Nombre de la Sede *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Planta Logística Pudahuel"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Dirección Física</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ej: Camino San Pedro 400, Pudahuel"
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Zona Horaria</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl font-mono text-[#593412]"
            />
          </div>

          <div>
            <label className="block font-bold text-[#593412] mb-1.5">Descripción / Notas</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalle operativo de la sucursal..."
              className="w-full px-3 py-2 bg-[#FFFDFB] border border-[#EFE2D6] rounded-xl text-[#593412]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#EFE2D6]">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-3 py-1.5 border border-[#EFE2D6] rounded-xl text-[#8C7B70] hover:bg-[#FFE5CC]/30 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-4 py-1.5 bg-[#8C4400] hover:bg-[#733700] text-white rounded-xl font-bold flex items-center disabled:opacity-40 shadow-sm"
            >
              {saveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Guardar Sede
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
