require('dotenv').config();
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const TelegramBot = require('node-telegram-bot-api');
const { GoogleGenAI } = require('@google/genai');

// Environment Variables
const token = process.env.BOT_TOKEN;
const ownerUsername = process.env.OWNER_USERNAME || '@MOHIT_OWNEER';
const geminiApiKey = process.env.GEMINI_API_KEY;
const VC_BRIDGE_URL = (process.env.VC_BRIDGE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '');

if (!token) {
  console.error('❌ Error: BOT_TOKEN .env file mein missing hai!');
  process.exit(1);
}

// ==========================================
// AUTO-START PYTHON VC BRIDGE IN BACKGROUND
// ==========================================
let vcBridgeProcess = null;
let vcBridgeLastError = '';

function startPythonVcBridge() {
  const venvPython = path.join(__dirname, 'venv', 'Scripts', 'python.exe');
  const pythonCmd = fs.existsSync(venvPython) ? venvPython : 'python';
  const bridgeScript = path.join(__dirname, 'vc_bridge.py');

  console.log(`🔄 Starting VC Bridge using: ${pythonCmd}`);
  vcBridgeProcess = spawn(pythonCmd, ['-u', bridgeScript], {
    cwd: __dirname,
    env: {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1'
    }
  });

  vcBridgeProcess.stdout.on('data', (data) => {
    const line = data.toString('utf8').trim();
    if (line) console.log(`[VC_BRIDGE] ${line}`);
  });

  vcBridgeProcess.stderr.on('data', (data) => {
    const line = data.toString('utf8').trim();
    if (line) {
      vcBridgeLastError = line;
      console.error(`[VC_BRIDGE_ERR] ${line}`);
    }
  });

  vcBridgeProcess.on('close', (code) => {
    console.error(`⚠️ VC Bridge process band ho gaya (Exit Code: ${code})`);
    vcBridgeProcess = null;
  });
}

startPythonVcBridge();

// Bot & Gemini AI Initialization
const bot = new TelegramBot(token, { polling: true });
const ai = geminiApiKey ? new GoogleGenAI({ apiKey: geminiApiKey }) : null;

// In-Memory Storage (Warnings, Anti-Link, Flood Tracker, Music Queues)
const groupSettings = new Map();
const userWarnings = new Map();
const floodTracker = new Map();
const musicQueues = new Map();

function getGroupConfig(chatId) {
  if (!groupSettings.has(chatId)) {
    groupSettings.set(chatId, {
      antiLink: true,
      rules:
        '1️⃣ Sabse pyaar aur respect se baat karo.\n' +
        '2️⃣ Koi bhi spam, flood ya bina permission links allowed nahi hain.\n' +
        '3️⃣ Admins ki baat maano aur group ka mahaul achha rakho 💖'
    });
  }
  return groupSettings.get(chatId);
}

