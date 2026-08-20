import React, { useState } from 'react';
import { 
  KeyRound, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  XCircle, 
  RefreshCw, 
  Shield, 
  Upload, 
  User, 
  Mail, 
  Phone, 
  ExternalLink,
  Copy,
  Check,
  AlertTriangle
} from 'lucide-react';
import { DiscordToken } from '../types';

interface TokenManagerProps {
  tokens: DiscordToken[];
  onAddToken: (token: string, label?: string) => Promise<void>;
  onRemoveToken: (id: string, token: string) => Promise<void>;
  onCheckToken: (token: string) => Promise<any>;
}

export const TokenManager: React.FC<TokenManagerProps> = ({
  tokens,
  onAddToken,
  onRemoveToken,
  onCheckToken
}) => {
  const [singleToken, setSingleToken] = useState('');
  const [tokenLabel, setTokenLabel] = useState('');
  const [bulkInput, setBulkInput] = useState('');
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<Record<string, any>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleToken.trim()) return;
    setLoading(true);
    try {
      await onAddToken(singleToken.trim(), tokenLabel.trim() || undefined);
      setSingleToken('');
      setTokenLabel('');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkAdd = async () => {
    const lines = bulkInput
      .split('\n')
      .map(l => l.trim())
      .filter(l => l.length > 0 && !l.startsWith('#'));

    if (lines.length === 0) return;
    setLoading(true);
    try {
      for (const line of lines) {
        await onAddToken(line);
      }
      setBulkInput('');
      setIsBulkOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (tokenStr: string, id: string) => {
    setVerifyStatus(prev => ({ ...prev, [id]: { checking: true } }));
    const result = await onCheckToken(tokenStr);
    setVerifyStatus(prev => ({ ...prev, [id]: { checking: false, result } }));
  };

  const copyToken = (tok: string, id: string) => {
    navigator.clipboard.writeText(tok);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <KeyRound className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">Discord Token & Worker Manager</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Quản lý danh sách Discord Tokens chạy đa luồng (Worker Threads). Tự động nạp từ file <code className="text-indigo-300 font-mono">token.txt</code> khi chạy trực tiếp.
          </p>
        </div>

        <button
          id="bulk-add-toggle-btn"
          onClick={() => setIsBulkOpen(!isBulkOpen)}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-sm font-medium transition-colors"
        >
          <Upload className="w-4 h-4 text-purple-400" />
          <span>{isBulkOpen ? 'Đóng Bulk Import' : 'Nhập hàng loạt (token.txt)'}</span>
        </button>
      </div>

      {/* Bulk Input Modal / Area */}
      {isBulkOpen && (
        <div className="bg-slate-900 border border-indigo-900/50 rounded-2xl p-5 shadow-xl">
          <h3 className="text-sm font-semibold text-white mb-2 flex items-center space-x-2">
            <Upload className="w-4 h-4 text-indigo-400" />
            <span>Nhập danh sách Discord Tokens (Mỗi dòng 1 token)</span>
          </h3>
          <textarea
            id="bulk-token-textarea"
            rows={5}
            value={bulkInput}
            onChange={(e) => setBulkInput(e.target.value)}
            placeholder="OTg3NjU0MzIx.XXXXXX.YYYYYYYYYYYYYYYY&#10;OTg3NjU0MzIy.AAAAAA.BBBBBBBBBBBBBBBB"
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
          />
          <div className="flex justify-end gap-2 mt-3">
            <button
              onClick={() => setIsBulkOpen(false)}
              className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
            >
              Hủy
            </button>
            <button
              id="bulk-import-submit"
              onClick={handleBulkAdd}
              disabled={loading || !bulkInput.trim()}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors disabled:opacity-50"
            >
              {loading ? 'Đang xác thực...' : 'Nạp toàn bộ Tokens'}
            </button>
          </div>
        </div>
      )}

      {/* Single Add Form */}
      <form onSubmit={handleAddSingle} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Thêm Discord Token mới</h3>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8">
            <input
              id="single-token-input"
              type="password"
              value={singleToken}
              onChange={(e) => setSingleToken(e.target.value)}
              placeholder="Dán Discord Token (User Token / Bot Token)"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="sm:col-span-4 flex gap-2">
            <input
              id="token-label-input"
              type="text"
              value={tokenLabel}
              onChange={(e) => setTokenLabel(e.target.value)}
              placeholder="Tên gợi nhớ (tùy chọn)"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
            <button
              id="add-token-btn"
              type="submit"
              disabled={loading || !singleToken.trim()}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm flex items-center space-x-1.5 shadow-md shadow-indigo-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm</span>
            </button>
          </div>
        </div>
      </form>

      {/* Token List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Danh sách Tokens đang quản lý ({tokens.length})</h3>
          <span className="text-xs text-slate-400">Tự động khởi động Worker cho mỗi tài khoản</span>
        </div>

        {tokens.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <KeyRound className="w-12 h-12 mx-auto mb-3 text-slate-600 stroke-[1.5]" />
            <p className="text-sm text-slate-400 font-medium">Chưa có Discord Token nào được nạp</p>
            <p className="text-xs text-slate-600 mt-1">Thêm token ở phía trên để bot bắt đầu hoạt động.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {tokens.map((tok, idx) => {
              const statusCheck = verifyStatus[tok.id];
              return (
                <div key={tok.id || idx} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-950/40 transition-colors">
                  <div className="flex items-center space-x-4">
                    <img
                      src={tok.avatarUrl || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                      alt="Avatar"
                      className="w-11 h-11 rounded-full bg-slate-800 border border-slate-700 object-cover"
                    />
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-sm text-white">{tok.username || `Token #${idx + 1}`}</span>
                        {tok.valid ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3 mr-1" /> Valid
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <AlertTriangle className="w-3 h-3 mr-1" /> Unverified
                          </span>
                        )}
                        {tok.verified && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                            Email Verified
                          </span>
                        )}
                      </div>
                      
                      <div className="flex items-center space-x-3 text-xs text-slate-400 mt-1">
                        <span className="font-mono">
                          {tok.token.slice(0, 15)}...{tok.token.slice(-6)}
                        </span>
                        <button
                          onClick={() => copyToken(tok.token, tok.id)}
                          className="text-slate-500 hover:text-slate-300 transition-colors"
                          title="Copy full token"
                        >
                          {copiedId === tok.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        {tok.id && <span className="text-slate-600">ID: {tok.id}</span>}
                      </div>
                    </div>
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center space-x-2 self-end md:self-center">
                    <button
                      id={`verify-btn-${tok.id}`}
                      onClick={() => handleVerify(tok.token, tok.id)}
                      disabled={statusCheck?.checking}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 flex items-center space-x-1.5 transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${statusCheck?.checking ? 'animate-spin text-indigo-400' : 'text-slate-400'}`} />
                      <span>{statusCheck?.checking ? 'Đang test...' : 'Kiểm tra Token'}</span>
                    </button>

                    <button
                      id={`remove-token-btn-${tok.id}`}
                      onClick={() => onRemoveToken(tok.id, tok.token)}
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                      title="Xóa token"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
