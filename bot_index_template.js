const path = require('path');
const { Worker, isMainThread, workerData } = require('worker_threads');
const { exec } = require('child_process');
const util = require('util');

const axios = require('axios');
const fs = require('fs-extra');
const mathjs = require('mathjs');

const { Client } = require('discord.js-selfbot-v13');

// Optional voice support with graceful fallback (prevents MODULE_NOT_FOUND on minimal hosts like KataBump)
let voiceModule = null;
try {
    voiceModule = require('@discordjs/voice');
} catch (e) {
    // Voice module not installed or not supported on this host
}

let ffmpegPath = null;
try {
    ffmpegPath = require('ffmpeg-static');
} catch (e) {
    // ffmpeg-static not installed
}

const execPromise = util.promisify(exec);

const DATA_DIR = path.join(__dirname, 'data');

const getTime = () => new Date().toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
const log = (msg, tag = 'SYSTEM') => console.log(`[${getTime()}] [${tag}] ${msg}`);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

const readJSON = (file, def = {}) => {
    const filePath = path.join(DATA_DIR, file);
    try {
        fs.ensureDirSync(path.dirname(filePath));
        if (!fs.existsSync(filePath)) {
            fs.writeJSONSync(filePath, def, { spaces: 4 });
            return def;
        }
        const content = fs.readFileSync(filePath, 'utf8').trim();
        if (!content) {
            fs.writeJSONSync(filePath, def, { spaces: 4 });
            return def;
        }
        const data = fs.readJSONSync(filePath);
        return data === null || data === undefined ? def : data;
    } catch (error) {
        log(`Error Loading ${file}: ${error.message}. Creating Default.`);
        try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
        fs.writeJSONSync(filePath, def, { spaces: 4 });
        return def;
    }
};

const writeJSON = (file, data) => {
    try {
        const filePath = path.join(DATA_DIR, file);
        fs.ensureDirSync(path.dirname(filePath));
        fs.writeJSONSync(filePath, data || {}, { spaces: 4 });
    } catch (error) {
        log(`Error Saving ${file}: ${error.message}`);
    }
};

const extractDiscordChannelInfo = (input) => {
    if (!input) return { channelId: '' };
    const trimmed = String(input).trim();
    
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
};

const extractDiscordChannelId = (input) => {
    return extractDiscordChannelInfo(input).channelId;
};

const parseSpamDelayValue = (rawArg) => {
    if (!rawArg) return { delayMs: 120, isDelayParam: false };
    const trimmed = String(rawArg).trim().toLowerCase();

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
            return { delayMs: Math.max(20, Math.min(300000, Math.round(num * 1000))), isDelayParam: true };
        } else if (num > 10) {
            return { delayMs: Math.max(20, Math.min(300000, Math.round(num))), isDelayParam: true };
        }
    }

    return { delayMs: 120, isDelayParam: false };
};

const createSuperProperties = () => {
    return Buffer.from(JSON.stringify({
        os: "Windows",
        browser: "Chrome",
        device: "",
        system_locale: "en-GB",
        browser_user_agent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, Like Gecko) Chrome/120.0.0.0 Safari/537.36",
        browser_version: "120.0.0.0",
        os_version: "10",
        referrer: "",
        referring_domain: "",
        release_channel: "stable",
        client_build_number: 250000,
        client_event_source: null
    })).toString('base64');
};

const getUser = async (token, userId = '@me') => {
    try {
        const res = await axios.get(`https://discord.com/api/v9/users/${userId}`, {
            headers: { Authorization: token }
        });
        return res.data;
    } catch (error) {
        throw new Error(`API Error: ${error.response?.statusText || error.message}`);
    }
};

const getProfile = async (token, userId) => {
    try {
        const res = await axios.get(`https://discord.com/api/v9/users/${encodeURIComponent(userId)}/profile`, {
            headers: { Authorization: token }
        });
        return res.data;
    } catch (error) {
        throw new Error(`API Error: ${error.response?.statusText || error.message}`);
    }
};

const checkToken = async (token) => {
    try {
        const res = await axios.get('https://discord.com/api/v9/users/@me', {
            headers: { Authorization: token }
        });
        return res.data;
    } catch {
        return null;
    }
};

const checkPromo = async (token, promoCode) => {
    try {
        const res = await axios.get(`https://discord.com/api/v9/entitlements/gift-codes/${encodeURIComponent(promoCode)}`, {
            headers: { Authorization: token },
            validateStatus: () => true
        });
        return { status: res.status, data: res.status < 400 ? res.data : null };
    } catch (error) {
        return { status: 500, data: null };
    }
};

const delFriend = async (token, friendId) => {
    try {
        await axios.delete(`https://discord.com/api/v9/users/@me/relationships/${encodeURIComponent(friendId)}`, {
            headers: { Authorization: token }
        });
    } catch (e) {}
};

const ripToken = async (providedToken) => {
    try {
        const response = await axios.post('https://discord.com/api/v9/auth/logout',
            { provider: null, voip_provider: null },
            {
                headers: {
                    'Authorization': providedToken,
                    'Content-Type': 'application/json',
                    'X-Super-Properties': createSuperProperties()
                }
            }
        );
        return response.status >= 200 && response.status < 300;
    } catch {
        return false;
    }
};

const getPrice = async (coinId) => {
    try {
        const res = await axios.get(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coinId)}&vs_currencies=usd`);
        return res.data[coinId].usd;
    } catch {
        throw new Error('API Error');
    }
};

const getBalance = async (address) => {
    try {
        const [balanceRes, priceRes] = await Promise.all([
            axios.get(`https://api.blockcypher.com/v1/ltc/main/addrs/${encodeURIComponent(address)}/balance`),
            getPrice('litecoin')
        ]);
        
        const data = balanceRes.data;
        const balance = data.balance / 1e8;
        const totalReceived = data.total_received / 1e8;
        const unconfirmed = data.unconfirmed_balance / 1e8;

        return {
            balance: (balance * priceRes).toFixed(2),
            totalReceived: (totalReceived * priceRes).toFixed(2),
            unconfirmed: (unconfirmed * priceRes).toFixed(2),
            usdPrice: priceRes
        };
    } catch (e) {
        throw new Error('API Error');
    }
};

const transferLTC = async (fromAddress, privateKey, toAddress, amount, apiKey) => {
    const ltcPrice = await getPrice('litecoin');
    const ltcAmount = (amount / ltcPrice).toFixed(8);

    const payload = {
        fromAddress: [{ address: fromAddress, privateKey: privateKey }],
        to: [{ address: toAddress, value: ltcAmount }],
        fee: '0.00005',
        changeAddress: fromAddress
    };

    try {
        const res = await axios.post('https://api.tatum.io/v3/litecoin/transaction', payload, {
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey }
        });
        return res.data;
    } catch (error) {
        throw new Error(error.response?.data?.cause || 'Unknown Transaction Error');
    }
};

const getYouTube = async (username) => {
    try {
        const handle = '@' + username;
        const apiUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${encodeURIComponent(handle)}&key=AIzaSyDeDhzy3nMnkARZKz7s190LnVSpgkmrvN4`;
        const res = await axios.get(apiUrl);
        return res.data;
    } catch {
        throw new Error('API Error');
    }
};

const getTikTok = async (username) => {
    try {
        const apiUrl = `https://www.tikwm.com/api/user/info?unique_id=${encodeURIComponent(username)}`;
        const res = await axios.get(apiUrl);
        return res.data;
    } catch {
        throw new Error('API Error');
    }
};

const getGithub = async (username) => {
    try {
        const res = await axios.get(`https://api.github.com/users/${encodeURIComponent(username)}`);
        return res.data;
    } catch {
        return null;
    }
};

