import React, { useState, useEffect } from 'react';
import { 
  QrCode, 
  Building2, 
  CreditCard, 
  User, 
  FileText, 
  Download, 
  Copy, 
  Check, 
  Sparkles, 
  ExternalLink,
  RefreshCw,
  Layers,
  Send
} from 'lucide-react';
import { BotConfig, BankOption } from '../types';

interface VietQRStudioProps {
  config: BotConfig;
  onUpdateConfig: (newConfig: Partial<BotConfig>) => Promise<void>;
  onExecuteCommand: (cmd: string) => void;
}

export const VietQRStudio: React.FC<VietQRStudioProps> = ({
  config,
  onUpdateConfig,
  onExecuteCommand
}) => {
  const [banks, setBanks] = useState<BankOption[]>([
    { code: '970422', shortName: 'MBBank', name: 'Ngân hàng Quân Đội (MB Bank)', logo: 'https://api.vietqr.io/img/MB.png' },
    { code: '970436', shortName: 'Vietcombank', name: 'Ngân hàng Ngoại Thương Việt Nam', logo: 'https://api.vietqr.io/img/VCB.png' },
    { code: '970407', shortName: 'Techcombank', name: 'Ngân hàng Kỹ Thương Việt Nam', logo: 'https://api.vietqr.io/img/TCB.png' },
    { code: '970432', shortName: 'VPBank', name: 'Ngân hàng Việt Nam Thịnh Vượng', logo: 'https://api.vietqr.io/img/VPB.png' },
    { code: '970423', shortName: 'TPBank', name: 'Ngân hàng Tiên Phong', logo: 'https://api.vietqr.io/img/TPB.png' },
    { code: '970416', shortName: 'ACB', name: 'Ngân hàng Á Châu', logo: 'https://api.vietqr.io/img/ACB.png' },
    { code: '970418', shortName: 'BIDV', name: 'Ngân hàng Đầu tư và Phát triển Việt Nam', logo: 'https://api.vietqr.io/img/BIDV.png' },
    { code: '970415', shortName: 'VietinBank', name: 'Ngân hàng Công Thương Việt Nam', logo: 'https://api.vietqr.io/img/CTG.png' },
    { code: '970403', shortName: 'Sacombank', name: 'Ngân hàng Sài Gòn Thương Tín', logo: 'https://api.vietqr.io/img/STB.png' },
    { code: '970405', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp & PT Nông thôn', logo: 'https://api.vietqr.io/img/VBA.png' },
    { code: '970448', shortName: 'OCB', name: 'Ngân hàng Phương Đông', logo: 'https://api.vietqr.io/img/OCB.png' },
    { code: '970441', shortName: 'VIB', name: 'Ngân hàng Quốc Tế', logo: 'https://api.vietqr.io/img/VIB.png' }
  ]);

  // Form states
  const [bankID, setBankID] = useState(config.bankID || '970422');
  const [stk, setStk] = useState(config.stk || '0987654321');
  const [ctk, setCtk] = useState(config.ctk || 'NGUYEN VAN A');
  const [templateID, setTemplateID] = useState(config.templateID || 'compact2');
  const [testAmount, setTestAmount] = useState<number | ''>(50000);
  const [testNote, setTestNote] = useState('Thanh toan dich vu');
  const [copied, setCopied] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setBankID(config.bankID || '970422');
    setStk(config.stk || '0987654321');
    setCtk(config.ctk || 'NGUYEN VAN A');
    setTemplateID(config.templateID || 'compact2');
  }, [config]);

  // Build VietQR direct URL matching index.js:
  // https://api.vietqr.io/image/${bankID}-${stk}-${templateID}.jpg?amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(ctk)}
  const currentQrUrl = `https://api.vietqr.io/image/${bankID}-${stk}-${templateID}.jpg?amount=${testAmount || 0}&addInfo=${encodeURIComponent(testNote)}&accountName=${encodeURIComponent(ctk)}`;

  const handleSaveBankConfig = async () => {
    setIsSaving(true);
    try {
      await onUpdateConfig({
        bankID,
        stk,
        ctk,
        templateID
      });
      setCopied('config_saved');
      setTimeout(() => setCopied(null), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  const selectedBank = banks.find(b => b.code === bankID) || { shortName: 'Bank', name: 'Ngân hàng' };

  const quickAmounts = [10000, 20000, 50000, 100000, 200000, 500000];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400">
              <QrCode className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">VietQR & Banking Automation Studio</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Tự động tạo mã QR chuyển khoản chuẩn VietQR (Napas 247) cho hơn 50+ ngân hàng Việt Nam. Khớp trực tiếp với lệnh <code className="text-rose-400 font-mono font-semibold">{config.prefix}vietqr &lt;số tiền&gt; &lt;nội dung&gt;</code> trong bot.
          </p>
        </div>

        <button
          id="run-vietqr-test-btn"
          onClick={() => onExecuteCommand(`${config.prefix}vietqr ${testAmount || 50000} ${testNote || 'Thanh toan'}`)}
          className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium text-sm shadow-lg shadow-rose-600/20 transition-all self-start md:self-center shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Test Lệnh trên Bot</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form: Bank Configuration */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-rose-400" />
              <span>Cấu hình Tài khoản Ngân hàng (Config)</span>
            </h3>

            {/* Select Bank */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Chọn Ngân hàng thụ hưởng (bankID)
              </label>
              <select
                id="vietqr-bank-select"
                value={bankID}
                onChange={(e) => setBankID(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              >
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.shortName} - {b.name} (BIN: {b.code})
                  </option>
                ))}
              </select>
            </div>

            {/* STK & CTK */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Số tài khoản (STK)
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="vietqr-stk-input"
                    type="text"
                    value={stk}
                    onChange={(e) => setStk(e.target.value)}
                    placeholder="VD: 0987654321"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Chủ tài khoản (CTK - Không dấu)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="vietqr-ctk-input"
                    type="text"
                    value={ctk}
                    onChange={(e) => setCtk(e.target.value.toUpperCase())}
                    placeholder="VD: NGUYEN VAN A"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm uppercase text-slate-100 placeholder-slate-600 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Template ID */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mẫu hiển thị VietQR (Template)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'compact2', label: 'Compact 2 (Chuẩn bot)' },
                  { id: 'compact', label: 'Compact 1' },
                  { id: 'qr_only', label: 'Chỉ mã QR' }
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateID(tpl.id)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all ${
                      templateID === tpl.id
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Save Config Button */}
            <div className="pt-2 flex justify-end">
              <button
                id="save-vietqr-config-btn"
                type="button"
                onClick={handleSaveBankConfig}
                disabled={isSaving}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs border border-slate-700 flex items-center space-x-1.5 transition-colors"
              >
                {copied === 'config_saved' ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-400">Đã lưu cấu hình!</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-rose-400" />
                    <span>Lưu cài đặt Ngân hàng vào Bot</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Test Invoice generator parameters */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <FileText className="w-4 h-4 text-rose-400" />
              <span>Tạo nhanh Hóa đơn / Lệnh test chuyển khoản</span>
            </h3>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Số tiền cần thanh toán (VND)
              </label>
              <input
                id="vietqr-amount-input"
                type="number"
                value={testAmount}
                onChange={(e) => setTestAmount(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="VD: 50000"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-rose-500"
              />
              
              {/* Quick Amount Pills */}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {quickAmounts.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTestAmount(amt)}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-mono text-slate-300 transition-colors"
                  >
                    {amt.toLocaleString()}đ
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Nội dung chuyển khoản (addInfo)
              </label>
              <input
                id="vietqr-note-input"
                type="text"
                value={testNote}
                onChange={(e) => setTestNote(e.target.value)}
                placeholder="VD: Thanh toan don hang #102"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>
        </div>

        {/* Right Preview: Real-time VietQR Image Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center text-center shadow-xl">
            <span className="text-xs font-semibold text-rose-400 uppercase tracking-wider mb-3">
              Xem trước hình ảnh VietQR thực tế
            </span>

            {/* QR Image Frame */}
            <div className="w-full max-w-[280px] bg-white p-3 rounded-2xl shadow-2xl border border-slate-700">
              <img
                src={currentQrUrl}
                alt="VietQR code"
                className="w-full h-auto rounded-xl object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://api.vietqr.io/img/MB.png';
                }}
              />
            </div>

            {/* Bank Summary Details */}
            <div className="w-full mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Ngân hàng:</span>
                <span className="font-semibold text-white">{selectedBank.shortName} ({bankID})</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Số tài khoản:</span>
                <div className="flex items-center space-x-1">
                  <span className="font-mono font-bold text-rose-400">{stk}</span>
                  <button onClick={() => copyText(stk, 'stk')} className="text-slate-500 hover:text-slate-300">
                    {copied === 'stk' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Chủ tài khoản:</span>
                <span className="font-semibold text-white">{ctk}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Số tiền:</span>
                <span className="font-bold text-emerald-400">{(testAmount || 0).toLocaleString()} VND</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nội dung:</span>
                <span className="text-slate-300 font-mono truncate max-w-[150px]">{testNote}</span>
              </div>
            </div>

            {/* Quick Command To Copy */}
            <div className="w-full mt-3">
              <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs">
                <code className="font-mono text-rose-300 truncate">{config.prefix}vietqr {testAmount || 0} {testNote}</code>
                <button
                  onClick={() => copyText(`${config.prefix}vietqr ${testAmount || 0} ${testNote}`, 'cmd')}
                  className="ml-2 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 transition-colors"
                >
                  {copied === 'cmd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
