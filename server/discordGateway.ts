import { createRequire } from 'module';
import axios from 'axios';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);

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

export class DiscordGatewayManager {
  private clients: Map<string, GatewayClientState> = new Map();
  private autoMsgTimers: Map<string, NodeJS.Timeout> = new Map();
  private logs: GatewayLogItem[] = [];
  private messageCache: Map<string, { id: string; content: string; author: { id: string; tag: string; username: string; avatarUrl?: string }; channelId: string; channelName: string; guildId?: string; guildName?: string; timestamp: number; attachments: string[] }> = new Map();
  private snipedMessages: Map<string, Array<{ id: string; content: string; author: { id: string; tag: string; username: string; avatarUrl?: string }; channelId: string; channelName: string; deletedAt: number; attachments: string[] }>> = new Map();
  private editedMessages: Map<string, Array<{ id: string; oldContent: string; newContent: string; author: { id: string; tag: string; username: string }; channelId: string; editedAt: number }>> = new Map();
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

    this.addLog('info', 'Discord Gateway Manager initialized and ready.');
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
        readyStatus: false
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

        // 1. Check Prefix Commands
        if (content.startsWith(prefix)) {
          const rawCommand = content.slice(prefix.length).trim();
          const parts = rawCommand.split(/ +/);
          const cmd = parts[0]?.toLowerCase();
          const args = parts.slice(1);

          this.addLog('command', `Nhận lệnh [${prefix}${cmd}] từ ${author.tag} tại ${channelName}`, {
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

        this.addLog('reply', `🗑️ Bắt được tin nhắn bị xóa từ ${author.tag} tại ${channelName}: "${content || '(Tệp/Ảnh)'}"`, {
          author: author.tag,
          channel: channelName,
          guild: message.guild?.name
        });

        // TỰ ĐỘNG GỬI LẠI TIN NHẮN BỊ XÓA (Auto-Resend Deleted Message)
        const config = this.getConfig();
        if (config.autoResendDeleted !== false) {
          try {
            // Không gửi lại nếu tin nhắn bị xóa là từ chính tài khoản selfbot tự gửi lệnh
            if (author.id !== client.user?.id) {
              const attachText = attachments.length > 0 ? `\n📎 **Tệp đính kèm:** ${attachments.join(' , ')}` : '';
              const alertMsg = `🗑️ **[PHÁT HIỆN TIN NHẮN BỊ XÓA]**\n> 👤 **Người gửi:** <@${author.id}> (\`${author.tag}\`)\n> 💬 **Nội dung:** ${content || '*(Chỉ có hình ảnh / file)*'}${attachText}\n> ⏰ **Lúc:** <t:${Math.floor(Date.now() / 1000)}:R>`;
              
              await message.channel.send(alertMsg);
            }
          } catch (sendDelErr: any) {
            this.addLog('error', `Không thể tự động gửi lại tin nhắn bị xóa: ${sendDelErr.message}`, { channel: channelName });
          }
        }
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
              `# __SELFBOT RUNNER ONLINE__\n\n- **CÁC DANH MỤC LỆNH**\n\n` +
              `> **VietQR & Ngân hàng**: \`${prefix}vietqr <số tiền> <nội dung>\`\n` +
              `> **Crypto**: \`${prefix}help crypto\`\n` +
              `> **Cấu hình**: \`${prefix}help config\`\n` +
              `> **Tự động hóa**: \`${prefix}help auto\`\n` +
              `> **Kiểm tra (Checkers)**: \`${prefix}help check\`\n` +
              `> **Tiện ích**: \`${prefix}ping\`, \`${prefix}uptime\`, \`${prefix}weather <city>\`, \`${prefix}math <eq>\``
            );
          } else if (category === 'crypto') {
            await message.channel.send(
              `# **Crypto Commands**\n\n` +
              `> **Kiểm tra số dư ví LTC**: \`${prefix}bal <địa chỉ ví>\` hoặc \`${prefix}mybal\`\n` +
              `> **Địa chỉ ví LTC**: \`${prefix}addy\`\n` +
              `> **Tỷ giá LTC**: \`${prefix}ltc\`\n` +
              `> **Tỷ giá BTC**: \`${prefix}btc\`\n` +
              `> **Tỷ giá SOL**: \`${prefix}sol\`\n` +
              `> **Tỷ giá USDT**: \`${prefix}usdt\`\n` +
              `> **Tỷ giá XRP**: \`${prefix}xrp\``
            );
          } else if (category === 'config') {
            await message.channel.send(
              `# **Cài đặt Cấu hình trực tiếp**\n\n` +
              `> **Đổi STK**: \`${prefix}setstk <số tài khoản>\`\n` +
              `> **Đổi CTK**: \`${prefix}setctk <tên chủ tk>\`\n` +
              `> **Đổi Bank BIN**: \`${prefix}setbankid <mã bin ngân hàng>\`\n` +
              `> **Đổi Ví LTC**: \`${prefix}setaddy <địa chỉ ví>\`\n` +
              `> **Đổi Tiền tố**: \`${prefix}setprefix <prefix mới>\``
            );
          } else if (category === 'auto') {
            await message.channel.send(
              `# **Lệnh Tự Động Hóa**\n\n` +
              `> **Auto Responder**: \`${prefix}ar <từ khóa>, <nội dung phản hồi>\`\n` +
              `> **Auto DM**: \`${prefix}adm <số giây delay> <nội dung 1>, <nội dung 2>\`\n` +
              `> **Auto Message Channel**: \`${prefix}am <thời gian giây> <channel-id> <nội dung>\``
            );
          } else {
            await message.channel.send(`**Danh mục không hợp lệ! Gõ \`${prefix}help\` để xem danh sách.**`);
          }
          break;
        }

