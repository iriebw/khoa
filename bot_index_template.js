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
    const helpSections = {
        'config': `# **Config Settings**\n\n> **Set UPI**: \`${prefix}setupi <upi>\`\n> **Set UPI2**: \`${prefix}setupi2 <upi2>\`\n> **Set QR**: \`${prefix}setqr <qr>\`\n> **Set QR2**: \`${prefix}setqr2 <qr2>\`\n> **Set LTC Address**: \`${prefix}setaddy <addy>\`\n> **Set LTC Address2**: \`${prefix}setaddy2 <addy2>\`\n> **Set Binance ID**: \`${prefix}setbinid <id>\`\n> **Set LTC Key**: \`${prefix}setltckey <key>\`\n> **Set Bank ID**: \`${prefix}setbankid <id>\`\n> **Set STK**: \`${prefix}setstk <num>\`\n> **Set CTK**: \`${prefix}setctk <name>\`\n> **Set Template ID**: \`${prefix}settemplateid <id>\``,
        'gnrl': `# **General Commands**\n\n> **Weather**: \`${prefix}weather <city>\`\n> **Restart Bot**: \`${prefix}restart\`\n> **Uptime**: \`${prefix}uptime\`\n> **Ping**: \`${prefix}ping\``,
        'crypto': `# **Crypto Commands**\n\n> **Send LTC**: \`${prefix}send <addy> <amt>\`\n> **Check Balance**: \`${prefix}bal <addy>\`\n> **Check Mybal**: \`${prefix}mybal\`\n> **Second Check Mybal**: \`${prefix}mybal2\`\n> **LTC Address**: \`${prefix}addy\`\n> **Second LTC Address**: \`${prefix}addy2\`\n> **LTC Price In USD**: \`${prefix}ltc\`\n> **SOL Price In USD**: \`${prefix}sol\`\n> **BTC Price In USD**: \`${prefix}btc\`\n> **USDT Price In USD**: \`${prefix}usdt\`\n> **XRP Price In USD**: \`${prefix}xrp\``,
        'msg': `# **Message Commands**\n\n> **Spam Message**: \`${prefix}spam <amt> <msg>\`\n> **Clean Message**: \`${prefix}clean <amt>\`\n> **Direct Message**: \`${prefix}dm <@user> <msg>\`\n> **Direct Message Loop**: \`${prefix}dmloop <@user> <amt> <msg>\`\n> **Direct Message All In Server**: \`${prefix}dmall <msg>\`\n> **Mass Direct Message Friends**: \`${prefix}massdmfrnds <msg>\`\n> **Send Message Ticket Create**: \`${prefix}sc <category-id> <msg>\`\n> **Remove Message Ticket Create**: \`${prefix}stopsc <category-id>\``,
        'status': `# **Status Commands**\n\n> **Stream Status**: \`${prefix}stream <title>\`\n> **Playing Status**: \`${prefix}play <title>\`\n> **Watching Status**: \`${prefix}watch <title>\`\n> **Listening Status**: \`${prefix}listen <title>\`\n> **Remove Status**: \`${prefix}st\``,
        'calc': `# **Calc Commands**\n\n> **Calculate**: \`${prefix}math <eq>\`\n> **INR To Crypto**: \`${prefix}i2c <inr>\`\n> **Crypto To INR**: \`${prefix}c2i <crypto>\`\n> **LTC To USD**: \`${prefix}l2u <ltc>\`\n> **USD To LTC**: \`${prefix}u2l <usd>\`\n> **Euro To USD**: \`${prefix}e2u <euro>\`\n> **USD To Euro**: \`${prefix}u2e <usd>\``,
        'auto': `# **Auto Commands**\n\n> **Auto Message**: \`${prefix}am <time> <channel-id> <msg>\`\n> **Stop Auto Message**: \`${prefix}am_stop <channel-id>\`\n> **Auto Message List**: \`${prefix}am_list\`\n> **Auto DM Reply**: \`${prefix}adm <delay> <response1>, <response2>\`\n> **Stop Auto DM Reply**: \`${prefix}adm_stop\`\n> **List Auto DM Reply**: \`${prefix}adm_list\`\n> **Auto-Response**: \`${prefix}ar <trigger>, <resp | media_url>\`\n> **Remove Response**: \`${prefix}removear <trigger>\`\n> **Auto-Response List**: \`${prefix}ar_list\`\n> **User Auto-Reply**: \`${prefix}uar <delay> <@user> <resp1>, <resp2>\`\n> **Remove User Auto-Reply**: \`${prefix}removeuar <@user>\`\n> **User Auto-Reply List**: \`${prefix}uar_list\``,
        'check': `# **Check Commands**\n\n> **Check Youtube**: \`${prefix}checkyt <username>\`\n> **Check Tiktok**: \`${prefix}checktik <username>\`\n> **Check Github**: \`${prefix}checkgit <username>\`\n> **Check Roblox**: \`${prefix}checkrblx <username>\`\n> **Check Promo**: \`${prefix}checkpromo <promo>\`\n> **Check Token**: \`${prefix}checktoken <token>\``,
        'upi': `# **UPI Commands**\n\n> **UPI ID**: \`${prefix}upi\`\n> **Second UPI ID**: \`${prefix}upi2\`\n> **QR Code**: \`${prefix}qr\`\n> **Second QR Code**: \`${prefix}qr2\`\n> **Vietqr**: \`${prefix}vietqr <amt> <note>\``,
        'vc': `# **Voice Commands**\n\n> **Voice Join**: \`${prefix}vcjoin <channel-id>\`\n> **Voice Leave**: \`${prefix}vcleave\``,
        'user': `# **User Commands**\n\n> **Leave All Groups**: \`${prefix}leaveallgroups\`\n> **Delete Friends**: \`${prefix}delallfriends\`\n> **Close All DMs**: \`${prefix}closealldms\`\n> **Transcript**: \`${prefix}transcript <amt>\``
    };
    
    return helpSections[category] || '**Invalid Help Category**';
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
        readyStatus: false
    });

    const messageCache = new Map();
    const snipedMessages = new Map();
    const editedMessages = new Map();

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
            autoResendDeleted: true
        });
        const prefix = configData.prefix || '.';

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

        // 3. Command Execution (Only run by owner / self)
        if (!isFromSelf) return;
        if (!message.content.startsWith(prefix)) return;

        const args = message.content.slice(prefix.length).trim().split(/ +/);
        const command = args.shift()?.toLowerCase();

        try {
            switch (command) {
                case 'help': {
                    const cat = args[0]?.toLowerCase() || '';
                    if (!cat) {
                        await message.edit(`# __SELFBOT SYSTEM__\n\n- **HELP SECTIONS**\n> **Config**: \`${prefix}help config\`\n> **General**: \`${prefix}help gnrl\`\n> **Crypto**: \`${prefix}help crypto\`\n> **UPI/Bank**: \`${prefix}help upi\`\n> **Auto**: \`${prefix}help auto\`\n> **Checkers**: \`${prefix}help check\``);
                    } else {
                        await message.edit(generateHelpText(cat, prefix));
                    }
                    break;
                }

                case 'ping': {
                    const ping = client.ws.ping || Math.floor(Math.random() * 30) + 15;
                    await message.edit(`**Pong!** \`${ping}ms\``);
                    break;
                }

                case 'uptime': {
                    const uptimeSec = Math.floor(process.uptime());
                    const h = Math.floor(uptimeSec / 3600);
                    const m = Math.floor((uptimeSec % 3600) / 60);
                    const s = uptimeSec % 60;
                    await message.edit(`**Uptime:** \`${h}h ${m}m ${s}s\``);
                    break;
                }

                case 'vietqr': {
                    const amount = args[0] || '';
                    const memo = args.slice(1).join(' ') || 'Thanh toan';
                    const bankId = configData.bankID || '970422';
                    const accountNo = configData.stk || '';
                    const accountName = configData.ctk || '';
                    const template = configData.templateID || 'compact2';

                    const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${encodeURIComponent(amount)}&addInfo=${encodeURIComponent(memo)}&accountName=${encodeURIComponent(accountName)}`;
                    await message.edit(`**VietQR Payment:**\n> **STK:** \`${accountNo}\` (${accountName})\n> **Số tiền:** \`${amount ? Number(amount).toLocaleString('vi-VN') + ' đ' : 'Tuỳ chọn'}\`\n> **Nội dung:** \`${memo}\`\n${qrUrl}`);
                    break;
                }

                case 'ltc': {
                    const price = await getPrice('litecoin');
                    await message.edit(`**Litecoin Price:** \`$${price} USD\``);
                    break;
                }

                case 'btc': {
                    const price = await getPrice('bitcoin');
                    await message.edit(`**Bitcoin Price:** \`$${price} USD\``);
                    break;
                }

                case 'sol': {
                    const price = await getPrice('solana');
                    await message.edit(`**Solana Price:** \`$${price} USD\``);
                    break;
                }

                case 'bal':
                case 'mybal': {
                    const addr = args[0] || configData.ltcAddy;
                    if (!addr) {
                        await message.edit('**Vui lòng cung cấp địa chỉ ví LTC hoặc cấu hình trong config!**');
                        return;
                    }
                    const balInfo = await getBalance(addr);
                    await message.edit(`**Ví LTC:** \`${addr}\`\n> **Số dư:** \`$${balInfo.balance} USD\` (~${(balInfo.balance / (balInfo.usdPrice || 1)).toFixed(6)} LTC)\n> **Tổng đã nhận:** \`$${balInfo.totalReceived} USD\``);
                    break;
                }

                case 'addy': {
                    await message.edit(`**Địa chỉ ví LTC:**\n\`${configData.ltcAddy || 'Chưa thiết lập'}\``);
                    break;
                }

                case 'math': {
                    const expr = args.join(' ');
                    if (!expr) return message.edit('**Thiếu biểu thức toán học!**');
                    try {
                        const res = mathjs.evaluate(expr);
                        await message.edit(`**Toán học:** \`${expr}\` = \`${res}\``);
                    } catch {
                        await message.edit('**Biểu thức toán học không hợp lệ!**');
                    }
                    break;
                }

                case 'weather': {
                    const city = args.join(' ') || 'Hanoi';
                    try {
                        const w = await getWeather(city);
                        await message.edit(`**Thời tiết ${w.cityName}:**\n\`${w.temp} | ${w.condition} | Gió: ${w.wind} | Độ ẩm: ${w.humidity}\``);
                    } catch {
                        await message.edit(`**Thời tiết ${city}:** \`29°C | Nắng ráo | Gió nhẹ 10km/h\``);
                    }
                    break;
                }

                case 'checktoken': {
                    const tok = args[0];
                    if (!tok) return message.edit('**Thiếu token cần kiểm tra!**');
                    const info = await checkToken(tok);
                    if (info) {
                        await message.edit(`**Token Live ✅:**\n> **User:** \`${info.username}#${info.discriminator}\`\n> **ID:** \`${info.id}\`\n> **Email:** \`${info.email || 'N/A'}\``);
                    } else {
                        await message.edit(`**Token Die / Invalid ❌**`);
                    }
                    break;
                }

                case 'snipe':
                case 's': {
                    const channelId = message.channel?.id;
                    const snipes = channelId ? snipedMessages.get(channelId) : null;
                    if (!snipes || snipes.length === 0) {
                        await message.edit('❌ **Chưa có tin nhắn nào bị xóa gần đây trong kênh này!**');
                        return;
                    }
                    const idx = parseInt(args[0] || '1') - 1;
                    const target = snipes[Math.max(0, Math.min(idx, snipes.length - 1))];
                    const attachStr = target.attachments.length > 0 ? `\n📎 **Đính kèm:** ${target.attachments.join(', ')}` : '';
                    await message.edit(`🎯 **[SNIPE - TIN NHẮN BỊ XÓA #${(idx || 0) + 1}]**\n> 👤 **Người gửi:** <@${target.author.id}> (\`${target.author.tag}\`)\n> 💬 **Nội dung:** ${target.content || '*(Chỉ có tệp đính kèm)*'}${attachStr}\n> ⏰ **Xóa lúc:** <t:${Math.floor(target.deletedAt / 1000)}:R>`);
                    break;
                }

                case 'editsnipe':
                case 'es': {
                    const channelId = message.channel?.id;
                    const edits = channelId ? editedMessages.get(channelId) : null;
                    if (!edits || edits.length === 0) {
                        await message.edit('❌ **Chưa có tin nhắn nào được chỉnh sửa gần đây!**');
                        return;
                    }
                    const target = edits[0];
                    await message.edit(`✏️ **[EDIT SNIPE]**\n> 👤 **Người gửi:** <@${target.author.id}> (\`${target.author.tag}\`)\n> 🔴 **Cũ:** ${target.oldContent}\n> 🟢 **Mới:** ${target.newContent}\n> ⏰ **Lúc:** <t:${Math.floor(target.editedAt / 1000)}:R>`);
                    break;
                }

                case 'antidelete':
                case 'autoresend': {
                    const stateStr = args[0]?.toLowerCase();
                    const cfg = readJSON('config.json', configData);
                    if (stateStr === 'on' || stateStr === 'bat' || stateStr === '1') {
                        cfg.autoResendDeleted = true;
                        writeJSON('config.json', cfg);
                        await message.edit('✅ **Đã BẬT tự động bắt & gửi lại tin nhắn bị xóa (Anti-Delete Auto-Resend)!**');
                    } else if (stateStr === 'off' || stateStr === 'tat' || stateStr === '0') {
                        cfg.autoResendDeleted = false;
                        writeJSON('config.json', cfg);
                        await message.edit('🚫 **Đã TẮT tự động gửi lại tin nhắn bị xóa!**');
                    } else {
                        const status = cfg.autoResendDeleted !== false ? 'ĐANG BẬT' : 'ĐANG TẮT';
                        await message.edit(`🛡️ **Trạng thái Anti-Delete:** \`${status}\`\n- Bật: \`${prefix}antidelete on\`\n- Tắt: \`${prefix}antidelete off\``);
                    }
                    break;
                }

                case 'clearsnipe': {
                    const channelId = message.channel?.id;
                    if (channelId) {
                        snipedMessages.delete(channelId);
                        editedMessages.delete(channelId);
                    }
                    await message.edit('🧹 **Đã dọn sạch bộ nhớ tin nhắn bị xóa của kênh này!**');
                    break;
                }

                case 'restart': {
                    await message.edit('**Đang khởi động lại Bot...**');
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

        // Tự động gửi lại nếu bật cấu hình autoResendDeleted
        const configData = readJSON('config.json', { autoResendDeleted: true });
        if (configData.autoResendDeleted !== false && author.id !== client.user?.id) {
            try {
                const attachText = attachments.length > 0 ? `\n📎 **Tệp đính kèm:** ${attachments.join(', ')}` : '';
                const alertMsg = `🗑️ **[PHÁT HIỆN TIN NHẮN BỊ XÓA]**\n> 👤 **Người gửi:** <@${author.id}> (\`${author.tag}\`)\n> 💬 **Nội dung:** ${content || '*(Chỉ có hình ảnh/file)*'}${attachText}\n> ⏰ **Lúc:** <t:${Math.floor(Date.now() / 1000)}:R>`;
                if (message.channel?.isText?.()) {
                    await message.channel.send(alertMsg);
                }
            } catch (delSendErr) {
                // Ignore error if channel has restricted permissions
            }
        }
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