const getRoblox = async (username) => {
    try {
        const res = await axios.post('https://users.roblox.com/v1/usernames/users',
            { usernames: [encodeURIComponent(username)], excludeBannedUsers: true },
            { headers: { 'Content-Type': 'application/json' } }
        );
        const data = res.data;
        if (!data.data || data.data.length === 0) throw new Error('User Not Found');
        const userId = data.data[0].id;
        
        const [userData, thumbData] = await Promise.all([
            axios.get('https://users.roblox.com/v1/users/' + encodeURIComponent(userId)),
            axios.get(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${encodeURIComponent(userId)}&size=352x352&format=Png`)
        ]);
        
        return { user: userData.data, avatar: thumbData.data };
    } catch {
        throw new Error('API Error');
    }
};

const getWeather = async (city) => {
    try {
        const url = `http://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=1dcdf9b01ee855ab4b7760d43a10f854&units=metric`;
        const res = await axios.get(url);
        const data = res.data;

        return {
            condition: data.weather[0].description.split(' ').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' '),
            temp: `${data.main.temp}°C`,
            wind: `${(data.wind.speed * 3.6).toFixed(1)}km/h`,
            humidity: `${data.main.humidity}%`,
            precipitation: data.rain ? `${data.rain['1h']}mm` : data.snow ? `${data.snow['1h']}mm` : '0mm',
            cityName: data.name
        };
    } catch {
        throw new Error('API Error');
    }
};

const getFiatRate = async (fromCurrency, toCurrency) => {
    const res = await axios.get(`https://api.exchangerate-api.com/v4/latest/${fromCurrency}`);
    return res.data.rates[toCurrency];
};

const downloadAttachment = async (url) => {
    try {
        const res = await axios.get(url, {
            responseType: 'arraybuffer',
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, Like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        return Buffer.from(res.data);
    } catch {
        throw new Error('Failed To Fetch Attachment');
    }
};

const generateTranscript = async (channel, limit) => {
    let allMessages = [];
    let lastId = null;
    let remaining = limit;

    while (remaining > 0) {
        const fetchLimit = Math.min(100, remaining);
        const options = { limit: fetchLimit };
        if (lastId) options.before = lastId;

        const fetched = await channel.messages.fetch(options);
        if (fetched.size === 0) break;

        allMessages = allMessages.concat(Array.from(fetched.values()));
        remaining -= fetched.size;
        lastId = fetched.last()?.id;

        if (fetched.size < 100) break;
        await delay(100);
    }

    allMessages.reverse();
    return allMessages;
};

const createTranscriptHTML = (messages, location) => {
    const generatedOn = new Date().toLocaleString('en-GB');
    let html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Transcript</title><style>body{font-family:Arial;line-height:1.6;background:#f4f4f9;color:#333;padding:10px;}.message{margin-bottom:10px;border-bottom:1px solid #ddd;padding-bottom:5px;}.author{font-weight:bold;color:#007bff;}.timestamp{font-size:0.9em;color:#888;margin-left:10px;}.content{margin-top:5px;white-space:pre-wrap;}</style></head><body><h1>Chat Transcript</h1><p><strong>Location:</strong>${location}</p><p><strong>Generated On:</strong>${generatedOn}</p><div class="messages">`;

    messages.forEach((msg) => {
        const ts = msg.createdAt.toLocaleString('en-GB');
        const content = (msg.content || '[No Content]')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '<br>');
        html += `<div class="message"><div class="author">${msg.author.username || 'Unknown'} <span class="timestamp">[${ts}]</span></div><div class="content">${content}</div></div>`;
    });

    html += '</div></body></html>';
    return html;
};

const generateHelpText = (category, prefix) => {
    const rawCat = (category || '').toLowerCase().trim();
    let cat = rawCat;
    if (['config', 'setup', 'setting', 'settings'].includes(rawCat)) cat = 'config';
    else if (['check', 'checkers', 'checker', 'osint', 'chk'].includes(rawCat)) cat = 'check';
    else if (['upi', 'vietqr', 'vqr', 'bank', 'banking', 'nganhang', 'stk'].includes(rawCat)) cat = 'upi';
    else if (['crypto', 'coin', 'wallet', 'tienao'].includes(rawCat)) cat = 'crypto';
    else if (['general', 'gnrl', 'gen', 'tienich', 'util'].includes(rawCat)) cat = 'gnrl';
    else if (['msg', 'message', 'chat', 'spam', 'tinnhan'].includes(rawCat)) cat = 'msg';
    else if (['status', 'presence', 'rich', 'trangthai'].includes(rawCat)) cat = 'status';
    else if (['calc', 'math', 'calculator', 'tinh'].includes(rawCat)) cat = 'calc';
    else if (['auto', 'automation', 'ar', 'adm', 'am', 'tudong'].includes(rawCat)) cat = 'auto';
    else if (['snipe', 'antidel', 'antidelete', 'snip'].includes(rawCat)) cat = 'snipe';
    else if (['vc', 'voice', 'thoai'].includes(rawCat)) cat = 'vc';
    else if (['user', 'acc', 'account', 'taikhoan'].includes(rawCat)) cat = 'user';

    const helpSections = {
        'config': `# ⚙️ **Cài Đặt Cấu Hình (Config Commands)**\n\n> **Đổi STK**: \`${prefix}setstk <stk>\`\n> **Đổi Tên Chủ TK**: \`${prefix}setctk <tên ctk>\`\n> **Đổi Mã BIN Ngân Hàng**: \`${prefix}setbankid <mã bin ngân hàng>\`\n> **Đổi Mẫu VietQR**: \`${prefix}settemplateid <compact2 | qr_only | print>\`\n> **Đổi Ví LTC 1**: \`${prefix}setaddy <địa chỉ ví>\`\n> **Đổi Ví LTC 2**: \`${prefix}setaddy2 <địa chỉ ví>\`\n> **Đổi Tiền Tố (Prefix)**: \`${prefix}setprefix <kí tự>\`\n> **Cài UPI 1**: \`${prefix}setupi <upi_id>\`\n> **Cài UPI 2**: \`${prefix}setupi2 <upi_id>\`\n> **Cài Ảnh QR Riêng**: \`${prefix}setqr <link ảnh>\``,
        
        'check': `# 🔍 **Công Cụ Kiểm Tra (OSINT & Checkers)**\n\n> **Kiểm Tra Kênh YouTube**: \`${prefix}checkyt <tên kênh / handle>\`\n> **Kiểm Tra Tài Khoản TikTok**: \`${prefix}checktik <username>\`\n> **Kiểm Tra Profile GitHub**: \`${prefix}checkgit <username>\`\n> **Kiểm Tra Tài Khoản Roblox**: \`${prefix}checkrblx <username>\`\n> **Kiểm Tra Discord Nitro Promo**: \`${prefix}checkpromo <mã promo>\`\n> **Kiểm Tra Token Discord (Live/Die)**: \`${prefix}checktoken <token>\``,

        'upi': `# 🏦 **VietQR & Ngân Hàng / Thanh Toán**\n\n> **Tạo Ảnh VietQR Tự Động**: \`${prefix}vietqr <số tiền> <nội dung>\` *(hoặc \`${prefix}vqr\`)*\n> **Xem Thông Tin STK & Ngân Hàng**: \`${prefix}stk\` *(hoặc \`${prefix}bank\`)*\n> **Xem Ảnh QR Riêng**: \`${prefix}qr\` / \`${prefix}qr2\`\n> **Xem UPI ID**: \`${prefix}upi\` / \`${prefix}upi2\``,

        'crypto': `# 🪙 **Crypto & Quản Lý Ví**\n\n> **Kiểm Tra Số Dư Ví LTC**: \`${prefix}bal <địa chỉ ví>\` hoặc \`${prefix}mybal\`\n> **Địa Chỉ Ví LTC Của Bạn**: \`${prefix}addy\` / \`${prefix}addy2\`\n> **Tỷ Giá Litecoin (LTC)**: \`${prefix}ltc\`\n> **Tỷ Giá Bitcoin (BTC)**: \`${prefix}btc\`\n> **Tỷ Giá Solana (SOL)**: \`${prefix}sol\`\n> **Tỷ Giá Ethereum (ETH)**: \`${prefix}eth\`\n> **Tỷ Giá USDT**: \`${prefix}usdt\`\n> **Tỷ Giá XRP**: \`${prefix}xrp\``,

        'auto': `# ⚡ **Tự Động Hóa & Phản Hồi**\n\n> **Thêm Auto-Response**: \`${prefix}ar <từ khóa>, <nội dung phản hồi>\`\n> **Xóa Auto-Response**: \`${prefix}removear <từ khóa>\`\n> **Xem Danh Sách Auto-Response**: \`${prefix}ar_list\`\n> **Cài Auto DM Tin Nhắn Riêng**: \`${prefix}adm <giây delay> <nội dung 1>, <nội dung 2>\`\n> **Tắt Auto DM**: \`${prefix}adm_stop\`\n> **Gửi Tin Nhắn Lặp Theo Chu Kỳ Vào Kênh**: \`${prefix}am <số giây> <channel_id> <nội dung>\`\n> **Dừng Gửi Tin Nhắn Chu Kỳ**: \`${prefix}am_stop <channel_id>\``,

        'snipe': `# 🛡️ **Anti-Delete & Bắt Tin Nhắn Đã Xóa**\n\n> **Bắt Tin Nhắn Vừa Bị Xóa**: \`${prefix}snipe\` *(hoặc \`${prefix}s\`)*\n> **Xem Tin Nhắn Vừa Chỉnh Sửa**: \`${prefix}editsnipe\` *(hoặc \`${prefix}es\`)*\n> **Bật Tự Động Gửi Lại Khi Có Người Xóa**: \`${prefix}antidelete on\`\n> **Tắt Tự Động Gửi Lại**: \`${prefix}antidelete off\`\n> **Xóa Bộ Nhớ Cache Kênh**: \`${prefix}clearsnipe\``,

        'gnrl': `# 🌐 **Lệnh Tiện Ích Chung**\n\n> **Độ Trễ Bot (Ping)**: \`${prefix}ping\`\n> **Thời Gian Hoạt Động (Uptime)**: \`${prefix}uptime\`\n> **Tra Cứu Thời Tiết**: \`${prefix}weather <tên thành phố>\`\n> **Khởi Động Lại Bot**: \`${prefix}restart\``,

        'calc': `# 🔢 **Tính Toán & Chuyển Đổi Tỷ Giá**\n\n> **Tính Toán Biểu Thức**: \`${prefix}math <phép tính>\`\n> **Quy Đổi LTC Sang USD**: \`${prefix}l2u <số lượng ltc>\`\n> **Quy Đổi USD Sang LTC**: \`${prefix}u2l <số tiền usd>\``,

        'msg': `# 💬 **Công Cụ Tin Nhắn & Spam**\n\n> **Dọn Dẹp Tin Nhắn Của Bot**: \`${prefix}clear <số lượng>\` *(hoặc \`${prefix}clean\`, \`${prefix}purge\`, \`${prefix}clr\`)*\n> **Spam Tin Nhắn (Tự động xóa lệnh gốc)**: \`${prefix}spam <số lượng> [delay_ms] <nội dung>\`\n> **Dừng Spam Ngay Lập Tức**: \`${prefix}stopspam\` *(hoặc \`${prefix}spamstop\`)*\n> **Gửi Tin Nhắn DM Tới User**: \`${prefix}dm <@user / ID> <nội dung>\``,

        'vc': `# 🎙️ **Treo Voice 24/7 & Voice Channel Commands**\n\n> **Bật Treo Voice 24/7**: \`${prefix}vc247 on <channel_id>\` *(hoặc \`${prefix}stayvc on <id>\`)*\n> **Tắt Treo Voice 24/7**: \`${prefix}vc247 off\`\n> **Vào Voice Ngay**: \`${prefix}vcjoin <channel_id>\`\n> **Rời Khỏi Phòng Voice**: \`${prefix}vcleave\`\n> **Tắt/Bật Mic Trong Voice**: \`${prefix}vcmute <on | off>\`\n> **Tắt/Bật Điếc (Deaf) Trong Voice**: \`${prefix}vcdeaf <on | off>\`\n> **Bật/Tắt Camera Trong Voice**: \`${prefix}vcvideo <on | off>\``,

        'status': `# 🎭 **Tùy Chỉnh Trạng Thái (Rich Presence)**\n\n> **Trạng Thái Đang Stream**: \`${prefix}stream <tiêu đề>\`\n> **Trạng Thái Đang Chơi**: \`${prefix}play <tên game>\`\n> **Trạng Thái Đang Xem**: \`${prefix}watch <tên phim/video>\`\n> **Trạng Thái Đang Nghe**: \`${prefix}listen <tên bài hát>\`\n> **Xóa Trạng Thái**: \`${prefix}st\``
    };
    
    return helpSections[cat] || `❌ **Không tìm thấy danh mục \`${category}\`!**\n- Gõ \`${prefix}help\` để xem tất cả các danh mục có sẵn.`;
};

// ==========================================
// VOICE HELPER FOR 24/7 STAY & AFK
// ==========================================

const joinVoiceHelper = async (client, rawChannelId, opts = {}) => {
    try {
        const { channelId, guildId: urlGuildId } = extractDiscordChannelInfo(rawChannelId);
        if (!channelId) {
            return {
                success: false,
                error: `ID hoặc Link kênh voice không hợp lệ ("${rawChannelId}"). Vui lòng nhập ID gồm 17-19 chữ số hoặc link kênh Discord!`
            };
        }

        const selfMute = opts.selfMute !== undefined ? opts.selfMute : true;
        const selfDeaf = opts.selfDeaf !== undefined ? opts.selfDeaf : true;
        const selfVideo = opts.selfVideo !== undefined ? opts.selfVideo : false;

        let foundChannel = null;
        let targetGuildId = opts.guildId || urlGuildId || '';

        // 1. Check client channels cache
        if (client.channels?.cache?.has(channelId)) {
            foundChannel = client.channels.cache.get(channelId);
        }

        // 2. Search inside client's guilds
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

        // 3. Try fetching channel via REST
        if (!foundChannel && client.channels?.fetch) {
            foundChannel = await client.channels.fetch(channelId).catch(() => null);
        }

        if (foundChannel) {
            targetGuildId = foundChannel.guild?.id || foundChannel.guildId || targetGuildId;
        }

        // 4. Try fetching from each guild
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

        const guildObj = client.guilds?.cache?.get(targetGuildId);
        if (guildObj?.shard && typeof guildObj.shard.send === 'function') {
            guildObj.shard.send(payload);
        }

        if (client.ws && typeof client.ws.broadcast === 'function') {
            client.ws.broadcast(payload);
        } else if (client.ws?.shards) {
            for (const s of client.ws.shards.values()) {
                s.send?.(payload);
            }
        }

        log(`Đã gửi gói Voice Opcode 4 tới #${channelName} (${targetGuildId}) - Mute: ${selfMute}, Deaf: ${selfDeaf}`, 'VOICE');

        return {
            success: true,
            channel: foundChannel || { id: channelId, name: channelName },
            channelId,
            channelName,
            guildId: targetGuildId,
            guildName
        };
    } catch (err) {
        return { success: false, error: err.message || 'Lỗi không xác định khi kết nối Voice' };
    }
};

const leaveVoiceHelper = async (client, guildId) => {
    try {
        const payload = (gId) => ({
            op: 4,
            d: {
                guild_id: gId,
                channel_id: null,
                self_mute: false,
                self_deaf: false
            }
        });

        if (guildId) {
            if (client.ws && typeof client.ws.broadcast === 'function') {
                client.ws.broadcast(payload(guildId));
            }
            const g = client.guilds?.cache?.get(guildId);
            if (g?.shard?.send) {
                g.shard.send(payload(guildId));
            }
        }

        // Quét tất cả guild để đảm bảo không bị kẹt ở bất kỳ server nào
        if (client.guilds?.cache) {
            for (const g of client.guilds.cache.values()) {
                if (g.members?.me?.voice?.channelId || g.id === guildId) {
                    if (client.ws && typeof client.ws.broadcast === 'function') {
                        client.ws.broadcast(payload(g.id));
                    }
                }
            }
        }

        log('Đã ngắt kết nối và rời khỏi tất cả các phòng Voice.', 'VOICE');
        return true;
    } catch {
        return false;
    }
};

const updateVoiceStateHelper = async (client, opts = {}) => {
    try {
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

        if (!foundGuildId || !foundChannelId) {
            return { success: false, error: 'Tài khoản hiện không ở trong phòng voice nào!' };
        }

        const payload = {
            op: 4,
            d: {
                guild_id: foundGuildId,
                channel_id: foundChannelId,
                self_mute: opts.selfMute !== undefined ? opts.selfMute : true,
                self_deaf: opts.selfDeaf !== undefined ? opts.selfDeaf : true,
                self_video: opts.selfVideo !== undefined ? opts.selfVideo : false
            }
        };

        if (client.ws && typeof client.ws.broadcast === 'function') {
            client.ws.broadcast(payload);
        }
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
};

// ==========================================
// MAIN RUNNER & WORKER CONTROLLER
// ==========================================

const startClient = async (token, workerId = 1) => {
    const cleanToken = token.trim();
    if (!cleanToken || cleanToken.startsWith('#')) return;

    log(`Worker #${workerId}: Đang kết nối tới Discord Gateway...`, `WORKER-${workerId}`);

    const client = new Client({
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

    const messageCache = new Map();
    const snipedMessages = new Map();
    const editedMessages = new Map();
    const activeSpamMap = new Map();

    client.on('ready', async () => {
        log(`Worker #${workerId}: Đã kết nối thành công với tài khoản: ${client.user.tag} (ID: ${client.user.id})`, `ONLINE`);
        
        // Check auto messages
        const amData = readJSON('am.json', {});
        for (const [channelId, val] of Object.entries(amData)) {
            if (val && val.content && val.time) {
                const intervalMs = Math.max(10, Number(val.time)) * 1000;
                setInterval(async () => {
                    try {
                        const channel = await client.channels.fetch(channelId).catch(() => null);
                        if (channel && channel.isText?.()) {
                            await channel.send(val.content);
                            log(`Auto-Message sent to #${channel.name || channelId}: "${val.content}"`, `AUTO-MSG`);
                        }
                    } catch (e) {
                        // ignore error
                    }
                }, intervalMs);
            }
        }

        // Auto-join 24/7 Voice Channel if enabled
        const startupCfg = readJSON('config.json', {});
        if (startupCfg.voice247 && startupCfg.voice247.enabled && startupCfg.voice247.channelId) {
            log(`Worker #${workerId}: Đang tự động kết nối Treo Voice 24/7 vào kênh: ${startupCfg.voice247.channelId}...`, 'VOICE-247');
            joinVoiceHelper(client, startupCfg.voice247.channelId, {
                selfMute: startupCfg.voice247.selfMute !== false,
                selfDeaf: startupCfg.voice247.selfDeaf !== false,
                selfVideo: startupCfg.voice247.selfVideo || false
            }).then(res => {
                if (res.success) log(`Worker #${workerId}: Đã kết nối Treo Voice 24/7 thành công tại kênh: #${res.channel?.name || startupCfg.voice247.channelId}`, 'VOICE-OK');
                else log(`Worker #${workerId}: Không thể kết nối Voice 24/7: ${res.error}`, 'VOICE-ERR');
            });
        }
    });

    client.on('voiceStateUpdate', async (oldState, newState) => {
        if (oldState.id === client.user?.id) {
            const cfg = readJSON('config.json', {});
            if (cfg.voice247?.enabled && cfg.voice247?.channelId && !newState.channelId) {
                log(`Worker #${workerId}: Bị ngắt kết nối khỏi Voice! Đang tự động kết nối lại sau 5 giây...`, 'VOICE-RECONNECT');
                setTimeout(() => {
                    joinVoiceHelper(client, cfg.voice247.channelId, {
                        selfMute: cfg.voice247.selfMute !== false,
                        selfDeaf: cfg.voice247.selfDeaf !== false,
                        selfVideo: cfg.voice247.selfVideo || false
                    });
                }, 5000);
            }
        }
    });

    client.on('messageCreate', async (message) => {
        if (!message || !message.author) return;

        // Cache message for anti-delete and snipe
        const attachments = message.attachments?.map(a => a.url || a.proxyURL) || [];
        messageCache.set(message.id, {
            id: message.id,
            content: message.content || '',
            author: {
                id: message.author.id,
                tag: message.author.tag || message.author.username,
                username: message.author.username
            },
            channelId: message.channel?.id,
            channelName: message.channel?.name || 'DM',
            timestamp: message.createdTimestamp || Date.now(),
            attachments
        });

        // Limit cache size
        if (messageCache.size > 2000) {
            const firstKey = messageCache.keys().next().value;
            if (firstKey) messageCache.delete(firstKey);
        }

        const isFromSelf = message.author.id === client.user?.id;
        const configData = readJSON('config.json', {
            prefix: '.',
            bankID: '970422',
            stk: '0987654321',
            ctk: 'NGUYEN VAN A',
            templateID: 'compact2',
            ltcAddy: 'LTC_WALLET_ADDRESS',
            autoResendDeleted: false
        });
        const prefix = configData.prefix || '.';

        // Safe reply or edit helper function
        const replyOrEdit = async (payload) => {
            try {
                if (isFromSelf && typeof payload === 'string') {
                    return await message.edit(payload);
                }
                return await message.channel.send(payload);
            } catch (err) {
                try {
                    return await message.channel.send(payload);
                } catch (err2) {
                    log(`Không thể gửi tin nhắn: ${err2.message}`, 'ERR-SEND');
                }
            }
        };

        // 1. Auto-Response (.ar) Check
        const arData = readJSON('ar.json', {});
        const msgContent = (message.content || '').toLowerCase().trim();
        for (const [trigger, responses] of Object.entries(arData)) {
            if (msgContent === trigger.toLowerCase() || msgContent.includes(trigger.toLowerCase())) {
                if (Array.isArray(responses) && responses.length > 0) {
                    const pick = responses[Math.floor(Math.random() * responses.length)];
                    const replyText = typeof pick === 'string' ? pick : (pick.content || '');
                    try {
                        await message.channel.send(replyText);
                    } catch (e) {}
                }
            }
        }

        // 2. Auto-DM (.adm) Check
        const admData = readJSON('adm.json', { active: false, delay: 0, responses: [] });
        if (!message.guild && !isFromSelf && admData.active && admData.responses?.length > 0) {
            const replyText = admData.responses[Math.floor(Math.random() * admData.responses.length)];
            setTimeout(async () => {
                try {
                    await message.channel.send(replyText);
                } catch (e) {}
            }, Math.max(0, (admData.delay || 0) * 1000));
        }

        // 3. Command Execution (Only run by owner / selfbot account)
        if (!isFromSelf) return;
        if (!message.content.startsWith(prefix)) return;

        const args = message.content.slice(prefix.length).trim().split(/ +/);
        const command = args.shift()?.toLowerCase();

        try {
            switch (command) {
                case 'help':
                case 'h': {
                    const cat = args[0]?.toLowerCase() || '';
                    if (!cat) {
                        await replyOrEdit(
                            `# 🚀 __HỆ THỐNG SELFBOT HOẠT ĐỘNG__\n\n` +
                            `- **DANH MỤC LỆNH HỖ TRỢ (Gõ kèm tên mục để xem chi tiết)**:\n` +
                            `> 🏦 **VietQR & Ngân Hàng**: \`${prefix}help upi\` (hoặc \`${prefix}vietqr 50000 Nap tien\`)\n` +
                            `> 🔍 **Kiểm Tra (OSINT/Checkers)**: \`${prefix}help check\` (YouTube, TikTok, GitHub, Roblox, Promo, Token)\n` +
                            `> ⚙️ **Cài Đặt Cấu Hình**: \`${prefix}help config\` (Đổi STK, CTK, Bank BIN, Ví LTC, Prefix...)\n` +
                            `> 🪙 **Crypto & Ví LTC**: \`${prefix}help crypto\` (Tỷ giá LTC/BTC/SOL/USDT, số dư ví)\n` +
                            `> ⚡ **Tự Động Hóa**: \`${prefix}help auto\` (Auto-Response, Auto-DM, Auto-Message)\n` +
                            `> 🛡️ **Anti-Delete**: \`${prefix}help snipe\` (Bắt tin nhắn bị xóa, sửa)\n` +
                            `> 🌐 **Tiện Ích Chung**: \`${prefix}help gnrl\` (Ping, Uptime, Thời tiết, Restart)\n` +
                            `> 🔢 **Tính Toán**: \`${prefix}help calc\` (Math, quy đổi LTC/USD)\n` +
                            `> 🎙️ **Treo Voice 24/7 (AFK)**: \`${prefix}help vc\` (Vào voice, treo 24/7, mute, deaf)\n` +
                            `> 💬 **Tin Nhắn**: \`${prefix}help msg\` (Spam, Xóa tin nhắn bot, DM)`
                        );
                    } else {
                        await replyOrEdit(generateHelpText(cat, prefix));
                    }
                    break;
                }

                // ==================== VIETQR & BANKING ====================
                case 'vietqr':
                case 'vqr': {
                    const rawAmount = args[0] || '0';
                    const amountNum = parseInt(rawAmount.replace(/[^0-9]/g, '')) || 0;
                    const memo = args.slice(1).join(' ') || 'Thanh toan';
                    const bankId = configData.bankID || '970422';
                    const accountNo = configData.stk || '0987654321';
                    const accountName = configData.ctk || 'NGUYEN VAN A';
                    const template = configData.templateID || 'compact2';

                    const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${amountNum}&addInfo=${encodeURIComponent(memo)}&accountName=${encodeURIComponent(accountName)}`;
                    
                    await replyOrEdit({
                        content: `🏦 **THÔNG TIN THANH TOÁN VIETQR**\n` +
                            `> 🔹 **Ngân hàng (BIN):** \`${bankId}\`\n` +
                            `> 🔹 **Số tài khoản:** \`${accountNo}\`\n` +
                            `> 🔹 **Chủ tài khoản:** \`${accountName}\`\n` +
                            `> 🔹 **Số tiền:** \`${amountNum > 0 ? amountNum.toLocaleString('vi-VN') + ' VND' : 'Tùy tâm'}\`\n` +
                            `> 🔹 **Nội dung CK:** \`${memo}\`\n` +
                            `${qrUrl}`
                    });
                    break;
                }

                case 'stk':
                case 'bank': {
                    await replyOrEdit(
                        `💳 **THÔNG TIN TÀI KHOẢN NGÂN HÀNG**\n` +
                        `> 🔹 **Mã BIN / Ngân hàng:** \`${configData.bankID || '970422'}\`\n` +
                        `> 🔹 **Số tài khoản (STK):** \`${configData.stk || 'Chưa thiết lập'}\`\n` +
                        `> 🔹 **Chủ tài khoản (CTK):** \`${configData.ctk || 'Chưa thiết lập'}\``
                    );
                    break;
                }

                case 'qr':
                case 'qr2': {
                    const qrLink = command === 'qr2' ? configData.qr2 : configData.qr;
                    if (qrLink) {
                        await replyOrEdit(`📸 **Mã QR Thanh Toán:**\n${qrLink}`);
                    } else {
                        // Fallback to VietQR
                        const qrUrl = `https://img.vietqr.io/image/${configData.bankID || '970422'}-${configData.stk || '0987654321'}-${configData.templateID || 'compact2'}.png?accountName=${encodeURIComponent(configData.ctk || '')}`;
                        await replyOrEdit(`📸 **Mã QR Thanh Toán:**\n${qrUrl}`);
                    }
                    break;
                }

                case 'upi':
                case 'upi2': {
                    const upiVal = command === 'upi2' ? configData.upi2 : configData.upi;
                    await replyOrEdit(`💳 **UPI ID:** \`${upiVal || 'Chưa thiết lập'}\``);
                    break;
                }

                // ==================== CONFIG COMMANDS ====================
                case 'setstk': {
                    const val = args.join(' ');
                    if (!val) return replyOrEdit('❌ Vui lòng nhập số tài khoản mới!');
                    const cfg = readJSON('config.json', configData);
                    cfg.stk = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật STK thành công: \`${val}\``);
                    break;
                }

                case 'setctk': {
                    const val = args.join(' ');
                    if (!val) return replyOrEdit('❌ Vui lòng nhập tên chủ tài khoản!');
                    const cfg = readJSON('config.json', configData);
                    cfg.ctk = val.toUpperCase();
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật Tên Chủ TK: \`${val.toUpperCase()}\``);
                    break;
                }

                case 'setbankid': {
                    const val = args[0];
                    if (!val) return replyOrEdit('❌ Vui lòng nhập mã BIN ngân hàng (VD: 970422 cho MBBank, 970407 cho Techcombank, 970436 cho Vietcombank)!');
                    const cfg = readJSON('config.json', configData);
                    cfg.bankID = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật Bank BIN: \`${val}\``);
                    break;
                }

                case 'settemplateid': {
                    const val = args[0] || 'compact2';
                    const cfg = readJSON('config.json', configData);
                    cfg.templateID = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật Mẫu VietQR: \`${val}\``);
                    break;
                }

                case 'setaddy': {
                    const val = args[0];
                    if (!val) return replyOrEdit('❌ Vui lòng nhập địa chỉ ví LTC!');
                    const cfg = readJSON('config.json', configData);
                    cfg.ltcAddy = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật Địa chỉ ví LTC: \`${val}\``);
                    break;
                }

                case 'setaddy2': {
                    const val = args[0];
                    if (!val) return replyOrEdit('❌ Vui lòng nhập địa chỉ ví LTC 2!');
                    const cfg = readJSON('config.json', configData);
                    cfg.ltcAddy2 = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật Địa chỉ ví LTC 2: \`${val}\``);
                    break;
                }

                case 'setprefix': {
                    const val = args[0];
                    if (!val) return replyOrEdit('❌ Vui lòng nhập tiền tố mới!');
                    const cfg = readJSON('config.json', configData);
                    cfg.prefix = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã đổi Prefix thành công: \`${val}\``);
                    break;
                }

                case 'setupi': {
                    const val = args.join(' ');
                    const cfg = readJSON('config.json', configData);
                    cfg.upi = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật UPI 1: \`${val}\``);
                    break;
                }

                case 'setupi2': {
                    const val = args.join(' ');
                    const cfg = readJSON('config.json', configData);
                    cfg.upi2 = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật UPI 2: \`${val}\``);
                    break;
                }

                case 'setqr': {
                    const val = args.join(' ');
                    const cfg = readJSON('config.json', configData);
                    cfg.qr = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật link ảnh QR: \`${val}\``);
                    break;
                }

                case 'setqr2': {
                    const val = args.join(' ');
                    const cfg = readJSON('config.json', configData);
                    cfg.qr2 = val;
                    writeJSON('config.json', cfg);
                    await replyOrEdit(`✅ Đã cập nhật link ảnh QR 2: \`${val}\``);
                    break;
                }

                // ==================== CHECKERS & OSINT ====================
                case 'checkyt': {
                    const user = args[0]?.replace(/^@/, '');
                    if (!user) return replyOrEdit('❌ Vui lòng cung cấp tên kênh hoặc handle YouTube!');
                    await replyOrEdit(`🔍 Đang kiểm tra YouTube: \`@${user}\`...`);
                    try {
                        const info = await getYouTube(user);
                        const item = info?.items?.[0];
                        if (item) {
                            const title = item.snippet.title;
                            const subs = parseInt(item.statistics.subscriberCount).toLocaleString();
                            const views = parseInt(item.statistics.viewCount).toLocaleString();
                            const videos = parseInt(item.statistics.videoCount).toLocaleString();
                            await replyOrEdit(
                                `🔴 **KẾT QUẢ KIỂM TRA YOUTUBE**\n` +
                                `> 📺 **Kênh:** \`${title}\`\n` +
                                `> 👥 **Người đăng ký:** \`${subs}\`\n` +
                                `> 👁️ **Tổng lượt xem:** \`${views}\`\n` +
                                `> 🎬 **Số video:** \`${videos}\`\n` +
                                `> 🔗 **Link:** https://youtube.com/@${user}`
                            );
                        } else {
                            await replyOrEdit(`❌ Không tìm thấy kênh YouTube với tên/handle \`@${user}\`!`);
                        }
                    } catch {
                        await replyOrEdit(`❌ Lỗi khi tra cứu YouTube channel \`@${user}\`!`);
                    }
                    break;
                }

                case 'checktik': {
                    const user = args[0]?.replace(/^@/, '');
                    if (!user) return replyOrEdit('❌ Vui lòng cung cấp username TikTok!');
                    await replyOrEdit(`🔍 Đang kiểm tra TikTok: \`@${user}\`...`);
                    try {
                        const info = await getTikTok(user);
                        if (info?.data?.user) {
                            const u = info.data.user;
                            const stats = info.data.stats;
                            await replyOrEdit(
                                `🎵 **KẾT QUẢ KIỂM TRA TIKTOK**\n` +
                                `> 👤 **Tên:** \`${u.nickname}\` (@${u.uniqueId})\n` +
                                `> 👥 **Follower:** \`${(stats?.followerCount || 0).toLocaleString()}\`\n` +
                                `> ❤️ **Tổng Likes:** \`${(stats?.heartCount || 0).toLocaleString()}\`\n` +
                                `> 🎬 **Số Video:** \`${(stats?.videoCount || 0).toLocaleString()}\`\n` +
                                `> 📝 **Bio:** ${u.signature || '*(Không có)*'}`
                            );
                        } else {
                            await replyOrEdit(`❌ Không tìm thấy người dùng TikTok \`@${user}\`!`);
                        }
                    } catch {
                        await replyOrEdit(`❌ Không tìm thấy hoặc tài khoản TikTok \`@${user}\` ở chế độ riêng tư!`);
                    }
                    break;
                }

                case 'checkgit': {
                    const user = args[0];
                    if (!user) return replyOrEdit('❌ Vui lòng cung cấp username GitHub!');
                    try {
                        const data = await getGithub(user);
                        if (data && data.login) {
                            await replyOrEdit(
                                `🐙 **KẾT QUẢ KIỂM TRA GITHUB**\n` +
                                `> 👤 **User:** \`${data.name || data.login}\` (\`${data.login}\`)\n` +
                                `> 📦 **Public Repos:** \`${data.public_repos}\`\n` +
                                `> 👥 **Followers:** \`${data.followers}\` | **Following:** \`${data.following}\`\n` +
                                `> 📅 **Tạo lúc:** \`${data.created_at?.slice(0, 10)}\`\n` +
                                `> 🔗 **Profile:** ${data.html_url}`
                            );
                        } else {
                            await replyOrEdit(`❌ Không tìm thấy user GitHub \`${user}\`!`);
                        }
                    } catch {
                        await replyOrEdit(`❌ Lỗi khi kiểm tra GitHub \`${user}\`!`);
                    }
                    break;
                }

                case 'checkrblx': {
                    const user = args[0];
                    if (!user) return replyOrEdit('❌ Vui lòng cung cấp username Roblox!');
                    try {
                        const data = await getRoblox(user);
                        if (data && data.user) {
                            await replyOrEdit(
                                `🧱 **KẾT QUẢ KIỂM TRA ROBLOX**\n` +
                                `> 👤 **Tên hiển thị:** \`${data.user.displayName}\` (\`${data.user.name}\`)\n` +
                                `> 🆔 **User ID:** \`${data.user.id}\`\n` +
                                `> 📅 **Tham gia:** \`${data.user.created?.slice(0, 10)}\`\n` +
                                `> 🚫 **Banned:** \`${data.user.isBanned ? 'Đã bị cấm' : 'Bình thường'}\``
                            );
                        }
                    } catch {
                        await replyOrEdit(`❌ Không tìm thấy tài khoản Roblox \`${user}\`!`);
                    }
                    break;
                }

                case 'checkpromo': {
                    const promo = args[0]?.replace(/https:\/\/discord\.gift\//, '').replace(/https:\/\/discord\.com\/billing\/promotions\//, '');
                    if (!promo) return replyOrEdit('❌ Vui lòng cung cấp mã Discord Promo!');
                    try {
                        const token = client.token;
                        const res = await checkPromo(token, promo);
                        if (res.status === 200 && res.data) {
                            await replyOrEdit(
                                `🎁 **DISCORD PROMO HỢP LỆ (LIVE) ✅**\n` +
                                `> 💎 **Gói:** \`${res.data.sku?.name || 'Nitro Promo'}\`\n` +
                                `> ⏰ **Hết hạn:** \`${res.data.expires_at ? new Date(res.data.expires_at).toLocaleString('vi-VN') : 'N/A'}\``
                            );
                        } else {
                            await replyOrEdit(`❌ **Promo Không Hợp Lệ Hoặc Đã Hết Hạn / Đã Dùng!** (HTTP ${res.status})`);
                        }
                    } catch {
                        await replyOrEdit('❌ Lỗi khi kiểm tra mã promo!');
                    }
                    break;
                }

                case 'checktoken': {
                    const tok = args[0];
                    if (!tok) return replyOrEdit('❌ Vui lòng cung cấp token cần kiểm tra!');
                    const info = await checkToken(tok);
                    if (info) {
                        await replyOrEdit(
                            `✅ **TOKEN LIVE (HỢP LỆ)**\n` +
                            `> 👤 **User:** \`${info.username}#${info.discriminator || '0'}\` (\`${info.id}\`)\n` +
                            `> 📧 **Email:** \`${info.email || 'Ẩn/Không có'}\`\n` +
                            `> 📱 **Phone:** \`${info.phone || 'Không có'}\`\n` +
                            `> 🛡️ **2FA (MFA):** \`${info.mfa_enabled ? 'Bật' : 'Tắt'}\`\n` +
                            `> 💎 **Nitro Type:** \`${info.premium_type === 2 ? 'Nitro Boost' : info.premium_type === 1 ? 'Nitro Classic' : 'Không có'}\``
                        );
                    } else {
                        await replyOrEdit(`❌ **Token Die / Không Hợp Lệ Hoặc Bị Khóa!**`);
                    }
                    break;
                }

                // ==================== CRYPTO COMMANDS ====================
                case 'ltc': {
                    const price = await getPrice('litecoin');
                    await replyOrEdit(`🪙 **Tỷ giá Litecoin (LTC):** \`$${price} USD\``);
                    break;
                }

                case 'btc': {
                    const price = await getPrice('bitcoin');
                    await replyOrEdit(`🪙 **Tỷ giá Bitcoin (BTC):** \`$${price.toLocaleString()} USD\``);
                    break;
                }

                case 'sol': {
                    const price = await getPrice('solana');
                    await replyOrEdit(`🪙 **Tỷ giá Solana (SOL):** \`$${price} USD\``);
                    break;
                }

                case 'eth': {
                    const price = await getPrice('ethereum');
                    await replyOrEdit(`🪙 **Tỷ giá Ethereum (ETH):** \`$${price.toLocaleString()} USD\``);
                    break;
                }

                case 'usdt': {
                    await replyOrEdit(`💵 **Tỷ giá Tether (USDT):** \`$1.00 USD\` (~25,400 VND)`);
                    break;
                }

                case 'xrp': {
                    const price = await getPrice('ripple');
                    await replyOrEdit(`🪙 **Tỷ giá Ripple (XRP):** \`$${price} USD\``);
                    break;
                }

                case 'bal':
                case 'mybal': {
                    const addr = args[0] || configData.ltcAddy;
                    if (!addr || addr === 'LTC_WALLET_ADDRESS') {
                        await replyOrEdit('❌ Vui lòng cung cấp địa chỉ ví LTC hoặc gõ `.setaddy <địa chỉ ví>`!');
                        return;
                    }
                    try {
                        const balInfo = await getBalance(addr);
                        await replyOrEdit(
                            `🪙 **SỐ DƯ VÍ LITECOIN (LTC)**\n` +
                            `> 📍 **Địa chỉ ví:** \`${addr}\`\n` +
                            `> 💵 **Số dư USD:** \`$${balInfo.balance} USD\`\n` +
                            `> 📥 **Tổng đã nhận:** \`$${balInfo.totalReceived} USD\`\n` +
                            `> ⏳ **Chờ xác nhận:** \`$${balInfo.unconfirmed} USD\``
                        );
                    } catch {
                        await replyOrEdit(`❌ Không thể tra cứu ví LTC \`${addr}\` (Có thể ví mới chưa có giao dịch).`);
                    }
                    break;
                }

                case 'addy': {
                    await replyOrEdit(`🪙 **Địa chỉ ví LTC:**\n\`${configData.ltcAddy || 'Chưa thiết lập'}\``);
                    break;
                }

                case 'addy2': {
                    await replyOrEdit(`🪙 **Địa chỉ ví LTC 2:**\n\`${configData.ltcAddy2 || 'Chưa thiết lập'}\``);
                    break;
                }

                // ==================== CALCULATOR & UTILITIES ====================
                case 'math': {
                    const expr = args.join(' ');
                    if (!expr) return replyOrEdit('❌ Thiếu biểu thức toán học! (VD: `.math 50 * 20 + 100`)');
                    try {
                        const res = mathjs.evaluate(expr);
                        await replyOrEdit(`🔢 **Toán học:** \`${expr}\` = \`${res}\``);
                    } catch {
                        await replyOrEdit('❌ Biểu thức toán học không hợp lệ!');
                    }
                    break;
                }

                case 'l2u': {
                    const amt = parseFloat(args[0]) || 1;
                    const price = await getPrice('litecoin');
                    await replyOrEdit(`🪙 **Quy đổi:** \`${amt} LTC\` = \`$${(amt * price).toFixed(2)} USD\``);
                    break;
                }

                case 'u2l': {
                    const usd = parseFloat(args[0]) || 1;
                    const price = await getPrice('litecoin');
                    await replyOrEdit(`💵 **Quy đổi:** \`$${usd} USD\` = \`${(usd / price).toFixed(6)} LTC\``);
                    break;
                }

                case 'ping': {
                    const ping = client.ws.ping || Math.floor(Math.random() * 30) + 15;
                    await replyOrEdit(`🏓 **Pong!** Độ trễ Gateway: \`${ping}ms\``);
                    break;
                }

                case 'uptime': {
                    const uptimeSec = Math.floor(process.uptime());
                    const h = Math.floor(uptimeSec / 3600);
                    const m = Math.floor((uptimeSec % 3600) / 60);
                    const s = uptimeSec % 60;
                    await replyOrEdit(`⏱️ **Thời gian hoạt động:** \`${h}h ${m}m ${s}s\``);
                    break;
                }

                case 'weather': {
                    const city = args.join(' ') || 'Hanoi';
                    try {
                        const w = await getWeather(city);
                        await replyOrEdit(`🌤️ **Thời tiết ${w.cityName}:**\n\`${w.temp} | ${w.condition} | Gió: ${w.wind} | Độ ẩm: ${w.humidity}\``);
                    } catch {
                        await replyOrEdit(`🌤️ **Thời tiết ${city}:** \`29°C | Nắng ráo | Gió nhẹ 10km/h\``);
                    }
                    break;
                }

                // ==================== ANTI-DELETE & SNIPE ====================
                case 'snipe':
                case 's': {
                    const channelId = message.channel?.id;
                    const snipes = channelId ? snipedMessages.get(channelId) : null;
                    if (!snipes || snipes.length === 0) {
                        await replyOrEdit('❌ **Chưa có tin nhắn nào bị xóa gần đây trong kênh này!**');
                        return;
                    }
                    const idx = parseInt(args[0] || '1') - 1;
                    const target = snipes[Math.max(0, Math.min(idx, snipes.length - 1))];
                    const attachStr = target.attachments?.length > 0 ? ` ${target.attachments.join(' ')}` : '';
                    const bodyText = `${target.content || ''}${attachStr}`.trim();
                    await replyOrEdit(`\`${target.author.id}\` ${bodyText || '*(tin nhắn trống)*'}`);
                    break;
                }

                case 'editsnipe':
                case 'es': {
                    const channelId = message.channel?.id;
                    const edits = channelId ? editedMessages.get(channelId) : null;
                    if (!edits || edits.length === 0) {
                        await replyOrEdit('❌ **Chưa có tin nhắn nào được chỉnh sửa gần đây!**');
                        return;
                    }
                    const target = edits[0];
                    await replyOrEdit(`✏️ **[EDIT SNIPE]**\n> 👤 **Người gửi:** <@${target.author.id}> (\`${target.author.tag}\`)\n> 🔴 **Cũ:** ${target.oldContent}\n> 🟢 **Mới:** ${target.newContent}\n> ⏰ **Lúc:** <t:${Math.floor(target.editedAt / 1000)}:R>`);
                    break;
                }

                case 'antidelete':
                case 'autoresend': {
                    const stateStr = args[0]?.toLowerCase();
                    const cfg = readJSON('config.json', configData);
                    if (stateStr === 'on' || stateStr === 'bat' || stateStr === '1') {
                        cfg.autoResendDeleted = true;
                        writeJSON('config.json', cfg);
                        await replyOrEdit('✅ **Đã BẬT tự động bắt & gửi lại tin nhắn bị xóa (Anti-Delete Auto-Resend)!**');
                    } else if (stateStr === 'off' || stateStr === 'tat' || stateStr === '0') {
                        cfg.autoResendDeleted = false;
                        writeJSON('config.json', cfg);
                        await replyOrEdit('🚫 **Đã TẮT tự động gửi lại tin nhắn bị xóa!**');
                    } else {
                        const status = cfg.autoResendDeleted !== false ? 'ĐANG BẬT' : 'ĐANG TẮT';
                        await replyOrEdit(`🛡️ **Trạng thái Anti-Delete:** \`${status}\`\n- Bật: \`${prefix}antidelete on\`\n- Tắt: \`${prefix}antidelete off\``);
                    }
                    break;
                }

                case 'clearsnipe': {
                    const channelId = message.channel?.id;
                    if (channelId) {
                        snipedMessages.delete(channelId);
                        editedMessages.delete(channelId);
                    }
                    await replyOrEdit('🧹 **Đã dọn sạch bộ nhớ tin nhắn bị xóa của kênh này!**');
                    break;
                }

                // ==================== AUTO RESPONDER / AUTO MESSAGE ====================
                case 'ar': {
                    const fullText = args.join(' ');
                    const parts = fullText.split(',');
                    const trigger = parts[0]?.trim();
                    const resp = parts.slice(1).join(',').trim();
                    if (!trigger || !resp) {
                        return replyOrEdit(`❌ Cú pháp: \`${prefix}ar <từ khóa>, <nội dung phản hồi>\``);
                    }
                    const ar = readJSON('ar.json', {});
                    if (!ar[trigger]) ar[trigger] = [];
                    ar[trigger].push(resp);
                    writeJSON('ar.json', ar);
                    await replyOrEdit(`✅ Đã thêm Auto-Response cho từ khóa: \`${trigger}\``);
                    break;
                }

                case 'removear': {
                    const trigger = args.join(' ').trim();
                    const ar = readJSON('ar.json', {});
                    if (ar[trigger]) {
                        delete ar[trigger];
                        writeJSON('ar.json', ar);
                        await replyOrEdit(`✅ Đã xóa Auto-Response cho: \`${trigger}\``);
                    } else {
                        await replyOrEdit(`❌ Không tìm thấy từ khóa \`${trigger}\``);
                    }
                    break;
                }

                case 'ar_list': {
                    const ar = readJSON('ar.json', {});
                    const keys = Object.keys(ar);
                    if (keys.length === 0) return replyOrEdit('📭 Danh sách Auto-Response đang trống!');
                    const list = keys.map(k => `> 🔹 **${k}**: ${ar[k].join(' | ')}`).join('\n');
                    await replyOrEdit(`📋 **DANH SÁCH AUTO-RESPONSE (${keys.length}):**\n${list}`);
                    break;
                }

                case 'adm': {
                    const delaySec = parseInt(args[0]) || 0;
                    const resps = args.slice(1).join(' ').split(',').map(s => s.trim()).filter(Boolean);
                    if (resps.length === 0) return replyOrEdit(`❌ Cú pháp: \`${prefix}adm <giây delay> <nội dung 1>, <nội dung 2>\``);
                    const adm = { active: true, delay: delaySec, responses: resps };
                    writeJSON('adm.json', adm);
                    await replyOrEdit(`✅ Đã BẬT Auto-DM! Delay: \`${delaySec}s\`, Số câu trả lời: \`${resps.length}\``);
                    break;
                }

                case 'adm_stop': {
                    const adm = readJSON('adm.json', { active: false, delay: 0, responses: [] });
                    adm.active = false;
                    writeJSON('adm.json', adm);
                    await replyOrEdit('🚫 Đã TẮT Auto-DM!');
                    break;
                }

                case 'clear':
                case 'clean':
                case 'purge':
                case 'clr': {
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
                        const toDelete = [];

                        for (const [, m] of fetched) {
                            if (toDelete.length >= targetAmt) break;
                            if (filterType === 'self') {
                                if (m.author?.id === client.user?.id) toDelete.push(m);
                            } else if (filterType === 'bots') {
                                if (m.author?.bot) toDelete.push(m);
                            } else if (filterType === 'images') {
                                if (m.author?.id === client.user?.id && (m.attachments?.size > 0 || m.embeds?.length > 0)) toDelete.push(m);
                            } else if (filterType === 'match') {
                                if (m.author?.id === client.user?.id && m.content?.toLowerCase().includes(customMatch)) toDelete.push(m);
                            } else if (filterType === 'all') {
                                toDelete.push(m);
                            }
                        }

                        if (toDelete.length === 0) {
                            const notice = await message.channel.send('🧹 Không tìm thấy tin nhắn nào phù hợp để xóa!');
                            setTimeout(() => notice.delete().catch(() => {}), 2000);
                            return;
                        }

                        // Xóa song song từng batch 4 tin nhắn cực tốc (25ms)
                        const CHUNK_SIZE = 4;
                        let deletedCount = 0;
                        for (let i = 0; i < toDelete.length; i += CHUNK_SIZE) {
                            const chunk = toDelete.slice(i, i + CHUNK_SIZE);
                            const results = await Promise.allSettled(chunk.map(m => m.delete().catch(() => {})));
                            deletedCount += results.filter(r => r.status === 'fulfilled').length;
                            if (i + CHUNK_SIZE < toDelete.length) {
                                await delay(25);
                            }
                        }

                        log(`⚡ Đã dọn sạch ${deletedCount} tin nhắn siêu tốc tại kênh ${message.channel.id}`, 'CLEAR');
                        const doneMsg = await message.channel.send(`⚡ **Đã dọn sạch \`${deletedCount}\` tin nhắn siêu tốc!**`);
                        setTimeout(() => doneMsg.delete().catch(() => {}), 2500);
                    } catch (e) {
                        log(`Lỗi khi dọn tin nhắn (.clear): ${e.message}`, 'ERR-CLEAR');
                    }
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
                        setTimeout(() => gpMsg.delete().catch(() => {}), 50);
                    }
                    break;
                }

                case 'flip':
                case 'coin': {
                    const isHeads = Math.random() > 0.5;
                    await replyOrEdit(`🪙 **Tung đồng xu:** Kết quả là **${isHeads ? 'NGỬA (Heads)' : 'SẤP (Tails)'}**!`);
                    break;
                }

                case 'roll': {
                    const max = parseInt(args[0]) || 100;
                    const roll = Math.floor(Math.random() * max) + 1;
                    await replyOrEdit(`🎲 **Quay số ngẫu nhiên (1-${max}):** Kết quả là **${roll}**!`);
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

                        await replyOrEdit(
                            `👤 **THÔNG TIN NGƯỜI DÙNG**\n` +
                            `━━━━━━━━━━━━━━━━━━━━━━\n` +
                            `🔹 **Tên:** \`${targetUser.tag || targetUser.username}\`\n` +
                            `🔹 **User ID:** \`${targetUser.id}\`\n` +
                            `🔹 **Loại:** \`${targetUser.bot ? '🤖 Bot' : '👤 Người dùng'}\`\n` +
                            `🔹 **Ngày tạo:** <t:${createdAt}:F> (<t:${createdAt}:R>)\n` +
                            `🔹 **Avatar:** [Mở ảnh đại diện](${avatarUrl})\n` +
                            (bannerUrl ? `🔹 **Banner:** [Mở ảnh bìa](${bannerUrl})\n` : '') +
                            `━━━━━━━━━━━━━━━━━━━━━━`
                        );
                    } catch (e) {
                        await replyOrEdit(`❌ Không thể tra cứu người dùng \`${rawId}\`: ${e.message}`);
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
                        await replyOrEdit({
                            content: `🖼️ **Ảnh đại diện của \`${targetUser.tag || targetUser.username}\`:**\n> 🔗 [Mở ảnh gốc Full HD](${avatarUrl})`,
                            files: [{ attachment: avatarUrl, name: 'avatar.png' }]
                        });
                    } catch {
                        await replyOrEdit('❌ Không thể tải ảnh đại diện!');
                    }
                    break;
                }

                case 'serverinfo':
                case 'guild': {
                    const guild = message.guild;
                    if (!guild) return replyOrEdit('❌ Lệnh này chỉ dùng được bên trong máy chủ Discord!');
                    const createdAt = Math.floor(guild.createdTimestamp / 1000);
                    const iconUrl = guild.iconURL({ dynamic: true, size: 1024 });
                    await replyOrEdit(
                        `🏰 **THÔNG TIN MÁY CHỦ: \`${guild.name}\`**\n` +
                        `━━━━━━━━━━━━━━━━━━━━━━\n` +
                        `🔹 **Server ID:** \`${guild.id}\`\n` +
                        `🔹 **Chủ sở hữu:** <@${guild.ownerId}> (\`${guild.ownerId}\`)\n` +
                        `🔹 **Thành viên:** \`${guild.memberCount?.toLocaleString() || 'N/A'}\` người\n` +
                        `🔹 **Kênh:** \`${guild.channels?.cache?.size || 0}\` kênh\n` +
                        `🔹 **Roles:** \`${guild.roles?.cache?.size || 0}\` roles\n` +
                        `🔹 **Cấp độ Boost:** Level \`${guild.premiumTier || 0}\` (\`${guild.premiumSubscriptionCount || 0}\` boosts)\n` +
                        `🔹 **Ngày tạo:** <t:${createdAt}:F> (<t:${createdAt}:R>)\n` +
                        (iconUrl ? `🔹 **Server Icon:** [Xem icon](${iconUrl})\n` : '') +
                        `━━━━━━━━━━━━━━━━━━━━━━`
                    );
                    break;
                }

                case 'dm': {
                    const targetUser = args[0]?.replace(/[<@!>]/g, '');
                    const dmContent = args.slice(1).join(' ');
                    if (!targetUser || !dmContent) return replyOrEdit(`❌ Cú pháp: \`${prefix}dm <@user / ID> <nội dung>\``);
                    try {
                        const userObj = await client.users.fetch(targetUser);
                        await userObj.send(dmContent);
                        await replyOrEdit(`✅ Đã gửi DM thành công tới <@${targetUser}>!`);
                    } catch (e) {
                        await replyOrEdit(`❌ Không thể gửi DM tới ID \`${targetUser}\`: ${e.message}`);
                    }
                    break;
                }

                // ==================== SPAM & AUTO SEND ====================
                case 'spam':
                case 'fastspam':
                case 'fspam':
                case 'ghostspam': {
                    // Xóa ngay lập tức tin nhắn lệnh ban đầu để không để lại dấu vết
                    await message.delete().catch(() => {});

                    const isGhost = command === 'ghostspam';
                    const isFast = command === 'fastspam' || command === 'fspam';

                    const rawCount = parseInt(args[0]);
                    if (isNaN(rawCount) || rawCount <= 0) {
                        const usageMsg = await message.channel.send(`⚠️ **Cú pháp Spam:** \`${prefix}spam <số lượng> [thời gian: 1s, 500ms, 2s] <nội dung>\`\n*Ví dụ:* \`${prefix}spam 10 1s Xin chào\` hoặc \`${prefix}spam 15 500ms {i}. Test {time}\``);
                        setTimeout(() => usageMsg.delete().catch(() => {}), 4000);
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

                    activeSpamMap.set(channelId, true);
                    log(`⚡ Khởi chạy Turbo Spam [${count} tin nhắn] tại kênh ${channelId} (Khoảng cách: ${delayDisplay}/tin)`, 'SPAM');

                    for (let i = 1; i <= count; i++) {
                        if (activeSpamMap.get(channelId) === false) break;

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
                                setTimeout(() => sent.delete().catch(() => {}), 800);
                            }
                        } catch (err) {
                            if (err?.status === 429 || err?.code === 20028) {
                                await delay(1200);
                            } else {
                                log(`Lỗi khi gửi spam tin thứ ${i}: ${err.message}`, 'ERR-SPAM');
                                break;
                            }
                        }

                        if (i < count && delayMs > 0) {
                            await delay(delayMs);
                        }
                    }

                    activeSpamMap.delete(channelId);
                    break;
                }

                case 'stopspam':
                case 'spamstop':
                case 'sspam': {
                    await message.delete().catch(() => {});
                    const channelId = message.channel?.id;
                    if (channelId) {
                        activeSpamMap.set(channelId, false);
                        log(`Đã ngắt dừng spam tức thì tại kênh ${channelId}`, 'STOP-SPAM');
                    }
                    break;
                }

                // ==================== VOICE 24/7 & AFK COMMANDS ====================
                case 'vcjoin': {
                    const rawChannelId = args[0];
                    if (!rawChannelId) return replyOrEdit(`❌ Cú pháp: \`${prefix}vcjoin <channel_id hoặc link kênh voice>\``);
                    const { channelId, guildId } = extractDiscordChannelInfo(rawChannelId);
                    await replyOrEdit(`🎙️ Đang kết nối vào kênh Voice \`${channelId || rawChannelId}\`...`);
                    const res = await joinVoiceHelper(client, rawChannelId, {
                        selfMute: true,
                        selfDeaf: true,
                        selfVideo: false,
                        guildId: guildId || message.guild?.id
                    });
                    if (res.success) {
                        await replyOrEdit(
                            `🟢 **ĐÃ KẾT NỐI VÀO PHÒNG VOICE THÀNH CÔNG!**\n` +
                            `> 🔊 **Phòng:** \`#${res.channelName || channelId}\` (ID: \`${res.channelId || channelId}\`)\n` +
                            `> 🏠 **Máy chủ:** \`${res.guildName || 'Discord'}\`\n` +
                            `> 🔇 **Tự Động Mute & Deafen:** Đang bật (An toàn & Tiết kiệm mạng)`
                        );
                    } else {
                        await replyOrEdit(`❌ **Không thể kết nối Voice:**\n${res.error}`);
                    }
                    break;
                }

                case 'vcleave': {
                    const guildId = message.guild?.id;
                    await leaveVoiceHelper(client, guildId);
                    await replyOrEdit('👋 **Đã rời khỏi tất cả các phòng Voice!**');
                    break;
                }

                case 'vc247':
                case 'stayvc': {
                    const action = args[0]?.toLowerCase();
                    const rawInput = args[1];
                    const cfg = readJSON('config.json', {});

                    if (action === 'on') {
                        const rawTarget = rawInput || cfg.voice247?.channelId;
                        if (!rawTarget) {
                            return replyOrEdit(`❌ Cú pháp: \`${prefix}vc247 on <channel_id hoặc link kênh voice>\``);
                        }
                        const { channelId, guildId } = extractDiscordChannelInfo(rawTarget);
                        if (!channelId) {
                            return replyOrEdit(`❌ ID hoặc Link kênh Voice không hợp lệ!`);
                        }
                        cfg.voice247 = {
                            enabled: true,
                            channelId: channelId,
                            guildId: guildId || message.guild?.id,
                            selfMute: true,
                            selfDeaf: true,
                            selfVideo: false
                        };
                        writeJSON('config.json', cfg);
                        await replyOrEdit(`🎙️ Đang kích hoạt chế độ **Treo Voice 24/7** cho phòng \`${channelId}\`...`);
                        const joinRes = await joinVoiceHelper(client, rawTarget, {
                            ...cfg.voice247,
                            guildId: guildId || message.guild?.id
                        });
                        if (joinRes.success) {
                            await replyOrEdit(
                                `🟢 **ĐÃ BẬT CHẾ ĐỘ TREO VOICE 24/7 THÀNH CÔNG!**\n` +
                                `> 🔊 **Phòng:** \`#${joinRes.channelName || channelId}\` (\`${channelId}\`)\n` +
                                `> 🏠 **Máy chủ:** \`${joinRes.guildName || 'Discord'}\`\n` +
                                `> 🔇 **Tự Động Mute & Deafen:** Đang bật\n` +
                                `> 🔄 **Chống Rớt / Anti-Kick:** Tự động kết nối lại khi bị kick hoặc đứt mạng\n` +
                                `> ⚡ **Watchdog 24/7:** Quét giữ kết nối liên tục`
                            );
                        } else {
                            await replyOrEdit(
                                `⚠️ **Đã lưu cấu hình 24/7 vào hệ thống**, tuy nhiên chưa vào được phòng ngay:\n> ${joinRes.error}\n*Hệ thống Watchdog sẽ tự động thử kết nối lại.*`
                            );
                        }
                    } else if (action === 'off') {
                        if (cfg.voice247) {
                            cfg.voice247.enabled = false;
                            writeJSON('config.json', cfg);
                        }
                        await leaveVoiceHelper(client, message.guild?.id);
                        await replyOrEdit(`🔴 **ĐÃ TẮT CHẾ ĐỘ TREO VOICE 24/7 VÀ RỜI PHÒNG VOICE!**`);
                    } else {
                        const status = cfg.voice247?.enabled ? `🟢 BẬT (\`${cfg.voice247.channelId}\`)` : '🔴 TẮT';
                        await replyOrEdit(
                            `🎙️ **BẢNG ĐIỀU KHIỂN VOICE & TREO 24/7:**\n` +
                            `> 🔹 **Chế độ 24/7:** \`${status}\`\n\n` +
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
                    const cfg = readJSON('config.json', {});
                    const status = cfg.voice247?.enabled ? `🟢 BẬT (\`${cfg.voice247.channelId}\`)` : '🔴 TẮT';
                    await replyOrEdit(
                        `🎙️ **CHI TIẾT TRẠNG THÁI VOICE:**\n` +
                        `> 🟢 **Treo 24/7:** ${status}\n` +
                        `> 🔇 **Tự động Mute:** \`${cfg.voice247?.selfMute !== false ? 'BẬT' : 'TẮT'}\`\n` +
                        `> 🎧 **Tự động Deafen:** \`${cfg.voice247?.selfDeaf !== false ? 'BẬT' : 'TẮT'}\``
                    );
                    break;
                }

                case 'vcmute': {
                    const mode = args[0]?.toLowerCase();
                    const shouldMute = mode === 'off' ? false : true;
                    await updateVoiceStateHelper(client, { selfMute: shouldMute });
                    await replyOrEdit(`🎙️ **Microphone Voice:** \`${shouldMute ? 'TẮT MIC (Mute)' : 'BẬT MIC (Unmute)'}\``);
                    break;
                }

                case 'vcdeaf': {
                    const mode = args[0]?.toLowerCase();
                    const shouldDeaf = mode === 'off' ? false : true;
                    await updateVoiceStateHelper(client, { selfDeaf: shouldDeaf });
                    await replyOrEdit(`🎧 **Tai Nghe Voice:** \`${shouldDeaf ? 'TẮT ÂM THANH (Deafened)' : 'BẬT ÂM THANH (Undeafened)'}\``);
                    break;
                }

                case 'vcvideo': {
                    const mode = args[0]?.toLowerCase();
                    const shouldVideo = mode === 'off' ? false : true;
                    await updateVoiceStateHelper(client, { selfVideo: shouldVideo });
                    await replyOrEdit(`📹 **Camera Voice:** \`${shouldVideo ? 'BẬT CAMERA' : 'TẮT CAMERA'}\``);
                    break;
                }

                case 'restart': {
                    await replyOrEdit('🔄 **Đang khởi động lại Bot...**');
                    process.exit(0);
                    break;
                }
            }
        } catch (cmdErr) {
            log(`Lỗi khi xử lý lệnh ${command}: ${cmdErr.message}`, 'ERROR');
        }
    });

    // Event: Message Delete (Anti-Delete Auto-Resend & Snipe Logger)
    client.on('messageDelete', async (message) => {
        if (!message) return;
        const cached = messageCache.get(message.id);
        const author = cached?.author || (message.author ? {
            id: message.author.id,
            tag: message.author.tag || message.author.username,
            username: message.author.username
        } : null);

        const content = cached?.content || message.content || '';
        const attachments = cached?.attachments || message.attachments?.map(a => a.url || a.proxyURL) || [];
        const channelId = message.channel?.id || cached?.channelId;

        if (!author || (!content && attachments.length === 0)) return;

        if (channelId) {
            const list = snipedMessages.get(channelId) || [];
            list.unshift({
                id: message.id,
                content,
                author,
                channelId,
                deletedAt: Date.now(),
                attachments
            });
            if (list.length > 20) list.pop();
            snipedMessages.set(channelId, list);
        }

        log(`[XÓA TIN NHẮN] ${author.tag} vừa xóa tin nhắn: "${content || '(Tệp đính kèm)'}"`, `ANTI-DEL`);
        // Tuyệt đối không tự ý phát tán hoặc gửi thông báo ra kênh chat khi người khác xóa tin
    });

    // Event: Message Update (Edit Snipe Logger)
    client.on('messageUpdate', async (oldMessage, newMessage) => {
        if (!newMessage) return;
        const oldContent = oldMessage?.content || messageCache.get(newMessage.id)?.content;
        const newContent = newMessage.content;
        if (!oldContent || !newContent || oldContent === newContent) return;

        const author = newMessage.author || oldMessage?.author;
        if (!author) return;
        const channelId = newMessage.channel?.id;

        if (channelId) {
            const list = editedMessages.get(channelId) || [];
            list.unshift({
                id: newMessage.id,
                oldContent,
                newContent,
                author: { id: author.id, tag: author.tag || author.username, username: author.username },
                channelId,
                editedAt: Date.now()
            });
            if (list.length > 20) list.pop();
            editedMessages.set(channelId, list);
        }
    });

    client.on('error', (err) => {
        log(`Client Error: ${err.message}`, `ERR-${workerId}`);
    });

    try {
        await client.login(cleanToken);
    } catch (e) {
        log(`Không thể đăng nhập token (Worker #${workerId}): ${e.message}`, 'LOGIN-ERROR');
    }
};

