import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Save, 
  Check, 
  Sparkles, 
  RotateCcw,
  Key,
  CreditCard,
  QrCode,
  DollarSign,
  Layers
} from 'lucide-react';
import { BotConfig } from '../types';

interface ConfigSettingsProps {
  config: BotConfig;
  onUpdateConfig: (newConfig: Partial<BotConfig>) => Promise<void>;
}

export const ConfigSettings: React.FC<ConfigSettingsProps> = ({
  config,
  onUpdateConfig
}) => {
  const [formData, setFormData] = useState<BotConfig>(config);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setFormData(config);
  }, [config]);

  const handleChange = (key: keyof BotConfig, val: any) => {
    setFormData(prev => ({ ...prev, [key]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onUpdateConfig(formData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
              <Settings className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">Full Bot Configuration (config.json)</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Chỉnh sửa toàn bộ các tham số khởi động của bot tự động lưu vào <code className="text-indigo-300 font-mono">config.json</code>.
          </p>
        </div>

        <button
          id="save-all-config-btn"
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm shadow-lg shadow-indigo-600/20 transition-all disabled:opacity-50"
        >
          {saveSuccess ? (
            <>
              <Check className="w-4 h-4 text-emerald-300" />
              <span>Đã lưu thành công!</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Đang lưu...' : 'Lưu toàn bộ Cấu hình'}</span>
            </>
          )}
        </button>
      </div>

      {/* Grid of config sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Core & Prefix */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center space-x-2 border-b border-slate-800 pb-3">
            <Key className="w-4 h-4 text-indigo-400" />
            <span>Tiền tố &amp; ID Hệ thống</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Bot Prefix (Tiền tố lệnh)
            </label>
            <input
              id="cfg-prefix-input"
              type="text"
              value={formData.prefix}
              onChange={(e) => handleChange('prefix', e.target.value)}
              placeholder="."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Slot Category ID (Category tạo ticket: .sc)
            </label>
            <input
              id="cfg-category-input"
              type="text"
              value={formData.slotCategoryID}
              onChange={(e) => handleChange('slotCategoryID', e.target.value)}
              placeholder="VD: 112233445566778899"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Binance ID (.setbinid)
            </label>
            <input
              id="cfg-binance-input"
              type="text"
              value={formData.binanceID}
              onChange={(e) => handleChange('binanceID', e.target.value)}
              placeholder="VD: 123456789"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* VietQR Bank Settings */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center space-x-2 border-b border-slate-800 pb-3">
            <CreditCard className="w-4 h-4 text-rose-400" />
            <span>Ngân hàng Việt Nam (VietQR)</span>
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Bank BIN ID (970422, 970436...)
              </label>
              <input
                id="cfg-bankid-input"
                type="text"
                value={formData.bankID}
                onChange={(e) => handleChange('bankID', e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Template ID
              </label>
              <input
                id="cfg-template-input"
                type="text"
                value={formData.templateID}
                onChange={(e) => handleChange('templateID', e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Số tài khoản (STK: .setstk)
            </label>
            <input
              id="cfg-stk-input"
              type="text"
              value={formData.stk}
              onChange={(e) => handleChange('stk', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Chủ tài khoản (CTK: .setctk)
            </label>
            <input
              id="cfg-ctk-input"
              type="text"
              value={formData.ctk}
              onChange={(e) => handleChange('ctk', e.target.value.toUpperCase())}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs uppercase text-slate-100 focus:outline-none focus:border-rose-500"
            />
          </div>
        </div>

        {/* UPI & Foreign Payment */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center space-x-2 border-b border-slate-800 pb-3">
            <QrCode className="w-4 h-4 text-emerald-400" />
            <span>UPI ID &amp; QR Codes (.upi / .qr)</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              UPI ID 1 (.setupi)
            </label>
            <input
              id="cfg-upi1-input"
              type="text"
              value={formData.upi}
              onChange={(e) => handleChange('upi', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              UPI ID 2 (.setupi2)
            </label>
            <input
              id="cfg-upi2-input"
              type="text"
              value={formData.upi2}
              onChange={(e) => handleChange('upi2', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              QR Image URL 1 (.setqr)
            </label>
            <input
              id="cfg-qr1-input"
              type="text"
              value={formData.qr}
              onChange={(e) => handleChange('qr', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Crypto LTC */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center space-x-2 border-b border-slate-800 pb-3">
            <DollarSign className="w-4 h-4 text-amber-400" />
            <span>LTC Addresses (.addy / .bal)</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              LTC Address 1 (.setaddy)
            </label>
            <input
              id="cfg-ltc1-input"
              type="text"
              value={formData.ltcAddy}
              onChange={(e) => handleChange('ltcAddy', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              LTC Address 2 (.setaddy2)
            </label>
            <input
              id="cfg-ltc2-input"
              type="text"
              value={formData.ltcAddy2}
              onChange={(e) => handleChange('ltcAddy2', e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Voice 24/7 & AFK Section */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 md:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center space-x-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span>Cấu Hình Treo Voice 24/7 AFK (Voice Channel Stay &amp; Auto Reconnect)</span>
            </h3>
            <div className="flex items-center space-x-2 bg-emerald-950/40 border border-emerald-500/30 px-3 py-1 rounded-lg">
              <span className="text-xs text-emerald-300 font-medium">Lệnh Discord:</span>
              <code className="text-xs font-mono text-emerald-200">{formData.prefix || '.'}vc247 on &lt;id&gt; | {formData.prefix || '.'}vcleave</code>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                ID Kênh Voice Treo 24/7 (Voice Channel ID)
              </label>
              <input
                id="cfg-voice247-channel-input"
                type="text"
                value={formData.voice247?.channelId || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData(prev => ({
                    ...prev,
                    voice247: {
                      enabled: prev.voice247?.enabled ?? false,
                      channelId: val,
                      selfMute: prev.voice247?.selfMute ?? true,
                      selfDeaf: prev.voice247?.selfDeaf ?? true,
                      selfVideo: prev.voice247?.selfVideo ?? false
                    }
                  }));
                }}
                placeholder="VD: 112233445566778899"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              <p className="text-[11px] text-slate-500">
                Tài khoản sẽ tự động kết nối vào kênh này khi khởi động và tự kết nối lại nếu bị ngắt kết nối.
              </p>
            </div>

            <div className="space-y-3 p-3 bg-slate-950 rounded-xl border border-slate-800">
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-300 font-medium">Bật Treo 24/7</span>
                <input
                  type="checkbox"
                  checked={Boolean(formData.voice247?.enabled)}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData(prev => ({
                      ...prev,
                      voice247: {
                        enabled: checked,
                        channelId: prev.voice247?.channelId || '',
                        selfMute: prev.voice247?.selfMute ?? true,
                        selfDeaf: prev.voice247?.selfDeaf ?? true,
                        selfVideo: prev.voice247?.selfVideo ?? false
                      }
                    }));
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-300 font-medium">Tự động Mute Mic</span>
                <input
                  type="checkbox"
                  checked={formData.voice247?.selfMute !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData(prev => ({
                      ...prev,
                      voice247: {
                        enabled: prev.voice247?.enabled ?? false,
                        channelId: prev.voice247?.channelId || '',
                        selfMute: checked,
                        selfDeaf: prev.voice247?.selfDeaf ?? true,
                        selfVideo: prev.voice247?.selfVideo ?? false
                      }
                    }));
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-300 font-medium">Tự động Deafen Tai Nghe</span>
                <input
                  type="checkbox"
                  checked={formData.voice247?.selfDeaf !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormData(prev => ({
                      ...prev,
                      voice247: {
                        enabled: prev.voice247?.enabled ?? false,
                        channelId: prev.voice247?.channelId || '',
                        selfMute: prev.voice247?.selfMute ?? true,
                        selfDeaf: checked,
                        selfVideo: prev.voice247?.selfVideo ?? false
                      }
                    }));
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-slate-900 border-slate-700"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Snipe & Anti-Delete Section */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 md:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center space-x-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Tự Động Ghi Nhớ &amp; Bắt Tin Nhắn Bị Xóa (Snipe &amp; Anti-Delete Logger)</span>
            </h3>
            <div className="flex items-center space-x-2 bg-cyan-950/40 border border-cyan-500/30 px-3 py-1 rounded-lg">
              <span className="text-xs text-cyan-300 font-medium">Lệnh Discord:</span>
              <code className="text-xs font-mono text-cyan-200">{formData.prefix || '.'}snipe | {formData.prefix || '.'}antidelete on/off</code>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-4">
              <div>
                <h4 className="text-xs font-bold text-slate-200">Tự động phát hiện &amp; gửi lại ngay (Auto-Resend)</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Mặc định TẮT (chỉ xem khi gõ <code className="text-cyan-300">{formData.prefix || '.'}snipe</code>). Bật nếu muốn bot tự động gửi lại ngay khi ai đó vừa bấm xóa tin nhắn.
                </p>
              </div>
              <button
                type="button"
                id="toggle-antidelete-btn"
                onClick={() => handleChange('autoResendDeleted', !Boolean(formData.autoResendDeleted))}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  Boolean(formData.autoResendDeleted) ? 'bg-cyan-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    Boolean(formData.autoResendDeleted) ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-4">
              <div>
                <h4 className="text-xs font-bold text-slate-200">Lưu bộ nhớ Snipe (Cho lệnh {formData.prefix || '.'}snipe)</h4>
                <p className="text-xs text-slate-400 mt-1">
                  Ghi nhớ 20 tin nhắn xóa &amp; chỉnh sửa gần nhất trong từng kênh. Dùng lệnh <code className="text-cyan-300">{formData.prefix || '.'}s</code> hoặc <code className="text-cyan-300">{formData.prefix || '.'}es</code> để xem.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-semibold whitespace-nowrap">
                Hoạt động
              </span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
