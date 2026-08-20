import React, { useState } from 'react';
import { 
  X, 
  Download, 
  Copy, 
  Check, 
  FileCode, 
  Terminal, 
  Layers, 
  ExternalLink,
  Bot
} from 'lucide-react';
import { BotConfig, DiscordToken } from '../types';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: BotConfig;
  tokens: DiscordToken[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  config,
  tokens
}) => {
  const [activeFile, setActiveFile] = useState<'index.js' | 'package.json' | 'token.txt' | 'README.md'>('index.js');
  const [copied, setCopied] = useState<string | null>(null);
  const [indexJsContent, setIndexJsContent] = useState<string>('');

  React.useEffect(() => {
    if (isOpen) {
      fetch('/api/export/script')
        .then(res => res.text())
        .then(text => setIndexJsContent(text))
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Build package.json
  const packageJsonStr = JSON.stringify({
    name: "discord-selfbot-runner",
    version: "1.0.0",
    description: "Discord Multi-Worker Selfbot with VietQR & Crypto utilities",
    main: "index.js",
    scripts: {
      start: "node index.js"
    },
    dependencies: {
      "axios": "^1.6.8",
      "discord.js-selfbot-v13": "^3.4.1",
      "dotenv": "^16.4.5",
      "fs-extra": "^11.2.0",
      "mathjs": "^12.4.1"
    }
  }, null, 2);

  // Build token.txt content
  const tokenTxtStr = tokens.map(t => t.token).join('\n') || `# Add your Discord tokens below:\nYOUR_DISCORD_TOKEN_HERE`;

  // Build README.md
  const readmeStr = `# Discord Selfbot & Worker System

Hệ thống bot Discord tự động đa luồng (Worker Threads) hỗ trợ:
- Tự động tạo thanh toán VietQR (Vietcombank, MBBank, Techcombank...)
- Tra cứu tỷ giá Crypto thời gian thực và quản lý ví LTC
- Bộ máy Auto Responder (.ar), Auto Message (.am), Auto DM (.adm)
- Checkers: Token, Promo, Roblox, GitHub, Weather

## Hướng dẫn cài đặt và chạy trên VPS / Máy tính:

1. **Cài đặt thư viện cần thiết:**
\`\`\`bash
npm install
\`\`\`

2. **Cấu hình Token Discord:**
- Mở file \`token.txt\` và dán các token Discord (mỗi dòng 1 token).

3. **Khởi chạy Bot:**
\`\`\`bash
node index.js
\`\`\`

Hoặc dùng PM2 để duy trì 24/7:
\`\`\`bash
npm install -g pm2
pm2 start index.js --name "discord-bot"
\`\`\`
`;

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyContent = (content: string, key: string) => {
    navigator.clipboard.writeText(content);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <FileCode className="w-5 h-5 text-indigo-400" />
            <h3 className="text-base font-bold text-white">Xuất mã nguồn Bot hoàn chỉnh (Deploy VPS/Node.js)</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* File Tabs & Actions */}
        <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex space-x-1">
            {[
              { id: 'index.js', label: 'index.js (Main Core)' },
              { id: 'package.json', label: 'package.json' },
              { id: 'token.txt', label: 'token.txt' },
              { id: 'README.md', label: 'README.md (Hướng dẫn)' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveFile(f.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all ${
                  activeFile === f.id
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                let content = '';
                if (activeFile === 'package.json') content = packageJsonStr;
                else if (activeFile === 'token.txt') content = tokenTxtStr;
                else if (activeFile === 'README.md') content = readmeStr;
                else content = indexJsContent || '// Đang tải mã nguồn index.js...';
                copyContent(content, 'active_file');
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 flex items-center space-x-1.5 transition-colors"
            >
              {copied === 'active_file' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy file</span>
            </button>

            <button
              onClick={() => {
                if (activeFile === 'package.json') downloadFile('package.json', packageJsonStr);
                else if (activeFile === 'token.txt') downloadFile('token.txt', tokenTxtStr);
                else if (activeFile === 'README.md') downloadFile('README.md', readmeStr);
                else {
                  if (indexJsContent) {
                    downloadFile('index.js', indexJsContent);
                  } else {
                    window.open('/api/export/script', '_blank');
                  }
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium shadow-md shadow-indigo-600/20 flex items-center space-x-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải file về máy</span>
            </button>
          </div>
        </div>

        {/* Code Content Area */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-950 font-mono text-xs text-slate-200">
          {activeFile === 'index.js' && (
            <pre className="text-slate-300 leading-relaxed overflow-x-auto whitespace-pre">
              {indexJsContent || '// Đang tải mã nguồn index.js...'}
            </pre>
          )}

          {activeFile === 'package.json' && (
            <pre className="text-indigo-300 leading-relaxed overflow-x-auto whitespace-pre">
              {packageJsonStr}
            </pre>
          )}

          {activeFile === 'token.txt' && (
            <pre className="text-emerald-300 leading-relaxed overflow-x-auto whitespace-pre">
              {tokenTxtStr}
            </pre>
          )}

          {activeFile === 'README.md' && (
            <pre className="text-slate-200 leading-relaxed overflow-x-auto whitespace-pre">
              {readmeStr}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
