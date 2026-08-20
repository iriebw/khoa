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
  ToggleRight
} from 'lucide-react';
import { AutoResponseItem, AutoMessageItem, AutoDMConfig, UserAutoReplyItem } from '../types';

interface AutomationHubProps {
  prefix: string;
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
  const [activeSubTab, setActiveSubTab] = useState<'ar' | 'am' | 'adm' | 'uar'>('ar');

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
            Cấu hình bộ máy tự động phản hồi tin nhắn từ khoá, tự động gửi tin theo chu kỳ kênh và trả lời DM tự động.
          </p>
        </div>

        {/* Sub-tabs switch */}
        <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 self-start md:self-center flex-wrap gap-1">
          {[
            { id: 'ar', label: 'Auto Response (.ar)' },
            { id: 'am', label: 'Auto Message (.am)' },
            { id: 'adm', label: 'Auto DM (.adm)' },
            { id: 'antidel', label: 'Bắt Tin Xóa (.snipe)' }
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
    </div>
  );
};