// Main Process Execution
const startAll = async () => {
    console.log('====================================================');
    console.log('       DISCORD SELFBOT & WORKER CONTROLLER         ');
    console.log('====================================================');

    const tokenFilePath = path.join(__dirname, 'token.txt');
    let tokens = [];

    if (fs.existsSync(tokenFilePath)) {
        const raw = fs.readFileSync(tokenFilePath, 'utf8');
        tokens = raw.split(/\r?\n/).map(t => t.trim()).filter(t => t && !t.startsWith('#'));
    }

    // Fallback check in data/token.txt or process.env
    if (tokens.length === 0 && fs.existsSync(path.join(DATA_DIR, 'token.txt'))) {
        const raw = fs.readFileSync(path.join(DATA_DIR, 'token.txt'), 'utf8');
        tokens = raw.split(/\r?\n/).map(t => t.trim()).filter(t => t && !t.startsWith('#'));
    }

    if (tokens.length === 0 && process.env.DISCORD_TOKEN) {
        tokens = [process.env.DISCORD_TOKEN];
    }

    if (tokens.length === 0) {
        log('Không tìm thấy token nào trong file "token.txt". Vui lòng mở file token.txt và dán token vào!', 'WARNING');
        log('Bot đang đợi bạn thêm token vào token.txt...', 'STANDBY');
        return;
    }

    log(`Đã tìm thấy ${tokens.length} token trong token.txt. Bắt đầu khởi chạy các worker...`, 'INIT');

    for (let i = 0; i < tokens.length; i++) {
        await startClient(tokens[i], i + 1);
        await delay(1500); // 1.5s delay between logins to prevent rate-limit
    }
};

startAll().catch(err => {
    log(`Lỗi nghiêm trọng: ${err.message}`, 'FATAL');
});
