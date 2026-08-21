import React, { useState } from 'react';
import { 
  Cpu, 
  MessageSquare, 
  Clock, 
  Send, 
  Plus, 
  Trash2, 
  Sparkles, 
  Image as ImageIcon, 
  UserCheck, 
  Check, 
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Mic,
  MicOff,
  Headphones,
  Volume2,
  VolumeX,
  Radio,
  Video,
  VideoOff,
  ShieldAlert,
  ShieldCheck,
  Play,
  Square,
  Lock,
  Zap
} from 'lucide-react';
import { AutoResponseItem, AutoMessageItem, AutoDMConfig, UserAutoReplyItem, BotConfig } from '../types';

export function extractDiscordChannelId(input: string): string {
  if (!input) return '';
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/channels\/(?:\d+|@me)\/(\d+)/i);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  const mentionMatch = trimmed.match(/<#(\d+)>/);
  if (mentionMatch && mentionMatch[1]) return mentionMatch[1];
  const idMatches = trimmed.match(/\d{16,21}/g);
  if (idMatches && idMatches.length > 0) return idMatches[idMatches.length - 1];
  return trimmed.replace(/[^0-9]/g, '');
}

interface AutomationHubProps {
  prefix: string;
  config?: BotConfig;
  onUpdateConfig?: (newConfig: Partial<BotConfig>) => Promise<void>;
  autoResponses: Record<string, Array<{ content: string; image?: string }>>;
  autoMessages: Record<string, { time: number; content: string; status?: string }>;
  autoDmConfig: AutoDMConfig;
  userAutoReplies: Record<string, UserAutoReplyItem>;
  onSaveAR: (trigger: string, responses: Array<{ content: string; image?: string }>) => Promise<void>;
  onDeleteAR: (trigger: string) => Promise<void>;
  onSaveAM: (channelId: string, time: number, content: string) => Promise<void>;
  onDeleteAM: (channelId: string) => Promise<void>;
  onSaveADM: (delay: number, responses: string[], active: boolean) => Promise<void>;
  onExecuteCommand: (cmd: string) => void;
}

