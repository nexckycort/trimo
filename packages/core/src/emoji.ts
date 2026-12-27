const list = (emoji: string) => emoji.split(' ')

export const EMOJI_CATEGORIES = [
  {
    key: 'smileys',
    emoji: list(
      '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😌 😔 😴 🥵 🥶 🤯 🥳 😎 🤓 🧐 😕 😟 😮 😲 😳 🥺 😢 😭 😱 😤 😡 🤬 😈 💀 👻 👽 🤖 💩'
    ),
  },
  {
    key: 'people',
    emoji: list(
      '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 👏 🙌 👐 🤲 🙏 💪 🦾 👀 👁️ 👄 🧠 🫶 💅 🤳 🙋 🙆 🙅 🤷 🤦 💃 🕺 🏃 🚶 🧘'
    ),
  },
  {
    key: 'animals',
    emoji: list(
      '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐊 🦒 🐘 🌸 🌹 🌻 🌵 🌴 🍀 🍁'
    ),
  },
  {
    key: 'food',
    emoji: list(
      '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥑 🌶️ 🌽 🥕 🥐 🥖 🧀 🥚 🥓 🍔 🍟 🍕 🌭 🌮 🌯 🥗 🍝 🍜 🍣 🍤 🍦 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍿 ☕ 🧋 🍺 🍷 🥂 🍹'
    ),
  },
  {
    key: 'activities',
    emoji: list(
      '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🥊 🥋 ⛳ 🎣 🏄 🏊 🚴 🏋️ 🤸 ⛷️ 🏂 🏆 🥇 🥈 🥉 🏅 🎮 🎲 🧩 🎯 🎳 🎸 🎹 🥁 🎤 🎧 🎬 🎨 🎭 🎉 🎊 🎈 🎁 🎀 🎄 🎃 🎆 🎇'
    ),
  },
  {
    key: 'travel',
    emoji: list(
      '🚗 🚕 🚌 🏎️ 🚓 🚑 🚒 🛵 🏍️ 🚲 🛴 🚂 ✈️ 🚀 🛸 🚁 ⛵ 🚤 🛳️ ⚓ 🗺️ 🧭 🏔️ 🌋 🏕️ 🏖️ 🏝️ 🏜️ 🏙️ 🌆 🌃 🌉 🎡 🎢 🗽 🗼 🏰 ⛩️ 🌅 🌄 🌈 ☀️ 🌙 ⭐ 🌟 ☁️ ⛈️ ❄️ 🔥 🌊'
    ),
  },
  {
    key: 'objects',
    emoji: list(
      '📱 💻 ⌚ 📷 📸 🎥 📺 📻 🎙️ ⏰ 💡 🔦 🕯️ 💸 💵 💰 💳 💎 🔑 🗝️ 🔨 🧲 💣 🔮 💊 🩹 🧸 🎈 ✉️ 📦 📝 📌 📎 ✂️ 📚 📖 🔒 🔔 📣 📢 💬 💭 🗯️ 👑 💍 👓 🕶️ 🎩 👟'
    ),
  },
  {
    key: 'symbols',
    emoji: list(
      '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 ✨ ⚡ ✅ ❌ ❗ ❓ ‼️ ⁉️ ⚠️ 🚫 ⛔ 🔞 🆕 🆒 🆗 🆙 🔝 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ ➡️ ⬅️ ⬆️ ⬇️ ↩️ 🔁 ▶️ ⏸️'
    ),
  },
] as const

export type EmojiCategory = (typeof EMOJI_CATEGORIES)[number]['key']
