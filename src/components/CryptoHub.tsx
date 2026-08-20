import React, { useState, useEffect } from 'react';
import { 
  Coins, 
  Wallet, 
  ArrowRightLeft, 
  RefreshCw, 
  Search, 
  Send, 
  Check, 
  Copy, 
  ShieldAlert, 
  TrendingUp, 
  DollarSign 
} from 'lucide-react';
import { BotConfig } from '../types';

interface CryptoHubProps {
  config: BotConfig;
  cryptoPrices: Record<string, number>;
  refreshPrices: () => void;
  onUpdateConfig: (newConfig: Partial<BotConfig>) => Promise<void>;
  onExecuteCommand: (cmd: string) => void;
}

export const CryptoHub: React.FC<CryptoHubProps> = ({
  config,
  cryptoPrices,
  refreshPrices,
  onUpdateConfig,
  onExecuteCommand
}) => {
  const [customAddress, setCustomAddress] = useState(config.ltcAddy || '');
  const [balanceData, setBalanceData] = useState<any>(null);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Conversion calculator states
  const [convType, setConvType] = useState<'i2c' | 'c2i' | 'l2u' | 'u2l' | 'e2u' | 'u2e'>('l2u');
  const [convAmount, setConvAmount] = useState<number | ''>(1);
  const [convResult, setConvResult] = useState<string>('');

  // LTC Config states
  const [ltcAddy, setLtcAddy] = useState(config.ltcAddy || '');
  const [ltcAddy2, setLtcAddy2] = useState(config.ltcAddy2 || '');
  const [ltcKey, setLtcKey] = useState(config.ltcKey || '');
  const [apiKey, setApiKey] = useState(config.apiKey || '');
  const [i2cRate, setI2cRate] = useState(config.i2cRate || 83);
  const [c2iRate, setC2iRate] = useState(config.c2iRate || 83);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setLtcAddy(config.ltcAddy || '');
    setLtcAddy2(config.ltcAddy2 || '');
    setLtcKey(config.ltcKey || '');
    setApiKey(config.apiKey || '');
    setI2cRate(config.i2cRate || 83);
    setC2iRate(config.c2iRate || 83);
  }, [config]);

  // Live calculator
  useEffect(() => {
    const amt = Number(convAmount) || 0;
    const ltcPrice = cryptoPrices.ltc || 88.50;
    const eurRate = 1.08;

    switch (convType) {
      case 'l2u': // LTC to USD (.l2u)
        setConvResult(`${amt} LTC = $${(amt * ltcPrice).toFixed(2)} USD`);
        break;
      case 'u2l': // USD to LTC (.u2l)
        setConvResult(`$${amt} USD = ${(amt / ltcPrice).toFixed(8)} LTC`);
        break;
      case 'i2c': // INR to Crypto (.i2c)
        setConvResult(`₹${amt} INR = $${(amt / i2cRate).toFixed(2)} USD`);
        break;
      case 'c2i': // Crypto to INR (.c2i)
        setConvResult(`$${amt} USD = ₹${(amt * c2iRate).toFixed(2)} INR`);
        break;
      case 'e2u': // EUR to USD (.e2u)
        setConvResult(`€${amt} EUR = $${(amt * eurRate).toFixed(2)} USD`);
        break;
      case 'u2e': // USD to EUR (.u2e)
        setConvResult(`$${amt} USD = €${(amt / eurRate).toFixed(2)} EUR`);
        break;
    }
  }, [convType, convAmount, cryptoPrices, i2cRate, c2iRate]);

  const handleCheckBalance = async () => {
    if (!customAddress.trim()) return;
    setCheckingBalance(true);
    try {
      const res = await fetch(`/api/crypto/balance?address=${encodeURIComponent(customAddress.trim())}`);
      const data = await res.json();
      setBalanceData(data);
    } catch {
      setBalanceData({ balanceUSD: '0.00', balanceLTC: '0.00000000', totalReceivedUSD: '0.00', unconfirmedUSD: '0.00' });
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleSaveCryptoConfig = async () => {
    setIsSaving(true);
    try {
      await onUpdateConfig({
        ltcAddy,
        ltcAddy2,
        ltcKey,
        apiKey,
        i2cRate: Number(i2cRate) || 83,
        c2iRate: Number(c2iRate) || 83
      });
      setCopiedKey('crypto_saved');
      setTimeout(() => setCopiedKey(null), 2000);
    } finally {
      setIsSaving(false);
    }
  };

  const copyText = (txt: string, key: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const cryptoCoins = [
    { name: 'Litecoin', symbol: 'LTC', cmd: 'ltc', price: cryptoPrices.ltc || 88.50, color: 'text-amber-400' },
    { name: 'Bitcoin', symbol: 'BTC', cmd: 'btc', price: cryptoPrices.btc || 64250.00, color: 'text-orange-400' },
    { name: 'Solana', symbol: 'SOL', cmd: 'sol', price: cryptoPrices.sol || 152.30, color: 'text-purple-400' },
    { name: 'Tether', symbol: 'USDT', cmd: 'usdt', price: cryptoPrices.usdt || 1.00, color: 'text-emerald-400' },
    { name: 'Ripple', symbol: 'XRP', cmd: 'xrp', price: cryptoPrices.xrp || 0.58, color: 'text-blue-400' }
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
              <Coins className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">Crypto & LTC Financial Toolkit</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Tra cứu tỷ giá tiền điện tử CoinGecko thời gian thực, quản lý ví LTC (Litecoin) và công cụ chuyển đổi tiền tệ nhanh.
          </p>
        </div>

        <button
          onClick={refreshPrices}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-sm font-medium transition-colors"
        >
          <RefreshCw className="w-4 h-4 text-amber-400" />
          <span>Cập nhật tỷ giá</span>
        </button>
      </div>

      {/* Live Coin Prices Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cryptoCoins.map((coin) => (
          <div 
            key={coin.symbol} 
            onClick={() => onExecuteCommand(`${config.prefix}${coin.cmd}`)}
            className="bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 rounded-xl p-4 cursor-pointer transition-all hover:bg-slate-950 group"
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-white">{coin.name}</span>
              <code className="text-slate-500 group-hover:text-amber-400 font-mono text-[10px]">{config.prefix}{coin.cmd}</code>
            </div>
            <div className={`text-lg font-bold font-mono mt-2 ${coin.color}`}>
              ${coin.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <span className="text-[10px] text-slate-500 mt-1 block">USD Price</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: LTC Balance Inspector & Converter */}
        <div className="lg:col-span-6 space-y-6">
          {/* LTC Balance Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Wallet className="w-4 h-4 text-amber-400" />
              <span>Tra cứu số dư ví LTC (BlockCypher)</span>
            </h3>

            <div className="flex gap-2">
              <input
                id="crypto-address-input"
                type="text"
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                placeholder="Dán địa chỉ ví LTC (VD: LYeN2F...)"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-amber-500"
              />
              <button
                id="check-balance-btn"
                onClick={handleCheckBalance}
                disabled={checkingBalance || !customAddress.trim()}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs flex items-center space-x-1.5 shadow-md shadow-amber-600/20 shrink-0 disabled:opacity-50 transition-colors"
              >
                <Search className="w-4 h-4" />
                <span>{checkingBalance ? 'Đang check...' : 'Kiểm tra'}</span>
              </button>
            </div>

            {/* Balance Result Display */}
            {balanceData && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center text-xs pb-2 border-b border-slate-900">
                  <span className="text-slate-400">Địa chỉ ví:</span>
                  <span className="font-mono text-amber-300 truncate max-w-[200px]">{balanceData.address}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
                    <span className="text-slate-400 block text-[11px]">Số dư khả dụng:</span>
                    <span className="text-sm font-bold text-emerald-400 font-mono">${balanceData.balanceUSD || '0.00'} USD</span>
                  </div>
                  <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
                    <span className="text-slate-400 block text-[11px]">Tổng đã nhận:</span>
                    <span className="text-sm font-bold text-slate-200 font-mono">${balanceData.totalReceivedUSD || '0.00'} USD</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Calculator Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <ArrowRightLeft className="w-4 h-4 text-indigo-400" />
              <span>Máy tính chuyển đổi tiền tệ (.math &amp; .l2u / .u2l)</span>
            </h3>

            {/* Type selector */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[
                { id: 'l2u', label: 'LTC → USD' },
                { id: 'u2l', label: 'USD → LTC' },
                { id: 'i2c', label: 'INR → USD' },
                { id: 'c2i', label: 'USD → INR' },
                { id: 'e2u', label: 'EUR → USD' },
                { id: 'u2e', label: 'USD → EUR' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setConvType(item.id as any)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-mono font-medium border transition-all ${
                    convType === item.id
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/20'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                id="conv-amount-input"
                type="number"
                value={convAmount}
                onChange={(e) => setConvAmount(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="Nhập số lượng"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Result preview */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-indigo-900/40 text-center font-mono text-sm font-bold text-indigo-300">
              {convResult}
            </div>
          </div>
        </div>

        {/* Right Column: Crypto & Transfer Configuration */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <TrendingUp className="w-4 h-4 text-amber-400" />
              <span>Cấu hình Địa chỉ LTC &amp; Tatum API Key</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                LTC Address 1 (Địa chỉ chính: .addy / .mybal)
              </label>
              <input
                id="ltc-addy-1-input"
                type="text"
                value={ltcAddy}
                onChange={(e) => setLtcAddy(e.target.value)}
                placeholder="VD: LYeN2FaG..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                LTC Address 2 (Địa chỉ phụ: .addy2 / .mybal2)
              </label>
              <input
                id="ltc-addy-2-input"
                type="text"
                value={ltcAddy2}
                onChange={(e) => setLtcAddy2(e.target.value)}
                placeholder="VD: LYeN2FaG..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                LTC Private Key (Dùng cho lệnh .send / .pay)
              </label>
              <input
                id="ltc-key-input"
                type="password"
                value={ltcKey}
                onChange={(e) => setLtcKey(e.target.value)}
                placeholder="Khóa riêng tư ví LTC"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Tatum API Key (x-api-key cho blockchain transfer)
              </label>
              <input
                id="tatum-api-key-input"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Tatum.io API Key"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  i2c Rate (INR per USD)
                </label>
                <input
                  id="i2c-rate-input"
                  type="number"
                  value={i2cRate}
                  onChange={(e) => setI2cRate(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  c2i Rate (USD to INR)
                </label>
                <input
                  id="c2i-rate-input"
                  type="number"
                  value={c2iRate}
                  onChange={(e) => setC2iRate(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                id="save-crypto-config-btn"
                onClick={handleSaveCryptoConfig}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs shadow-md shadow-amber-600/20 flex items-center space-x-1.5 transition-colors"
              >
                {copiedKey === 'crypto_saved' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>Đã lưu cài đặt Crypto!</span>
                  </>
                ) : (
                  <span>Lưu thông tin Ví &amp; Tỷ giá</span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
