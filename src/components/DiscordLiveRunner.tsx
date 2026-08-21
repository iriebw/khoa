import React, { useState, useEffect } from 'react';
import { 
  Radio, 
  Power, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Copy, 
  Check, 
  Terminal, 
  ShieldCheck, 
  ExternalLink,
  MessageSquare,
  Sparkles,
  Users,
  Activity,
  Bot,
  HelpCircle,
  QrCode,
  Zap,
  Trash2
} from 'lucide-react';
import { DiscordGatewayStatus, DiscordToken } from '../types';

interface DiscordLiveRunnerProps {
  gatewayStatus: DiscordGatewayStatus | null;
  tokens: DiscordToken[];
  prefix: string;
  onStartGateway: (token?: string) => Promise<void>;
  onStopGateway: (token?: string) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onClearLogs: () => Promise<void>;
  onNavigateTab: (tab: string) => void;
}

export const DiscordLiveRunner: React.FC<DiscordLiveRunnerProps> = ({
  gatewayStatus,
  tokens,
  prefix,
  onStartGateway,
  onStopGateway,
  onRefreshStatus,
  onClearLogs,
  onNavigateTab
}) => {
  const [isStarting, setIsStarting] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const isOnline = gatewayStatus?.isRunning && (gatewayStatus?.totalConnected || 0) > 0;

  const handleToggle = async () => {
    setIsStarting(true);
    try {
      if (isOnline) {
        await onStopGateway();
      } else {
        await onStartGateway();
      }
    } finally {
      setIsStarting(false);
    }
  };

  const tokenExtractScript = `(webpackChunkdiscord_app.push([[''],{},e=>{m=[];for(let c in e.c)m.push(e.c[c])}]),m.find(m=>m?.exports?.default?.getToken!==void 0).exports.default.getToken())`;

  const copyText = (txt: string, id: string) => {
    navigator.clipboard.writeText(txt);
    if (id === 'script') {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } else {
      setCopiedCmd(id);
      setTimeout(() => setCopiedCmd(null), 2000);
    }
  };

  const testCommands = [
    { label: 'Spam tuỳ chỉnh thời gian', cmd: `${prefix}spam 10 1s Xin chào {i}! [{time}]`, desc: 'Gửi 10 tin nhắn, mỗi tin cách nhau 1 giây (1s, 500ms, 2s...)' },
    { label: 'Bắt tin nhắn bị xóa (Snipe)', cmd: `${prefix}snipe`, desc: 'Xem lại tin nhắn bị xóa dạng: `123564366` nội dung tin nhắn' },
    { label: 'Treo Voice 24/7 (AFK)', cmd: `${prefix}vc247 on 1536684962655506533`, desc: 'Treo tài khoản trong phòng voice 24/24 (Hỗ trợ cả link kênh Discord)' },
    { label: 'Rời phòng Voice', cmd: `${prefix}vcleave`, desc: 'Rời khỏi phòng voice hiện tại' },
    { label: 'Xóa tin nhắn của Bot (.clear)', cmd: `${prefix}clear 20`, desc: 'Tự động quét & xóa tin nhắn do chính bạn gửi trong kênh' },
    { label: 'Tạo VietQR trực tiếp', cmd: `${prefix}vietqr 50000 Nap tien game`, desc: 'Tự động vẽ ảnh QR kèm STK/CTK vào kênh chat Discord' },
    { label: 'Kiểm tra Ping', cmd: `${prefix}ping`, desc: 'Xem độ trễ kết nối Discord Gateway thực tế' },
    { label: 'Menu trợ giúp', cmd: `${prefix}help`, desc: 'Hiển thị danh sách tất cả các lệnh của bot' }
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner Status */}
      <div className={`border rounded-2xl p-6 transition-all ${
        isOnline 
          ? 'bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 border-emerald-500/40 shadow-lg shadow-emerald-950/20' 
          : 'bg-gradient-to-r from-slate-900 via-slate-900 to-slate-900 border-slate-800'
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center space-x-3">
              <div className={`p-2.5 rounded-xl flex items-center justify-center ${
                isOnline ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
              }`}>
                <Radio className={`w-6 h-6 ${isOnline ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <div className="flex items-center space-x-2.5">
                  <h2 className="text-xl font-bold text-white">Chạy Trực Tiếp Trong Discord (Live Gateway)</h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center space-x-1.5 ${
                    isOnline 
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400 animate-ping' : 'bg-slate-500'}`}></span>
                    <span>{isOnline ? `Đang hoạt động (${gatewayStatus?.totalConnected} tài khoản Online)` : 'Đang tạm dừng'}</span>
                  </span>
                </div>
                <p className="text-sm text-slate-400 mt-1">
                  Khi khởi chạy, bot sẽ kết nối trực tiếp vào máy chủ Discord của bạn và tự động lắng nghe, phản hồi mọi lệnh ({prefix}vietqr, {prefix}ping, Auto-DM...) trong kênh chat thực tế.
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              id="refresh-gateway-btn"
              onClick={onRefreshStatus}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
              title="Làm mới trạng thái"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              id="toggle-gateway-live-btn"
              onClick={handleToggle}
              disabled={isStarting}
              className={`px-6 py-3 rounded-xl font-semibold text-sm flex items-center space-x-2 transition-all shadow-lg disabled:opacity-50 ${
                isOnline
                  ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{isStarting ? 'Đang xử lý...' : isOnline ? 'Ngắt Kết Nối Discord' : 'Khởi Động Bot Trên Discord'}</span>
            </button>
          </div>
        </div>

        {/* Connected accounts preview list */}
        {gatewayStatus?.clients && gatewayStatus.clients.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {gatewayStatus.clients.map((c) => (
              <div 
                key={c.id} 
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex items-center space-x-3"
              >
                <img 
                  src={c.avatarUrl} 
                  alt={c.username} 
                  className="w-10 h-10 rounded-full border border-slate-700 shrink-0" 
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-white truncate">{c.displayName || c.username}</p>
                    <span className={`w-2 h-2 rounded-full ${c.status === 'online' ? 'bg-emerald-400' : 'bg-rose-400'}`}></span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">@{c.username}</p>
                  <div className="flex items-center space-x-3 mt-1 text-[10px] text-slate-500">
                    <span>Ping: <strong className="text-emerald-400 font-mono">{c.ping}ms</strong></span>
                    <span>Servers: <strong className="text-indigo-400 font-mono">{c.guildsCount}</strong></span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Grid: Instructions & Test guide */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Step-by-step token guide */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center space-x-2.5 border-b border-slate-800 pb-4">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Cách Lấy Discord Token Để Bot Hoạt Động</h3>
              <p className="text-xs text-slate-400">Chỉ cần thực hiện 1 lần duy nhất trong 30 giây</p>
            </div>
          </div>

          <div className="space-y-3.5 text-xs text-slate-300">
            <div className="flex items-start space-x-3">
              <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
              <div>
                <p className="font-semibold text-white">Mở Discord trên trình duyệt Web:</p>
                <p className="text-slate-400 mt-0.5">Truy cập <a href="https://discord.com/app" target="_blank" rel="noreferrer" className="text-indigo-400 underline inline-flex items-center space-x-0.5"><span>discord.com/app</span> <ExternalLink className="w-3 h-3" /></a> và đăng nhập tài khoản của bạn.</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
              <div>
                <p className="font-semibold text-white">Mở DevTools (F12) &amp; Tab Console:</p>
                <p className="text-slate-400 mt-0.5">Bấm phím <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-slate-300">F12</kbd> (hoặc <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-slate-300">Ctrl + Shift + I</kbd>), chọn tab <strong>Console</strong>.</p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white">Dán đoạn mã lấy Token vào Console:</p>
                <div className="mt-2 bg-slate-950 p-2.5 rounded-xl border border-slate-800 relative group font-mono text-[11px] text-indigo-300 overflow-x-auto">
                  <p className="truncate pr-16">{tokenExtractScript}</p>
                  <button
                    onClick={() => copyText(tokenExtractScript, 'script')}
                    className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-sans flex items-center space-x-1 transition-colors"
                  >
                    {copiedScript ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedScript ? 'Đã copy' : 'Copy mã'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 font-bold flex items-center justify-center shrink-0 mt-0.5">4</span>
              <div>
                <p className="font-semibold text-white">Thêm Token vào Bot:</p>
                <p className="text-slate-400 mt-0.5">Vào tab <button onClick={() => onNavigateTab('tokens')} className="text-indigo-400 font-semibold underline">Quản Lý Token</button>, dán mã Token vừa nhận được và nhấn <strong>Lưu &amp; Xác minh</strong>.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Real discord testing instructions */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center space-x-2.5 border-b border-slate-800 pb-4">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Cách Thử Nghiệm Ngay Trong Discord</h3>
              <p className="text-xs text-slate-400">Gõ các lệnh mẫu này trong bất kỳ kênh chat nào mà tài khoản của bạn có mặt</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {testCommands.map((t, idx) => (
              <div 
                key={idx} 
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3 group hover:border-slate-700 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs font-mono font-bold text-indigo-400">{t.cmd}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{t.desc}</p>
                </div>

                <button
                  onClick={() => copyText(t.cmd, `cmd_${idx}`)}
                  className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-xs flex items-center space-x-1 border border-slate-800 shrink-0 transition-colors"
                  title="Copy lệnh để dán vào Discord"
                >
                  {copiedCmd === `cmd_${idx}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span className="text-[10px]">{copiedCmd === `cmd_${idx}` ? 'Đã copy' : 'Copy'}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-300 flex items-start space-x-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <p><strong>Lưu ý:</strong> Khi bot nhận lệnh <code className="text-white font-mono">{prefix}vietqr 50000 Nap tien</code> trong Discord, bot sẽ tự động vẽ ảnh mã QR đính kèm và gửi trực tiếp vào kênh chat!</p>
          </div>
        </div>
      </div>

      {/* Real-time Discord Event Logs Stream */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Nhật Ký Sự Kiện Discord Trực Tiếp (Live Stream Logs)</h3>
              <p className="text-xs text-slate-400">Hiển thị các tin nhắn, lệnh và tương tác bot nhận được trong Discord</p>
            </div>
          </div>

          <button
            onClick={onClearLogs}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs border border-slate-700 flex items-center space-x-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa Logs</span>
          </button>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 min-h-[220px] max-h-[360px] overflow-y-auto font-mono text-xs space-y-2">
          {(!gatewayStatus?.logs || gatewayStatus.logs.length === 0) ? (
            <div className="py-12 text-center text-slate-600 text-xs">
              <Bot className="w-8 h-8 mx-auto text-slate-700 mb-2" />
              <p>Chưa có sự kiện nào từ Discord Gateway.</p>
              <p className="text-slate-700 mt-1">Bấm "Khởi Động Bot Trên Discord" và thử gõ một lệnh trong Discord để thấy logs tại đây.</p>
            </div>
          ) : (
            gatewayStatus.logs.map((log) => (
              <div key={log.id} className="flex items-start space-x-2 py-1 border-b border-slate-900/80 last:border-0">
                <span className="text-[10px] text-slate-600 shrink-0 font-mono">[{log.timestamp}]</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-bold shrink-0 ${
                  log.type === 'command' ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' :
                  log.type === 'reply' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                  log.type === 'autodm' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                  log.type === 'error' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' :
                  'bg-slate-800 text-slate-400'
                }`}>
                  {log.type}
                </span>
                <span className="text-slate-300 break-words flex-1">{log.content}</span>
                {log.channel && <span className="text-[10px] text-slate-500 shrink-0">{log.channel}</span>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
