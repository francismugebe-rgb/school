import { useMemo, useState } from 'react';
import { AlertTriangle, Package, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteInventoryItem, saveInventoryItem } from '../lib/db';
import { formatUsd } from '../lib/grading';
import { InventoryItem } from '../types';

interface InventoryPanelProps {
  items: InventoryItem[];
  canManage: boolean;
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function InventoryPanel({
  items,
  canManage,
  globalSearch,
  onRefresh,
  onToast,
}: InventoryPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState({
    name: '',
    category: 'uniform' as InventoryItem['category'],
    quantity: 10,
    unitPriceUsd: 15,
    reorderLevel: 5,
  });

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q),
    );
  }, [items, globalSearch]);

  const totalValue = items.reduce((a, i) => a + i.quantity * i.unitPriceUsd, 0);
  const lowStockCount = items.filter((i) => i.quantity <= i.reorderLevel).length;

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', category: 'uniform', quantity: 10, unitPriceUsd: 15, reorderLevel: 5 });
    setModalOpen(true);
  };

  const openEdit = (i: InventoryItem) => {
    setEditing(i);
    setForm({
      name: i.name,
      category: i.category,
      quantity: i.quantity,
      unitPriceUsd: i.unitPriceUsd,
      reorderLevel: i.reorderLevel,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveInventoryItem({ id: editing?.id || '', ...form }, !editing);
    setModalOpen(false);
    await onRefresh();
    onToast(editing ? `Updated ${form.name}.` : `Added ${form.name} to inventory.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
            Inventory, Uniforms &amp; Stationery
          </h1>
          <p className="text-sm text-[#4F635B] dark:text-[#B4C8BE] mt-1 tabular-nums">
            Stock Value: <strong className="text-[#0F5132] dark:text-[#86EFAC]">{formatUsd(totalValue)}</strong> ·{' '}
            {lowStockCount} low-stock alerts
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="bg-[#F2F7F4] dark:bg-[#163026] border-b border-[#DDE8E2] dark:border-[#234136] text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
              <th className="py-3.5 px-4">Item</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4 text-right">Qty</th>
              <th className="py-3.5 px-4 text-right">Unit Price</th>
              <th className="py-3.5 px-4 text-right">Value</th>
              {canManage && <th className="py-3.5 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#234136] text-sm">
            {filtered.map((item) => {
              const isLow = item.quantity <= item.reorderLevel;
              return (
                <tr key={item.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#163026]/60">
                  <td className="py-3.5 px-4 font-semibold text-[#0B3D2E] dark:text-white flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#0F5132] dark:text-[#EBD8A2] shrink-0" />
                    <span>{item.name}</span>
                    {isLow && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#996B0C] dark:text-[#EBD8A2]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Low
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 capitalize text-[#3B4E46] dark:text-[#D6E5DD]">
                    {item.category}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold tabular-nums">{item.quantity}</td>
                  <td className="py-3.5 px-4 text-right tabular-nums">
                    {formatUsd(item.unitPriceUsd)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold tabular-nums text-[#0F5132] dark:text-[#86EFAC]">
                    {formatUsd(item.quantity * item.unitPriceUsd)}
                  </td>
                  {canManage && (
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-2 text-[#0F5132] dark:text-[#86EFAC] hover:bg-[#E5F1EA] dark:hover:bg-[#234136] rounded-lg cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteInventoryItem(item.id);
                            await onRefresh();
                            onToast(`Removed ${item.name}.`);
                          }}
                          className="p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-10 text-center text-sm text-[#4F635B] dark:text-[#B4C8BE]">
            No inventory items added yet.
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white dark:bg-[#11241D] rounded-xl max-w-md w-full p-6 space-y-4 border border-[#DDE8E2] dark:border-[#234136]"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-[#0B3D2E] dark:text-white">
                {editing ? 'Edit Stock Item' : 'Add Inventory Item'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Item Name *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Category</span>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as InventoryItem['category'] })
                }
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              >
                <option value="uniform">Uniforms</option>
                <option value="stationery">Stationery</option>
                <option value="equipment">Equipment</option>
                <option value="sport">Sport Gear</option>
                <option value="other">Other</option>
              </select>
            </label>

            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Quantity</span>
                <input
                  type="number"
                  min={0}
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) || 0 })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">USD Price</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.unitPriceUsd}
                  onChange={(e) => setForm({ ...form, unitPriceUsd: Number(e.target.value) || 0 })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Reorder At</span>
                <input
                  type="number"
                  min={0}
                  value={form.reorderLevel}
                  onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) || 0 })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2.5 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-bold cursor-pointer"
              >
                Save Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
