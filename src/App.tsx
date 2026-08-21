import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { DashboardOverview } from './components/DashboardOverview';
import { LiveConsole } from './components/LiveConsole';
import { TokenManager } from './components/TokenManager';
import { VietQRStudio } from './components/VietQRStudio';
import { CryptoHub } from './components/CryptoHub';
import { AutomationHub } from './components/AutomationHub';
import { OsintCheckers } from './components/OsintCheckers';
import { ConfigSettings } from './components/ConfigSettings';
import { ExportModal } from './components/ExportModal';
import { DiscordLiveRunner } from './components/DiscordLiveRunner';
import { BotConfig, DiscordToken, AutoDMConfig, DiscordGatewayStatus } from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);

  // Gateway Live Status
  const [gatewayStatus, setGatewayStatus] = useState<DiscordGatewayStatus | null>(null);

  // Config State
  const [config, setConfig] = useState<BotConfig>({
    prefix: '.',
    apiKey: '',
    ltcKey: '',
    i2cRate: 83,
    c2iRate: 83,
    upi: 'user@okhdfcbank',
    upi2: 'user@oksbi',
    qr: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400',
    qr2: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=400',
    ltcAddy: 'LTC_ADDRESS_EXAMPLE_1111111111111111111',
    ltcAddy2: 'LTC_ADDRESS_EXAMPLE_2222222222222222222',
    slotCategoryID: '112233445566778899',
    binanceID: '123456789',
    bankID: '970422',
    stk: '0987654321',
    ctk: 'NGUYEN VAN A',
    templateID: 'compact2'
  });

  // Token list state
  const [tokens, setTokens] = useState<DiscordToken[]>([]);

  // Crypto prices
  const [cryptoPrices, setCryptoPrices] = useState<Record<string, number>>({
    ltc: 88.45,
    btc: 64250.00,
    sol: 152.30,
    usdt: 1.00,
    xrp: 0.58
  });

  // Automation states
  const [autoResponses, setAutoResponses] = useState<Record<string, any>>({});
  const [autoMessages, setAutoMessages] = useState<Record<string, any>>({});
  const [autoDmConfig, setAutoDmConfig] = useState<AutoDMConfig>({
    delay: 2,
    responses: ['Chào bạn, hiện tại mình đang bận một chút, sẽ phản hồi bạn ngay nhé!'],
    active: true
  });
  const [userAutoReplies, setUserAutoReplies] = useState<Record<string, any>>({});

  // Command execution logs
  const [logs, setLogs] = useState<Array<any>>([]);
  const [latestResult, setLatestResult] = useState<any>(null);

  // Initial data loading
  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      await Promise.allSettled([
        fetchConfig(),
        fetchTokens(),
        fetchCryptoPrices(),
        fetchAutomation(),
        fetchGatewayStatus()
      ]);
    };

    loadInitialData();

    // Poll gateway status every 4s for live Discord streaming logs
    const interval = setInterval(() => {
      if (isMounted) {
        fetchGatewayStatus();
      }
    }, 4000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const fetchGatewayStatus = async () => {
    try {
      const res = await fetch('/api/gateway/status');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success && data.status) {
        setGatewayStatus(data.status);
      }
    } catch {
      // Dev server initializing or network transient; ignore gracefully
    }
  };

  const handleStartGateway = async (token?: string) => {
    try {
      const res = await fetch('/api/gateway/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await res.json();
      if (data.status) {
        setGatewayStatus(data.status);
      } else {
        await fetchGatewayStatus();
      }
    } catch (e) {
      console.error('Failed to start gateway:', e);
    }
  };

  const handleStopGateway = async (token?: string) => {
    try {
      const res = await fetch('/api/gateway/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      const data = await res.json();
      if (data.status) {
        setGatewayStatus(data.status);
      } else {
        await fetchGatewayStatus();
      }
    } catch (e) {
      console.error('Failed to stop gateway:', e);
    }
  };

  const handleClearGatewayLogs = async () => {
    try {
      await fetch('/api/gateway/clear-logs', { method: 'POST' });
      await fetchGatewayStatus();
    } catch (e) {
      console.error('Failed to clear gateway logs:', e);
    }
  };

  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success && data.config) {
        setConfig(data.config);
      }
    } catch {
      // transient startup network state
    }
  };

  const fetchTokens = async () => {
    try {
      const res = await fetch('/api/tokens');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success && data.tokens) {
        setTokens(data.tokens);
      }
    } catch {
      // transient startup network state
    }
  };

  const fetchCryptoPrices = async () => {
    try {
      const res = await fetch('/api/crypto/prices');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success && data.prices) {
        setCryptoPrices(data.prices);
      }
    } catch {
      // transient startup network state
    }
  };

  const fetchAutomation = async () => {
    try {
      const res = await fetch('/api/automation');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success) {
        if (data.ar) setAutoResponses(data.ar);
        if (data.am) setAutoMessages(data.am);
        if (data.adm) setAutoDmConfig(data.adm);
        if (data.uar) setUserAutoReplies(data.uar);
      }
    } catch {
      // transient startup network state
    }
  };

  // Command Execution Handler
  const handleExecuteCommand = async (cmd: string) => {
    try {
      const res = await fetch('/api/bot/execute-command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd })
      });
      const data = await res.json();
      if (data.success && data.result) {
        setLogs(prev => [...prev, { id: `log_${Date.now()}`, ...data.result }]);
        setLatestResult(data.result);
        return data.result;
      }
    } catch (err: any) {
      const errItem = {
        id: `log_${Date.now()}`,
        command: 'error',
        input: cmd,
        output: `**Error:** ${err.message}`,
        timestamp: new Date().toLocaleTimeString('vi-VN'),
        success: false
      };
      setLogs(prev => [...prev, errItem]);
      setLatestResult(errItem);
      return errItem;
    }
  };

  // Token handlers
  const handleAddToken = async (token: string, label?: string) => {
    try {
      const res = await fetch('/api/tokens/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, label })
      });
      const data = await res.json();
      if (data.success) {
        await fetchTokens();
      }
    } catch (e) {
      console.error('Add token failed:', e);
    }
  };

  const handleRemoveToken = async (id: string, token: string) => {
    try {
      await fetch('/api/tokens/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, token })
      });
      await fetchTokens();
    } catch (e) {
      console.error('Remove token failed:', e);
    }
  };

  const handleCheckToken = async (token: string) => {
    try {
      const res = await fetch('/api/tokens/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      return await res.json();
    } catch (e: any) {
      return { valid: false, error: e.message };
    }
  };

  // Config Update Handler
  const handleUpdateConfig = async (newConfig: Partial<BotConfig>) => {
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newConfig)
      });
      const data = await res.json();
      if (data.success && data.config) {
        setConfig(data.config);
      }
    } catch (e) {
      console.error('Update config failed:', e);
    }
  };

  // Automation Handlers
  const handleSaveAR = async (trigger: string, responses: Array<{ content: string; image?: string }>) => {
    try {
      const res = await fetch('/api/automation/ar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger, responses })
      });
      const data = await res.json();
      if (data.success) setAutoResponses(data.ar);
    } catch (e) {
      console.error('Save AR failed:', e);
    }
  };

  const handleDeleteAR = async (trigger: string) => {
    try {
      const res = await fetch('/api/automation/ar', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger })
      });
      const data = await res.json();
      if (data.success) setAutoResponses(data.ar);
    } catch (e) {
      console.error('Delete AR failed:', e);
    }
  };

  const handleSaveAM = async (channelId: string, time: number, content: string) => {
    try {
      const res = await fetch('/api/automation/am', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId, time, content })
      });
      const data = await res.json();
      if (data.success) setAutoMessages(data.am);
    } catch (e) {
      console.error('Save AM failed:', e);
    }
  };

  const handleDeleteAM = async (channelId: string) => {
    try {
      const res = await fetch('/api/automation/am', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId })
      });
      const data = await res.json();
      if (data.success) setAutoMessages(data.am);
    } catch (e) {
      console.error('Delete AM failed:', e);
    }
  };

  const handleSaveADM = async (delay: number, responses: string[], active: boolean) => {
    try {
      const res = await fetch('/api/automation/adm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delay, responses, active })
      });
      const data = await res.json();
      if (data.success) setAutoDmConfig(data.adm);
    } catch (e) {
      console.error('Save ADM failed:', e);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Navigation Topbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        tokenCount={tokens.length}
        prefix={config.prefix}
        onOpenExport={() => setIsExportOpen(true)}
        isGatewayOnline={Boolean(gatewayStatus?.isRunning && (gatewayStatus?.totalConnected || 0) > 0)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'dashboard' && (
          <DashboardOverview
            config={config}
            tokens={tokens}
            onExecuteCommand={handleExecuteCommand}
            onNavigateTab={setActiveTab}
            refreshPrices={fetchCryptoPrices}
            cryptoPrices={cryptoPrices}
            latestResult={latestResult}
          />
        )}

        {activeTab === 'live' && (
          <DiscordLiveRunner
            gatewayStatus={gatewayStatus}
            tokens={tokens}
            prefix={config.prefix}
            onStartGateway={handleStartGateway}
            onStopGateway={handleStopGateway}
            onRefreshStatus={fetchGatewayStatus}
            onClearLogs={handleClearGatewayLogs}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'console' && (
          <LiveConsole
            config={config}
            onExecuteCommand={handleExecuteCommand}
            logs={logs}
            onClearLogs={() => setLogs([])}
          />
        )}

        {activeTab === 'tokens' && (
          <TokenManager
            tokens={tokens}
            onAddToken={handleAddToken}
            onRemoveToken={handleRemoveToken}
            onCheckToken={handleCheckToken}
          />
        )}

        {activeTab === 'vietqr' && (
          <VietQRStudio
            config={config}
            onUpdateConfig={handleUpdateConfig}
            onExecuteCommand={handleExecuteCommand}
          />
        )}

        {activeTab === 'crypto' && (
          <CryptoHub
            config={config}
            cryptoPrices={cryptoPrices}
            refreshPrices={fetchCryptoPrices}
            onUpdateConfig={handleUpdateConfig}
            onExecuteCommand={handleExecuteCommand}
          />
        )}

        {activeTab === 'automation' && (
          <AutomationHub
            prefix={config.prefix}
            config={config}
            onUpdateConfig={handleUpdateConfig}
            autoResponses={autoResponses}
            autoMessages={autoMessages}
            autoDmConfig={autoDmConfig}
            userAutoReplies={userAutoReplies}
            onSaveAR={handleSaveAR}
            onDeleteAR={handleDeleteAR}
            onSaveAM={handleSaveAM}
            onDeleteAM={handleDeleteAM}
            onSaveADM={handleSaveADM}
            onExecuteCommand={handleExecuteCommand}
          />
        )}

        {activeTab === 'osint' && (
          <OsintCheckers
            prefix={config.prefix}
            onExecuteCommand={handleExecuteCommand}
          />
        )}

        {activeTab === 'config' && (
          <ConfigSettings
            config={config}
            onUpdateConfig={handleUpdateConfig}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Discord Selfbot &amp; Worker Control Studio &copy; {new Date().getFullYear()}</span>
          <span>Node.js / Discord.js Selfbot V13 Architecture</span>
        </div>
      </footer>

      {/* Export Source Code Modal */}
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        config={config}
        tokens={tokens}
      />
    </div>
  );
}
