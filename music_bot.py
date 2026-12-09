import os
import re
import time
import random
import asyncio
from datetime import datetime
import aiohttp
import yt_dlp
from dotenv import load_dotenv

from pyrogram import Client, filters, enums, idle
from pyrogram.types import (
    Message,
    ChatPermissions,
    ChatPrivileges,
    InlineKeyboardMarkup,
    InlineKeyboardButton,
)
from pyrogram.errors import UserAlreadyParticipant, InviteHashExpired

from pytgcalls import PyTgCalls, filters as fl
from pytgcalls.types import MediaStream, Update

load_dotenv()

API_ID = int(os.getenv("API_ID"))
API_HASH = os.getenv("API_HASH")
BOT_TOKEN = os.getenv("BOT_TOKEN")
SESSION_STRING = os.getenv("SESSION_STRING")
OWNER_USERNAME = os.getenv("OWNER_USERNAME", "MOHIT_OWNEER")

# Clients Initialization (in_memory=True taaki purani .session files se conflict na ho)
bot = Client(
    "MissLoveBot",
    api_id=API_ID,
    api_hash=API_HASH,
    bot_token=BOT_TOKEN,
    in_memory=True,
)
assistant = Client(
    "MissLoveAssistant",
    api_id=API_ID,
    api_hash=API_HASH,
    session_string=SESSION_STRING,
    in_memory=True,
)
call_py = PyTgCalls(assistant)

START_TIME = time.time()
queues = {}  # {chat_id: [{"title": str, "url": str, "by": str}]}

HELP_TEXT = (
    "👑 **MISS LOVE X MUSIC — VIP COMMANDS** 👑\n\n"
    "🎶 **VC Music Player:**\n"
    "• `/play <song>` — Gaana chalayein\n"
    "• `/pause` | `/resume` | `/skip` | `/stop` | `/queue`\n\n"
    "🛡️ **Group Moderation:**\n"
    "• `/ban` | `/unban` | `/kick` | `/mute` | `/unmute`\n"
    "• `/promote` | `/demote` | `/pin`\n\n"
    "✨ **Fun & VIP Utilities:**\n"
    "• `/owner` | `/ping` | `/shayari` | `/love` | `/time` | `/weather <city>`"
)

# --- HELPER FUNCTIONS ---

def get_youtube_audio(query: str):
    ydl_opts = {
        "format": "bestaudio/best",
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "default_search": "ytsearch1",
    }
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(query, download=False)
        if "entries" in info:
            info = info["entries"][0]
        return info["url"], info.get("title", "Unknown Track"), info.get("duration", 0)

async def is_admin(client: Client, chat_id: int, user_id: int) -> bool:
    try:
        member = await client.get_chat_member(chat_id, user_id)
        return member.status in [
            enums.ChatMemberStatus.ADMINISTRATOR,
            enums.ChatMemberStatus.OWNER,
        ]
    except Exception:
        return False

async def ensure_assistant_in_chat(chat_id: int):
    me = await assistant.get_me()
    try:
        member = await bot.get_chat_member(chat_id, me.id)
        if member.status in [enums.ChatMemberStatus.BANNED, enums.ChatMemberStatus.LEFT]:
            raise Exception("Assistant group mein nahi hai")
    except Exception:
        try:
            invite_link = await bot.export_chat_invite_link(chat_id)
            await assistant.join_chat(invite_link)
            await asyncio.sleep(1.5)
        except UserAlreadyParticipant:
            pass
        except InviteHashExpired:
            raise Exception("Group invite link expire ho gaya hai, bot ko 'Invite Users' permission dein.")

async def play_next(chat_id: int):
    if chat_id in queues and len(queues[chat_id]) > 0:
        queues[chat_id].pop(0)
        if len(queues[chat_id]) > 0:
            next_song = queues[chat_id][0]
            await call_py.play(chat_id, MediaStream(next_song["url"]))
            await bot.send_message(
                chat_id,
                f"🎶 **Next VIP Track Playing:**\n"
                f"✨ **{next_song['title']}**\n"
                f"👑 **Requested by:** {next_song['by']}",
            )
        else:
            try:
                await call_py.leave_call(chat_id)
            except Exception:
                pass
            await bot.send_message(
                chat_id,
                "🥀 **Queue khatam ho gayi hai, main VC se ja rahi hoon... Bye jaan!** 💕",
            )

@call_py.on_update(fl.stream_end())
async def on_stream_end_handler(_, update: Update):
    await play_next(update.chat_id)

# --- 1. ROYAL VIP WELCOME & GOODBYE CARD ---