function escapeHTML(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// VC Bridge API Helper
async function callVcBridge(endpoint, payload = {}) {
  try {
    const res = await fetch(`${VC_BRIDGE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'VC Bridge error');
    }
    return data;
  } catch (err) {
    const causeCode = err.cause && err.cause.code ? err.cause.code : '';
    if (causeCode === 'ECONNREFUSED' || String(err.message).includes('fetch failed')) {
      const reason = vcBridgeLastError ? `\nReason: ${vcBridgeLastError.slice(0, 200)}` : '';
      throw new Error(`VC Bridge abhi ready nahi hai ya crash ho gaya (${causeCode || 'ECONNREFUSED'}).${reason}`);
    }
    throw err;
  }
}

let botInfo = null;
bot.getMe().then(async (me) => {
  botInfo = me;

  await bot.setMyCommands([
    { command: 'start', description: '🎀 Bot start aur main menu' },
    { command: 'help', description: '📜 All Commands (Admin + Music + AI)' },
    { command: 'play', description: '🎵 Play live audio in VC (/play song)' },
    { command: 'vplay', description: '🎬 Play live video in VC (/vplay song)' },
    { command: 'pause', description: '⏸️ Pause current VC stream' },
    { command: 'resume', description: '▶️ Resume paused VC stream' },
    { command: 'skip', description: '⏭️ Skip to next song' },
    { command: 'stop', description: '⏹️ Stop VC music & leave call' },
    { command: 'queue', description: '📋 Show current song queue' },
    { command: 'ban', description: '🔨 Ban a user (Reply to user)' },
    { command: 'unban', description: '🔓 Unban a user' },
    { command: 'mute', description: '🔇 Mute a user (Reply to user)' },
    { command: 'unmute', description: '🔊 Unmute a user' },
    { command: 'kick', description: '👢 Kick a user from group' },
    { command: 'promote', description: '👑 Promote user to Admin' },
    { command: 'demote', description: '📉 Demote Admin to Member' },
    { command: 'pin', description: '📌 Pin a message (Reply)' },
    { command: 'unpin', description: '📍 Unpin a message' },
    { command: 'warn', description: '⚠️ Warn a user (3 warns = Mute)' },
    { command: 'unwarn', description: '✅ Reset user warnings' },
    { command: 'rules', description: '📜 Show group rules' },
    { command: 'antilink', description: '🛡️ Toggle link protection (on/off)' },
    { command: 'weather', description: '🌤️ Live weather (/weather Jaipur)' },
    { command: 'id', description: '🆔 Get User & Chat ID' },
    { command: 'info', description: '💎 VIP User Profile Card' }
  ]);

  console.log('╭━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╮');
  console.log('   🎀 MISS LOVE X MUSIC (VIP v3.6)');
  console.log('   🦢 ALL-IN-ONE AUTO VC + ADMIN READY');
  console.log('╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯');
  console.log(`✅ Bot Online: @${me.username}`);
}).catch((err) => {
  console.error('❌ Bot info fetch error:', err.message);
});

// ==========================================
// PERMISSION HELPERS
// ==========================================
function isOwner(user) {
  if (!user || !user.username) return false;
  const cleanOwner = ownerUsername.replace('@', '').toLowerCase();
  return user.username.toLowerCase() === cleanOwner;
}

async function isAdminOrOwner(chatId, user) {
  if (!user) return false;
  if (isOwner(user)) return true;
  try {
    const member = await bot.getChatMember(chatId, user.id);
    return member.status === 'administrator' || member.status === 'creator';
  } catch {
    return false;
  }
}

function isGroupChat(msg) {
  return msg.chat.type === 'group' || msg.chat.type === 'supergroup';
}

// ==========================================
// 1. BASIC & MENU COMMANDS
// ==========================================
bot.onText(/^\/start(?:@\w+)?$/, (msg) => {
  const chatId = msg.chat.id;
  const firstName = escapeHTML(msg.from.first_name || 'Cutie');
  const botUsername = botInfo ? botInfo.username : 'MissLoveMusicBot';

  const welcomeText =
    `🎀 <b>MISS LOVE X MUSIC (VIP v3.6)</b> 🦢\n\n` +
    `Hello <b>${firstName}</b>! Main hoon tumhari All-In-One VIP Group Management, AI &amp; Live VC Music Bot 💖\n\n` +
    `✨ <b>Meri VIP Powers:</b>\n` +
    `• 🎵 <b>Live VC Music &amp; Video:</b> <code>/play</code>, <code>/vplay</code>, <code>/queue</code>, <code>/skip</code>\n` +
    `• 🛡️ <b>Full Group Admin:</b> <code>/ban</code>, <code>/mute</code>, <code>/kick</code>, <code>/promote</code>, <code>/pin</code>\n` +
    `• 🚨 <b>Auto-Protection:</b> Anti-Link, Anti-Flood &amp; 3-Strike Warnings\n` +
    `• 🤖 <b>Smart AI Chat:</b> DM mein seedha baat karo, GC mein tag/reply karo\n` +
    `• 🌤️ <b>VIP Utilities:</b> <code>/weather</code>, <code>/id</code>, <code>/info</code>\n\n` +
    `Neeche buttons se explore karo ya <code>/help</code> likho 👇`;

  bot.sendMessage(chatId, welcomeText, {
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [{ text: '➕ ADD ME TO YOUR GROUP ➕', url: `https://t.me/${botUsername}?startgroup=true` }],
        [
          { text: '🛡️ ADMIN COMMANDS', callback_data: 'help_admin' },
          { text: '🎵 MUSIC COMMANDS', callback_data: 'help_music' }
        ],
        [
          { text: '💎 UTILITIES & AI', callback_data: 'help_utils' },
          { text: '👑 MY OWNER', callback_data: 'owner_info' }
        ]
      ]
    }
  });
});

bot.onText(/^\/help(?:@\w+)?$/, (msg) => {
  const helpText =
    `📜 <b>MISS LOVE X MUSIC — ALL COMMANDS</b> 🦢\n` +
    `━━━━━━━━━━━━━━━━━━━━\n\n` +
    `🎵 <b>LIVE VC MUSIC &amp; VIDEO PLAYER:</b>\n` +
    `• <code>/play &lt;song name / yt link&gt;</code> — Group VC mein live audio\n` +
    `• <code>/vplay &lt;song name / yt link&gt;</code> — Group VC mein video screen share\n` +
    `• <code>/pause</code> | <code>/resume</code> | <code>/skip</code> | <code>/stop</code> | <code>/queue</code>\n\n` +
    `🛡️ <b>GROUP ADMIN &amp; MODERATION (Reply karke use karein):</b>\n` +
    `• <code>/ban</code> &amp; <code>/unban</code> — User ko ban/unban karo\n` +
    `• <code>/mute</code> &amp; <code>/unmute</code> — User ki chat band/chalu karo\n` +
    `• <code>/kick</code> — User ko group se bahar nikalo\n` +
    `• <code>/promote</code> &amp; <code>/demote</code> — Admin banao ya hatao\n` +
    `• <code>/pin</code> &amp; <code>/unpin</code> — Message pin/unpin karo\n` +
    `• <code>/warn</code> &amp; <code>/unwarn</code> — Warning do (3 warns = Auto Mute)\n` +
    `• <code>/antilink on/off</code> — Group mein links block/allow karo\n` +
    `• <code>/rules</code> — Group ke rules dekho\n\n` +
    `💎 <b>VIP UTILITIES &amp; AI:</b>\n` +
    `• <code>/weather &lt;city&gt;</code> | <code>/id</code> | <code>/info</code> | <code>/ping</code> | <code>/owner</code>\n` +
    `• Group mein <code>@MissLoveMusicBot</code> likh kar AI se baat karo!`;

  bot.sendMessage(msg.chat.id, helpText, { parse_mode: 'HTML' });
});

bot.onText(/^\/ping(?:@\w+)?$/, async (msg) => {
  const start = Date.now();
  const sent = await bot.sendMessage(msg.chat.id, '🏓 Pinging...');
  const latency = Date.now() - start;
  bot.editMessageText(
    `🏓 <b>Pong!</b> 🦢\n⚡ Speed: <code>${latency}ms</code>\n💖 Status: Online &amp; Super Fast!`,
    { chat_id: msg.chat.id, message_id: sent.message_id, parse_mode: 'HTML' }
  );
});