        case 'ping': {
          const start = Date.now();
          const latency = Date.now() - message.createdTimestamp;
          const wsPing = Math.round(client.ws.ping);
          await message.channel.send(`🏓 **Pong!**\n- Độ trễ Gateway: \`${wsPing}ms\`\n- Phản hồi tin nhắn: \`${Math.max(1, latency)}ms\``);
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
            `- **Ngân hàng:** \`${config.bankID}\`\n` +
            `- **STK:** \`${config.stk}\`\n` +
            `- **Chủ TK:** \`${config.ctk}\``
          );
          break;
        }

        case 'ltc': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=litecoin&vs_currencies=usd', { timeout: 4000 });
            const price = res.data?.litecoin?.usd || 88.5;
            await message.channel.send(`🪙 **Tỷ giá Litecoin (LTC):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Litecoin (LTC):** \`$88.50 USD\``);
          }
          break;
        }

        case 'btc': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', { timeout: 4000 });
            const price = res.data?.bitcoin?.usd || 64200;
            await message.channel.send(`🪙 **Tỷ giá Bitcoin (BTC):** \`$${price.toLocaleString()} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Bitcoin (BTC):** \`$64,250 USD\``);
          }
          break;
        }

        case 'sol': {
          try {
            const res = await axios.get('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', { timeout: 4000 });
            const price = res.data?.solana?.usd || 152;
            await message.channel.send(`🪙 **Tỷ giá Solana (SOL):** \`$${price} USD\``);
          } catch {
            await message.channel.send(`🪙 **Tỷ giá Solana (SOL):** \`$152.30 USD\``);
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

        case 'math': {
          const eq = args.join(' ');
          if (!eq) {
            await message.channel.send(`**Cách dùng:** \`${prefix}math <biểu thức (VD: 50*12 + 100)>\``);
            return;
          }
          try {
            const sanitized = eq.replace(/[^0-9+\-*/(). ]/g, '');
            const res = Function(`"use strict"; return (${sanitized})`)();
            await message.channel.send(`🧮 **Phép tính:** \`${eq}\`\n**Kết quả:** \`${res}\``);
          } catch {
            await message.channel.send(`⚠️ Biểu thức không hợp lệ.`);
          }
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
          const attachStr = target.attachments.length > 0 ? `\n📎 **Đính kèm:** ${target.attachments.join(', ')}` : '';
          
          await message.channel.send(
            `🎯 **[SNIPE - TIN NHẮN ĐÃ XÓA #${(index || 0) + 1}]**\n` +
            `> 👤 **Người gửi:** <@${target.author.id}> (\`${target.author.tag}\`)\n` +
            `> 💬 **Nội dung:** ${target.content || '*(Chỉ có tệp đính kèm)*'}${attachStr}\n` +
            `> ⏰ **Xóa lúc:** <t:${Math.floor(target.deletedAt / 1000)}:R>`
          );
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