@bot.on_message(filters.new_chat_members)
async def royal_welcome(_, message: Message):
    for member in message.new_chat_members:
        if member.is_bot:
            continue
        card = (
            f"╔══════════════════════╗\n"
            f"   👑 **ROYAL VIP WELCOME** 👑\n"
            f"╚══════════════════════╝\n\n"
            f"✨ **Swagat hai:** {member.mention} 💖\n"
            f"🏰 **Group:** **{message.chat.title}**\n"
            f"🆔 **User ID:** `{member.id}`\n\n"
            f"🌹 *Aapke aane se mehfil mein chaar chaand lag gaye! Rules follow karein aur music enjoy karein.* 🎶"
        )
        await message.reply_text(card)

@bot.on_message(filters.left_chat_member)
async def royal_goodbye(_, message: Message):
    member = message.left_chat_member
    if member and not member.is_bot:
        card = (
            f"╔══════════════════════╗\n"
            f"   🥀 **ROYAL VIP GOODBYE** 🥀\n"
            f"╚══════════════════════╝\n\n"
            f"💔 **Alvida:** {member.mention}\n"
            f"✨ *Hum aapki kami hamesha mehsoos karenge. Phir milenge!* 💕"
        )
        await message.reply_text(card)

# --- 2. VC MUSIC PLAYER COMMANDS ---

@bot.on_message(filters.command("play") & filters.group)
async def play_music(_, message: Message):
    if len(message.command) < 2:
        return await message.reply_text("💕 **Gaane ka naam likho jaan!**\nExample: `/play Kesariya`")

    query = message.text.split(None, 1)[1]
    msg = await message.reply_text("🔍 **VIP Audio dhundh rahi hoon...** ✨")
    chat_id = message.chat.id

    try:
        await ensure_assistant_in_chat(chat_id)
        audio_url, title, duration = await asyncio.to_thread(get_youtube_audio, query)
        requester = message.from_user.mention if message.from_user else "VIP User"

        if chat_id not in queues:
            queues[chat_id] = []

        queues[chat_id].append({"title": title, "url": audio_url, "by": requester})

        if len(queues[chat_id]) == 1:
            await call_py.play(chat_id, MediaStream(audio_url))
            mins = int(duration) // 60 if duration else 0
            secs = int(duration) % 60 if duration else 0
            await msg.edit_text(
                f"🎧 **MISS LOVE X MUSIC — LIVE** 🎶\n\n"
                f"🎵 **Track:** `{title}`\n"
                f"⏱ **Duration:** `{mins}:{secs:02d}`\n"
                f"💖 **Requested By:** {requester}"
            )
        else:
            pos = len(queues[chat_id]) - 1
            await msg.edit_text(
                f"➕ **Queue mein add ho gaya (#{pos}):**\n🎵 `{title}`\n💖 **By:** {requester}"
            )
    except Exception as e:
        if chat_id in queues and len(queues[chat_id]) == 1:
            queues[chat_id].clear()
        await msg.edit_text(
            f"⚠️ **Error:** `{str(e)}`\n*(Check karein ki Group ka Voice Chat ON hai aur Bot Admin hai)*"
        )

@bot.on_message(filters.command("pause") & filters.group)
async def pause_music(_, message: Message):
    try:
        await call_py.pause(message.chat.id)
        await message.reply_text("⏸ **Music pause kar diya gaya hai!** 💕")
    except Exception as e:
        await message.reply_text(f"⚠️ `{e}`")

@bot.on_message(filters.command("resume") & filters.group)
async def resume_music(_, message: Message):
    try:
        await call_py.resume(message.chat.id)
        await message.reply_text("▶️ **Music phir se shuru ho gaya hai!** 🎶")
    except Exception as e:
        await message.reply_text(f"⚠️ `{e}`")

@bot.on_message(filters.command("skip") & filters.group)
async def skip_music(_, message: Message):
    await message.reply_text("⏭ **Agla gaana laga rahi hoon...** ✨")
    await play_next(message.chat.id)

@bot.on_message(filters.command("stop") & filters.group)
async def stop_music(_, message: Message):
    chat_id = message.chat.id
    queues[chat_id] = []
    try:
        await call_py.leave_call(chat_id)
    except Exception:
        pass
    await message.reply_text("⏹ **Music band kar diya aur VC se bahar aa gayi!** 🥀")

@bot.on_message(filters.command("queue") & filters.group)
async def show_queue(_, message: Message):
    chat_id = message.chat.id
    if chat_id not in queues or not queues[chat_id]:
        return await message.reply_text("📭 **Abhi queue bilkul khaali hai jaan!** 💕")
    text = "📜 **VIP MUSIC QUEUE:**\n\n"
    for idx, item in enumerate(queues[chat_id]):
        status = "▶️ **Playing:**" if idx == 0 else f"**{idx}.**"
        text += f"{status} `{item['title']}` — {item['by']}\n"
    await message.reply_text(text)

# --- 3. GROUP ADMIN MODERATION ---