export const AutomationHub: React.FC<AutomationHubProps> = ({
  prefix,
  config,
  onUpdateConfig,
  autoResponses,
  autoMessages,
  autoDmConfig,
  userAutoReplies,
  onSaveAR,
  onDeleteAR,
  onSaveAM,
  onDeleteAM,
  onSaveADM,
  onExecuteCommand
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'ar' | 'am' | 'adm' | 'vc' | 'antidel' | 'spam' | 'antiban'>('vc');

  // Voice 24/7 states
  const [voiceChannelId, setVoiceChannelId] = useState(config?.voice247?.channelId || '');
  const [voiceEnabled, setVoiceEnabled] = useState(Boolean(config?.voice247?.enabled));
  const [voiceSelfMute, setVoiceSelfMute] = useState(config?.voice247?.selfMute !== false);
  const [voiceSelfDeaf, setVoiceSelfDeaf] = useState(config?.voice247?.selfDeaf !== false);
  const [voiceSelfVideo, setVoiceSelfVideo] = useState(Boolean(config?.voice247?.selfVideo));
  const [voiceSavedStatus, setVoiceSavedStatus] = useState<string | null>(null);

  // AR form states
  const [arTrigger, setArTrigger] = useState('');
  const [arContent, setArContent] = useState('');
  const [arImage, setArImage] = useState('');

  // AM form states
  const [amChannelId, setAmChannelId] = useState('');
  const [amTime, setAmTime] = useState<number>(60);
  const [amContent, setAmContent] = useState('');

  // ADM form states
  const [admDelay, setAdmDelay] = useState<number>(autoDmConfig.delay || 2);
  const [admResponsesText, setAdmResponsesText] = useState(autoDmConfig.responses?.join('\n') || '');
  const [admActive, setAdmActive] = useState<boolean>(autoDmConfig.active !== false);

  // Spam Builder states
  const [builderCount, setBuilderCount] = useState<number>(10);
  const [builderDelay, setBuilderDelay] = useState<string>('500ms');
  const [builderContent, setBuilderContent] = useState<string>('Xin chào {i}! [{time}]');
  const [builderType, setBuilderType] = useState<'spam' | 'fastspam' | 'ghostspam'>('spam');
  const [copiedSpamCmd, setCopiedSpamCmd] = useState<boolean>(false);

  const handleSaveVoice247 = async (enabledState: boolean = voiceEnabled) => {
    if (!onUpdateConfig) return;
    const cleanId = extractDiscordChannelId(voiceChannelId);
    if (!cleanId && enabledState) {
      setVoiceSavedStatus('❌ Vui lòng nhập ID Kênh Voice hợp lệ (gồm 17-19 chữ số hoặc link kênh).');
      return;
    }
    setVoiceChannelId(cleanId);
    try {
      await onUpdateConfig({
        voice247: {
          enabled: enabledState,
          channelId: cleanId,
          selfMute: voiceSelfMute,
          selfDeaf: voiceSelfDeaf,
          selfVideo: voiceSelfVideo
        }
      });
      setVoiceSavedStatus(enabledState ? `🟢 Đã lưu & kích hoạt Treo Voice 24/7 (Kênh ID: ${cleanId})!` : '🔴 Đã lưu và tắt Treo Voice 24/7!');
      setTimeout(() => setVoiceSavedStatus(null), 4000);
    } catch (e: any) {
      setVoiceSavedStatus(`❌ Lỗi: ${e.message}`);
    }
  };

  const handleAddAR = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!arTrigger.trim() || (!arContent.trim() && !arImage.trim())) return;
    await onSaveAR(arTrigger.trim(), [{ content: arContent.trim(), image: arImage.trim() || undefined }]);
    setArTrigger('');
    setArContent('');
    setArImage('');
  };

  const handleAddAM = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amChannelId.trim() || !amContent.trim()) return;
    await onSaveAM(amChannelId.trim(), amTime || 60, amContent.trim());
    setAmChannelId('');
    setAmContent('');
  };

  const handleSaveADM = async () => {
    const list = admResponsesText
      .split('\n')
      .map(r => r.trim())
      .filter(r => r.length > 0);
    await onSaveADM(admDelay, list, admActive);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
              <Cpu className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">Automation & Auto Responder Hub</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Tự động treo Voice 24/7 AFK, phản hồi tin nhắn theo từ khoá, hẹn giờ gửi tin định kỳ và tự động trả lời DM.
          </p>
        </div>

        {/* Sub-tabs switch */}
        <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 self-start md:self-center flex-wrap gap-1">
          {[
            { id: 'vc', label: '🎙️ Treo Voice 24/7' },
            { id: 'ar', label: 'Auto Response (.ar)' },
            { id: 'am', label: 'Auto Message (.am)' },
            { id: 'adm', label: 'Auto DM (.adm)' },
            { id: 'antidel', label: 'Bắt Tin Xóa (.snipe)' },
            { id: 'spam', label: '🚀 Spam Chat (.spam)' },
            { id: 'antiban', label: '🛡️ Anti Vô Hiệu Hóa' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeSubTab === tab.id
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 0. TREO VOICE 24/7 TAB */}
      {activeSubTab === 'vc' && (
        <div className="space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div className="flex items-center space-x-3">
                <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl">
                  <Radio className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    Treo Voice 24/7 (Voice Channel Stay &amp; AFK)
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      voiceEnabled 
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                        : 'bg-slate-800 text-slate-400'
                    }`}>
                      {voiceEnabled ? '🟢 Đang Bật 24/7' : '⚪ Đang Tắt'}
                    </span>
                  </h3>
                  <p className="text-slate-400 text-xs mt-1">
                    Giúp tài khoản tự động vào phòng Voice và ở lại 24/24. Nếu bị ngắt kết nối hoặc mạng lag, bot sẽ <b>tự động kết nối lại (Auto Reconnect)</b> sau 5 giây!
                  </p>
                </div>
              </div>

              {/* Status Alert */}
              {voiceSavedStatus && (
                <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-emerald-500/30 text-xs text-emerald-400 font-medium animate-fade-in">
                  {voiceSavedStatus}
                </div>
              )}
            </div>

            {/* Config Form */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    ID Kênh Voice Cần Treo (Voice Channel ID hoặc Link) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    id="vc-channel-id-input"
                    type="text"
                    value={voiceChannelId}
                    onChange={(e) => setVoiceChannelId(e.target.value)}
                    onBlur={() => {
                      const clean = extractDiscordChannelId(voiceChannelId);
                      if (clean) setVoiceChannelId(clean);
                    }}
                    placeholder="VD: 1536684962655506533 hoặc link https://discord.com/channels/..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                  {voiceChannelId && extractDiscordChannelId(voiceChannelId) && extractDiscordChannelId(voiceChannelId) !== voiceChannelId && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                      <span>✨ Nhận diện ID Kênh:</span>
                      <code className="font-mono font-bold">{extractDiscordChannelId(voiceChannelId)}</code>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500 mt-1">
                    💡 <b>Cách lấy ID:</b> Nhập ID kênh Voice hoặc dán trực tiếp đường link kênh Discord (VD: <code>https://discord.com/channels/.../...</code>), hệ thống sẽ tự trích xuất ID chính xác.
                  </p>
                </div>

                {/* Toggles */}
                <div className="space-y-3 pt-2">
                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${voiceSelfMute ? 'bg-amber-500/10 text-amber-400' : 'bg-slate-800 text-slate-400'}`}>
                        {voiceSelfMute ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-200">Tự Động Mute Mic (Self Mute)</div>
                        <div className="text-[11px] text-slate-500">Tắt mic khi vào phòng voice để tránh phát tiếng ồn</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={voiceSelfMute}
                      onChange={(e) => setVoiceSelfMute(e.target.checked)}
                      className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-950 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${voiceSelfDeaf ? 'bg-indigo-500/10 text-indigo-400' : 'bg-slate-800 text-slate-400'}`}>
                        {voiceSelfDeaf ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-200">Tự Động Điếc Tai Nghe (Self Deafen)</div>
                        <div className="text-[11px] text-slate-500">Tắt âm thanh trong voice giúp tiết kiệm băng thông và tài nguyên</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={voiceSelfDeaf}
                      onChange={(e) => setVoiceSelfDeaf(e.target.checked)}
                      className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-950 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer hover:border-slate-700 transition-colors">
                    <div className="flex items-center space-x-3">
                      <div className={`p-2 rounded-lg ${voiceSelfVideo ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-400'}`}>
                        {voiceSelfVideo ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-200">Bật Camera Ảo (Self Video)</div>
                        <div className="text-[11px] text-slate-500">Bật icon camera trong phòng Voice (tuỳ chọn)</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={voiceSelfVideo}
                      onChange={(e) => setVoiceSelfVideo(e.target.checked)}
                      className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-emerald-600 focus:ring-emerald-500 focus:ring-offset-slate-950 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceEnabled(true);
                      handleSaveVoice247(true);
                    }}
                    disabled={!voiceChannelId.trim()}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Lưu &amp; Bật Treo Voice Ngay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVoiceEnabled(false);
                      handleSaveVoice247(false);
                      onExecuteCommand(`${prefix}vcleave`);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center space-x-2"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Tắt Treo &amp; Rời Kênh</span>
                  </button>
                </div>
              </div>

              {/* Discord Voice Commands Quick Guide */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center space-x-2 text-slate-200 font-bold text-sm">
                  <Headphones className="w-4 h-4 text-emerald-400" />
                  <span>Lệnh Treo Voice Trực Tiếp Trong Discord</span>
                </div>
                <p className="text-slate-400 text-xs">
                  Bạn có thể điều khiển trực tiếp bằng cách gõ lệnh từ tài khoản Discord của mình:
                </p>

                <div className="space-y-2.5">
                  <div className="p-3 bg-slate-900 rounded-lg border border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono text-emerald-400 font-bold">{prefix}vc247 on &lt;id_kênh&gt;</code>
                      <span className="text-[10px] text-slate-500">hoặc {prefix}stayvc</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Bật chế độ treo 24/7 và vào ngay phòng voice đó.</p>
                  </div>

                  <div className="p-3 bg-slate-900 rounded-lg border border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono text-rose-400 font-bold">{prefix}vc247 off</code>
                      <span className="text-[10px] text-slate-500">hoặc {prefix}vcleave</span>
                    </div>
                    <p className="text-[11px] text-slate-400">Tắt chế độ treo 24/7 và rời khỏi phòng voice.</p>
                  </div>

                  <div className="p-3 bg-slate-900 rounded-lg border border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono text-cyan-400 font-bold">{prefix}vcjoin &lt;id_kênh&gt;</code>
                    </div>
                    <p className="text-[11px] text-slate-400">Vào phòng voice ngay tức thì (chế độ thường).</p>
                  </div>

                  <div className="p-3 bg-slate-900 rounded-lg border border-slate-800/80 space-y-1">
                    <div className="flex items-center justify-between">
                      <code className="text-xs font-mono text-amber-400 font-bold">{prefix}vcmute &lt;on|off&gt;</code>
                      <code className="text-xs font-mono text-indigo-400 font-bold">{prefix}vcdeaf &lt;on|off&gt;</code>
                    </div>
                    <p className="text-[11px] text-slate-400">Tắt/bật mic hoặc tắt/bật âm thanh khi đang trong voice.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. AUTO RESPONSE (.ar) TAB */}
      {activeSubTab === 'ar' && (
        <div className="space-y-6">
          {/* Add AR Form */}
          <form onSubmit={handleAddAR} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>Thêm phản hồi tự động mới ({prefix}ar &lt;trigger&gt;, &lt;resp | image_url&gt;)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Từ khoá kích hoạt (Trigger)
                </label>
                <input
                  id="ar-trigger-input"
                  type="text"
                  value={arTrigger}
                  onChange={(e) => setArTrigger(e.target.value)}
                  placeholder="VD: chao, gia bot, stk"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nội dung phản hồi (Text)
                </label>
                <input
                  id="ar-content-input"
                  type="text"
                  value={arContent}
                  onChange={(e) => setArContent(e.target.value)}
                  placeholder="VD: Chào bạn! Cần hỗ trợ gì cứ nhắn mình nhé."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Link ảnh / GIF kèm theo (Tuỳ chọn)
                </label>
                <input
                  id="ar-image-input"
                  type="text"
                  value={arImage}
                  onChange={(e) => setArImage(e.target.value)}
                  placeholder="https://example.com/image.gif"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                id="add-ar-btn"
                type="submit"
                disabled={!arTrigger.trim()}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow-md shadow-purple-600/20 flex items-center space-x-1.5 transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm Auto-Response</span>
              </button>
            </div>
          </form>

          {/* AR List Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex justify-between items-center">
              <h4 className="text-sm font-semibold text-white">Danh sách Auto-Responses đang hoạt động</h4>
              <button
                onClick={() => onExecuteCommand(`${prefix}ar_list`)}
                className="text-xs text-purple-400 hover:underline font-mono"
              >
                {prefix}ar_list
              </button>
            </div>

            <div className="divide-y divide-slate-800/60">
              {Object.entries(autoResponses).length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Chưa có Auto-Response nào. Hãy thêm từ khoá ở trên.
                </div>
              ) : (
                Object.entries(autoResponses).map(([trig, respList]) => (
                  <div key={trig} className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-slate-950/40 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-purple-400 bg-purple-950/80 px-2 py-0.5 rounded border border-purple-800/40">
                          "{trig}"
                        </span>
                        <span className="text-xs text-slate-300">
                          {respList[0]?.content || '[Không có chữ]'}
                        </span>
                      </div>
                      {respList[0]?.image && (
                        <div className="flex items-center space-x-1 text-[11px] text-slate-500 font-mono">
                          <ImageIcon className="w-3 h-3 text-purple-400" />
                          <span className="truncate max-w-sm">{respList[0].image}</span>
                        </div>
                      )}
                    </div>

                    <button
                      id={`del-ar-${trig}`}
                      onClick={() => onDeleteAR(trig)}
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                      title="Xóa Trigger"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. AUTO MESSAGE (.am) TAB */}
      {activeSubTab === 'am' && (
        <div className="space-y-6">
          <form onSubmit={handleAddAM} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Clock className="w-4 h-4 text-purple-400" />
              <span>Thêm lịch gửi tin nhắn tự động ({prefix}am &lt;time_seconds&gt; &lt;channel_id&gt; &lt;content&gt;)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  ID Kênh Discord (channelId)
                </label>
                <input
                  id="am-channel-input"
                  type="text"
                  value={amChannelId}
                  onChange={(e) => setAmChannelId(e.target.value)}
                  placeholder="VD: 123456789012345678"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Chu kỳ (Giây)
                </label>
                <input
                  id="am-time-input"
                  type="number"
                  min={5}
                  value={amTime}
                  onChange={(e) => setAmTime(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nội dung tin nhắn
                </label>
                <input
                  id="am-content-input"
                  type="text"
                  value={amContent}
                  onChange={(e) => setAmContent(e.target.value)}
                  placeholder="VD: Shop uy tín, liên hệ ngay để nhận ưu đãi!"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                id="add-am-btn"
                type="submit"
                disabled={!amChannelId.trim() || !amContent.trim()}
                className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow-md shadow-purple-600/20 flex items-center space-x-1.5 transition-colors disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Bắt đầu Auto-Message</span>
              </button>
            </div>
          </form>

          {/* AM List */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex justify-between items-center">
              <h4 className="text-sm font-semibold text-white">Danh sách Kênh đang Auto Message</h4>
              <button
                onClick={() => onExecuteCommand(`${prefix}am_list`)}
                className="text-xs text-purple-400 hover:underline font-mono"
              >
                {prefix}am_list
              </button>
            </div>

            <div className="divide-y divide-slate-800/60">
              {Object.entries(autoMessages).length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Chưa có Auto-Message nào được lập lịch.
                </div>
              ) : (
                Object.entries(autoMessages).map(([chId, msgItem]: [string, any]) => (
                  <div key={chId} className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-slate-950/40 transition-colors">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-xs font-bold text-slate-200">
                          #{chId}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Mỗi {msgItem.time}s
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{msgItem.content}</p>
                    </div>

                    <button
                      id={`del-am-${chId}`}
                      onClick={() => onDeleteAM(chId)}
                      className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                      title="Dừng Auto Message"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. AUTO DM (.adm) TAB */}
      {activeSubTab === 'adm' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <MessageSquare className="w-4 h-4 text-purple-400" />
              <span>Tự động phản hồi tin nhắn riêng (Auto DM Reply: {prefix}adm)</span>
            </h3>

            <button
              onClick={() => setAdmActive(!admActive)}
              className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                admActive ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {admActive ? <ToggleRight className="w-4 h-4 text-emerald-400" /> : <ToggleLeft className="w-4 h-4 text-slate-500" />}
              <span>{admActive ? 'Đang Bật' : 'Đã Tắt'}</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Độ trễ phản hồi (Giây)
            </label>
            <input
              id="adm-delay-input"
              type="number"
              min={0}
              value={admDelay}
              onChange={(e) => setAdmDelay(Number(e.target.value))}
              className="w-48 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Danh sách câu trả lời ngẫu nhiên (Mỗi dòng 1 câu)
            </label>
            <textarea
              id="adm-responses-textarea"
              rows={4}
              value={admResponsesText}
              onChange={(e) => setAdmResponsesText(e.target.value)}
              placeholder="Chào bạn, hiện tại mình đang bận một chút, sẽ phản hồi bạn ngay nhé!&#10;Cảm ơn bạn đã nhắn tin. Vui lòng để lại nội dung cần hỗ trợ."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              id="save-adm-btn"
              onClick={handleSaveADM}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs shadow-md shadow-purple-600/20 flex items-center space-x-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Lưu Cài đặt Auto DM</span>
            </button>
          </div>
        </div>
      )}

      {/* 4. Anti-Delete & Snipe Panel */}
      {activeSubTab === 'antidel' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>Tính năng Tự Động Ghi Nhớ &amp; Bắt Tin Nhắn Bị Xóa (Snipe &amp; Anti-Delete)</span>
            </h3>
            <p className="text-slate-400 text-xs mt-1">
              Bot liên tục lắng nghe và lưu lại nội dung tin nhắn, hình ảnh ngay khi được gửi. Khi có người xóa hoặc sửa, bot có thể tự động gửi lại ngay hoặc cho phép bạn tra cứu qua lệnh chat.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-mono text-xs font-bold">{prefix}snipe</span>
                <span className="text-xs text-slate-300 font-semibold">(hoặc {prefix}s)</span>
              </div>
              <p className="text-xs text-slate-400">
                Hiển thị tin nhắn bị xóa gần nhất trong kênh hiện tại (kèm tên người gửi, thời gian và ảnh đính kèm).
              </p>
              <div className="pt-1">
                <code className="text-[11px] font-mono text-slate-300 bg-slate-900 px-2 py-1 rounded block">
                  {prefix}snipe 1 (tin mới nhất) | {prefix}snipe 2 (tin trước đó)
                </code>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-mono text-xs font-bold">{prefix}editsnipe</span>
                <span className="text-xs text-slate-300 font-semibold">(hoặc {prefix}es)</span>
              </div>
              <p className="text-xs text-slate-400">
                Hiển thị nội dung ban đầu (trước khi sửa) và nội dung mới của tin nhắn vừa bị người khác chỉnh sửa.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-mono text-xs font-bold">{prefix}antidelete on / off</span>
              </div>
              <p className="text-xs text-slate-400">
                Bật / Tắt chế độ <b>Auto-Resend</b>: Bất cứ ai trong kênh xóa tin nhắn, bot sẽ tự động gửi lại nội dung đó ngay lập tức!
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 font-mono text-xs font-bold">{prefix}clearsnipe</span>
              </div>
              <p className="text-xs text-slate-400">
                Xóa sạch bộ nhớ lưu trữ tin nhắn bị xóa trong kênh hiện tại.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 5. Spam & Fast Send Panel */}
      {activeSubTab === 'spam' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-5">
            <div>
              <h3 className="text-base font-bold text-white flex items-center space-x-2">
                <Send className="w-5 h-5 text-rose-400" />
                <span>Hệ Thống Spam Tin Nhắn Tự Động &amp; Tuỳ Chỉnh Thời Gian Delay</span>
              </h3>
              <p className="text-slate-400 text-xs mt-1">
                Tự động xóa lệnh ngay khi gửi, hỗ trợ tuỳ chỉnh khoảng cách thời gian giữa các tin nhắn (<code className="text-rose-300 font-mono">1s</code>, <code className="text-rose-300 font-mono">500ms</code>, <code className="text-rose-300 font-mono">2s</code>) và biến đếm thông minh.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onExecuteCommand?.(`${prefix}stopspam`)}
                className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Square className="w-3.5 h-3.5 text-amber-400" />
                <span>Dừng Spam Ngay ({prefix}stopspam)</span>
              </button>
            </div>
          </div>

          {/* Interactive Spam Generator Tool */}
          <div className="p-5 rounded-2xl bg-slate-950 border border-rose-500/20 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-4 h-4" />
                Bộ Tạo Lệnh &amp; Điều Chỉnh Thời Gian Spam
              </span>
              <span className="text-[11px] text-slate-500 font-mono">Xem trước &amp; Copy lệnh tức thì</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Type selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Chế độ Spam</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'spam', label: 'Thường (.spam)' },
                    { id: 'fastspam', label: 'Siêu tốc (75ms)' },
                    { id: 'ghostspam', label: 'Tàng hình (Ghost)' }
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBuilderType(t.id as any)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        builderType === t.id
                          ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message count */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Số lượng tin nhắn (1 - 300)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={builderCount}
                  onChange={(e) => setBuilderCount(Math.min(300, Math.max(1, parseInt(e.target.value) || 1)))}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Delay Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Thời gian nghỉ (Delay giữa mỗi tin)
                </label>
                <div className="space-y-1.5">
                  <div className="flex gap-1 flex-wrap">
                    {['75ms', '150ms', '500ms', '1s', '2s', '5s'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setBuilderDelay(d)}
                        className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${
                          builderDelay === d
                            ? 'bg-rose-600 text-white border-rose-500 font-bold'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={builderDelay}
                    onChange={(e) => setBuilderDelay(e.target.value)}
                    placeholder="VD: 500ms, 1s, 2s, 0.5s..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>
            </div>

            {/* Spam content */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-300">Nội dung tin nhắn spam</label>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-400">Thêm biến:</span>
                  <button
                    type="button"
                    onClick={() => setBuilderContent((prev) => prev + ' {i}')}
                    className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300 hover:bg-slate-800 text-[10px] font-mono"
                  >
                    + {'{i}'} (số thứ tự)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderContent((prev) => prev + ' {time}')}
                    className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300 hover:bg-slate-800 text-[10px] font-mono"
                  >
                    + {'{time}'} (giờ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderContent((prev) => prev + ' {rand}')}
                    className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-purple-300 hover:bg-slate-800 text-[10px] font-mono"
                  >
                    + {'{rand}'} (ngẫu nhiên)
                  </button>
                </div>
              </div>
              <input
                type="text"
                value={builderContent}
                onChange={(e) => setBuilderContent(e.target.value)}
                placeholder="VD: Xin chào {i}! Hôm nay là ngày tuyệt vời [{time}]"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            {/* Preview and Execute bar */}
            {(() => {
              const cmdStr =
                builderType === 'fastspam'
                  ? `${prefix}fastspam ${builderCount} ${builderContent}`
                  : `${prefix}${builderType} ${builderCount} ${builderDelay} ${builderContent}`;
              return (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
                  <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
                    <span className="text-[11px] text-slate-400 font-semibold shrink-0">Lệnh Discord:</span>
                    <code className="text-xs font-mono text-rose-300 bg-black/40 px-2.5 py-1 rounded border border-rose-500/30 whitespace-nowrap">
                      {cmdStr}
                    </code>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(cmdStr);
                        setCopiedSpamCmd(true);
                        setTimeout(() => setCopiedSpamCmd(false), 2000);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors flex items-center gap-1"
                    >
                      <Check className={`w-3.5 h-3.5 ${copiedSpamCmd ? 'text-emerald-400' : 'text-slate-400'}`} />
                      <span>{copiedSpamCmd ? 'Đã sao chép!' : 'Copy Lệnh'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onExecuteCommand?.(cmdStr)}
                      className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-colors flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Chạy Lệnh Này</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Detailed Documentation Guide Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 font-mono text-xs font-bold">
                  {prefix}spam &lt;số&gt; [thời_gian] &lt;text&gt;
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Gửi liên tiếp với khoảng thời gian delay tuỳ chỉnh. Hỗ trợ đủ định dạng:
              </p>
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-rose-400">{prefix}spam 10 1s Alo xin chào</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; 10 tin, mỗi tin cách nhau 1 giây (1s)</div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-rose-400">{prefix}spam 20 500ms Tin nhắn {'{i}'}</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; 20 tin, mỗi tin cách nhau 500 mili-giây</div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-rose-400">{prefix}spam 5 2s Gửi thông báo</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; 5 tin, mỗi tin cách nhau 2 giây (2s)</div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-mono text-xs font-bold">
                  {prefix}ghostspam &amp; {prefix}fastspam
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Các biến thể spam cao cấp chống flood &amp; không để lại dấu vết:
              </p>
              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-cyan-400">{prefix}ghostspam 10 1s Nội dung ẩn</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; Gửi xong tự xóa sau 800ms (Ghost Spam)</div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-cyan-400">{prefix}fastspam 20 Chào bạn</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; Tốc độ siêu thanh Turbo 75ms/tin</div>
                </div>
                <div className="text-[11px] font-mono text-slate-300 bg-slate-900 p-2 rounded">
                  <span className="text-cyan-400">{prefix}clear 30</span>
                  <div className="text-[10px] text-slate-500 mt-0.5">&rarr; Dọn sạch 30 tin nhắn của bạn sau khi spam</div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 font-mono text-xs font-bold">
                  {prefix}stopspam / {prefix}sspam
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Dừng ngay lập tức quá trình spam đang chạy trên kênh hiện tại.
              </p>
              <div className="p-3 bg-slate-900 rounded-lg space-y-1.5 text-xs text-slate-300 mt-2 border border-slate-800">
                <div className="font-semibold text-amber-300">💡 Bảng đơn vị thời gian:</div>
                <ul className="text-[11px] text-slate-400 space-y-1 font-mono">
                  <li>• <span className="text-slate-200">50ms, 100ms, 500ms</span> (Mili-giây)</li>
                  <li>• <span className="text-slate-200">1s, 2s, 0.5s, 5s</span> (Giây)</li>
                  <li>• <span className="text-slate-200">1m, 2m</span> (Phút)</li>
                  <li>• <span className="text-slate-200">-d 1s</span> hoặc <span className="text-slate-200">--delay 500ms</span></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 6. Anti Disable & Account Protection Panel */}
      {activeSubTab === 'antiban' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <span>Hệ Thống Anti-Vô Hiệu Hóa (Chống Khóa &amp; Quét Tài Khoản)</span>
              </h3>
              <p className="text-slate-400 text-xs mt-1">
                Tất cả các kết nối Gateway và Worker đã được tích hợp sẵn 5 lớp ngụy trang bảo vệ tài khoản Discord khỏi hệ thống tự động gắn cờ (Auto-Spam Flag) của Discord.
              </p>
            </div>
            <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              ĐANG KÍCH HOẠT
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-emerald-400 font-semibold text-xs">
                <Lock className="w-4 h-4" />
                <span>Ngụy Trang Discord Desktop Client</span>
              </div>
              <p className="text-xs text-slate-400">
                Gói tin Gateway bắt tay với định danh <code className="text-emerald-300 font-mono">Windows / Discord Client</code> thay vì bot script thông thường, tránh bị Discord xếp vào diện bot spam.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-cyan-400 font-semibold text-xs">
                <Clock className="w-4 h-4" />
                <span>Rate-Limit Safety Delay</span>
              </div>
              <p className="text-xs text-slate-400">
                Lệnh <code className="text-cyan-300 font-mono">.spam</code> và các tác vụ gửi tin nhắn hàng loạt tự động áp dụng khoảng nghỉ an toàn (tối thiểu 250ms - 600ms) để không dính HTTP 429 Rate Limit.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-purple-400 font-semibold text-xs">
                <Zap className="w-4 h-4" />
                <span>Chặn Request Kiểm Tra CheckUpdate</span>
              </div>
              <p className="text-xs text-slate-400">
                Vô hiệu hóa toàn bộ các truy vấn ngầm checkUpdate không cần thiết gửi lên API Discord khi bot khởi động.
              </p>
            </div>
          </div>

          <div className="p-4 bg-emerald-950/20 border border-emerald-500/30 rounded-xl space-y-2">
            <h4 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Lời khuyên an toàn khi dùng Selfbot Discord:</span>
            </h4>
            <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
              <li>Không nên gõ lệnh spam quá 200 tin cùng một lúc vào các máy chủ công cộng đông người.</li>
              <li>Hạn chế spam vào tài khoản cá nhân (DM) của người lạ để tránh bị người dùng bấm nút Report Discord.</li>
              <li>Nên duy trì thời gian delay giữa các tin nhắn từ 600ms - 1000ms trở lên để tài khoản luôn an toàn 100%.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
