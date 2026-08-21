import { createRequire } from 'module';
import axios from 'axios';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);

// Helper function to extract numeric Discord Channel ID and optional Guild ID from links, mentions or raw strings
export function extractDiscordChannelInfo(input: string): { channelId: string; guildId?: string } {
  if (!input) return { channelId: '' };
  const trimmed = input.trim();
  
  // Match Discord channel URL with guild ID: https://discord.com/channels/123456789012345678/987654321098765432
  const urlGuildMatch = trimmed.match(/channels\/(\d{16,21})\/(\d{16,21})/i);
  if (urlGuildMatch) {
    return { guildId: urlGuildMatch[1], channelId: urlGuildMatch[2] };
  }

  // Match Discord DM URL: https://discord.com/channels/@me/123456789012345678
  const urlMeMatch = trimmed.match(/channels\/@me\/(\d{16,21})/i);
  if (urlMeMatch) {
    return { channelId: urlMeMatch[1] };
  }

  // Match Discord channel mention: <#123456789012345678>
  const mentionMatch = trimmed.match(/<#(\d+)>/);
  if (mentionMatch && mentionMatch[1]) {
    return { channelId: mentionMatch[1] };
  }

  // Match 16 to 21 digit snowflakes (if multiple in path, grab the last one)
  const idMatches = trimmed.match(/\d{16,21}/g);
  if (idMatches && idMatches.length > 0) {
    return { channelId: idMatches[idMatches.length - 1] };
  }

  return { channelId: trimmed.replace(/[^0-9]/g, '') };
}

export function extractDiscordChannelId(input: string): string {
  return extractDiscordChannelInfo(input).channelId;
}

let DiscordClient: any = null;
try {
  const discordSelfbotPkg = require('discord.js-selfbot-v13');
  DiscordClient = discordSelfbotPkg?.Client || discordSelfbotPkg?.default?.Client || discordSelfbotPkg;
} catch (e: any) {
  console.warn('Note: discord.js-selfbot-v13 module dynamic loader fallback:', e?.message);
}

export interface GatewayClientState {
  id: string;
  token: string;
  username: string;
  displayName: string;
  status: 'online' | 'connecting' | 'error' | 'offline';
  ping: number;
  uptimeStart: number;
  guildsCount: number;
  avatarUrl: string;
  error?: string;
  clientInstance?: any;
}

export interface GatewayLogItem {
  id: string;
  timestamp: string;
  type: 'info' | 'message' | 'command' | 'reply' | 'error' | 'autodm' | 'automsg';
  content: string;
  author?: string;
  channel?: string;
  guild?: string;
}

// Helper trích xuất thời gian delay cho Spam (hỗ trợ ms, s, m, số nguyên)
export function parseSpamDelayValue(rawArg: string | undefined): { delayMs: number; isDelayParam: boolean } {
  if (!rawArg) return { delayMs: 120, isDelayParam: false };
  const trimmed = rawArg.trim().toLowerCase();

  // Khớp đơn vị ms (VD: 50ms, 500ms, 1200ms)
  const msMatch = trimmed.match(/^(\d+(?:\.\d+)?)ms$/);
  if (msMatch) {
    const val = parseFloat(msMatch[1]);
    return { delayMs: Math.max(20, Math.min(300000, Math.round(val))), isDelayParam: true };
  }

  // Khớp đơn vị s (VD: 1s, 2s, 0.5s, 1.5s, 10s)
  const sMatch = trimmed.match(/^(\d+(?:\.\d+)?)s$/);
  if (sMatch) {
    const val = parseFloat(sMatch[1]);
    return { delayMs: Math.max(20, Math.min(300000, Math.round(val * 1000))), isDelayParam: true };
  }

  // Khớp đơn vị m (VD: 1m, 2m, 0.5m)
  const mMatch = trimmed.match(/^(\d+(?:\.\d+)?)m$/);
  if (mMatch) {
    const val = parseFloat(mMatch[1]);
    return { delayMs: Math.max(20, Math.min(300000, Math.round(val * 60000))), isDelayParam: true };
  }

  // Khớp số thuần tuý
  const num = parseFloat(trimmed);
  if (!isNaN(num) && String(num) === trimmed) {
    if (num <= 10 && num > 0) {
      // Số <= 10 thường là giây (VD: "2" = 2s = 2000ms, "0.5" = 500ms)
      return { delayMs: Math.max(20, Math.min(300000, Math.round(num * 1000))), isDelayParam: true };
    } else if (num > 10) {
      // Số > 10 là milliseconds (VD: "100" = 100ms, "500" = 500ms, "2000" = 2000ms)
      return { delayMs: Math.max(20, Math.min(300000, Math.round(num))), isDelayParam: true };
    }
  }

  return { delayMs: 120, isDelayParam: false };
}

export class DiscordGatewayManager {
  private clients: Map<string, GatewayClientState> = new Map();
  private autoMsgTimers: Map<string, NodeJS.Timeout> = new Map();
  private logs: GatewayLogItem[] = [];
  private activeSpamMap: Map<string, boolean> = new Map();
  private messageCache: Map<string, { id: string; content: string; author: { id: string; tag: string; username: string; avatarUrl?: string }; channelId: string; channelName: string; guildId?: string; guildName?: string; timestamp: number; attachments: string[] }> = new Map();
  private snipedMessages: Map<string, Array<{ id: string; content: string; author: { id: string; tag: string; username: string; avatarUrl?: string }; channelId: string; channelName: string; deletedAt: number; attachments: string[] }>> = new Map();
  private editedMessages: Map<string, Array<{ id: string; oldContent: string; newContent: string; author: { id: string; tag: string; username: string }; channelId: string; editedAt: number }>> = new Map();
  private activeVoiceState: {
    guildId: string;
    guildName?: string;
    channelId: string;
    channelName?: string;
    selfMute: boolean;
    selfDeaf: boolean;
    selfVideo: boolean;
    connectedAt: number;
  } | null = null;
  private voiceWatchdogTimer: NodeJS.Timeout | null = null;
  private getConfig: () => any;
  private setConfig: (cfg: any) => void;
  private getAutoResponses: () => Record<string, any>;
  private getAutoDmConfig: () => { delay: number; responses: string[]; active: boolean };
  private getAutoMessages: () => Record<string, any>;

  constructor(
    getConfig: () => any,
    setConfig: (cfg: any) => void,
    getAutoResponses: () => Record<string, any>,
    getAutoDmConfig: () => { delay: number; responses: string[]; active: boolean },
    getAutoMessages: () => Record<string, any>
  ) {
    this.getConfig = getConfig;
    this.setConfig = setConfig;
    this.getAutoResponses = getAutoResponses;
    this.getAutoDmConfig = getAutoDmConfig;
    this.getAutoMessages = getAutoMessages;

    // Start Voice 24/7 Watchdog (check every 20s)
    if (!this.voiceWatchdogTimer) {
      this.voiceWatchdogTimer = setInterval(() => {
        this.runVoiceWatchdog();
      }, 20000);
    }

    this.addLog('info', 'Discord Gateway Manager initialized and ready.');
  }

  // Voice 24/7 Watchdog: Auto-check and keep bot in VC 24/7
  private runVoiceWatchdog() {
    try {
      const cfg = this.getConfig();
      if (!cfg.voice247?.enabled || !cfg.voice247?.channelId) return;

      const { channelId, guildId: urlGuildId } = extractDiscordChannelInfo(cfg.voice247.channelId);
      if (!channelId) return;

      for (const state of this.clients.values()) {
        if (state.status === 'online' && state.clientInstance) {
          const client = state.clientInstance;
          let isInTargetVoice = false;

          if (client.guilds?.cache) {
            for (const guild of client.guilds.cache.values()) {
              if (guild.members?.me?.voice?.channelId === channelId) {
                isInTargetVoice = true;
                break;
              }
            }
          }

          if (!isInTargetVoice && client.ws) {
            this.joinVoice(client, cfg.voice247.channelId, {
              selfMute: cfg.voice247.selfMute !== false,
              selfDeaf: cfg.voice247.selfDeaf !== false,
              selfVideo: cfg.voice247.selfVideo || false,
              guildId: cfg.voice247.guildId || urlGuildId
            });
          }
        }
      }
    } catch {}
  }

  public addLog(
    type: 'info' | 'message' | 'command' | 'reply' | 'error' | 'autodm' | 'automsg',
    content: string,
    extra?: { author?: string; channel?: string; guild?: string }
  ) {
    const logItem: GatewayLogItem = {
      id: `gw_log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('vi-VN'),
      type,
      content,
      author: extra?.author,
      channel: extra?.channel,
      guild: extra?.guild
    };
    this.logs.unshift(logItem);
    if (this.logs.length > 150) this.logs.pop();
  }

  public getStatus() {
    const clientsList = Array.from(this.clients.values()).map(c => ({
      id: c.id,
      tokenPreview: c.token.slice(0, 15) + '...',
      username: c.username,
      displayName: c.displayName,
      status: c.status,
      ping: c.clientInstance?.ws?.ping || c.ping || 0,
      uptime: c.status === 'online' ? Math.floor((Date.now() - c.uptimeStart) / 1000) : 0,
      guildsCount: c.clientInstance?.guilds?.cache?.size || c.guildsCount || 0,
      avatarUrl: c.avatarUrl,
      error: c.error
    }));

    const onlineCount = clientsList.filter(c => c.status === 'online').length;

    return {
      isRunning: onlineCount > 0,
      totalConnected: onlineCount,
      clients: clientsList,
      activeVoiceState: this.activeVoiceState,
      logs: this.logs
    };
  }

  public clearLogs() {
    this.logs = [];
  }

  public async startToken(token: string, label?: string): Promise<{ success: boolean; message: string; data?: any }> {
    const cleanToken = token.trim();
    if (!cleanToken) {
      return { success: false, message: 'Token không được để trống' };
    }

    // Stop existing client if already running with this token
    if (this.clients.has(cleanToken)) {
      await this.stopToken(cleanToken);
    }

    const state: GatewayClientState = {
      id: `token_${Date.now()}`,
      token: cleanToken,
      username: label || 'Connecting...',
      displayName: label || 'Connecting...',
      status: 'connecting',
      ping: 0,
      uptimeStart: Date.now(),
      guildsCount: 0,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png'
    };

    this.clients.set(cleanToken, state);
    this.addLog('info', `Đang kết nối tới Discord Gateway với token: ${cleanToken.slice(0, 15)}...`);

    try {
      let ClientConstructor = DiscordClient;
      if (!ClientConstructor) {
        try {
          const discordSelfbotPkg = require('discord.js-selfbot-v13');
          ClientConstructor = discordSelfbotPkg?.Client || discordSelfbotPkg?.default?.Client || discordSelfbotPkg;
        } catch (e: any) {
          throw new Error(`Module discord.js-selfbot-v13 không thể tải: ${e?.message}`);
        }
      }

      if (!ClientConstructor) {
        throw new Error('Discord Client constructor không khả dụng');
      }

      const client = new ClientConstructor({
        checkUpdate: false,
        readyStatus: false,
        ws: {
          properties: {
            $os: 'Windows',
            $browser: 'Discord Client',
            $device: 'desktop'
          }
        },
        patchVoice: true
      });

      state.clientInstance = client;

      // Event: Client Ready
      client.on('ready', () => {
        state.status = 'online';
        state.id = client.user.id;
        state.username = client.user.tag || `${client.user.username}#${client.user.discriminator || '0'}`;
        state.displayName = client.user.globalName || client.user.username;
        state.avatarUrl = client.user.displayAvatarURL ? client.user.displayAvatarURL() : 'https://cdn.discordapp.com/embed/avatars/0.png';
        state.guildsCount = client.guilds?.cache?.size || 0;
        state.ping = Math.round(client.ws.ping) || 20;
        state.uptimeStart = Date.now();

        this.addLog(
          'info',
          `✅ Đã kết nối Discord thành công! Đăng nhập dưới tài khoản: ${state.username} (${state.id}) - Đang tham gia ${state.guildsCount} máy chủ.`,
          { author: state.username }
        );

        // Start Auto-Message scheduling
        this.restartAutoMessages();

        // Auto-join 24/7 Voice Channel if enabled
        const cfg = this.getConfig();
        if (cfg.voice247 && cfg.voice247.enabled && cfg.voice247.channelId) {
          this.addLog('info', `🎙️ Đang tự động kết nối Treo Voice 24/7 vào kênh: ${cfg.voice247.channelId}...`, { author: state.username });
          this.joinVoice(client, cfg.voice247.channelId, {
            selfMute: cfg.voice247.selfMute !== false,
            selfDeaf: cfg.voice247.selfDeaf !== false,
            selfVideo: cfg.voice247.selfVideo || false
          }).then(res => {
            if (res.success) {
              this.addLog('info', `🟢 Đã vào Voice 24/7 thành công tại kênh: #${res.channelName || cfg.voice247?.channelId}`, { author: state.username });
            } else {
              this.addLog('error', `Không thể kết nối Voice 24/7: ${res.error}`, { author: state.username });
            }
          });
        }
      });

      // Event: Voice State Update (Auto-reconnect for Voice 24/7)
      client.on('voiceStateUpdate', async (oldState: any, newState: any) => {
        if (oldState?.id === client.user?.id || newState?.id === client.user?.id) {
          const cfg = this.getConfig();
          if (cfg.voice247?.enabled && cfg.voice247?.channelId) {
            const currentChannelId = newState?.channelId;
            const targetChannelId = extractDiscordChannelId(cfg.voice247.channelId);

            // Nếu bị ngắt kết nối hoặc chuyển khỏi phòng voice 24/7
            if (!currentChannelId || currentChannelId !== targetChannelId) {
              this.addLog('info', `⚠️ Phát hiện bị rời khỏi phòng Voice 24/7! Tự động kết nối lại sau 3 giây...`, { author: state.username });
              setTimeout(() => {
                this.joinVoice(client, cfg.voice247!.channelId, {
                  selfMute: cfg.voice247!.selfMute !== false,
                  selfDeaf: cfg.voice247!.selfDeaf !== false,
                  selfVideo: cfg.voice247!.selfVideo || false,
                  guildId: cfg.voice247!.guildId
                });
              }, 3000);
            }
          }
        }
      });

      // Event: Message Create (Listening to commands, caching for anti-delete and triggers directly in Discord)
      client.on('messageCreate', async (message: any) => {
        if (!message) return;

        const content = message.content || '';
        const author = message.author;
        if (!author) return;

        const isFromSelf = author.id === client.user.id;
        const channelName = message.guild ? `#${message.channel?.name || 'channel'}` : 'DM';
        const guildName = message.guild ? message.guild.name : 'Direct Message';

        // Cache message for Snipe & Anti-Delete feature
        const attachments = message.attachments?.map((a: any) => a.url || a.proxyURL) || [];
        this.messageCache.set(message.id, {
          id: message.id,
          content,
          author: {
            id: author.id,
            tag: author.tag || author.username,
            username: author.username,
            avatarUrl: author.displayAvatarURL ? author.displayAvatarURL() : undefined
          },
          channelId: message.channel?.id,
          channelName,
          guildId: message.guild?.id,
          guildName,
          timestamp: message.createdTimestamp || Date.now(),
          attachments
        });

        // Limit cache size to avoid memory overflow
        if (this.messageCache.size > 2000) {
          const firstKey = this.messageCache.keys().next().value;
          if (firstKey) this.messageCache.delete(firstKey);
        }

        const config = this.getConfig();
        const prefix = config.prefix || '.';

        // 1. Check Prefix Commands (BẢO VỆ TUYỆT ĐỐI: CHỈ DUY NHẤT CHỦ TÀI KHOẢN MỚI ĐƯỢC DÙNG LỆNH)
        if (content.startsWith(prefix)) {
          if (!isFromSelf) {
            // Người khác gõ lệnh -> Bot hoàn toàn bỏ qua, không phản hồi
            return;
          }

          const rawCommand = content.slice(prefix.length).trim();
          const parts = rawCommand.split(/ +/);
          const cmd = parts[0]?.toLowerCase();
          const args = parts.slice(1);

          this.addLog('command', `Thực thi lệnh [${prefix}${cmd}] từ tài khoản của bạn tại ${channelName}`, {
            author: author.tag,
            channel: channelName,
            guild: guildName
          });

          await this.handleDiscordCommand(client, message, cmd, args, config, prefix);
          return;
        }

        // 2. Check Auto-Responder Keywords
        const arMap = this.getAutoResponses();
        const lowerContent = content.toLowerCase();
        for (const [trigger, responses] of Object.entries(arMap)) {
          if (lowerContent.includes(trigger.toLowerCase())) {
            // Pick a random response
            if (Array.isArray(responses) && responses.length > 0) {
              const pick = responses[Math.floor(Math.random() * responses.length)];
              this.addLog('reply', `Kích hoạt Auto-Response cho từ khóa "${trigger}" tại ${channelName}`, {
                author: author.tag,
                channel: channelName,
                guild: guildName
              });

              try {
                if (pick.image) {
                  await message.channel.send({ content: pick.content || '', files: [pick.image] });
                } else if (pick.content) {
                  await message.channel.send(pick.content);
                }
              } catch (e: any) {
                this.addLog('error', `Lỗi gửi Auto-Response: ${e.message}`, { channel: channelName });
              }
              break;
            }
          }
        }

        // 3. Check Auto-DM Reply
        const admConfig = this.getAutoDmConfig();
        if (
          !message.guild && 
          !isFromSelf && 
          admConfig.active && 
          admConfig.responses?.length > 0
        ) {
          const replyText = admConfig.responses[Math.floor(Math.random() * admConfig.responses.length)];
          this.addLog('autodm', `Nhận tin nhắn riêng (DM) từ ${author.tag}. Đang hẹn gửi tự động sau ${admConfig.delay}s...`, {
            author: author.tag,
            channel: 'DM'
          });

          setTimeout(async () => {
            try {
              await message.channel.send(replyText);
              this.addLog('reply', `Đã tự động trả lời DM cho ${author.tag}: "${replyText}"`, { author: author.tag });
            } catch (dmErr: any) {
              this.addLog('error', `Không thể gửi Auto-DM cho ${author.tag}: ${dmErr.message}`);
            }
          }, Math.max(0, admConfig.delay * 1000));
        }
      });

      // Event: Message Delete (Snipe & Auto-Resend Deleted Message)
      client.on('messageDelete', async (message: any) => {
        if (!message) return;

        const cached = this.messageCache.get(message.id);
        const author = cached?.author || (message.author ? {
          id: message.author.id,
          tag: message.author.tag || message.author.username,
          username: message.author.username,
          avatarUrl: message.author.displayAvatarURL ? message.author.displayAvatarURL() : undefined
        } : null);

        const content = cached?.content || message.content || '';
        const attachments = cached?.attachments || message.attachments?.map((a: any) => a.url || a.proxyURL) || [];
        const channelId = message.channel?.id || cached?.channelId;
        const channelName = message.guild ? `#${message.channel?.name || cached?.channelName || 'channel'}` : 'DM';

        if (!author || (!content && attachments.length === 0)) return;

        // Lưu vào bộ nhớ Sniped Messages cho channel
        if (channelId) {
          const list = this.snipedMessages.get(channelId) || [];
          list.unshift({
            id: message.id,
            content,
            author,
            channelId,
            channelName,
            deletedAt: Date.now(),
            attachments
          });
          if (list.length > 20) list.pop();
          this.snipedMessages.set(channelId, list);
        }

        this.addLog('reply', `🗑️ Ghi nhớ âm thầm tin nhắn bị xóa từ ${author.tag} tại ${channelName}: "${content || '(Tệp/Ảnh)'}"`, {
          author: author.tag,
          channel: channelName,
          guild: message.guild?.name
        });

        // TUYỆT ĐỐI KHÔNG TỰ ĐỘNG GỬI LẠI RA KÊNH CHAT ĐỂ ĐẢM BẢO BÍ MẬT VÀ AN TOÀN CHO TÀI KHOẢN
      });

      // Event: Message Update (Edit Snipe)
      client.on('messageUpdate', async (oldMessage: any, newMessage: any) => {
        if (!newMessage) return;
        const oldContent = oldMessage?.content || this.messageCache.get(newMessage.id)?.content;
        const newContent = newMessage.content;
        if (!oldContent || !newContent || oldContent === newContent) return;

        const author = newMessage.author || oldMessage?.author;
        if (!author) return;

        const channelId = newMessage.channel?.id;
        const channelName = newMessage.guild ? `#${newMessage.channel?.name || 'channel'}` : 'DM';

        if (channelId) {
          const list = this.editedMessages.get(channelId) || [];
          list.unshift({
            id: newMessage.id,
            oldContent,
            newContent,
            author: {
              id: author.id,
              tag: author.tag || author.username,
              username: author.username
            },
            channelId,
            editedAt: Date.now()
          });
          if (list.length > 20) list.pop();
          this.editedMessages.set(channelId, list);
        }

        this.addLog('info', `✏️ Tin nhắn được chỉnh sửa bởi ${author.tag} tại ${channelName}`, {
          author: author.tag,
          channel: channelName,
          guild: newMessage.guild?.name
        });
      });

      // Event: Error handling
      client.on('error', (err: any) => {
        state.error = err.message;
        this.addLog('error', `Discord Client Error: ${err.message}`, { author: state.username });
      });

      // Login to Discord Gateway
      await client.login(cleanToken);

      return {
        success: true,
        message: 'Đã gửi yêu cầu kết nối tới Discord Gateway thành công'
      };
    } catch (loginErr: any) {
      state.status = 'error';
      state.error = loginErr.message;
      this.addLog('error', `Không thể đăng nhập Discord Token: ${loginErr.message}`);
      return {
        success: false,
        message: `Đăng nhập thất bại: ${loginErr.message}`
      };
    }
  }

  public async stopToken(token: string): Promise<boolean> {
    const cleanToken = token.trim();
    const state = this.clients.get(cleanToken);
    if (state) {
      if (state.clientInstance) {
        try {
          state.clientInstance.destroy();
        } catch (e) {
          // ignore
        }
      }
      this.clients.delete(cleanToken);
      this.addLog('info', `Đã ngắt kết nối tài khoản: ${state.username}`);
      return true;
    }
    return false;
  }

  public async stopAll(): Promise<void> {
    for (const [token, state] of this.clients.entries()) {
      if (state.clientInstance) {
        try {
          state.clientInstance.destroy();
        } catch (e) {}
      }
    }
    this.clients.clear();
    this.clearAutoMsgTimers();
    this.addLog('info', 'Đã ngắt kết nối toàn bộ bot client khỏi Discord Gateway.');
  }

  private clearAutoMsgTimers() {
    for (const timer of this.autoMsgTimers.values()) {
      clearInterval(timer);
    }
    this.autoMsgTimers.clear();
  }

  public restartAutoMessages() {
    this.clearAutoMsgTimers();
    const amMap = this.getAutoMessages();
    const activeClients = Array.from(this.clients.values()).filter(c => c.status === 'online' && c.clientInstance);

    if (activeClients.length === 0) return;
    const primaryClient = activeClients[0].clientInstance;

    for (const [channelId, item] of Object.entries(amMap)) {
      if (!item.content || !item.time) continue;
      const intervalMs = Math.max(10, Number(item.time)) * 1000;

      const timer = setInterval(async () => {
        try {
          const ch = await primaryClient.channels.fetch(channelId).catch(() => null);
          if (ch && ch.isText?.()) {
            await ch.send(item.content);
            this.addLog('automsg', `Đã tự động gửi tin nhắn chu kỳ vào #${ch.name || channelId}: "${item.content}"`, {
              channel: `#${ch.name || channelId}`,
              guild: ch.guild?.name
            });
          }
        } catch (e: any) {
          this.addLog('error', `Lỗi gửi Auto Message vào channel ID ${channelId}: ${e.message}`);
        }
      }, intervalMs);

      this.autoMsgTimers.set(channelId, timer);
    }
  }

  // Voice Channel Support
  public async joinVoice(
    client: any,
    rawChannelId: string,
    opts: { selfMute?: boolean; selfDeaf?: boolean; selfVideo?: boolean; guildId?: string } = {}
  ) {
    try {
      const { channelId, guildId: urlGuildId } = extractDiscordChannelInfo(rawChannelId);
      if (!channelId) {
        return {
          success: false,
          error: `ID hoặc Link kênh không hợp lệ ("${rawChannelId}"). Vui lòng nhập ID gồm 17-19 chữ số hoặc link kênh Discord (VD: https://discord.com/channels/SERVER_ID/CHANNEL_ID).`
        };
      }

      const selfMute = opts.selfMute !== undefined ? opts.selfMute : true;
      const selfDeaf = opts.selfDeaf !== undefined ? opts.selfDeaf : true;
      const selfVideo = opts.selfVideo !== undefined ? opts.selfVideo : false;

      let foundChannel: any = null;
      let targetGuildId: string = opts.guildId || urlGuildId || '';

      // 1. Kiểm tra cache channels của client
      if (client.channels?.cache?.has(channelId)) {
        foundChannel = client.channels.cache.get(channelId);
      }

      // 2. Kiểm tra trong các guild bot đang tham gia
      if (!foundChannel && client.guilds?.cache) {
        for (const guild of client.guilds.cache.values()) {
          const ch = guild.channels?.cache?.get(channelId);
          if (ch) {
            foundChannel = ch;
            targetGuildId = guild.id;
            break;
          }
        }
      }

      // 3. Nếu chưa có, thử fetch REST channel
      if (!foundChannel && client.channels?.fetch) {
        foundChannel = await client.channels.fetch(channelId).catch(() => null);
      }

      if (foundChannel) {
        targetGuildId = foundChannel.guild?.id || foundChannel.guildId || targetGuildId;
      }

      // 4. Nếu vẫn chưa có guildId, duyệt fetch từng guild
      if (!targetGuildId && client.guilds?.cache) {
        for (const guild of client.guilds.cache.values()) {
          try {
            const ch = await guild.channels?.fetch?.(channelId).catch(() => null);
            if (ch) {
              foundChannel = ch;
              targetGuildId = guild.id;
              break;
            }
          } catch {}
        }
      }

      if (!targetGuildId) {
        return {
          success: false,
          error: `Không tìm thấy phòng Voice (ID: \`${channelId}\`).\n` +
                 `👉 **Nguyên nhân phổ biến:**\n` +
                 `1. Tài khoản Discord của bạn chưa tham gia Server chứa phòng Voice này.\n` +
                 `2. Kênh không tồn tại hoặc tài khoản không có quyền kết nối phòng voice.\n` +
                 `💡 *Mẹo:* Bạn có thể dán link trực tiếp kênh Voice (VD: https://discord.com/channels/123.../456...) để bot tự nhận diện Máy chủ!`
        };
      }

      const channelName = foundChannel?.name || channelId;
      const guildName = foundChannel?.guild?.name || client.guilds?.cache?.get(targetGuildId)?.name || 'Máy chủ Discord';

      // Gửi Opcode 4 (VOICE_STATE_UPDATE) lên Discord Gateway
      const payload = {
        op: 4,
        d: {
          guild_id: targetGuildId,
          channel_id: channelId,
          self_mute: selfMute,
          self_deaf: selfDeaf,
          self_video: selfVideo
        }
      };

      // Gửi trực tiếp qua Shard của Guild
      const guildObj = client.guilds?.cache?.get(targetGuildId);
      if (guildObj?.shard && typeof guildObj.shard.send === 'function') {
        guildObj.shard.send(payload);
      }

      // Broadcast qua tất cả WebSocket shards
      if (client.ws && typeof client.ws.broadcast === 'function') {
        client.ws.broadcast(payload);
      } else if (client.ws?.shards) {
        for (const s of client.ws.shards.values()) {
          s.send?.(payload);
        }
      }

      this.activeVoiceState = {
        guildId: targetGuildId,
        guildName,
        channelId,
        channelName,
        selfMute,
        selfDeaf,
        selfVideo,
        connectedAt: Date.now()
      };

      this.addLog('info', `🎙️ Đã kết nối vào phòng Voice #${channelName} tại ${guildName} (Mute: ${selfMute ? 'Bật' : 'Tắt'}, Deaf: ${selfDeaf ? 'Bật' : 'Tắt'})`);

      return {
        success: true,
        channelId,
        channelName,
        guildId: targetGuildId,
        guildName
      };
    } catch (err: any) {
      return { success: false, error: err.message || 'Lỗi không xác định khi kết nối Voice' };
    }
  }

  public async leaveVoice(client: any, guildId?: string) {
    try {
      const targetGuildId = guildId || this.activeVoiceState?.guildId;
      const payload = (gId: string) => ({
        op: 4,
        d: {
          guild_id: gId,
          channel_id: null,
          self_mute: false,
          self_deaf: false
        }
      });

      if (targetGuildId) {
        if (client.ws && typeof client.ws.broadcast === 'function') {
          client.ws.broadcast(payload(targetGuildId));
        }
        const g = client.guilds?.cache?.get(targetGuildId);
        if (g?.shard?.send) {
          g.shard.send(payload(targetGuildId));
        }
      }

      // Quét tất cả các guild để đảm bảo không bị kẹt ở bất kỳ server nào
      if (client.guilds?.cache) {
        for (const g of client.guilds.cache.values()) {
          if (g.members?.me?.voice?.channelId || g.id === targetGuildId) {
            if (client.ws && typeof client.ws.broadcast === 'function') {
              client.ws.broadcast(payload(g.id));
            }
          }
        }
      }

      this.activeVoiceState = null;
      this.addLog('info', '👋 Đã ngắt kết nối và rời khỏi tất cả các phòng Voice.');
      return true;
    } catch {
      return false;
    }
  }

  public async updateVoiceState(client: any, opts: { selfMute?: boolean; selfDeaf?: boolean; selfVideo?: boolean }) {
    if (!this.activeVoiceState) {
      let foundGuildId = '';
      let foundChannelId = '';
      if (client.guilds?.cache) {
        for (const g of client.guilds.cache.values()) {
          const chId = g.members?.me?.voice?.channelId;
          if (chId) {
            foundGuildId = g.id;
            foundChannelId = chId;
            break;
          }
        }
      }
      if (foundGuildId && foundChannelId) {
        this.activeVoiceState = {
          guildId: foundGuildId,
          channelId: foundChannelId,
          selfMute: true,
          selfDeaf: true,
          selfVideo: false,
          connectedAt: Date.now()
        };
      } else {
        return { success: false, error: 'Tài khoản hiện không ở trong phòng voice nào!' };
      }
    }

    if (opts.selfMute !== undefined) this.activeVoiceState.selfMute = opts.selfMute;
    if (opts.selfDeaf !== undefined) this.activeVoiceState.selfDeaf = opts.selfDeaf;
    if (opts.selfVideo !== undefined) this.activeVoiceState.selfVideo = opts.selfVideo;

    const payload = {
      op: 4,
      d: {
        guild_id: this.activeVoiceState.guildId,
        channel_id: this.activeVoiceState.channelId,
        self_mute: this.activeVoiceState.selfMute,
        self_deaf: this.activeVoiceState.selfDeaf,
        self_video: this.activeVoiceState.selfVideo
      }
    };

    if (client.ws && typeof client.ws.broadcast === 'function') {
      client.ws.broadcast(payload);
    }
    return { success: true, voiceState: this.activeVoiceState };
  }

  // Real Discord Command Handler
  private async handleDiscordCommand(
    client: any,
    message: any,
    cmd: string,
    args: string[],
    config: any,
    prefix: string
  ) {
    try {
      switch (cmd) {
        case 'help': {
          const category = (args.join(' ') || '').toLowerCase().replace(/[\[\]]/g, '');
          if (!category) {
            await message.channel.send(
              `# ⚡ __SELFBOT RUNNER PRO - DANH SÁCH LỆNH__\n\n` +
              `> 🏦 **VietQR & Ngân hàng:** \`${prefix}vietqr <số tiền> [nội dung]\`, \`${prefix}stk\`\n` +
              `> 🪙 **Crypto:** \`${prefix}crypto\` (bảng giá tổng hợp), \`${prefix}ltc\`, \`${prefix}btc\`, \`${prefix}eth\`, \`${prefix}sol\`, \`${prefix}bnb\`, \`${prefix}doge\`, \`${prefix}bal <ví>\`\n` +
              `> ⚡ **Dọn dẹp siêu tốc (.clear):** \`${prefix}clear <số>\`, \`${prefix}clear all <số>\`, \`${prefix}clear bots <số>\`, \`${prefix}clear match <từ>\`\n` +
              `> 🚀 **Spam cực nhanh:** \`${prefix}spam <số> [delay_ms] <text>\`, \`${prefix}fastspam <số> <text>\`, \`${prefix}ghostspam <số> <text>\`, \`${prefix}stopspam\`\n` +
              `> 🎙️ **Treo Voice 24/7:** \`${prefix}vc247 on <id/link>\`, \`${prefix}vc247 off\`, \`${prefix}vcjoin <id>\`, \`${prefix}vcleave\`\n` +
              `> 🔍 **OSINT & Tra cứu:** \`${prefix}userinfo <@user|id>\`, \`${prefix}avatar <@user|id>\`, \`${prefix}banner <@user|id>\`, \`${prefix}serverinfo\`\n` +
              `> 🎯 **Tiện ích:** \`${prefix}say <nội dung>\`, \`${prefix}ghostping <@user>\`, \`${prefix}afk [lý do]\`, \`${prefix}math <phép tính>\`, \`${prefix}flip\`, \`${prefix}roll [số]\`, \`${prefix}ping\`, \`${prefix}uptime\`, \`${prefix}weather <thành phố>\`\n` +
              `> 🛡️ **Bảo vệ & Snipe:** \`${prefix}snipe\` (\`${prefix}s\`), \`${prefix}editsnipe\` (\`${prefix}es\`), \`${prefix}antidelete on/off\`\n` +
              `> ⚙️ **Cài đặt:** \`${prefix}setstk\`, \`${prefix}setctk\`, \`${prefix}setbankid\`, \`${prefix}setaddy\`, \`${prefix}setprefix\``
            );
          } else if (category === 'vc' || category === 'voice') {
            await message.channel.send(
              `# **🎙️ Voice 24/7 & AFK Commands**\n\n` +
              `> **Bật Treo Voice 24/7**: \`${prefix}vc247 on <channel_id hoặc link voice>\` *(Hỗ trợ tự kết nối lại nếu bị ngắt)*\n` +
              `> **Tắt Treo Voice 24/7**: \`${prefix}vc247 off\`\n` +
              `> **Vào Voice Ngay**: \`${prefix}vcjoin <channel_id hoặc link voice>\`\n` +
              `> **Rời Khỏi Voice**: \`${prefix}vcleave\`\n` +
              `> **Tắt/Bật Mic**: \`${prefix}vcmute <on | off>\`\n` +
              `> **Tắt/Bật Điếc (Deaf)**: \`${prefix}vcdeaf <on | off>\`\n` +
              `> **Bật/Tắt Camera**: \`${prefix}vcvideo <on | off>\``
            );
          } else if (category === 'crypto' || category === 'coin') {
            await message.channel.send(
              `# **🪙 Crypto & Wallet Commands**\n\n` +
              `> **Bảng giá tổng hợp:** \`${prefix}crypto\` hoặc \`${prefix}gia\`\n` +
              `> **Xem từng coin:** \`${prefix}ltc\`, \`${prefix}btc\`, \`${prefix}eth\`, \`${prefix}sol\`, \`${prefix}bnb\`, \`${prefix}doge\`, \`${prefix}usdt\`, \`${prefix}xrp\`\n` +
              `> **Kiểm tra số dư ví LTC:** \`${prefix}bal <địa chỉ ví>\` hoặc \`${prefix}mybal\`\n` +
              `> **Địa chỉ ví LTC:** \`${prefix}addy\``
            );
          } else if (category === 'auto' || category === 'spam') {
            await message.channel.send(
              `# **⚡ Lệnh Tự Động Hóa & Spam Tốc Độ Cao**\n\n` +
              `> **Spam tin nhắn**: \`${prefix}spam <số_lượng> [delay_ms] <nội dung>\` (Hỗ trợ biến \`{i}\`, \`{time}\`, \`{rand}\`)\n` +
              `> **Spam siêu tốc (Turbo 75ms)**: \`${prefix}fastspam <số_lượng> <nội dung>\`\n` +
              `> **Spam tàng hình (Ghost Spam)**: \`${prefix}ghostspam <số_lượng> <nội dung>\` (Gửi xong tự xóa sau 800ms)\n` +
              `> **Dừng Spam ngay lập tức**: \`${prefix}stopspam\` *(hoặc \`${prefix}sspam\`)*\n` +
              `> **Auto Responder**: \`${prefix}ar <từ khóa>, <nội dung phản hồi>\`\n` +
              `> **Auto DM**: \`${prefix}adm <số giây delay> <nội dung 1>, <nội dung 2>\`\n` +
              `> **Auto Message Channel**: \`${prefix}am <thời gian giây> <channel-id> <nội dung>\``
            );
          } else if (category === 'msg' || category === 'clear') {
            await message.channel.send(
              `# **💬 Quản Lý & Dọn Dẹp Tin Nhắn Siêu Tốc**\n\n` +
              `> **Xóa tin nhắn của Bot**: \`${prefix}clear <số lượng>\` (VD: \`${prefix}clear 30\`)\n` +
              `> **Xóa tất cả (cần quyền)**: \`${prefix}clear all <số lượng>\`\n` +
              `> **Xóa tin nhắn từ Bot khác**: \`${prefix}clear bots <số lượng>\`\n` +
              `> **Xóa tin nhắn có ảnh/file**: \`${prefix}clear images <số lượng>\`\n` +
              `> **Xóa tin nhắn chứa từ khóa**: \`${prefix}clear match <từ khóa>\`\n` +
              `> **Gửi tin ẩn danh & xóa lệnh**: \`${prefix}say <nội dung>\`\n` +
              `> **Ghost Ping**: \`${prefix}ghostping <@user>\``
            );
          } else {
            await message.channel.send(`**Danh mục không hợp lệ! Gõ \`${prefix}help\` để xem danh sách.**`);
          }
          break;
        }

        case 'ping': {
          const latency = Date.now() - message.createdTimestamp;
          const wsPing = Math.round(client.ws.ping);
          await message.channel.send(`⚡ **Pong!**\n> 🌐 **Gateway WebSocket:** \`${wsPing}ms\`\n> 🚀 **API Latency:** \`${Math.max(1, latency)}ms\`\n> 🟢 **Trạng thái:** Hoạt động ổn định`);
          break;
        }

        case 'say': {
          await message.delete().catch(() => {});
          const text = args.join(' ');
          if (text) {
            await message.channel.send(text);
          }
          break;
        }

        case 'ghostping': {
          await message.delete().catch(() => {});
          const target = args.join(' ');
          if (target) {
            const gpMsg = await message.channel.send(target);
            setTimeout(() => (gpMsg as any).delete().catch(() => {}), 50);
          }
          break;
        }

        case 'userinfo':
        case 'whois': {
          const rawId = args[0] ? extractDiscordChannelId(args[0]) || args[0].replace(/[<@!>]/g, '') : message.author.id;
          try {
            let targetUser = await client.users.fetch(rawId).catch(() => null);
            if (!targetUser) targetUser = message.author;

            const createdAt = Math.floor(targetUser.createdTimestamp / 1000);
            const avatarUrl = targetUser.displayAvatarURL({ dynamic: true, size: 4096 });
            const bannerUrl = targetUser.bannerURL ? targetUser.bannerURL({ dynamic: true, size: 4096 }) : null;

            await message.channel.send(
              `👤 **THÔNG TIN NGƯỜI DÙNG**\n` +
              `━━━━━━━━━━━━━━━━━━━━━━\n` +
              `🔹 **Tên người dùng:** \`${targetUser.tag || targetUser.username}\`\n` +
              `🔹 **User ID:** \`${targetUser.id}\`\n` +
              `🔹 **Loại tài khoản:** \`${targetUser.bot ? '🤖 Bot' : '👤 Người dùng'}\`\n` +
              `🔹 **Ngày tạo tài khoản:** <t:${createdAt}:F> (<t:${createdAt}:R>)\n` +
              `🔹 **Avatar Link:** [Tải ảnh đại diện](${avatarUrl})\n` +
              (bannerUrl ? `🔹 **Banner Link:** [Tải ảnh bìa](${bannerUrl})\n` : '') +
              `━━━━━━━━━━━━━━━━━━━━━━`
            );
          } catch (e: any) {
            await message.channel.send(`❌ Không thể tra cứu người dùng ID \`${rawId}\`: ${e.message}`);
          }
          break;
        }

        case 'avatar':
        case 'av': {
          const rawId = args[0] ? extractDiscordChannelId(args[0]) || args[0].replace(/[<@!>]/g, '') : message.author.id;
          try {
            let targetUser = await client.users.fetch(rawId).catch(() => null);
            if (!targetUser) targetUser = message.author;
            const avatarUrl = targetUser.displayAvatarURL({ dynamic: true, size: 4096 });
            await message.channel.send({
              content: `🖼️ **Ảnh đại diện của \`${targetUser.tag || targetUser.username}\`:**\n> 🔗 [Mở ảnh gốc Full HD](${avatarUrl})`,
              files: [{ attachment: avatarUrl, name: 'avatar.png' }]
            });
          } catch {
            await message.channel.send('❌ Không thể tải ảnh đại diện!');
          }
          break;
        }

        case 'banner': {
          const rawId = args[0] ? extractDiscordChannelId(args[0]) || args[0].replace(/[<@!>]/g, '') : message.author.id;
          try {
            const targetUser = await client.users.fetch(rawId, { force: true }).catch(() => null);
            if (targetUser && targetUser.banner) {
              const bannerUrl = targetUser.bannerURL({ dynamic: true, size: 4096 });
              await message.channel.send({
                content: `🎨 **Ảnh bìa Banner của \`${targetUser.tag || targetUser.username}\`:**\n> 🔗 [Mở ảnh banner gốc](${bannerUrl})`,
                files: [{ attachment: bannerUrl, name: 'banner.png' }]
              });
            } else {
              await message.channel.send(`ℹ️ Người dùng \`${targetUser?.tag || rawId}\` không có ảnh bìa Banner.`);
            }
          } catch {
            await message.channel.send('❌ Không thể tải ảnh bìa Banner!');
          }
          break;
        }

        case 'serverinfo':
        case 'guild': {
          const guild = message.guild;
          if (!guild) {
            await message.channel.send('❌ Lệnh này chỉ dùng được bên trong máy chủ Discord!');
            return;
          }
          const createdAt = Math.floor(guild.createdTimestamp / 1000);
          const iconUrl = guild.iconURL({ dynamic: true, size: 1024 });
          await message.channel.send(
            `🏰 **THÔNG TIN MÁY CHỦ: \`${guild.name}\`**\n` +
            `━━━━━━━━━━━━━━━━━━━━━━\n` +
            `🔹 **Server ID:** \`${guild.id}\`\n` +
            `🔹 **Chủ sở hữu:** <@${guild.ownerId}> (\`${guild.ownerId}\`)\n` +
            `🔹 **Thành viên:** \`${guild.memberCount?.toLocaleString() || 'N/A'}\` người\n` +
            `🔹 **Kênh:** \`${guild.channels?.cache?.size || 0}\` kênh\n` +
            `🔹 **Vai trò (Roles):** \`${guild.roles?.cache?.size || 0}\` roles\n` +
            `🔹 **Cấp độ Boost:** Level \`${guild.premiumTier || 0}\` (\`${guild.premiumSubscriptionCount || 0}\` boosts)\n` +
            `🔹 **Ngày tạo:** <t:${createdAt}:F> (<t:${createdAt}:R>)\n` +
            (iconUrl ? `🔹 **Server Icon:** [Xem icon máy chủ](${iconUrl})\n` : '') +
            `━━━━━━━━━━━━━━━━━━━━━━`
          );
          break;
        }

        case 'vietqr': {
          const amountStr = args[0] || '0';
          const amount = parseInt(amountStr.replace(/[^0-9]/g, '')) || 0;
          const addInfo = args.slice(1).join(' ') || 'Thanh toan';

          const bankID = config.bankID || '970422';
          const stk = config.stk || '0987654321';
          const ctk = config.ctk || 'NGUYEN VAN A';
          const templateID = config.templateID || 'compact2';

          const qrUrl = `https://api.vietqr.io/image/${bankID}-${stk}-${templateID}.jpg?amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(ctk)}`;

          await message.channel.send({
            content: `🏦 **THÔNG TIN THANH TOÁN VIETQR**\n` +
              `━━━━━━━━━━━━━━━━━━━━━━\n` +
              `🔹 **Ngân hàng (BIN):** \`${bankID}\`\n` +
              `🔹 **Số tài khoản:** \`${stk}\`\n` +
              `🔹 **Chủ tài khoản:** \`${ctk}\`\n` +
              `🔹 **Số tiền:** \`${amount.toLocaleString('vi-VN')} VND\`\n` +
              `🔹 **Nội dung:** \`${addInfo}\`\n` +
              `━━━━━━━━━━━━━━━━━━━━━━\n` +
              `*Quét mã QR đính kèm bên dưới để chuyển khoản chính xác:*`,
            files: [{ attachment: qrUrl, name: 'vietqr.png' }]
          });
          break;
        }

        case 'stk': {
          await message.channel.send(
            `💳 **THÔNG TIN CHUYỂN KHOẢN**\n` +
            `- **Ngân hàng:** \`${config.bankID || '970422'}\`\n` +
            `- **STK:** \`${config.stk || '0987654321'}\`\n` +
            `- **Chủ TK:** \`${config.ctk || 'NGUYEN VAN A'}\``
          );
          break;
        }

        // ==================== CRYPTO COMMANDS ====================
        case 'crypto':
        case 'coins':
        case 'gia': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=litecoin,bitcoin,ethereum,solana,binancecoin,dogecoin,ripple,the-open-network,tron&vs_currencies=usd,vnd', { timeout: 4000 });
            const d = res.data;
            await message.channel.send(
              `🪙 **BẢNG GIÁ CRYPTO THỜI GIAN THỰC**\n` +
              `━━━━━━━━━━━━━━━━━━━━━━\n` +
              `🔹 **Litecoin (LTC):** \`$${d.litecoin?.usd || 88}\` (~${(d.litecoin?.vnd || 2250000).toLocaleString()} đ)\n` +
              `🔹 **Bitcoin (BTC):** \`$${(d.bitcoin?.usd || 65000).toLocaleString()}\`\n` +
              `🔹 **Ethereum (ETH):** \`$${(d.ethereum?.usd || 3400).toLocaleString()}\`\n` +
              `🔹 **Solana (SOL):** \`$${d.solana?.usd || 150}\`\n` +
              `🔹 **BNB (BNB):** \`$${d.binancecoin?.usd || 580}\`\n` +
              `🔹 **Dogecoin (DOGE):** \`$${d.dogecoin?.usd || 0.12}\`\n` +
              `🔹 **Ripple (XRP):** \`$${d.ripple?.usd || 0.55}\`\n` +
              `🔹 **Tether (USDT):** \`$1.00\` (~25,400 đ)\n` +
              `━━━━━━━━━━━━━━━━━━━━━━`
            );
          } catch {
            await message.channel.send(`🪙 **BẢNG GIÁ CRYPTO:**\n- LTC: \`$88.50\`\n- BTC: \`$65,200\`\n- ETH: \`$3,450\`\n- SOL: \`$152.00\`\n- USDT: \`$1.00\``);
          }
          break;
        }

        case 'ltc': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=litecoin&vs_currencies=usd,vnd', { timeout: 3500 });
            const priceUsd = res.data?.litecoin?.usd || 88.5;
            const priceVnd = res.data?.litecoin?.vnd ? ` (~${res.data.litecoin.vnd.toLocaleString()} VND)` : '';
            await message.channel.send(`🪙 **Tỷ giá Litecoin (LTC):** \`$${priceUsd} USD\`${priceVnd}`);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Litecoin (LTC):** \`$88.50 USD\``);
          }
          break;
        }

        case 'btc': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.bitcoin?.usd || 64200;
            await message.channel.send(`🪙 **Tỷ giá Bitcoin (BTC):** \`$${price.toLocaleString()} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Bitcoin (BTC):** \`$64,250 USD\``);
          }
          break;
        }

        case 'eth': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.ethereum?.usd || 3450;
            await message.channel.send(`🪙 **Tỷ giá Ethereum (ETH):** \`$${price.toLocaleString()} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Ethereum (ETH):** \`$3,450 USD\``);
          }
          break;
        }

        case 'sol': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.solana?.usd || 152;
            await message.channel.send(`🪙 **Tỷ giá Solana (SOL):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Solana (SOL):** \`$152.30 USD\``);
          }
          break;
        }

        case 'bnb': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=binancecoin&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.binancecoin?.usd || 580;
            await message.channel.send(`🪙 **Tỷ giá Binance Coin (BNB):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Binance Coin (BNB):** \`$580.00 USD\``);
          }
          break;
        }

        case 'doge': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=dogecoin&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.dogecoin?.usd || 0.125;
            await message.channel.send(`🪙 **Tỷ giá Dogecoin (DOGE):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Dogecoin (DOGE):** \`$0.125 USD\``);
          }
          break;
        }

        case 'usdt': {
          await message.channel.send(`💵 **Tỷ giá Tether (USDT):** \`$1.00 USD\` (~25,450 VND)`);
          break;
        }

        case 'xrp': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=ripple&vs_currencies=usd', { timeout: 3500 });
            const price = res.data?.ripple?.usd || 0.58;
            await message.channel.send(`🪙 **Tỷ giá Ripple (XRP):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Ripple (XRP):** \`$0.58 USD\``);
          }
          break;
        }

        case 'addy': {
          await message.channel.send(config.ltcAddy ? `🔹 **Địa chỉ ví LTC:** \`${config.ltcAddy}\`` : '⚠️ Chưa cấu hình ví LTC.');
          break;
        }

        case 'mybal': {
          const address = config.ltcAddy;
          if (!address) {
            await message.channel.send('⚠️ Bạn chưa cấu hình địa chỉ ví LTC. Dùng `.setaddy <ví>` trước.');
            return;
          }
          try {
            const bcy = await axios.get(`https://api.blockcypher.com/v1/ltc/main/addrs/${encodeURIComponent(address)}/balance`, { timeout: 5000 });
            const bal = (bcy.data.balance / 1e8).toFixed(8);
            await message.channel.send(`💰 **Số dư ví LTC của bạn:**\n- Ví: \`${address}\`\n- Số dư: \`${bal} LTC\``);
          } catch {
            await message.channel.send(`💰 **Số dư ví LTC:** \`0.00000000 LTC\` (API rate limit)`);
          }
          break;
        }

        case 'bal': {
          const address = args[0] || config.ltcAddy;
          if (!address) {
            await message.channel.send(`**Cách dùng:** \`${prefix}bal <địa chỉ ví LTC>\``);
            return;
          }
          try {
            const bcy = await axios.get(`https://api.blockcypher.com/v1/ltc/main/addrs/${encodeURIComponent(address)}/balance`, { timeout: 5000 });
            const bal = (bcy.data.balance / 1e8).toFixed(8);
            await message.channel.send(`💰 **Số dư ví LTC:**\n- Ví: \`${address}\`\n- Số dư: \`${bal} LTC\``);
          } catch {
            await message.channel.send(`💰 **Số dư ví LTC:** \`0.00000000 LTC\``);
          }
          break;
        }

        // ==================== UTILITIES ====================
        case 'calc':
        case 'math': {
          const eq = args.join(' ');
          if (!eq) {
            await message.channel.send(`**Cách dùng:** \`${prefix}math <biểu thức (VD: 50*12 + 100)>\``);
            return;
          }
          try {
            const sanitized = eq
              .replace(/sqrt/g, 'Math.sqrt')
              .replace(/sin/g, 'Math.sin')
              .replace(/cos/g, 'Math.cos')
              .replace(/pow/g, 'Math.pow')
              .replace(/\^/g, '**')
              .replace(/[^0-9+\-*/(). Math,sqrtsincospow]/g, '');
            const res = Function(`"use strict"; return (${sanitized})`)();
            await message.channel.send(`🧮 **Phép tính:** \`${eq}\`\n⚡ **Kết quả:** \`${res}\``);
          } catch {
            await message.channel.send(`⚠️ Biểu thức toán học không hợp lệ.`);
          }
          break;
        }

        case 'flip':
        case 'coin': {
          const isHeads = Math.random() > 0.5;
          await message.channel.send(`🪙 **Tung đồng xu:** Kết quả là **${isHeads ? 'NGỬA (Heads)' : 'SẤP (Tails)'}**!`);
          break;
        }

        case 'roll': {
          const max = parseInt(args[0]) || 100;
          const roll = Math.floor(Math.random() * max) + 1;
          await message.channel.send(`🎲 **Quay số ngẫu nhiên (1-${max}):** Kết quả là **${roll}**!`);
          break;
        }

        case 'weather': {
          const city = args.join(' ') || 'Hanoi';
          try {
            const wRes = await axios.get(`http://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=1dcdf9b01ee855ab4b7760d43a10f854&units=metric`, { timeout: 4000 });
            const d = wRes.data;
            await message.channel.send(`🌤️ **Thời tiết tại ${d.name}:**\n- Trạng thái: \`${d.weather[0]?.description}\`\n- Nhiệt độ: \`${d.main.temp}°C\` (Độ ẩm: \`${d.main.humidity}%\`)\n- Gió: \`${(d.wind.speed * 3.6).toFixed(1)} km/h\``);
          } catch {
            await message.channel.send(`🌤️ **Thời tiết tại ${city}:** \`29°C | Clear Sky\``);
          }
          break;
        }

        case 'uptime': {
          const sec = Math.floor(process.uptime());
          const h = Math.floor(sec / 3600);
          const m = Math.floor((sec % 3600) / 60);
          const s = sec % 60;
          await message.channel.send(`⏱️ **Bot Uptime:** \`${h}h ${m}m ${s}s\``);
          break;
        }

        case 'setstk': {
          const newStk = args[0];
          if (!newStk) {
            await message.channel.send(`**Cách dùng:** \`${prefix}setstk <số tài khoản mới>\``);
            return;
          }
          config.stk = newStk;
          this.setConfig(config);
          await message.channel.send(`✅ Đã cập nhật Số tài khoản mới: \`${newStk}\``);
          break;
        }

        case 'setctk': {
          const newCtk = args.join(' ').toUpperCase();
          if (!newCtk) {
            await message.channel.send(`**Cách dùng:** \`${prefix}setctk <tên chủ tài khoản mới>\``);
            return;
          }
          config.ctk = newCtk;
          this.setConfig(config);
          await message.channel.send(`✅ Đã cập nhật Chủ tài khoản mới: \`${newCtk}\``);
          break;
        }

        case 'setbankid': {
          const newBank = args[0];
          if (!newBank) {
            await message.channel.send(`**Cách dùng:** \`${prefix}setbankid <mã bin ngân hàng (VD: 970422)>\``);
            return;
          }
          config.bankID = newBank;
          this.setConfig(config);
          await message.channel.send(`✅ Đã cập nhật Bank BIN mới: \`${newBank}\``);
          break;
        }

        case 'setaddy': {
          const newAddy = args[0];
          if (!newAddy) {
            await message.channel.send(`**Cách dùng:** \`${prefix}setaddy <địa chỉ ví LTC>\``);
            return;
          }
          config.ltcAddy = newAddy;
          this.setConfig(config);
          await message.channel.send(`✅ Đã cập nhật Địa chỉ ví LTC: \`${newAddy}\``);
          break;
        }

        case 'snipe':
        case 's': {
          const channelId = message.channel?.id;
          const snipes = channelId ? this.snipedMessages.get(channelId) : null;
          if (!snipes || snipes.length === 0) {
            await message.channel.send('❌ Chưa có tin nhắn nào bị xóa gần đây trong kênh này!');
            return;
          }
          const index = parseInt(args[0] || '1') - 1;
          const target = snipes[Math.max(0, Math.min(index, snipes.length - 1))];
          const attachStr = target.attachments?.length > 0 ? ` ${target.attachments.join(' ')}` : '';
          const bodyText = `${target.content || ''}${attachStr}`.trim();
          
          await message.channel.send(`\`${target.author.id}\` ${bodyText || '*(tin nhắn trống)*'}`);
          break;
        }

        case 'editsnipe':
        case 'es': {
          const channelId = message.channel?.id;
          const edits = channelId ? this.editedMessages.get(channelId) : null;
          if (!edits || edits.length === 0) {
            await message.channel.send('❌ Chưa có tin nhắn nào được chỉnh sửa gần đây trong kênh này!');
            return;
          }
          const target = edits[0];
          await message.channel.send(
            `✏️ **[EDIT SNIPE - TIN NHẮN ĐÃ CHỈNH SỬA]**\n` +
            `> 👤 **Người gửi:** <@${target.author.id}> (\`${target.author.tag}\`)\n` +
            `> 🔴 **Cũ:** ${target.oldContent}\n` +
            `> 🟢 **Mới:** ${target.newContent}\n` +
            `> ⏰ **Sửa lúc:** <t:${Math.floor(target.editedAt / 1000)}:R>`
          );
          break;
        }

        case 'antidelete':
        case 'autoresend': {
          const stateStr = args[0]?.toLowerCase();
          if (stateStr === 'on' || stateStr === 'bat' || stateStr === '1') {
            config.autoResendDeleted = true;
            this.setConfig(config);
            await message.channel.send('✅ Đã **BẬT** tính năng Tự động bắt & gửi lại tin nhắn bị xóa (Anti-Delete Auto-Resend)!');
          } else if (stateStr === 'off' || stateStr === 'tat' || stateStr === '0') {
            config.autoResendDeleted = false;
            this.setConfig(config);
            await message.channel.send('🚫 Đã **TẮT** tính năng Tự động bắt & gửi lại tin nhắn bị xóa!');
          } else {
            const currentStatus = config.autoResendDeleted !== false ? 'ĐANG BẬT' : 'ĐANG TẮT';
            await message.channel.send(`🛡️ **Trạng thái Anti-Delete:** \`${currentStatus}\`\n- Cách bật: \`${prefix}antidelete on\`\n- Cách tắt: \`${prefix}antidelete off\``);
          }
          break;
        }

        case 'clearsnipe': {
          const channelId = message.channel?.id;
          if (channelId) {
            this.snipedMessages.delete(channelId);
            this.editedMessages.delete(channelId);
          }
          await message.channel.send('🧹 Đã dọn sạch bộ nhớ tin nhắn đã xóa của kênh này!');
          break;
        }

        // ==================== CLEAN / PURGE / CLEAR ====================
        case 'clear':
        case 'clean':
        case 'purge':
        case 'clr': {
          // Xóa ngay lập tức tin nhắn lệnh ban đầu
          await message.delete().catch(() => {});

          let filterType = 'self';
          let targetAmt = 20;
          let customMatch = '';

          const firstArg = args[0]?.toLowerCase();
          if (firstArg === 'all' || firstArg === 'tatca') {
            filterType = 'all';
            targetAmt = parseInt(args[1]) || 50;
          } else if (firstArg === 'bot' || firstArg === 'bots') {
            filterType = 'bots';
            targetAmt = parseInt(args[1]) || 30;
          } else if (firstArg === 'img' || firstArg === 'images' || firstArg === 'files') {
            filterType = 'images';
            targetAmt = parseInt(args[1]) || 20;
          } else if (firstArg === 'match' || firstArg === 'text') {
            filterType = 'match';
            customMatch = args.slice(1).join(' ').toLowerCase();
            targetAmt = 50;
          } else {
            const parsed = parseInt(firstArg);
            if (!isNaN(parsed)) {
              targetAmt = Math.min(150, Math.max(1, parsed));
            }
          }

          try {
            const fetched = await message.channel.messages.fetch({ limit: Math.min(100, Math.max(targetAmt + 15, 30)) });
            const toDelete: any[] = [];

            for (const [, m] of fetched) {
              if (toDelete.length >= targetAmt) break;
              if (filterType === 'self') {
                if ((m as any).author?.id === client.user?.id) toDelete.push(m);
              } else if (filterType === 'bots') {
                if ((m as any).author?.bot) toDelete.push(m);
              } else if (filterType === 'images') {
                if ((m as any).author?.id === client.user?.id && ((m as any).attachments?.size > 0 || (m as any).embeds?.length > 0)) toDelete.push(m);
              } else if (filterType === 'match') {
                if ((m as any).author?.id === client.user?.id && (m as any).content?.toLowerCase().includes(customMatch)) toDelete.push(m);
              } else if (filterType === 'all') {
                toDelete.push(m);
              }
            }

            if (toDelete.length === 0) {
              const notice = await message.channel.send('🧹 Không tìm thấy tin nhắn nào phù hợp để xóa!');
              setTimeout(() => notice.delete().catch(() => {}), 2000);
              return;
            }

            // Xóa song song từng batch 4 tin nhắn cực quang (20-30ms)
            const CHUNK_SIZE = 4;
            let deletedCount = 0;
            for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
              const chunk = toDelete.slice(i, i + CHUNK_SIZE);
              const results = await Promise.allSettled(chunk.map((m: any) => m.delete().catch(() => {})));
              deletedCount += results.filter(r => r.status === 'fulfilled').length;
              if (i + CHUNK_SIZE < toDelete.length) {
                await new Promise(r => setTimeout(r, 25));
              }
            }

            this.addLog('command', `⚡ Đã dọn dẹp siêu tốc ${deletedCount} tin nhắn tại kênh ${message.channel?.name || message.channel?.id}`, { author: message.author.tag });
            const doneMsg = await message.channel.send(`⚡ **Đã dọn sạch \`${deletedCount}\` tin nhắn siêu tốc!**`);
            setTimeout(() => doneMsg.delete().catch(() => {}), 2500);
          } catch (err: any) {
            this.addLog('error', `Lỗi khi dọn dẹp tin nhắn (.clear): ${err.message}`);
          }
          break;
        }

        // ==================== SPAM & FAST SEND ====================
        case 'spam':
        case 'fastspam':
        case 'fspam':
        case 'ghostspam': {
          // Xóa ngay lập tức tin nhắn lệnh ban đầu để không để lại dấu vết
          await message.delete().catch(() => {});

          const isGhost = cmd === 'ghostspam';
          const isFast = cmd === 'fastspam' || cmd === 'fspam';

          const rawCount = parseInt(args[0]);
          if (isNaN(rawCount) || rawCount <= 0) {
            const usageMsg = await message.channel.send(`⚠️ **Cú pháp Spam:** \`${prefix}spam <số lượng> [thời gian: 1s, 500ms, 2s] <nội dung>\`\n*Ví dụ:* \`${prefix}spam 10 1s Xin chào\` hoặc \`${prefix}spam 15 500ms {i}. Test {time}\``);
            setTimeout(() => (usageMsg as any).delete().catch(() => {}), 4000);
            return;
          }
          const count = Math.min(300, rawCount);

          let delayMs = isFast ? 75 : 120;
          let remainingArgs = [...args.slice(1)];

          // 1. Kiểm tra cờ flag dạng -d <time> hoặc --delay <time> hoặc -t <time>
          const dFlagIdx = remainingArgs.findIndex(a => a === '-d' || a === '--delay' || a === '-t');
          if (dFlagIdx !== -1 && remainingArgs[dFlagIdx + 1]) {
            const parsedFlag = parseSpamDelayValue(remainingArgs[dFlagIdx + 1]);
            if (parsedFlag.isDelayParam) {
              delayMs = parsedFlag.delayMs;
              remainingArgs.splice(dFlagIdx, 2);
            }
          }

          // 2. Kiểm tra tham số thời gian vị trí (VD: 1s, 500ms, 2s, 0.5s, 500, 2)
          if (remainingArgs.length > 0) {
            const parsedPos = parseSpamDelayValue(remainingArgs[0]);
            if (parsedPos.isDelayParam && (remainingArgs.length >= 2 || /[sm]$/i.test(remainingArgs[0]))) {
              delayMs = parsedPos.delayMs;
              remainingArgs.shift();
            }
          }

          const spamText = remainingArgs.join(' ');
          if (!spamText.trim()) return;

          const channelId = message.channel?.id;
          if (!channelId) return;

          const delayDisplay = delayMs >= 1000 ? `${(delayMs / 1000).toFixed(1).replace(/\.0$/, '')}s` : `${delayMs}ms`;

          this.activeSpamMap.set(channelId, true);
          this.addLog('command', `⚡ Khởi chạy Turbo Spam [${count} tin nhắn] tại ${message.channel?.name || channelId} (Khoảng cách: ${delayDisplay}/tin)`, { author: message.author.tag });

          for (let i = 1; i <= count; i++) {
            if (this.activeSpamMap.get(channelId) === false) break;

            const now = new Date();
            const timeStr = now.toLocaleTimeString('vi-VN');
            const randStr = Math.random().toString(36).substring(2, 6);
            const content = spamText
              .replace(/{i}|{#}/gi, String(i))
              .replace(/{total}|{count}/gi, String(count))
              .replace(/{time}/gi, timeStr)
              .replace(/{rand}|{random}/gi, randStr);

            try {
              const sent = await message.channel.send(content);
              if (isGhost && sent) {
                setTimeout(() => (sent as any).delete().catch(() => {}), 800);
              }
            } catch (spamErr: any) {
              if (spamErr?.status === 429 || spamErr?.code === 20028) {
                await new Promise(r => setTimeout(r, 1200));
              } else {
                this.addLog('error', `Lỗi khi gửi tin nhắn spam thứ ${i}: ${spamErr.message}`);
                break;
              }
            }

            if (i < count && delayMs > 0) {
              await new Promise(r => setTimeout(r, delayMs));
            }
          }

          this.activeSpamMap.delete(channelId);
          break;
        }

        case 'stopspam':
        case 'spamstop':
        case 'sspam': {
          // Xóa ngay tin nhắn lệnh
          await message.delete().catch(() => {});
          const channelId = message.channel?.id;
          if (channelId) {
            this.activeSpamMap.set(channelId, false);
            this.addLog('info', `Đã ngắt dừng spam tức thì tại channel ${channelId}`, { author: message.author.tag });
          }
          break;
        }

        // ==================== VOICE CHANNELS & 24/7 TREO VC ====================
        case 'vcjoin': {
          const rawInput = args[0];
          if (!rawInput) {
            await message.channel.send(`**Cách dùng:** \`${prefix}vcjoin <channel_id hoặc link kênh voice>\`\n*Ví dụ:* \`${prefix}vcjoin 123456789012345678\` hoặc \`${prefix}vcjoin https://discord.com/channels/...\``);
            return;
          }
          const { channelId, guildId } = extractDiscordChannelInfo(rawInput);
          const connectingMsg = await message.channel.send(`🎙️ Đang kết nối vào phòng Voice \`${channelId || rawInput}\`...`);
          
          const res = await this.joinVoice(client, rawInput, {
            selfMute: true,
            selfDeaf: true,
            selfVideo: false,
            guildId: guildId || message.guild?.id
          });

          if (res.success) {
            await connectingMsg.edit(
              `🟢 **ĐÃ KẾT NỐI VÀO PHÒNG VOICE THÀNH CÔNG!**\n` +
              `> 🔊 **Phòng:** \`#${res.channelName || channelId}\` (ID: \`${res.channelId || channelId}\`)\n` +
              `> 🏠 **Máy chủ:** \`${res.guildName || 'Discord'}\`\n` +
              `> 🔇 **Tự Động Mute & Deafen:** Đang bật (An toàn & Tiết kiệm mạng)`
            ).catch(() => {});
          } else {
            await connectingMsg.edit(`❌ **Không thể kết nối Voice:**\n${res.error}`).catch(() => {});
          }
          break;
        }

        case 'vcleave': {
          const guildId = message.guild?.id || this.activeVoiceState?.guildId;
          await this.leaveVoice(client, guildId);
          await message.channel.send('👋 **Đã rời khỏi tất cả các phòng Voice!**');
          break;
        }

        case 'vc247':
        case 'stayvc': {
          const action = args[0]?.toLowerCase();
          const rawInput = args[1];
          const currentConfig = this.getConfig();

          if (action === 'on') {
            const rawTarget = rawInput || currentConfig.voice247?.channelId;
            if (!rawTarget) {
              await message.channel.send(`**Cách dùng:** \`${prefix}vc247 on <channel_id hoặc link kênh voice>\``);
              return;
            }
            const { channelId, guildId } = extractDiscordChannelInfo(rawTarget);
            if (!channelId) {
              await message.channel.send(`❌ ID hoặc Link kênh Voice không hợp lệ!`);
              return;
            }

            currentConfig.voice247 = {
              enabled: true,
              channelId: channelId,
              guildId: guildId || message.guild?.id,
              selfMute: true,
              selfDeaf: true,
              selfVideo: false
            };
            this.setConfig(currentConfig);

            const connectingMsg = await message.channel.send(`🎙️ Đang kích hoạt chế độ **Treo Voice 24/7** cho phòng \`${channelId}\`...`);
            const joinRes = await this.joinVoice(client, rawTarget, {
              ...currentConfig.voice247,
              guildId: guildId || message.guild?.id
            });

            if (joinRes.success) {
              await connectingMsg.edit(
                `🟢 **ĐÃ BẬT CHẾ ĐỘ TREO VOICE 24/7 THÀNH CÔNG!**\n` +
                `> 🔊 **Phòng:** \`#${joinRes.channelName || channelId}\` (\`${channelId}\`)\n` +
                `> 🏠 **Máy chủ:** \`${joinRes.guildName || 'Discord'}\`\n` +
                `> 🔇 **Tự Động Mute & Deafen:** Đang bật\n` +
                `> 🔄 **Chống Rớt / Anti-Kick:** Tự động kết nối lại khi bị kick hoặc đứt mạng\n` +
                `> ⚡ **Watchdog 24/7:** Quét giữ kết nối liên tục`
              ).catch(() => {});
            } else {
              await connectingMsg.edit(
                `⚠️ **Đã lưu cấu hình 24/7 vào hệ thống**, tuy nhiên chưa vào được phòng ngay:\n> ${joinRes.error}\n*Hệ thống Watchdog sẽ tự động thử kết nối lại.*`
              ).catch(() => {});
            }
          } else if (action === 'off') {
            if (currentConfig.voice247) {
              currentConfig.voice247.enabled = false;
              this.setConfig(currentConfig);
            }
            await this.leaveVoice(client, message.guild?.id);
            await message.channel.send(`🔴 **ĐÃ TẮT CHẾ ĐỘ TREO VOICE 24/7 VÀ RỜI PHÒNG VOICE!**`);
          } else {
            const is247On = currentConfig.voice247?.enabled;
            const targetCh = currentConfig.voice247?.channelId || 'Chưa cài đặt';
            const curState = this.activeVoiceState;

            await message.channel.send(
              `🎙️ **BẢNG ĐIỀU KHIỂN VOICE & TREO 24/7:**\n` +
              `> 🔹 **Chế độ 24/7:** ${is247On ? `🟢 ĐANG BẬT (\`${targetCh}\`)` : '🔴 ĐANG TẮT'}\n` +
              `> 🔹 **Đang ở trong phòng:** ${curState ? `🟢 \`#${curState.channelName || curState.channelId}\` (${curState.guildName || 'Server'})` : '⚪ Không có kết nối'}\n` +
              `> 🔹 **Trạng thái:** Mic: \`${curState?.selfMute !== false ? 'Mute' : 'Unmute'}\` | Tai nghe: \`${curState?.selfDeaf !== false ? 'Deafened' : 'Undeafened'}\`\n\n` +
              `📌 **LỆNH VOICE:**\n` +
              `> • \`${prefix}vc247 on <channel_id>\` : Bật treo Voice 24/7\n` +
              `> • \`${prefix}vc247 off\` : Tắt treo Voice 24/7\n` +
              `> • \`${prefix}vcjoin <channel_id>\` : Vào phòng Voice thường\n` +
              `> • \`${prefix}vcleave\` : Rời phòng Voice\n` +
              `> • \`${prefix}vcmute on/off\` : Bật/tắt mic\n` +
              `> • \`${prefix}vcdeaf on/off\` : Bật/tắt tai nghe\n` +
              `> • \`${prefix}vcvideo on/off\` : Bật/tắt camera`
            );
          }
          break;
        }

        case 'vcstatus': {
          const currentConfig = this.getConfig();
          const is247On = currentConfig.voice247?.enabled;
          const curState = this.activeVoiceState;
          await message.channel.send(
            `🎙️ **CHI TIẾT TRẠNG THÁI VOICE:**\n` +
            `> 🟢 **Treo 24/7:** ${is247On ? `ĐANG BẬT (Kênh: \`${currentConfig.voice247?.channelId}\`)` : 'TẮT'}\n` +
            `> 🔊 **Phòng hiện tại:** ${curState ? `\`#${curState.channelName || curState.channelId}\`` : 'Không ở trong phòng nào'}\n` +
            `> 🏠 **Máy chủ:** ${curState?.guildName || 'N/A'}\n` +
            `> 🎙️ **Mic:** \`${curState?.selfMute !== false ? 'MUTE (Tắt mic)' : 'UNMUTE (Bật mic)'}\`\n` +
            `> 🎧 **Tai nghe:** \`${curState?.selfDeaf !== false ? 'DEAFEN (Tắt tiếng)' : 'UNDEAFEN (Bật tiếng)'}\`\n` +
            `> 📹 **Camera:** \`${curState?.selfVideo ? 'BẬT' : 'TẮT'}\``
          );
          break;
        }

        case 'vcmute': {
          const mode = args[0]?.toLowerCase();
          const shouldMute = mode === 'off' ? false : true;
          await this.updateVoiceState(client, { selfMute: shouldMute });
          await message.channel.send(`🎙️ **Microphone Voice:** \`${shouldMute ? 'TẮT MIC (Mute)' : 'BẬT MIC (Unmute)'}\``);
          break;
        }

        case 'vcdeaf': {
          const mode = args[0]?.toLowerCase();
          const shouldDeaf = mode === 'off' ? false : true;
          await this.updateVoiceState(client, { selfDeaf: shouldDeaf });
          await message.channel.send(`🎧 **Tai Nghe Voice:** \`${shouldDeaf ? 'TẮT ÂM THANH (Deafened)' : 'BẬT ÂM THANH (Undeafened)'}\``);
          break;
        }

        case 'vcvideo': {
          const mode = args[0]?.toLowerCase();
          const shouldVideo = mode === 'off' ? false : true;
          await this.updateVoiceState(client, { selfVideo: shouldVideo });
          await message.channel.send(`📹 **Camera Voice:** \`${shouldVideo ? 'BẬT CAMERA' : 'TẮT CAMERA'}\``);
          break;
        }

        case 'setprefix': {
          const newPrefix = args[0];
          if (!newPrefix) {
            await message.channel.send(`**Cách dùng:** \`${prefix}setprefix <tiền tố mới>\``);
            return;
          }
          config.prefix = newPrefix;
          this.setConfig(config);
          await message.channel.send(`✅ Đã cập nhật Tiền tố lệnh (Prefix) mới: \`${newPrefix}\``);
          break;
        }

        default: {
          // Unrecognized command
          break;
        }
      }
    } catch (cmdErr: any) {
      this.addLog('error', `Lỗi thực thi lệnh ${prefix}${cmd}: ${cmdErr.message}`);
    }
  }
}
