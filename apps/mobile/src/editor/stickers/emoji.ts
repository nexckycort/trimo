const list = (emoji: string) => emoji.split(' ')

export const EMOJI_CATEGORIES = [
  {
    key: 'smileys',
    symbol: { ios: 'face.smiling', android: 'mood', web: 'mood' },
    emoji: list(
      '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😌 😔 😴 🥵 🥶 🤯 🥳 😎 🤓 🧐 😕 😟 😮 😲 😳 🥺 😢 😭 😱 😤 😡 🤬 😈 💀 👻 👽 🤖 💩'
    ),
  },
  {
    key: 'people',
    symbol: { ios: 'hand.wave', android: 'waving_hand', web: 'waving_hand' },
    emoji: list(
      '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 👏 🙌 👐 🤲 🙏 💪 🦾 👀 👁️ 👄 🧠 🫶 💅 🤳 🙋 🙆 🙅 🤷 🤦 💃 🕺 🏃 🚶 🧘'
    ),
  },
  {
    key: 'animals',
    symbol: { ios: 'pawprint', android: 'pets', web: 'pets' },
    emoji: list(
      '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐊 🦒 🐘 🌸 🌹 🌻 🌵 🌴 🍀 🍁'
    ),
  },
  {
    key: 'food',
    symbol: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
    emoji: list(
      '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥑 🌶️ 🌽 🥕 🥐 🥖 🧀 🥚 🥓 🍔 🍟 🍕 🌭 🌮 🌯 🥗 🍝 🍜 🍣 🍤 🍦 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍿 ☕ 🧋 🍺 🍷 🥂 🍹'
    ),
  },
  {
    key: 'activities',
    symbol: {
      ios: 'soccerball',
      android: 'sports_soccer',
      web: 'sports_soccer',
    },
    emoji: list(
      '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🥊 🥋 ⛳ 🎣 🏄 🏊 🚴 🏋️ 🤸 ⛷️ 🏂 🏆 🥇 🥈 🥉 🏅 🎮 🎲 🧩 🎯 🎳 🎸 🎹 🥁 🎤 🎧 🎬 🎨 🎭 🎉 🎊 🎈 🎁 🎀 🎄 🎃 🎆 🎇'
    ),
  },
  {
    key: 'travel',
    symbol: { ios: 'airplane', android: 'flight', web: 'flight' },
    emoji: list(
      '🚗 🚕 🚌 🏎️ 🚓 🚑 🚒 🛵 🏍️ 🚲 🛴 🚂 ✈️ 🚀 🛸 🚁 ⛵ 🚤 🛳️ ⚓ 🗺️ 🧭 🏔️ 🌋 🏕️ 🏖️ 🏝️ 🏜️ 🏙️ 🌆 🌃 🌉 🎡 🎢 🗽 🗼 🏰 ⛩️ 🌅 🌄 🌈 ☀️ 🌙 ⭐ 🌟 ☁️ ⛈️ ❄️ 🔥 🌊'
    ),
  },
  {
    key: 'objects',
    symbol: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
    emoji: list(
      '📱 💻 ⌚ 📷 📸 🎥 📺 📻 🎙️ ⏰ 💡 🔦 🕯️ 💸 💵 💰 💳 💎 🔑 🗝️ 🔨 🧲 💣 🔮 💊 🩹 🧸 🎈 ✉️ 📦 📝 📌 📎 ✂️ 📚 📖 🔒 🔔 📣 📢 💬 💭 🗯️ 👑 💍 👓 🕶️ 🎩 👟'
    ),
  },
  {
    key: 'symbols',
    symbol: { ios: 'heart', android: 'favorite', web: 'favorite' },
    emoji: list(
      '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 ✨ ⚡ ✅ ❌ ❗ ❓ ‼️ ⁉️ ⚠️ 🚫 ⛔ 🔞 🆕 🆒 🆗 🆙 🔝 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ ➡️ ⬅️ ⬆️ ⬇️ ↩️ 🔁 ▶️ ⏸️'
    ),
  },
] as const

export type EmojiCategory = (typeof EMOJI_CATEGORIES)[number]['key']