async def get_target_user(message: Message):
    if message.reply_to_message and message.reply_to_message.from_user:
        return message.reply_to_message.from_user
    if len(message.command) > 1:
        return await bot.get_users(message.command[1])
    return None

@bot.on_message(
    filters.command(["ban", "unban", "kick", "mute", "unmute", "promote", "demote", "pin"])
    & filters.group
)
async def admin_actions(_, message: Message):
    if not message.from_user or not await is_admin(bot, message.chat.id, message.from_user.id):
        return await message.reply_text("🚫 **Sirf Group Admins hi ye VIP command chala sakte hain!** 👑")

    cmd = message.command[0].lower()
    chat_id = message.chat.id

    if cmd == "pin":
        if not message.reply_to_message:
            return await message.reply_text("📌 Kisi message ko reply karke `/pin` likhein!")
        await message.reply_to_message.pin()
        return await message.reply_text("📌 **Message VIP notice board par pin ho gaya!** ✨")

    target = await get_target_user(message)
    if not target:
        return await message.reply_text(f"👤 Kisi user ko reply karein ya username dein (`/{cmd} @user`)!")

    try:
        if cmd == "ban":
            await bot.ban_chat_member(chat_id, target.id)
            await message.reply_text(f"🔨 {target.mention} **ko group se Ban kar diya gaya!**")
        elif cmd == "unban":
            await bot.unban_chat_member(chat_id, target.id)
            await message.reply_text(f"🕊 {target.mention} **ko Unban kar diya gaya hai!**")
        elif cmd == "kick":
            await bot.ban_chat_member(chat_id, target.id)
            await bot.unban_chat_member(chat_id, target.id)
            await message.reply_text(f"👢 {target.mention} **ko group se Kick kar diya gaya!**")
        elif cmd == "mute":
            await bot.restrict_chat_member(chat_id, target.id, ChatPermissions())
            await message.reply_text(f"🔇 {target.mention} **ko Mute kar diya gaya hai!**")
        elif cmd == "unmute":
            await bot.restrict_chat_member(
                chat_id,
                target.id,
                ChatPermissions(
                    can_send_messages=True,
                    can_send_media_messages=True,
                    can_send_other_messages=True,
                ),
            )
            await message.reply_text(f"🔊 {target.mention} **ab phir se bol sakte hain (Unmuted)!**")
        elif cmd == "promote":
            await bot.promote_chat_member(
                chat_id,
                target.id,
                privileges=ChatPrivileges(
                    can_manage_chat=True,
                    can_delete_messages=True,
                    can_invite_users=True,
                    can_manage_video_chats=True,
                ),
            )
            await message.reply_text(f"👑 {target.mention} **ko VIP Admin bana diya gaya hai!**")
        elif cmd == "demote":
            await bot.promote_chat_member(
                chat_id,
                target.id,
                privileges=ChatPrivileges(
                    can_manage_chat=False,
                    can_delete_messages=False,
                    can_invite_users=False,
                    can_manage_video_chats=False,
                ),
            )
            await message.reply_text(f"📉 {target.mention} **se Admin rights wapas le liye gaye!**")
    except Exception as e:
        await message.reply_text(f"❌ **Admin Action Failed:** `{e}`")

# --- 4. FUN & UTILITY COMMANDS ---

@bot.on_message(filters.command("start"))
async def start_cmd(_, message: Message):
    btns = InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("👑 Owner", url=f"https://t.me/{OWNER_USERNAME}"),
                InlineKeyboardButton("📜 Help Menu", callback_data="help_menu"),
            ]
        ]
    )
    user_mention = message.from_user.mention if message.from_user else "Jaan"
    await message.reply_text(
        f"💖 **Namaste {user_mention}!** ✨\n\n"
        f"Main hoon **MISS LOVE X MUSIC** (`@MissLoveMusicBot`) — aapke group ki sabse pyaari VIP Music aur Management Queen! 👑🎶\n\n"
        f"Commands dekhne ke liye `/help` dabayein. 💕",
        reply_markup=btns,
    )

@bot.on_callback_query(filters.regex("help_menu"))
async def help_cb(_, query):
    await query.message.edit_text(HELP_TEXT)

@bot.on_message(filters.command("help"))
async def help_cmd(_, message: Message):
    await message.reply_text(HELP_TEXT)

@bot.on_message(filters.command("owner"))
async def owner_cmd(_, message: Message):
    await message.reply_text(
        f"👑 **Mere Pyaare Owner:** @{OWNER_USERNAME} 💖\n✨ *Unki ijazat ke bina patta bhi nahi hilta!*"
    )

@bot.on_message(filters.command("ping"))
async def ping_cmd(_, message: Message):
    t1 = time.time()
    m = await message.reply_text("⚡ **Pinging...**")
    ms = round((time.time() - t1) * 1000, 2)
    uptime = int(time.time() - START_TIME)
    await m.edit_text(
        f"🏓 **VIP Pong!** `{ms}ms`\n⏳ **Uptime:** `{uptime // 3600}h {(uptime % 3600) // 60}m` 💖"
    )