bot.onText(/^\/owner(?:@\w+)?$/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    `👑 <b>BOT OWNER DETAILS</b> 👑\n\n✨ <b>Name:</b> Mohit\n🔗 <b>Username:</b> ${escapeHTML(ownerUsername)}\n🎀 <b>Project:</b> MISS LOVE X MUSIC 🦢\n\n<i>Mere boss se tameez se baat karna!</i> 😌💅`,
    { parse_mode: 'HTML' }
  );
});

bot.onText(/^\/time(?:@\w+)?$/, (msg) => {
  const now = new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  bot.sendMessage(msg.chat.id, `⏰ <b>Current Time (IST):</b> <code>${now}</code>`, { parse_mode: 'HTML' });
});

bot.onText(/^\/date(?:@\w+)?$/, (msg) => {
  const today = new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  bot.sendMessage(msg.chat.id, `📅 <b>Today's Date:</b> <code>${today}</code>`, { parse_mode: 'HTML' });
});

// ==========================================
// 2. VIP UTILITIES (/weather, /id, /info)
// ==========================================
bot.onText(/^\/weather(?:@\w+)?(?:\s+(.+))?$/, async (msg, match) => {
  const chatId = msg.chat.id;
  const city = match[1] ? match[1].trim() : null;

  if (!city) {
    return bot.sendMessage(chatId, `🌤️ Likho: <code>/weather Jaipur</code>`, { parse_mode: 'HTML' });
  }

  const loadingMsg = await bot.sendMessage(chatId, `🔍 <b>${escapeHTML(city)}</b> ka mausam check kar rahi hoon...`, { parse_mode: 'HTML' });

  try {
    const response = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`);
    if (!response.ok) throw new Error('City not found');
    const data = await response.json();
    const current = data.current_condition[0];
    const area = data.nearest_area[0];

    const report =
      `🌦️ <b>LIVE WEATHER REPORT</b> 🦢\n\n` +
      `📍 <b>Location:</b> ${escapeHTML(area.areaName[0].value)}, ${escapeHTML(area.country[0].value)}\n` +
      `🌡️ <b>Temperature:</b> <code>${current.temp_C}°C</code> (Feels like <code>${current.FeelsLikeC}°C</code>)\n` +
      `☁️ <b>Condition:</b> ${escapeHTML(current.weatherDesc[0].value)}\n` +
      `💧 <b>Humidity:</b> <code>${current.humidity}%</code>\n` +
      `💨 <b>Wind Speed:</b> <code>${current.windspeedKmph} km/h</code>`;

    await bot.editMessageText(report, { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: 'HTML' });
  } catch {
    await bot.editMessageText(`❌ "${escapeHTML(city)}" ka mausam nahi mil paya.`, {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
      parse_mode: 'HTML'
    });
  }
});

bot.onText(/^\/id(?:@\w+)?$/, (msg) => {
  const target = msg.reply_to_message ? msg.reply_to_message.from : msg.from;
  const label = msg.reply_to_message ? 'Replied User' : 'Your';
  bot.sendMessage(
    msg.chat.id,
    `🆔 <b>TELEGRAM ID DETAILS</b> 🦢\n\n👤 <b>${label} Name:</b> ${escapeHTML(target.first_name)}\n🔢 <b>${label} ID:</b> <code>${target.id}</code>\n💬 <b>Chat ID:</b> <code>${msg.chat.id}</code>\n📌 <b>Type:</b> <code>${msg.chat.type}</code>`,
    { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
  );
});

bot.onText(/^\/info(?:@\w+)?$/, (msg) => {
  const target = msg.reply_to_message ? msg.reply_to_message.from : msg.from;
  const rank = isOwner(target) ? '👑 Supreme Bot Owner' : target.is_bot ? '🤖 Telegram Bot' : '🌟 VIP Member';
  const fullName = escapeHTML([target.first_name, target.last_name].filter(Boolean).join(' '));
  const uname = target.username ? `@${escapeHTML(target.username)}` : 'No Username';

  bot.sendMessage(
    msg.chat.id,
    `💎 <b>VIP USER PROFILE CARD</b> 🦢\n━━━━━━━━━━━━━━━━━━━━\n👤 <b>Name:</b> ${fullName}\n🔗 <b>Username:</b> ${uname}\n🆔 <b>User ID:</b> <code>${target.id}</code>\n🎖️ <b>Rank:</b> ${rank}\n━━━━━━━━━━━━━━━━━━━━`,
    { parse_mode: 'HTML', reply_to_message_id: msg.message_id }
  );
});

// ==========================================
// 3. GROUP ADMIN & MODERATION COMMANDS
// ==========================================
bot.onText(/^\/ban(?:@\w+)?(?:\s+(.+))?$/, async (msg, match) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Group Admins ye command use kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Jis user ko ban karna hai, uske message par reply karke <code>/ban</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  if (isOwner(target) || (botInfo && target.id === botInfo.id)) {
    return bot.sendMessage(msg.chat.id, '😎 Main apne Boss ya khud ko ban nahi kar sakti!');
  }

  const reason = match[1] ? escapeHTML(match[1].trim()) : 'Group rules todne ki wajah se';
  try {
    await bot.banChatMember(msg.chat.id, target.id);
    bot.sendMessage(
      msg.chat.id,
      `🔨 <b>USER BANNED!</b> 🦢\n\n👤 <b>User:</b> ${escapeHTML(target.first_name)} (<code>${target.id}</code>)\n👮 <b>Admin:</b> ${escapeHTML(msg.from.first_name)}\n📝 <b>Reason:</b> ${reason}`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Ban nahi kar payi: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/unban(?:@\w+)?(?:\s+(\d+))?$/, async (msg, match) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Group Admins ye command use kar sakte hain!');

  const targetId = msg.reply_to_message ? msg.reply_to_message.from.id : match[1];
  if (!targetId) return bot.sendMessage(msg.chat.id, '⚠️ User ke message par reply karo ya User ID do: <code>/unban 123456789</code>', { parse_mode: 'HTML' });

  try {
    await bot.unbanChatMember(msg.chat.id, targetId, { only_if_banned: true });
    bot.sendMessage(msg.chat.id, `🔓 User (<code>${targetId}</code>) ko successfully <b>Unban</b> kar diya gaya hai!`, { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Unban error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/kick(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins ye command use kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Kisi user ke message par reply karke <code>/kick</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  if (isOwner(target) || (botInfo && target.id === botInfo.id)) return bot.sendMessage(msg.chat.id, '😎 Inhe kick nahi kiya ja sakta!');

  try {
    await bot.banChatMember(msg.chat.id, target.id);
    await bot.unbanChatMember(msg.chat.id, target.id);
    bot.sendMessage(msg.chat.id, `👢 <b>${escapeHTML(target.first_name)}</b> ko group se kick kar diya gaya!`, { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Kick failed: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/mute(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins ye command use kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ User ke message par reply karke <code>/mute</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  if (isOwner(target) || (botInfo && target.id === botInfo.id)) return bot.sendMessage(msg.chat.id, '😎 Inhe mute nahi kar sakti!');

  try {
    await bot.restrictChatMember(msg.chat.id, target.id, {
      permissions: { can_send_messages: false }
    });
    bot.sendMessage(msg.chat.id, `🔇 <b>${escapeHTML(target.first_name)}</b> ko mute kar diya gaya hai! Ab ye message nahi bhej payenge.`, { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Mute error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/unmute(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins ye command use kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ User ke message par reply karke <code>/unmute</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  try {
    await bot.restrictChatMember(msg.chat.id, target.id, {
      permissions: {
        can_send_messages: true,
        can_send_audios: true,
        can_send_documents: true,
        can_send_photos: true,
        can_send_videos: true,
        can_send_other_messages: true,
        can_add_web_page_previews: true
      }
    });
    bot.sendMessage(msg.chat.id, `🔊 <b>${escapeHTML(target.first_name)}</b> ko unmute kar diya gaya hai!`, { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Unmute error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/promote(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins kisi ko promote kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Jisko Admin banana hai uske message par reply karke <code>/promote</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  try {
    await bot.promoteChatMember(msg.chat.id, target.id, {
      can_manage_chat: true,
      can_delete_messages: true,
      can_manage_video_chats: true,
      can_restrict_members: true,
      can_invite_users: true,
      can_pin_messages: true
    });
    bot.sendMessage(
      msg.chat.id,
      `👑 <b>CONGRATULATIONS!</b> 🦢\n\n<b>${escapeHTML(target.first_name)}</b> ko ab is group ka <b>VIP Admin</b> bana diya gaya hai! 🎉`,
      { parse_mode: 'HTML' }
    );
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Promote error (Check karein ki bot ke paas 'Add New Admins' permission ho): ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/demote(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return bot.sendMessage(msg.chat.id, '⚠️ Ye command sirf Groups mein chalta hai!');
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins ye command use kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Admin ke message par reply karke <code>/demote</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  if (isOwner(target)) return bot.sendMessage(msg.chat.id, '😎 Mere Boss ko demote nahi kar sakti!');

  try {
    await bot.promoteChatMember(msg.chat.id, target.id, {
      can_manage_chat: false,
      can_delete_messages: false,
      can_manage_video_chats: false,
      can_restrict_members: false,
      can_invite_users: false,
      can_pin_messages: false
    });
    bot.sendMessage(msg.chat.id, `📉 <b>${escapeHTML(target.first_name)}</b> ko Admin se hata kar normal Member bana diya gaya hai.`, { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Demote error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/pin(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return;
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins message pin kar sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ Kisi message par reply karke <code>/pin</code> likho!', { parse_mode: 'HTML' });

  try {
    await bot.pinChatMessage(msg.chat.id, msg.reply_to_message.message_id);
    bot.sendMessage(msg.chat.id, '📌 Message successfully pin ho gaya!');
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Pin error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/unpin(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return;
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins unpin kar sakte hain!');

  try {
    if (msg.reply_to_message) {
      await bot.unpinChatMessage(msg.chat.id, { message_id: msg.reply_to_message.message_id });
    } else {
      await bot.unpinChatMessage(msg.chat.id);
    }
    bot.sendMessage(msg.chat.id, '📍 Message unpin kar diya gaya!');
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Unpin error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/warn(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return;
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins warning de sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ User ke message par reply karke <code>/warn</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  if (isOwner(target) || (botInfo && target.id === botInfo.id)) return bot.sendMessage(msg.chat.id, '😎 Inhe warning nahi di ja sakti!');

  const key = `${msg.chat.id}_${target.id}`;
  const currentWarns = (userWarnings.get(key) || 0) + 1;
  userWarnings.set(key, currentWarns);

  if (currentWarns >= 3) {
    try {
      await bot.restrictChatMember(msg.chat.id, target.id, { permissions: { can_send_messages: false } });
      userWarnings.delete(key);
      bot.sendMessage(msg.chat.id, `🚨 <b>3/3 WARNINGS COMPLETE!</b>\n<b>${escapeHTML(target.first_name)}</b> ko auto-mute kar diya gaya hai! 🔇`, { parse_mode: 'HTML' });
    } catch (err) {
      bot.sendMessage(msg.chat.id, `⚠️ 3 Warnings ho gayi par mute nahi kar payi: ${escapeHTML(err.message)}`);
    }
  } else {
    bot.sendMessage(msg.chat.id, `⚠️ <b>Warning (${currentWarns}/3)</b> for <b>${escapeHTML(target.first_name)}</b>!\n3 warnings par auto-mute ho jaoge.`, { parse_mode: 'HTML' });
  }
});

bot.onText(/^\/unwarn(?:@\w+)?$/, async (msg) => {
  if (!isGroupChat(msg)) return;
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins warnings hata sakte hain!');
  if (!msg.reply_to_message) return bot.sendMessage(msg.chat.id, '⚠️ User ke message par reply karke <code>/unwarn</code> likho!', { parse_mode: 'HTML' });

  const target = msg.reply_to_message.from;
  userWarnings.delete(`${msg.chat.id}_${target.id}`);
  bot.sendMessage(msg.chat.id, `✅ <b>${escapeHTML(target.first_name)}</b> ki saari warnings reset kar di gayi hain!`, { parse_mode: 'HTML' });
});

bot.onText(/^\/rules(?:@\w+)?$/, (msg) => {
  const cfg = getGroupConfig(msg.chat.id);
  bot.sendMessage(msg.chat.id, `📜 <b>GROUP VIP RULES</b> 🦢\n━━━━━━━━━━━━━━━━━━━━\n${cfg.rules}`, { parse_mode: 'HTML' });
});

bot.onText(/^\/antilink(?:@\w+)?(?:\s+(on|off))?$/i, async (msg, match) => {
  if (!isGroupChat(msg)) return;
  if (!(await isAdminOrOwner(msg.chat.id, msg.from))) return bot.sendMessage(msg.chat.id, '❌ Sirf Admins Anti-Link change kar sakte hain!');

  const cfg = getGroupConfig(msg.chat.id);
  const mode = match[1] ? match[1].toLowerCase() : null;
  if (!mode) {
    return bot.sendMessage(msg.chat.id, `🛡️ Anti-Link abhi <b>${cfg.antiLink ? 'ON' : 'OFF'}</b> hai.\nBadalne ke liye likho: <code>/antilink on</code> ya <code>/antilink off</code>`, { parse_mode: 'HTML' });
  }
  cfg.antiLink = mode === 'on';
  bot.sendMessage(msg.chat.id, `🛡️ Anti-Link Protection ab <b>${cfg.antiLink ? 'ON ✅' : 'OFF ❌'}</b> kar diya gaya hai!`, { parse_mode: 'HTML' });
});

// ==========================================
// 4. LIVE VC MUSIC & VIDEO PLAYER
// ==========================================
function getQueue(chatId) {
  if (!musicQueues.has(chatId)) {
    musicQueues.set(chatId, { playing: false, paused: false, songs: [] });
  }
  return musicQueues.get(chatId);
}

function getPlayerKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '⏸️ PAUSE', callback_data: 'music_pause' },
        { text: '▶️ RESUME', callback_data: 'music_resume' },
        { text: '⏭️ SKIP', callback_data: 'music_skip' }
      ],
      [
        { text: '📋 QUEUE', callback_data: 'music_queue' },
        { text: '⏹️ STOP', callback_data: 'music_stop' }
      ]
    ]
  };
}

async function startStreamInVC(chatId, songItem, statusMessageId = null) {
  let inviteLink = null;
  try {
    inviteLink = await bot.exportChatInviteLink(chatId);
  } catch {}

  const res = await callVcBridge('/play', {
    chat_id: chatId,
    query: songItem.url || songItem.query,
    is_video: songItem.isVideo,
    invite_link: inviteLink
  });

  const info = res.data;
  songItem.title = info.title || songItem.title;
  songItem.url = info.webpage_url || songItem.url;
  songItem.duration = info.duration || 'Auto';

  const modeLabel = songItem.isVideo ? '🎬 LIVE VC VIDEO PLAYER' : '🎵 LIVE VC AUDIO PLAYER';
  const playerCard =
    `${modeLabel} 🦢\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🎶 <b>Now Streaming:</b> ${escapeHTML(songItem.title)}\n` +
    `⏱️ <b>Duration:</b> <code>${escapeHTML(songItem.duration)}</code>\n` +
    `🙋 <b>Requested By:</b> ${escapeHTML(songItem.requestedBy)}\n` +
    `🔗 <b>YouTube:</b> <a href="${songItem.url}">Open Link</a>\n` +
    `━━━━━━━━━━━━━━━━━━━━\n` +
    `🎧 <i>Assistant ne Group Voice Chat join kar liya hai!</i>`;

  if (statusMessageId) {
    await bot.editMessageText(playerCard, {
      chat_id: chatId,
      message_id: statusMessageId,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      reply_markup: getPlayerKeyboard()
    });
  } else {
    await bot.sendMessage(chatId, playerCard, {
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      reply_markup: getPlayerKeyboard()
    });
  }
}

async function handlePlayCommand(msg, query, isVideo = false) {
  const chatId = msg.chat.id;
  if (!isGroupChat(msg)) {
    return bot.sendMessage(chatId, '⚠️ <code>/play</code> aur <code>/vplay</code> sirf Telegram Groups ke Voice Chat (VC) mein kaam karte hain!', { parse_mode: 'HTML' });
  }

  if (!query) {
    const cmd = isVideo ? '/vplay' : '/play';
    return bot.sendMessage(
      chatId,
      `🎵 <b>Kaunsa gaana bajana hai?</b>\nAise likho: <code>${cmd} Kesariya Arijit Singh</code> ya YouTube link paste karo!`,
      { parse_mode: 'HTML' }
    );
  }

  const searchingMsg = await bot.sendMessage(
    chatId,
    `🔎 <b>${escapeHTML(query)}</b> search karke VC mein connect kar rahi hoon...`,
    { parse_mode: 'HTML' }
  );

  const queue = getQueue(chatId);

  if (queue.playing) {
    try {
      const searchRes = await callVcBridge('/search', { query, is_video: isVideo });
      const info = searchRes.data;
      const songItem = {
        query,
        title: info.title || query,
        url: info.webpage_url || query,
        duration: info.duration || 'Auto',
        isVideo,
        requestedBy: msg.from.first_name || 'Member'
      };
      queue.songs.push(songItem);

      return bot.editMessageText(
        `➕ <b>ADDED TO QUEUE (#${queue.songs.length})</b> 🦢\n\n` +
        `🎶 <b>Track:</b> ${escapeHTML(songItem.title)}\n` +
        `⏱️ <b>Duration:</b> <code>${escapeHTML(songItem.duration)}</code>\n` +
        `📺 <b>Mode:</b> ${isVideo ? 'Video Screen Share' : 'Audio VC'}\n` +
        `🙋 <b>Requested By:</b> ${escapeHTML(songItem.requestedBy)}`,
        { chat_id: chatId, message_id: searchingMsg.message_id, parse_mode: 'HTML' }
      );
    } catch (err) {
      return bot.editMessageText(`❌ Search Error: ${escapeHTML(err.message)}`, {
        chat_id: chatId,
        message_id: searchingMsg.message_id,
        parse_mode: 'HTML'
      });
    }
  }

  const songItem = {
    query,
    title: query,
    url: query.startsWith('http') ? query : null,
    duration: 'Auto',
    isVideo,
    requestedBy: msg.from.first_name || 'Member'
  };

  queue.songs.push(songItem);
  queue.playing = true;
  queue.paused = false;

  try {
    await startStreamInVC(chatId, songItem, searchingMsg.message_id);
  } catch (err) {
    queue.songs.shift();
    if (queue.songs.length === 0) queue.playing = false;
    await bot.editMessageText(`❌ <b>VC Stream Error:</b>\n${escapeHTML(err.message)}`, {
      chat_id: chatId,
      message_id: searchingMsg.message_id,
      parse_mode: 'HTML'
    });
  }
}

