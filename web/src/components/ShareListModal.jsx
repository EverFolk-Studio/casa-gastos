import { useState } from 'react';
import { Copy, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import { api } from '../api';

export default function ShareListModal({ activeList, lists = [], currentUserId, onClose, onRefreshAuth }) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [newListName, setNewListName] = useState('');
  const [newListKind, setNewListKind] = useState('casa');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const handleInvite = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api.inviteToList(activeList.id, inviteEmail);
      setMsg(`Invitación enviada a ${inviteEmail}`);
      setInviteEmail('');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api.joinByCode(joinCode);
      setJoinCode('');
      await onRefreshAuth();
      setMsg('Te has unido a la lista compartida.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateList = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await api.createList({ name: newListName, kind: newListKind });
      setNewListName('');
      await onRefreshAuth();
      setMsg('Lista creada.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteList = async (id) => {
    setError('');
    setMsg('');
    try {
      await api.deleteList(id);
      await onRefreshAuth();
      setMsg('Lista eliminada.');
    } catch (err) {
      setError(err.message);
    }
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(activeList.invite_code);
    setMsg(`Código ${activeList.invite_code} copiado`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="soft-card w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0A66C2]" />
            <h3 className="font-bold text-base text-[#0F172A]">Compartir y Listas</h3>
          </div>
          <button onClick={onClose} className="text-[#64748B] hover:text-[#0F172A] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && <p className="text-xs text-[#EF4444] bg-red-50 p-3 rounded-2xl">{error}</p>}
        {msg && <p className="text-xs text-[#0D9488] bg-emerald-50 p-3 rounded-2xl">{msg}</p>}

        {/* Active List Members & Invite */}
        {activeList && (
          <div className="soft-inner p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#64748B]">
                Lista actual: {activeList.owner_id === currentUserId ? activeList.name : `${activeList.name} (de ${activeList.owner_name})`}
              </span>
              <button
                onClick={copyCode}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0A66C2] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Código: {activeList.invite_code}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(activeList.members || []).map((m) => (
                <span key={m.id} className="px-2.5 py-1 rounded-full bg-white text-xs font-semibold text-[#0F172A] shadow-2xs">
                  {m.name}
                </span>
              ))}
            </div>

            <form onSubmit={handleInvite} className="flex gap-2 pt-1">
              <input
                required
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Email de tu pareja o amigo"
                className="flex-1 px-3 py-2 rounded-xl bg-white text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0A66C2] text-white text-xs font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Invitar
              </button>
            </form>
          </div>
        )}

        {/* Manage Your Lists */}
        <div className="soft-inner p-4 space-y-2">
          <div className="text-xs font-bold uppercase text-[#64748B]">Tus listas</div>
          <div className="space-y-1.5">
            {lists.map((l) => {
              const isOwner = l.owner_id === currentUserId;
              return (
                <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-white text-xs">
                  <div>
                    <span className="font-bold text-[#0F172A]">{l.name}</span>{' '}
                    <span className="text-[#64748B]">
                      {isOwner ? '(Tuya)' : `(de ${l.owner_name || 'invitado'})`}
                    </span>
                  </div>
                  {isOwner && lists.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteList(l.id)}
                      className="p-1 text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                      title="Eliminar lista propia"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Join by Code */}
        <form onSubmit={handleJoin} className="soft-inner p-4 space-y-2">
          <label className="block text-xs font-bold uppercase text-[#64748B]">Unirse con código</label>
          <div className="flex gap-2">
            <input
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Ej. A1B2C3D4"
              className="flex-1 px-3 py-2 rounded-xl bg-white text-sm uppercase"
            />
            <button type="submit" className="px-3.5 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold cursor-pointer">
              Unirme
            </button>
          </div>
        </form>

        {/* Create New List */}
        <form onSubmit={handleCreateList} className="soft-inner p-4 space-y-2">
          <label className="block text-xs font-bold uppercase text-[#64748B]">Crear nueva lista</label>
          <div className="flex gap-2">
            <input
              required
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="Nombre (ej. Piso Playa)"
              className="flex-1 px-3 py-2 rounded-xl bg-white text-sm"
            />
            <select
              value={newListKind}
              onChange={(e) => setNewListKind(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-white text-xs"
            >
              <option value="casa">Casa</option>
              <option value="invernadero">Invernadero</option>
              <option value="otro">Otro</option>
            </select>
            <button type="submit" className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Crear
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