@bot.on_message(filters.command("shayari"))
async def shayari_cmd(_, message: Message):
    shayaris = [
        "🌹 *Teri muskurahat meri pehchaan hai, tu khush rahe bas yahi mera armaan hai.* 💖",
        "✨ *Dhadkano mein bas gaya hai naam tera, ab har pal lagta hai jaise khwaab tera.* 💕",
        "🎶 *Sangeet ki dhun aur tera saath ho, toh har raat ek haseen mulaqat ho.* 🥂",
    ]
    await message.reply_text(random.choice(shayaris))

@bot.on_message(filters.command("love"))
async def love_cmd(_, message: Message):
    name1 = message.from_user.first_name if message.from_user else "You"
    name2 = (
        message.reply_to_message.from_user.first_name
        if message.reply_to_message and message.reply_to_message.from_user
        else "Miss Love"
    )
    percent = random.randint(65, 100)
    await message.reply_text(
        f"💘 **VIP Love Meter** 💘\n\n💞 **{name1}** ❤️ **{name2}**\n📊 **Love Score:** `{percent}%` ✨"
    )

@bot.on_message(filters.command("time"))
async def time_cmd(_, message: Message):
    now = datetime.now().strftime("%d %B %Y | %I:%M:%S %p")
    await message.reply_text(f"🕰 **Abhi ka VIP Samay:**\n✨ `{now}` 💕")

@bot.on_message(filters.command("weather"))
async def weather_cmd(_, message: Message):
    city = message.text.split(None, 1)[1] if len(message.command) > 1 else "Jaipur"
    async with aiohttp.ClientSession() as session:
        async with session.get(f"https://wttr.in/{city}?format=3") as resp:
            data = await resp.text()
    await message.reply_text(f"🌤 **VIP Weather Report:**\n✨ `{data.strip()}` 💕")

# --- 5. CUTE & ROMANTIC AI SMART AUTO-REPLY ---

ALL_COMMANDS = [
    "start", "help", "owner", "ping", "shayari", "love", "time", "weather",
    "play", "pause", "resume", "skip", "stop", "queue",
    "ban", "unban", "kick", "mute", "unmute", "promote", "demote", "pin",
]

@bot.on_message(filters.text & ~filters.command(ALL_COMMANDS))
async def romantic_auto_reply(_, message: Message):
    if not message.text or not message.from_user or message.from_user.is_bot:
        return
    txt = message.text.lower()
    fname = message.from_user.first_name

    is_reply_to_bot = (
        message.reply_to_message
        and message.reply_to_message.from_user
        and message.reply_to_message.from_user.is_self
    )
    is_mentioned = "miss love" in txt or "@misslovemusicbot" in txt

    if re.search(r"\b(hi|hello|hey|hii|namaste|radhe|ram ram)\b", txt):
        await message.reply_text(
            f"Hello {fname} jaan! 💖 Kaise ho aap? Aaj konsa gaana sunoge? 🎶✨"
        )
    elif re.search(r"\b(gm|good morning)\b", txt):
        await message.reply_text(
            f"Good Morning sweetheart {fname}! ☀️🌹 Aapka din bohot pyara guzre! 💕"
        )
    elif re.search(r"\b(gn|good night)\b", txt):
        await message.reply_text(
            f"Good Night jaan {fname}! 🌙✨ Meethe sapno mein khoye raho! 💖"
        )
    elif re.search(r"\b(love you|i love you|pyaar|miss you)\b", txt) and (
        is_reply_to_bot or is_mentioned
    ):
        await message.reply_text(
            f"Aww, I love you more {fname} darling! 🙈💘 Dil jeet liya aapne toh! 🌹"
        )
    elif "kaise ho" in txt or "kaisi ho" in txt:
        await message.reply_text(
            "Main bilkul mast hoon jaan, bas aapki yaad mein gaane gunguna rahi thi! 🎶💕 Aap batao?"
        )
    elif is_reply_to_bot or is_mentioned:
        replies = [
            f"Ji jaan {fname}, hukm kijiye! 👑💖",
            "Aapki awaaz sunke dil khush ho gaya! ✨🎶 Batao kya seva karun?",
            "Main yahin hoon aapke paas sweetheart! 💕🌹",
        ]
        await message.reply_text(random.choice(replies))

# --- STARTUP ---

async def main():
    await bot.start()
    await assistant.start()
    await call_py.start()
    print("✅ MISS LOVE X MUSIC (@MissLoveMusicBot) VIP Mode mein Online hai!")
    await idle()
    await bot.stop()
    await assistant.stop()

if __name__ == "__main__":
    asyncio.run(main())