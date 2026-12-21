import { useMemo, useState } from 'react';
import { BookMarked, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteLibraryBook, saveLibraryBook } from '../lib/db';
import { LibraryBook, Student } from '../types';

interface LibraryPanelProps {
  books: LibraryBook[];
  students: Student[];
  canManage: boolean;
  globalSearch: string;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function LibraryPanel({
  books,
  students,
  canManage,
  globalSearch,
  onRefresh,
  onToast,
}: LibraryPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LibraryBook | null>(null);
  const [form, setForm] = useState({
    title: '',
    author: '',
    isbn: '',
    category: 'Textbook',
    totalCopies: 10,
    availableCopies: 10,
    borrowedByAdmission: '',
    borrowedByName: '',
    dueDate: '',
  });

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        (b.borrowedByAdmission || '').toLowerCase().includes(q),
    );
  }, [books, globalSearch]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      title: '',
      author: '',
      isbn: '',
      category: 'Textbook',
      totalCopies: 10,
      availableCopies: 10,
      borrowedByAdmission: '',
      borrowedByName: '',
      dueDate: '',
    });
    setModalOpen(true);
  };

  const openEdit = (b: LibraryBook) => {
    setEditing(b);
    setForm({
      title: b.title,
      author: b.author,
      isbn: b.isbn || '',
      category: b.category,
      totalCopies: b.totalCopies,
      availableCopies: b.availableCopies,
      borrowedByAdmission: b.borrowedByAdmission || '',
      borrowedByName: b.borrowedByName || '',
      dueDate: b.dueDate || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const matched = students.find(
      (s) => s.admissionNumber.toUpperCase() === form.borrowedByAdmission.trim().toUpperCase(),
    );
    await saveLibraryBook(
      {
        id: editing?.id || '',
        ...form,
        borrowedByName: matched?.fullName || form.borrowedByName,
      },
      !editing,
    );
    setModalOpen(false);
    await onRefresh();
    onToast(editing ? `Updated "${form.title}".` : `Added "${form.title}" to library.`);
  };

  const totalStock = books.reduce((a, b) => a + b.totalCopies, 0);
  const totalAvailable = books.reduce((a, b) => a + b.availableCopies, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
            Library Catalogue
          </h1>
          <p className="text-sm text-[#4F635B] dark:text-[#B4C8BE] mt-1 tabular-nums">
            {books.length} titles · {totalAvailable} of {totalStock} copies available
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 bg-[#0F5132] hover:bg-[#0B3D2E] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Book
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-[#F2F7F4] dark:bg-[#163026] border-b border-[#DDE8E2] dark:border-[#234136] text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
              <th className="py-3.5 px-4">Title &amp; Author</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4 text-center">Available / Total</th>
              <th className="py-3.5 px-4">Borrower</th>
              {canManage && <th className="py-3.5 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#234136] text-sm">
            {filtered.map((b) => (
              <tr key={b.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#163026]/60">
                <td className="py-3.5 px-4">
                  <p className="font-semibold text-[#0B3D2E] dark:text-white flex items-center gap-2">
                    <BookMarked className="w-4 h-4 text-[#0F5132] dark:text-[#EBD8A2] shrink-0" />
                    {b.title}
                  </p>
                  <p className="text-xs text-[#4F635B] dark:text-[#B4C8BE]">
                    {b.author} {b.isbn ? `· ISBN ${b.isbn}` : ''}
                  </p>
                </td>
                <td className="py-3.5 px-4 text-[#3B4E46] dark:text-[#D6E5DD]">{b.category}</td>
                <td className="py-3.5 px-4 text-center font-bold tabular-nums text-[#0F5132] dark:text-[#86EFAC]">
                  {b.availableCopies} / {b.totalCopies}
                </td>
                <td className="py-3.5 px-4 text-xs text-[#4F635B] dark:text-[#B4C8BE]">
                  {b.borrowedByAdmission ? (
                    <span>
                      <strong className="font-mono text-[#0B3D2E] dark:text-white">
                        {b.borrowedByAdmission}
                      </strong>{' '}
                      {b.borrowedByName || ''} {b.dueDate ? `· Due ${b.dueDate}` : ''}
                    </span>
                  ) : (
                    'None checked out'
                  )}
                </td>
                {canManage && (
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        className="p-2 text-[#0F5132] dark:text-[#86EFAC] hover:bg-[#E5F1EA] dark:hover:bg-[#234136] rounded-lg cursor-pointer"
                        aria-label={`Edit ${b.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteLibraryBook(b.id);
                          await onRefresh();
                          onToast(`Deleted "${b.title}".`);
                        }}
                        className="p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                        aria-label={`Delete ${b.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="p-10 text-center text-sm text-[#4F635B] dark:text-[#B4C8BE]">
            No books recorded in the library yet.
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
                {editing ? 'Edit / Issue Book' : 'Add Library Book'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-2 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">Title *</span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Author *</span>
                <input
                  type="text"
                  required
                  value={form.author}
                  onChange={(e) => setForm({ ...form, author: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Category</span>
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">ISBN</span>
                <input
                  type="text"
                  value={form.isbn}
                  onChange={(e) => setForm({ ...form, isbn: e.target.value })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Total</span>
                <input
                  type="number"
                  min={0}
                  value={form.totalCopies}
                  onChange={(e) => setForm({ ...form, totalCopies: Number(e.target.value) || 0 })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">Available</span>
                <input
                  type="number"
                  min={0}
                  value={form.availableCopies}
                  onChange={(e) => setForm({ ...form, availableCopies: Number(e.target.value) || 0 })}
                  className="w-full h-11 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E6EFEA] dark:border-[#234136]">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Borrower Admission No.</span>
                <input
                  type="text"
                  value={form.borrowedByAdmission}
                  onChange={(e) => setForm({ ...form, borrowedByAdmission: e.target.value })}
                  placeholder="Leave blank if returned"
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">Return Due Date</span>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[#C8D8D0] dark:border-[#2C5043] dark:bg-[#0C1914] text-sm"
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
                Save Book
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