bot.onText(/^\/play(?:@\w+)?(?:\s+(.+))?$/, (msg, match) => {
  handlePlayCommand(msg, match[1] ? match[1].trim() : null, false);
});

bot.onText(/^\/vplay(?:@\w+)?(?:\s+(.+))?$/, (msg, match) => {
  handlePlayCommand(msg, match[1] ? match[1].trim() : null, true);
});

bot.onText(/^\/pause(?:@\w+)?$/, async (msg) => {
  const q = getQueue(msg.chat.id);
  if (!q.playing) return bot.sendMessage(msg.chat.id, '❌ Abhi koi gaana nahi chal raha hai!');
  try {
    await callVcBridge('/pause', { chat_id: msg.chat.id });
    q.paused = true;
    bot.sendMessage(msg.chat.id, '⏸️ VC Stream <b>Pause</b> kar di gayi hai.', { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Pause error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/resume(?:@\w+)?$/, async (msg) => {
  const q = getQueue(msg.chat.id);
  if (!q.playing) return bot.sendMessage(msg.chat.id, '❌ Abhi koi gaana nahi chal raha hai!');
  try {
    await callVcBridge('/resume', { chat_id: msg.chat.id });
    q.paused = false;
    bot.sendMessage(msg.chat.id, '▶️ VC Stream phir se <b>Resume</b> ho gayi hai!', { parse_mode: 'HTML' });
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Resume error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/skip(?:@\w+)?$/, async (msg) => {
  const q = getQueue(msg.chat.id);
  if (!q.playing || q.songs.length === 0) return bot.sendMessage(msg.chat.id, '❌ Queue mein koi gaana nahi hai!');
  q.songs.shift();

  if (q.songs.length === 0) {
    q.playing = false;
    try { await callVcBridge('/stop', { chat_id: msg.chat.id }); } catch {}
    return bot.sendMessage(msg.chat.id, '⏭️ Gaana skip ho gaya. Queue khaali hone ki wajah se Assistant ne VC chhod diya!');
  }

  const next = q.songs[0];
  try {
    await startStreamInVC(msg.chat.id, next);
  } catch (err) {
    bot.sendMessage(msg.chat.id, `❌ Next song error: ${escapeHTML(err.message)}`);
  }
});

bot.onText(/^\/stop(?:@\w+)?$/, async (msg) => {
  const q = getQueue(msg.chat.id);
  q.songs = [];
  q.playing = false;
  q.paused = false;
  try {
    await callVcBridge('/stop', { chat_id: msg.chat.id });
  } catch {}
  bot.sendMessage(msg.chat.id, '⏹️ VC Music band kar diya, queue clear ho gayi aur Assistant ne call leave kar di! 🦢');
});

bot.onText(/^\/queue(?:@\w+)?$/, (msg) => {
  const q = getQueue(msg.chat.id);
  if (!q.songs.length) return bot.sendMessage(msg.chat.id, '📋 Abhi queue bilkul khaali hai!');
  const list = q.songs
    .map((s, i) => `${i === 0 ? '▶️' : `${i + 1}.`} <b>${escapeHTML(s.title)}</b> [${s.duration}] (${s.isVideo ? 'Video' : 'Audio'})`)
    .join('\n');
  bot.sendMessage(msg.chat.id, `📋 <b>CURRENT MUSIC QUEUE</b> 🦢\n\n${list}`, { parse_mode: 'HTML' });
});

// ==========================================
// 5. INLINE CALLBACK BUTTONS
// ==========================================
bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const messageId = query.message.message_id;
  const data = query.data;
  const botUsername = botInfo ? botInfo.username : 'MissLoveMusicBot';

  try {
    if (data === 'help_admin') {
      await bot.editMessageText(
        `🛡️ <b>ADMIN &amp; PROTECTION COMMANDS</b> 🦢\n\n` +
        `• <code>/ban</code> &amp; <code>/unban</code> (Reply to user)\n` +
        `• <code>/mute</code> &amp; <code>/unmute</code> (Reply to user)\n` +
        `• <code>/kick</code> (Kick user)\n` +
        `• <code>/promote</code> &amp; <code>/demote</code> (Make/Remove Admin)\n` +
        `• <code>/pin</code> &amp; <code>/unpin</code> (Pin messages)\n` +
        `• <code>/warn</code> &amp; <code>/unwarn</code> (3 warns = Auto Mute)\n` +
        `• <code>/antilink on/off</code> &amp; <code>/rules</code>`,
        {
          chat_id: chatId,
          message_id: messageId,
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard: [[{ text: '🔙 BACK', callback_data: 'back_home' }]] }
        }
      );
    } else if (data === 'help_music') {
      await bot.editMessageText(
        `🎵 <b>LIVE VC MUSIC &amp; VIDEO COMMANDS</b> 🦢\n\n` +
        `• <code>/play &lt;song name / yt link&gt;</code> — Live Audio VC\n` +
        `• <code>/vplay &lt;song name / yt link&gt;</code> — Live Video Screen Share\n` +
        `• <code>/pause</code> — Pause stream\n` +
        `• <code>/resume</code> — Resume stream\n` +
        `• <code>/skip</code> — Next song\n` +
        `• <code>/queue</code> — Song list\n` +
        `• <code>/stop</code> — Stop player &amp; leave VC`,
        {
          chat_id: chatId,
          message_id: messageId,
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard: [[{ text: '🔙 BACK', callback_data: 'back_home' }]] }
        }
      );
    } else if (data === 'help_utils') {
      await bot.editMessageText(
        `💎 <b>VIP UTILITIES &amp; AI</b> 🦢\n\n` +
        `• <code>/weather &lt;city&gt;</code> — Live weather\n` +
        `• <code>/id</code> — User &amp; Chat ID\n` +
        `• <code>/info</code> — VIP Profile Card\n` +
        `• <code>/ping</code>, <code>/time</code>, <code>/date</code>\n` +
        `• <b>AI Chat:</b> DM mein likho ya GC mein <code>@${botUsername}</code> tag karo!`,
        {
          chat_id: chatId,
          message_id: messageId,
          parse_mode: 'HTML',
          reply_markup: { inline_keyboard: [[{ text: '🔙 BACK', callback_data: 'back_home' }]] }
        }
      );
    } else if (data === 'owner_info') {
      await bot.answerCallbackQuery(query.id, {
        text: `👑 Owner: Mohit (${ownerUsername})`,
        show_alert: true
      });
    } else if (data === 'back_home') {
      await bot.editMessageText(
        `🎀 <b>MISS LOVE X MUSIC (VIP v3.6)</b> 🦢\n\nNeeche se category chuno 👇`,
        {
          chat_id: chatId,
          message_id: messageId,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [{ text: '➕ ADD ME TO YOUR GROUP ➕', url: `https://t.me/${botUsername}?startgroup=true` }],
              [
                { text: '🛡️ ADMIN COMMANDS', callback_data: 'help_admin' },
                { text: '🎵 MUSIC COMMANDS', callback_data: 'help_music' }
              ],
              [
                { text: '💎 UTILITIES & AI', callback_data: 'help_utils' },
                { text: '👑 MY OWNER', callback_data: 'owner_info' }
              ]
            ]
          }
        }
      );
    } else if (data.startsWith('music_')) {
      const q = getQueue(chatId);
      if (data === 'music_pause') {
        await callVcBridge('/pause', { chat_id: chatId });
        q.paused = true;
        await bot.answerCallbackQuery(query.id, { text: '⏸️ VC Stream Paused!' });
      } else if (data === 'music_resume') {
        await callVcBridge('/resume', { chat_id: chatId });
        q.paused = false;
        await bot.answerCallbackQuery(query.id, { text: '▶️ VC Stream Resumed!' });
      } else if (data === 'music_skip') {
        q.songs.shift();
        if (q.songs.length === 0) {
          q.playing = false;
          try { await callVcBridge('/stop', { chat_id: chatId }); } catch {}
          await bot.answerCallbackQuery(query.id, { text: '⏭️ Skipped! Queue empty.' });
        } else {
          await bot.answerCallbackQuery(query.id, { text: '⏭️ Playing next song...' });
          await startStreamInVC(chatId, q.songs[0]);
        }
      } else if (data === 'music_queue') {
        await bot.answerCallbackQuery(query.id, { text: `📋 Songs in queue: ${q.songs.length}`, show_alert: true });
      } else if (data === 'music_stop') {
        q.songs = [];
        q.playing = false;
        q.paused = false;
        try { await callVcBridge('/stop', { chat_id: chatId }); } catch {}
        await bot.answerCallbackQuery(query.id, { text: '⏹️ VC Stopped & Left Call!' });
      }
    }
  } catch (err) {
    await bot.answerCallbackQuery(query.id, { text: `⚠️ ${err.message.slice(0, 150)}`, show_alert: true }).catch(() => {});
  }
});

