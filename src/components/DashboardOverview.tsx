import React, { useState } from 'react';
import { 
  Bot, 
  Terminal, 
  KeyRound, 
  QrCode, 
  Coins, 
  Send, 
  Copy, 
  Check, 
  Sparkles, 
  Play, 
  ShieldCheck, 
  Zap, 
  DollarSign, 
  MessageSquare,
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import { BotConfig, DiscordToken } from '../types';

interface DashboardOverviewProps {
  config: BotConfig;
  tokens: DiscordToken[];
  onExecuteCommand: (cmd: string) => void;
  onNavigateTab: (tab: string) => void;
  refreshPrices: () => void;
  cryptoPrices: Record<string, number>;
  latestResult?: any;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  config,
  tokens,
  onExecuteCommand,
  onNavigateTab,
  refreshPrices,
  cryptoPrices,
  latestResult
}) => {
  const [quickInput, setQuickInput] = useState('');
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const handleQuickRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    onExecuteCommand(quickInput);
    setQuickInput('');
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(id);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const presetCommands = [
    { label: 'Help Menu', cmd: `${config.prefix}help` },
    { label: 'VietQR Test', cmd: `${config.prefix}vietqr 50000 Nap tien bot` },
    { label: 'Check LTC Price', cmd: `${config.prefix}ltc` },
    { label: 'Check Ping', cmd: `${config.prefix}ping` },
    { label: 'Uptime', cmd: `${config.prefix}uptime` },
    { label: 'Weather Hanoi', cmd: `${config.prefix}weather Hanoi` },
    { label: 'Calculate Math', cmd: `${config.prefix}math (150000/2)*1.05` },
    { label: 'My Balance', cmd: `${config.prefix}mybal` }
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="bg-gradient-to-r from-indigo-950/60 via-slate-900 to-purple-950/50 border border-indigo-900/40 rounded-2xl p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 bg-indigo-950/80 px-2.5 py-1 rounded-md border border-indigo-800/60">
                Discord Selfbot Manager
              </span>
              <span className="text-xs text-slate-400">Node.js / Worker Threads Mode</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-2 tracking-tight">
              Bot Command Center & Control Hub
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Hệ thống quản lý Discord Selfbot đa token theo file <code className="text-indigo-300 font-mono bg-slate-950 px-1 py-0.5 rounded">index.js</code>. Tích hợp thanh toán VietQR tự động, kiểm tra số dư Crypto, Auto Responder và OSINT Checkers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              id="dash-open-live"
              onClick={() => onNavigateTab('live')}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-sm shadow-lg shadow-emerald-600/25 transition-all"
            >
              <Zap className="w-4 h-4" />
              <span>Chạy Trong Discord</span>
            </button>
            <button
              id="dash-open-console"
              onClick={() => onNavigateTab('console')}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-lg shadow-indigo-600/25 transition-all"
            >
              <Terminal className="w-4 h-4" />
              <span>Console Mô Phỏng</span>
            </button>
            <button
              id="dash-open-tokens"
              onClick={() => onNavigateTab('tokens')}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm border border-slate-700 transition-all"
            >
              <KeyRound className="w-4 h-4 text-purple-400" />
              <span>Manage Tokens ({tokens.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Workers Status */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Worker Status</span>
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Bot className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-white flex items-center space-x-2">
              <span>{tokens.filter(t => t.valid).length} Online</span>
              <span className="text-xs font-normal text-slate-500">/ {tokens.length} total</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">Multi-thread isolated workers</p>
          </div>
        </div>

        {/* Bot Prefix & Commands */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Active Prefix</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold font-mono text-emerald-400 flex items-center space-x-2">
              <span>"{config.prefix}"</span>
              <span className="text-xs font-sans text-slate-400 font-normal">35+ Commands</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">Ready to receive commands</p>
          </div>
        </div>

        {/* VietQR Bank Info */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">VietQR Banking</span>
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
              <QrCode className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-white truncate">
              {config.ctk || 'Chưa thiết lập'}
            </div>
            <p className="text-xs text-slate-400 mt-1 font-mono">{config.stk || '0000000000'} ({config.bankID})</p>
          </div>
        </div>

        {/* Crypto LTC Price */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">LTC Price (CoinGecko)</span>
            <button onClick={refreshPrices} className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-amber-400">
              ${cryptoPrices.ltc ? cryptoPrices.ltc.toFixed(2) : '88.50'} <span className="text-xs text-slate-400 font-normal">USD</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">BTC: ${cryptoPrices.btc?.toLocaleString() || '64,250'}</p>
          </div>
        </div>
      </div>

      {/* Quick Interactive Command Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Quick Command Runner (Kiểm tra lệnh trực tiếp)</h3>
          </div>
          <span className="text-xs text-slate-400">Gõ lệnh bất kỳ với tiền tố <code className="text-indigo-400 font-mono">{config.prefix}</code></span>
        </div>

        <form onSubmit={handleQuickRun} className="flex gap-2">
          <div className="relative flex-1">
            <input
              id="dash-quick-command-input"
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder={`Ví dụ: ${config.prefix}vietqr 50000 tien cafe  hoặc  ${config.prefix}ltc  hoặc  ${config.prefix}help`}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-100 placeholder-slate-500 font-mono focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>
          <button
            id="dash-quick-run-btn"
            type="submit"
            className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm flex items-center space-x-2 shadow-md shadow-indigo-600/20 transition-colors shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>Chạy lệnh</span>
          </button>
        </form>

        {/* Preset Command Pills */}
        <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400 self-center mr-1">Lệnh nhanh:</span>
          {presetCommands.map((preset, idx) => (
            <button
              key={idx}
              id={`preset-cmd-${idx}`}
              onClick={() => onExecuteCommand(preset.cmd)}
              className="px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-indigo-500/40 transition-colors flex items-center space-x-1.5"
            >
              <span>{preset.cmd}</span>
            </button>
          ))}
        </div>

        {/* Latest Result Card if present */}
        {latestResult && (
          <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 font-mono text-sm">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2 pb-2 border-b border-slate-900">
              <span className="text-indigo-400 font-semibold">Kết quả lệnh: <code className="text-slate-200">{latestResult.input}</code></span>
              <span>{latestResult.timestamp}</span>
            </div>
            <div className="whitespace-pre-wrap text-slate-200 leading-relaxed text-xs sm:text-sm">
              {latestResult.output}
            </div>
            {latestResult.files && latestResult.files.length > 0 && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-900">
                {latestResult.files.map((file: any, i: number) => (
                  <div key={i} className="bg-slate-900 rounded-lg p-2 border border-slate-800 flex flex-col items-center">
                    <img src={file.url} alt={file.name} className="max-h-48 rounded object-contain" />
                    <span className="text-[11px] text-slate-400 mt-1">{file.name}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Feature Navigation Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* VietQR & Banking Feature Card */}
        <div 
          onClick={() => onNavigateTab('vietqr')}
          className="bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-indigo-500/5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <QrCode className="w-5 h-5" />
          </div>
          <h4 className="text-base font-bold text-white group-hover:text-indigo-300 transition-colors">
            VietQR & UPI Studio
          </h4>
          <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">
            Tạo mã QR thanh toán ngân hàng tự động (Vietcombank, MBBank, Techcombank...). Hỗ trợ lệnh <code className="text-indigo-300 font-mono">.vietqr</code> tạo hóa đơn tức thì.
          </p>
          <div className="flex items-center text-xs font-semibold text-indigo-400 mt-4 space-x-1 group-hover:translate-x-1 transition-transform">
            <span>Mở VietQR Studio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Crypto & Financial Card */}
        <div 
          onClick={() => onNavigateTab('crypto')}
          className="bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-amber-500/5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Coins className="w-5 h-5" />
          </div>
          <h4 className="text-base font-bold text-white group-hover:text-amber-300 transition-colors">
            Crypto & LTC Balance
          </h4>
          <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">
            Tra cứu số dư ví LTC, tỉ giá tiền ảo thời gian thực (BTC, LTC, SOL, USDT, XRP), công cụ chuyển đổi tiền tệ <code className="text-amber-300 font-mono">.i2c</code>, <code className="text-amber-300 font-mono">.c2i</code>.
          </p>
          <div className="flex items-center text-xs font-semibold text-amber-400 mt-4 space-x-1 group-hover:translate-x-1 transition-transform">
            <span>Quản lý Crypto</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>

        {/* Auto Responder & Scheduler */}
        <div 
          onClick={() => onNavigateTab('automation')}
          className="bg-slate-900/90 border border-slate-800 hover:border-purple-500/50 rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:shadow-lg hover:shadow-purple-500/5 group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <Sparkles className="w-5 h-5" />
          </div>
          <h4 className="text-base font-bold text-white group-hover:text-purple-300 transition-colors">
            Auto Responder & Scheduler
          </h4>
          <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">
            Tự động trả lời tin nhắn (<code className="text-purple-300 font-mono">.ar</code>), gửi tin nhắn tự động theo chu kỳ (<code className="text-purple-300 font-mono">.am</code>), và trả lời tự động tin nhắn riêng (<code className="text-purple-300 font-mono">.adm</code>).
          </p>
          <div className="flex items-center text-xs font-semibold text-purple-400 mt-4 space-x-1 group-hover:translate-x-1 transition-transform">
            <span>Thiết lập Automation</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>
    </div>
  );
};
