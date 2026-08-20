import React, { useState } from 'react';
import { 
  Search, 
  KeyRound, 
  Gift, 
  Youtube, 
  Github, 
  CloudSun, 
  Send, 
  CheckCircle2, 
  XCircle, 
  ExternalLink,
  User,
  Eye,
  Video,
  Heart
} from 'lucide-react';

interface OsintCheckersProps {
  prefix: string;
  onExecuteCommand: (cmd: string) => void;
}

export const OsintCheckers: React.FC<OsintCheckersProps> = ({
  prefix,
  onExecuteCommand
}) => {
  const [activeTool, setActiveTool] = useState<'token' | 'promo' | 'github' | 'roblox' | 'weather'>('token');

  // Input states
  const [tokenInput, setTokenInput] = useState('');
  const [tokenResult, setTokenResult] = useState<any>(null);

  const [promoInput, setPromoInput] = useState('');
  const [promoResult, setPromoResult] = useState<any>(null);

  const [githubInput, setGithubInput] = useState('');
  const [githubResult, setGithubResult] = useState<any>(null);

  const [robloxInput, setRobloxInput] = useState('');
  const [robloxResult, setRobloxResult] = useState<any>(null);

  const [weatherInput, setWeatherInput] = useState('Hanoi');
  const [weatherResult, setWeatherResult] = useState<any>(null);

  const [loading, setLoading] = useState(false);

  const handleCheckToken = async () => {
    if (!tokenInput.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/tokens/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenInput.trim() })
      });
      const data = await res.json();
      setTokenResult(data);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckGithub = async () => {
    if (!githubInput.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/osint/github?username=${encodeURIComponent(githubInput.trim())}`);
      const data = await res.json();
      setGithubResult(data.data || null);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckRoblox = async () => {
    if (!robloxInput.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/osint/roblox?username=${encodeURIComponent(robloxInput.trim())}`);
      const data = await res.json();
      setRobloxResult(data.success ? data : null);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckWeather = async () => {
    if (!weatherInput.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(weatherInput.trim())}`);
      const data = await res.json();
      setWeatherResult(data.success ? data : null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
              <Search className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-white">OSINT &amp; Social Checkers Suite</h2>
          </div>
          <p className="text-slate-400 text-sm mt-1">
            Bộ công cụ kiểm tra thông tin tài khoản: Discord Token, Discord Nitro Promo code, Roblox, GitHub, Thời tiết.
          </p>
        </div>

        {/* Tool selector */}
        <div className="flex flex-wrap bg-slate-950 p-1 rounded-xl border border-slate-800 self-start md:self-center gap-1">
          {[
            { id: 'token', label: 'Token Checker', icon: KeyRound },
            { id: 'promo', label: 'Nitro Promo', icon: Gift },
            { id: 'github', label: 'GitHub User', icon: Github },
            { id: 'roblox', label: 'Roblox User', icon: User },
            { id: 'weather', label: 'Weather', icon: CloudSun }
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTool(t.id as any)}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTool === t.id
                    ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/20'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. TOKEN CHECKER */}
      {activeTool === 'token' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <KeyRound className="w-4 h-4 text-cyan-400" />
            <span>Kiểm tra &amp; Phân tích Discord Token ({prefix}checktoken &lt;token&gt;)</span>
          </h3>

          <div className="flex gap-2">
            <input
              id="osint-token-input"
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Dán Discord Token cần kiểm tra..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
            <button
              id="check-token-btn"
              onClick={handleCheckToken}
              disabled={loading || !tokenInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-md shadow-cyan-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              {loading ? 'Đang check...' : 'Kiểm tra'}
            </button>
          </div>

          {tokenResult && (
            <div className={`p-4 rounded-xl border ${tokenResult.valid ? 'bg-emerald-950/20 border-emerald-900/50' : 'bg-rose-950/20 border-rose-900/50'} space-y-3`}>
              <div className="flex items-center space-x-2">
                {tokenResult.valid ? (
                  <span className="flex items-center text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 mr-1.5" /> Token Hợp lệ (Valid Live Account)
                  </span>
                ) : (
                  <span className="flex items-center text-xs font-bold text-rose-400">
                    <XCircle className="w-4 h-4 mr-1.5" /> Token Không hợp lệ hoặc đã bị khóa (Invalid / Locked)
                  </span>
                )}
              </div>

              {tokenResult.valid && tokenResult.data && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
                  <div>
                    <span className="text-slate-400">Username:</span>
                    <span className="text-white font-bold ml-2">{tokenResult.data.username}#{tokenResult.data.discriminator || '0'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">User ID:</span>
                    <span className="text-cyan-300 font-mono ml-2">{tokenResult.data.id}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Email:</span>
                    <span className="text-slate-200 ml-2">{tokenResult.data.email || 'Ẩn/Không có'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Xác thực:</span>
                    <span className="text-emerald-400 font-semibold ml-2">{tokenResult.data.verified ? 'Đã xác minh Email' : 'Chưa xác minh'}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. NITRO PROMO CHECKER */}
      {activeTool === 'promo' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <Gift className="w-4 h-4 text-cyan-400" />
            <span>Kiểm tra Discord Nitro Promo Link ({prefix}checkpromo &lt;link&gt;)</span>
          </h3>

          <div className="flex gap-2">
            <input
              id="osint-promo-input"
              type="text"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="https://discord.com/billing/promotions/XXXX-YYYY-ZZZZ"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
            <button
              id="check-promo-btn"
              onClick={() => onExecuteCommand(`${prefix}checkpromo ${promoInput}`)}
              disabled={!promoInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-md shadow-cyan-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              Check qua Bot
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Hỗ trợ kiểm tra số ngày còn lại (Days left), trạng thái Claimed / Rate limited trực tiếp.
          </p>
        </div>
      )}

      {/* 3. GITHUB CHECKER */}
      {activeTool === 'github' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <Github className="w-4 h-4 text-cyan-400" />
            <span>Tra cứu thông tin GitHub ({prefix}checkgit &lt;username&gt;)</span>
          </h3>

          <div className="flex gap-2">
            <input
              id="osint-github-input"
              type="text"
              value={githubInput}
              onChange={(e) => setGithubInput(e.target.value)}
              placeholder="Nhập GitHub username (VD: torvalds)"
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
            <button
              id="check-github-btn"
              onClick={handleCheckGithub}
              disabled={loading || !githubInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-md shadow-cyan-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              Tra cứu
            </button>
          </div>

          {githubResult && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center space-x-4">
              <img src={githubResult.avatar_url} alt="GitHub Avatar" className="w-14 h-14 rounded-xl bg-slate-800" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-white text-sm">{githubResult.name || githubResult.login} (@{githubResult.login})</div>
                <div className="text-slate-400">{githubResult.bio || 'Không có mô tả'}</div>
                <div className="flex space-x-3 text-slate-500 font-mono text-[11px] pt-1">
                  <span>Public Repos: <strong className="text-slate-300">{githubResult.public_repos}</strong></span>
                  <span>Followers: <strong className="text-cyan-400">{githubResult.followers}</strong></span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. ROBLOX CHECKER */}
      {activeTool === 'roblox' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <User className="w-4 h-4 text-cyan-400" />
            <span>Tra cứu thông tin Roblox ({prefix}checkrblx &lt;username&gt;)</span>
          </h3>

          <div className="flex gap-2">
            <input
              id="osint-roblox-input"
              type="text"
              value={robloxInput}
              onChange={(e) => setRobloxInput(e.target.value)}
              placeholder="Nhập Roblox Username..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
            <button
              id="check-roblox-btn"
              onClick={handleCheckRoblox}
              disabled={loading || !robloxInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-md shadow-cyan-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              Tra cứu
            </button>
          </div>

          {robloxResult && robloxResult.user && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex items-center space-x-4">
              {robloxResult.avatar && (
                <img src={robloxResult.avatar} alt="Roblox Headshot" className="w-14 h-14 rounded-xl bg-slate-900 object-cover" />
              )}
              <div className="text-xs space-y-1">
                <div className="font-bold text-white text-sm">{robloxResult.user.displayName} (@{robloxResult.user.name})</div>
                <div className="text-slate-400">Roblox ID: <span className="font-mono text-cyan-300">{robloxResult.user.id}</span></div>
                <div className="text-[11px] text-slate-500">
                  Banned: {robloxResult.user.isBanned ? 'Có (Banned)' : 'Không'} | Verified: {robloxResult.user.hasVerifiedBadge ? 'Có' : 'Không'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. WEATHER CHECKER */}
      {activeTool === 'weather' && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center space-x-2">
            <CloudSun className="w-4 h-4 text-cyan-400" />
            <span>Tra cứu Thời tiết OpenWeatherMap ({prefix}weather &lt;thành phố&gt;)</span>
          </h3>

          <div className="flex gap-2">
            <input
              id="osint-weather-input"
              type="text"
              value={weatherInput}
              onChange={(e) => setWeatherInput(e.target.value)}
              placeholder="VD: Hanoi, Dalat, Ho Chi Minh, London..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
            <button
              id="check-weather-btn"
              onClick={handleCheckWeather}
              disabled={loading || !weatherInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs shadow-md shadow-cyan-600/20 shrink-0 transition-colors disabled:opacity-50"
            >
              Xem thời tiết
            </button>
          </div>

          {weatherResult && (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Thành phố</span>
                <span className="font-bold text-white text-sm">{weatherResult.cityName}</span>
              </div>
              <div className="bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Nhiệt độ</span>
                <span className="font-bold text-amber-400 text-sm font-mono">{weatherResult.temp}</span>
              </div>
              <div className="bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Trạng thái</span>
                <span className="font-semibold text-slate-200">{weatherResult.condition}</span>
              </div>
              <div className="bg-slate-900/70 p-3 rounded-lg border border-slate-800">
                <span className="text-slate-400 block text-[11px]">Độ ẩm / Gió</span>
                <span className="font-mono text-cyan-300">{weatherResult.humidity} | {weatherResult.wind}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
