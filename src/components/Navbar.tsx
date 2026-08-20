import React from 'react';
import { 
  Bot, 
  Terminal, 
  KeyRound, 
  QrCode, 
  Coins, 
  Cpu, 
  Search, 
  Settings, 
  Download,
  CheckCircle2,
  AlertCircle,
  Radio
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  tokenCount: number;
  prefix: string;
  onOpenExport: () => void;
  isGatewayOnline?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  tokenCount,
  prefix,
  onOpenExport,
  isGatewayOnline
}) => {
  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: Bot },
    { id: 'live', label: '🔴 Live Discord Gateway', icon: Radio, highlight: true },
    { id: 'console', label: 'Command Console', icon: Terminal },
    { id: 'tokens', label: 'Tokens & Workers', icon: KeyRound, badge: tokenCount },
    { id: 'vietqr', label: 'VietQR & UPI', icon: QrCode },
    { id: 'crypto', label: 'Crypto & Balances', icon: Coins },
    { id: 'automation', label: 'Auto Responder (AR/AM)', icon: Cpu },
    { id: 'osint', label: 'Checkers & OSINT', icon: Search },
    { id: 'config', label: 'Bot Config', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-50 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Title */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white font-bold">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-lg text-white tracking-tight">Discord Selfbot Studio</span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                  isGatewayOnline 
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${isGatewayOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`}></span>
                  {isGatewayOnline ? 'Discord Online' : 'Gateway Idle'}
                </span>
              </div>
              <p className="text-xs text-slate-400">Prefix: <code className="text-indigo-400 font-mono font-semibold bg-slate-900 px-1 py-0.5 rounded border border-slate-800">{prefix}</code> | Tokens: <span className="text-purple-300 font-semibold">{tokenCount}</span></p>
            </div>
          </div>

          {/* Quick Stats & Action */}
          <div className="hidden md:flex items-center space-x-3">
            <button
              id="export-bot-button"
              onClick={onOpenExport}
              className="inline-flex items-center space-x-2 px-3.5 py-1.5 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export index.js</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex space-x-1 overflow-x-auto py-2 border-t border-slate-900 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`nav-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-all duration-150 ${
                  isActive
                    ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
                    : tab.highlight
                    ? 'text-emerald-400 bg-emerald-950/30 hover:bg-emerald-900/40 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-indigo-400' : tab.highlight ? 'text-emerald-400' : 'text-slate-500'}`} />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] bg-slate-800 text-indigo-300 border border-slate-700">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