// ==========================================
// 6. GROUP WELCOME & GOODBYE EVENTS
// ==========================================
bot.on('new_chat_members', (msg) => {
  const chatId = msg.chat.id;
  msg.new_chat_members.forEach((member) => {
    if (botInfo && member.id === botInfo.id) {
      bot.sendMessage(
        chatId,
        `🎀 <b>MISS LOVE X MUSIC (VIP v3.6)</b> group mein aa gayi hai! 🦢\nMujhe Full Admin bana do taaki main Ban, Mute, Anti-Link aur Live VC Music sab sambhal sakoon ✨\n\nSaare commands dekhne ke liye <code>/help</code> likho!`,
        { parse_mode: 'HTML' }
      );
    } else {
      bot.sendMessage(
        chatId,
        `🦢 <b>VIP WELCOME ${escapeHTML(member.first_name)}!</b> 🎀\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `💖 <b>Group:</b> ${escapeHTML(msg.chat.title)}\n` +
        `🆔 <b>Your ID:</b> <code>${member.id}</code>\n` +
        `📜 Rules padhne ke liye <code>/rules</code> likhein!\n` +
        `━━━━━━━━━━━━━━━━━━━━`,
        { parse_mode: 'HTML' }
      );
    }
  });
});

bot.on('left_chat_member', (msg) => {
  const member = msg.left_chat_member;
  if (botInfo && member.id === botInfo.id) return;
  bot.sendMessage(
    msg.chat.id,
    `👋 <b>${escapeHTML(member.first_name)}</b> group chhod kar chale gaye. Bye bye! 🦢`,
    { parse_mode: 'HTML' }
  );
});

// ==========================================
// 7. AUTO-PROTECTION (ANTI-LINK & FLOOD) + SMART AI CHAT
// ==========================================
bot.on('message', async (msg) => {
  if (!msg.from || msg.from.is_bot) return;

  if (isGroupChat(msg) && msg.text && !msg.text.startsWith('/')) {
    const adminCheck = await isAdminOrOwner(msg.chat.id, msg.from);
    if (!adminCheck) {
      const cfg = getGroupConfig(msg.chat.id);

      const hasLink = /(https?:\/\/|t\.me\/|www\.)/i.test(msg.text);
      if (cfg.antiLink && hasLink) {
        try {
          await bot.deleteMessage(msg.chat.id, msg.message_id);
          return bot.sendMessage(
            msg.chat.id,
            `🚫 <b>${escapeHTML(msg.from.first_name)}</b>, is group mein links bhejna allowed nahi hai!`,
            { parse_mode: 'HTML' }
          );
        } catch {}
      }

      const fKey = `${msg.chat.id}_${msg.from.id}`;
      const now = Date.now();
      const timestamps = (floodTracker.get(fKey) || []).filter((t) => now - t < 6000);
      timestamps.push(now);
      floodTracker.set(fKey, timestamps);

      if (timestamps.length >= 6) {
        floodTracker.delete(fKey);
        try {
          await bot.restrictChatMember(msg.chat.id, msg.from.id, { permissions: { can_send_messages: false } });
          return bot.sendMessage(
            msg.chat.id,
            `🚨 <b>ANTI-FLOOD TRIGGERED!</b>\n<b>${escapeHTML(msg.from.first_name)}</b> ko spam/flood karne par mute kar diya gaya hai! 🔇`,
            { parse_mode: 'HTML' }
          );
        } catch {}
      }
    }
  }

  if (!msg.text || msg.text.startsWith('/') || !ai) return;

  const chatType = msg.chat.type;
  const botUsername = botInfo ? `@${botInfo.username}` : '@MissLoveMusicBot';

  if (chatType === 'group' || chatType === 'supergroup') {
    const isMentioned = msg.text.toLowerCase().includes(botUsername.toLowerCase());
    const isReplyToBot =
      msg.reply_to_message &&
      botInfo &&
      msg.reply_to_message.from.id === botInfo.id;

    if (!isMentioned && !isReplyToBot) return;
  }

  try {
    await bot.sendChatAction(msg.chat.id, 'typing');

    const userPrompt = msg.text.replace(new RegExp(botUsername, 'gi'), '').trim();
    const senderName = msg.from.first_name || 'Dost';
    const ownerTag = isOwner(msg.from) ? ' (Ye tumhare Boss/Owner Mohit hain, inse pyaar aur respect se baat karna)' : '';

    const systemInstruction =
      `Tumhara naam MISS LOVE X MUSIC hai. Tum ek cute, funny, friendly aur thodi si sassy/attitude wali Indian AI ladki ho. ` +
      `Tumhara owner Mohit (${ownerUsername}) hai. ` +
      `User ka naam ${senderName} hai${ownerTag}. ` +
      `User jis language (Hindi, English, ya Hinglish) mein baat kare, usi mein chhota, natural aur entertaining reply do (max 2-3 lines).`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: userPrompt || 'Hello!',
      config: { systemInstruction }
    });

    if (response && response.text) {
      await bot.sendMessage(msg.chat.id, response.text, {
        reply_to_message_id: msg.message_id
      });
    }
  } catch (err) {
    console.error('❌ Gemini AI Error:', err.message);
  }
});

// ==========================================
// 8. POLLING ERROR HANDLING & CLEANUP
// ==========================================
bot.on('polling_error', (error) => {
  console.error('⚠️ Polling Error:', error.code, error.message);
});

process.on('SIGINT', () => {
  if (vcBridgeProcess) vcBridgeProcess.kill();
  process.exit();
});

process.on('exit', () => {
  if (vcBridgeProcess) vcBridgeProcess.kill();
});