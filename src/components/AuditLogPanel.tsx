import { ShieldCheck } from 'lucide-react';
import { AuditLog } from '../types';

interface AuditLogPanelProps {
  logs: AuditLog[];
}

export function AuditLogPanel({ logs }: AuditLogPanelProps) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B3D2E] dark:text-white">
          Security &amp; Financial Audit Trail
        </h1>
        <p className="text-sm text-[#4F635B] dark:text-[#B4C8BE] mt-1">
          Immutable log of sensitive actions across payments, promotions, and administration.
        </p>
      </div>

      <div className="bg-white dark:bg-[#11241D] border border-[#DDE8E2] dark:border-[#234136] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-[#F2F7F4] dark:bg-[#163026] border-b border-[#DDE8E2] dark:border-[#234136] text-xs font-semibold text-[#4F635B] dark:text-[#B4C8BE]">
              <th className="py-3.5 px-4">Actor</th>
              <th className="py-3.5 px-4">Action</th>
              <th className="py-3.5 px-4">Target</th>
              <th className="py-3.5 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EFEA] dark:divide-[#234136] text-sm">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#163026]/60">
                <td className="py-3.5 px-4">
                  <p className="font-semibold text-[#0B3D2E] dark:text-white">{log.actorName}</p>
                  <p className="text-xs text-[#4F635B] dark:text-[#B4C8BE]">{log.actorEmail}</p>
                </td>
                <td className="py-3.5 px-4 font-mono text-xs font-bold text-[#0F5132] dark:text-[#EBD8A2]">
                  {log.action}
                </td>
                <td className="py-3.5 px-4 font-mono text-xs text-[#3B4E46] dark:text-[#D6E5DD]">
                  {log.target}
                </td>
                <td className="py-3.5 px-4 text-xs text-[#4F635B] dark:text-[#B4C8BE]">
                  {log.details}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {logs.length === 0 && (
          <div className="p-10 text-center text-sm text-[#4F635B] dark:text-[#B4C8BE] flex flex-col items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-[#0F5132]/60 dark:text-[#EBD8A2]/60" />
            <span>No audit events recorded yet. Actions like payments and student promotions appear here automatically.</span>
          </div>
        )}
      </div>
    </div>
  );
}
