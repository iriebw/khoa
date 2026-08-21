export interface BotConfig {
  prefix: string;
  apiKey: string;
  ltcKey: string;
  i2cRate: number;
  c2iRate: number;
  upi: string;
  upi2: string;
  qr: string;
  qr2: string;
  ltcAddy: string;
  ltcAddy2: string;
  slotCategoryID: string;
  binanceID: string;
  bankID: string;
  stk: string;
  ctk: string;
  templateID: string;
  autoResendDeleted?: boolean;
  logDeletedMessages?: boolean;
  voice247?: {
    enabled: boolean;
    channelId: string;
    guildId?: string;
    selfMute?: boolean;
    selfDeaf?: boolean;
    selfVideo?: boolean;
  };
}

export interface DiscordToken {
  id: string;
  token: string;
  username: string;
  discriminator?: string;
  globalName?: string;
  avatarUrl?: string;
  valid: boolean;
  status: 'online' | 'offline' | 'idle' | 'error';
  lastChecked?: string;
  email?: string;
  phone?: string;
  verified?: boolean;
}

export interface AutoResponseItem {
  trigger: string;
  responses: Array<{
    content: string;
    image?: string;
    filename?: string;
  }>;
}

export interface AutoMessageItem {
  channelId: string;
  time: number;
  content: string;
  status: 'running' | 'stopped';
}

export interface AutoDMConfig {
  delay: number;
  responses: string[];
  active: boolean;
}

export interface UserAutoReplyItem {
  userId: string;
  userTag?: string;
  delay: number;
  responses: string[];
  sentCount: number;
  active: boolean;
}

export interface CommandExecutionResult {
  command: string;
  input: string;
  success: boolean;
  output: string;
  files?: Array<{ name: string; url: string; bufferBase64?: string }>;
  timestamp: string;
  author?: string;
}

export interface BankOption {
  code: string;
  name: string;
  shortName: string;
  logo: string;
}

export interface DiscordGatewayClientInfo {
  id: string;
  tokenPreview: string;
  username: string;
  displayName: string;
  status: 'online' | 'connecting' | 'error' | 'offline';
  ping: number;
  uptime: number;
  guildsCount: number;
  avatarUrl: string;
  error?: string;
}

export interface DiscordGatewayLog {
  id: string;
  timestamp: string;
  type: 'info' | 'message' | 'command' | 'reply' | 'error' | 'autodm' | 'automsg';
  content: string;
  author?: string;
  channel?: string;
  guild?: string;
}

export interface DiscordGatewayStatus {
  isRunning: boolean;
  totalConnected: number;
  clients: DiscordGatewayClientInfo[];
  logs: DiscordGatewayLog[];
}
