import React, { useState, useRef, useEffect } from 'react';
import { 
  Terminal, 
  Send, 
  Trash2, 
  CornerDownLeft, 
  Bot, 
  User, 
  Copy, 
  Check,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { BotConfig } from '../types';

interface LiveConsoleProps {
  config: BotConfig;
  onExecuteCommand: (cmd: string) => Promise<any>;
  logs: Array<{ id: string; command: string; input: string; output: string; timestamp: string; success: boolean; files?: Array<{ name: string; url: string }> }>;
  onClearLogs: () => void;
}

export const LiveConsole: React.FC<LiveConsoleProps> = ({
  config,
  onExecuteCommand,
  logs,
  onClearLogs
}) => {
  const [inputVal, setInputVal] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim() || isExecuting) return;
    const cmd = inputVal.trim();
    setInputVal('');
    setIsExecuting(true);
    try {
      await onExecuteCommand(cmd);
    } finally {
      setIsExecuting(false);
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const copyText = (txt: string, id: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const commandCategories = [
    { name: 'Help', cmd: `${config.prefix}help` },
    { name: 'Crypto Help', cmd: `${config.prefix}help crypto` },
    { name: 'VietQR Test', cmd: `${config.prefix}vietqr 100000 Nap tien game` },
    { name: 'Ping', cmd: `${config.prefix}ping` },
    { name: 'LTC Price', cmd: `${config.prefix}ltc` },
    { name: 'Math (45*12)', cmd: `${config.prefix}math 45*12` },
    { name: 'Weather', cmd: `${config.prefix}weather Hanoi` },
    { name: 'Uptime', cmd: `${config.prefix}uptime` }
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Live Interactive Discord Console</h2>
            <p className="text-xs text-slate-400">Chạy bất kỳ lệnh nào từ cấu trúc mã <code className="text-indigo-400 font-mono">index.js</code> và nhận phản hồi trực tiếp chuẩn Discord Markdown.</p>
          </div>
        </div>

        <button
          onClick={onClearLogs}
          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs font-medium border border-slate-700 flex items-center space-x-1.5 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Xóa logs</span>
        </button>
      </div>

      {/* Quick suggestions */}
      <div className="flex items-center space-x-2 overflow-x-auto py-1 scrollbar-none">
        <span className="text-xs text-slate-500 shrink-0">Lệnh gợi ý:</span>
        {commandCategories.map((c, i) => (
          <button
            key={i}
            onClick={() => onExecuteCommand(c.cmd)}
            className="px-2.5 py-1 text-xs font-mono rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 hover:border-indigo-500/40 shrink-0 transition-colors"
          >
            {c.cmd}
          </button>
        ))}
      </div>

      {/* Terminal Output Area */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-6 min-h-[420px] max-h-[580px] overflow-y-auto flex flex-col justify-between font-mono shadow-inner">
        <div className="space-y-4">
          {/* Initial welcome line */}
          <div className="text-xs text-slate-500 pb-3 border-b border-slate-900 flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>Discord Selfbot Worker System initialized. Active prefix: <strong className="text-indigo-400">{config.prefix}</strong></span>
          </div>

          {logs.length === 0 ? (
            <div className="py-16 text-center text-slate-600 text-xs space-y-2">
              <Bot className="w-10 h-10 mx-auto text-slate-700 stroke-[1.5]" />
              <p>Chưa có lệnh nào được thực thi trong phiên này.</p>
              <p className="text-slate-700">Nhập lệnh phía dưới (VD: <code className="text-indigo-500">{config.prefix}help</code>) để bắt đầu.</p>
            </div>
          ) : (
            logs.map((item) => (
              <div key={item.id} className="space-y-2 text-xs">
                {/* User Input Prompt */}
                <div className="flex items-center space-x-2 text-indigo-400">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                  <span className="text-slate-400 font-semibold">[USER]</span>
                  <span className="text-slate-100 font-bold">{item.input}</span>
                  <span className="text-[10px] text-slate-600 ml-auto">{item.timestamp}</span>
                </div>

                {/* Bot Output Bubble */}
                <div className="ml-5 p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 text-slate-200 relative group">
                  <div className="whitespace-pre-wrap leading-relaxed text-xs">
                    {item.output}
                  </div>

                  {item.files && item.files.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {item.files.map((f, i) => (
                        <div key={i} className="bg-slate-950 p-2 rounded-lg border border-slate-800 flex flex-col items-center">
                          <img src={f.url} alt={f.name} className="max-h-48 rounded object-contain" />
                          <span className="text-[10px] text-slate-400 mt-1">{f.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => copyText(item.output, item.id)}
                    className="absolute top-2 right-2 p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Copy output"
                  >
                    {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSubmit} className="mt-4 pt-3 border-t border-slate-900 flex gap-2">
          <div className="relative flex-1">
            <span className="absolute left-3.5 top-3 text-indigo-400 font-bold">{config.prefix}</span>
            <input
              id="live-console-input"
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder="Nhập tên lệnh hoặc tham số (VD: vietqr 50000 nap tien)..."
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-4 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            id="live-console-send-btn"
            type="submit"
            disabled={isExecuting || !inputVal.trim()}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-md shadow-indigo-600/20 flex items-center space-x-1.5 disabled:opacity-50 transition-colors"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi</span>
          </button>
        </form>
      </div>
    </div>
  );
};
