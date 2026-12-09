import os
import asyncio
from dotenv import load_dotenv
from pyrogram import Client

load_dotenv()

API_ID = int(os.getenv("API_ID"))
API_HASH = os.getenv("API_HASH")

async def main():
    print("🎀 MISS LOVE X MUSIC — VC ASSISTANT SESSION GENERATOR 🦢\n")
    print("⚠️ Apne ASSISTANT Telegram account ka phone number (e.g. +919876543210) daalna, main bot ka nahi!\n")
    
    async with Client(
        name="vc_assistant_temp",
        api_id=API_ID,
        api_hash=API_HASH,
        in_memory=True
    ) as app:
        session_str = await app.export_session_string()
        print("\n✅ Session String Generated Successfully!\n")
        
        # Automatically .env file mein VC_SESSION_STRING save karna
        with open(".env", "r", encoding="utf-8") as f:
            env_content = f.read()
        
        if "VC_SESSION_STRING=" in env_content:
            lines = env_content.splitlines()
            new_lines = [
                f"VC_SESSION_STRING={session_str}" if line.startswith("VC_SESSION_STRING=") else line
                for line in lines
            ]
            with open(".env", "w", encoding="utf-8") as f:
                f.write("\n".join(new_lines) + "\n")
        else:
            with open(".env", "a", encoding="utf-8") as f:
                f.write(f"\nVC_SESSION_STRING={session_str}\n")
                
        print("💾 VC_SESSION_STRING automatically tumhari .env file mein save ho gaya hai!")
        print("🔒 Security ke liye isko kisi ke saath share mat karna.")

if __name__ == "__main__":
    asyncio.run(main())