import FavoriteIcon from '~icons/material-symbols/favorite'
import FlightIcon from '~icons/material-symbols/flight'
import LightbulbIcon from '~icons/material-symbols/lightbulb'
import MoodIcon from '~icons/material-symbols/mood'
import PetsIcon from '~icons/material-symbols/pets'
import RestaurantIcon from '~icons/material-symbols/restaurant'
import SportsSoccerIcon from '~icons/material-symbols/sports-soccer'
import WavingHandIcon from '~icons/material-symbols/waving-hand'

const list = (emoji: string) => emoji.split(' ')

export const EMOJI_CATEGORIES = [
  {
    key: 'smileys',
    icon: MoodIcon,
    emoji: list(
      '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😌 😔 😴 🥵 🥶 🤯 🥳 😎 🤓 🧐 😕 😟 😮 😲 😳 🥺 😢 😭 😱 😤 😡 🤬 😈 💀 👻 👽 🤖 💩'
    ),
  },
  {
    key: 'people',
    icon: WavingHandIcon,
    emoji: list(
      '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 👏 🙌 👐 🤲 🙏 💪 🦾 👀 👁️ 👄 🧠 🫶 💅 🤳 🙋 🙆 🙅 🤷 🤦 💃 🕺 🏃 🚶 🧘'
    ),
  },
  {
    key: 'animals',
    icon: PetsIcon,
    emoji: list(
      '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦉 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐊 🦒 🐘 🌸 🌹 🌻 🌵 🌴 🍀 🍁'
    ),
  },
  {
    key: 'food',
    icon: RestaurantIcon,
    emoji: list(
      '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥑 🌶️ 🌽 🥕 🥐 🥖 🧀 🥚 🥓 🍔 🍟 🍕 🌭 🌮 🌯 🥗 🍝 🍜 🍣 🍤 🍦 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍿 ☕ 🧋 🍺 🍷 🥂 🍹'
    ),
  },
  {
    key: 'activities',
    icon: SportsSoccerIcon,
    emoji: list(
      '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏓 🥊 🥋 ⛳ 🎣 🏄 🏊 🚴 🏋️ 🤸 ⛷️ 🏂 🏆 🥇 🥈 🥉 🏅 🎮 🎲 🧩 🎯 🎳 🎸 🎹 🥁 🎤 🎧 🎬 🎨 🎭 🎉 🎊 🎈 🎁 🎀 🎄 🎃 🎆 🎇'
    ),
  },
  {
    key: 'travel',
    icon: FlightIcon,
    emoji: list(
      '🚗 🚕 🚌 🏎️ 🚓 🚑 🚒 🛵 🏍️ 🚲 🛴 🚂 ✈️ 🚀 🛸 🚁 ⛵ 🚤 🛳️ ⚓ 🗺️ 🧭 🏔️ 🌋 🏕️ 🏖️ 🏝️ 🏜️ 🏙️ 🌆 🌃 🌉 🎡 🎢 🗽 🗼 🏰 ⛩️ 🌅 🌄 🌈 ☀️ 🌙 ⭐ 🌟 ☁️ ⛈️ ❄️ 🔥 🌊'
    ),
  },
  {
    key: 'objects',
    icon: LightbulbIcon,
    emoji: list(
      '📱 💻 ⌚ 📷 📸 🎥 📺 📻 🎙️ ⏰ 💡 🔦 🕯️ 💸 💵 💰 💳 💎 🔑 🗝️ 🔨 🧲 💣 🔮 💊 🩹 🧸 🎈 ✉️ 📦 📝 📌 📎 ✂️ 📚 📖 🔒 🔔 📣 📢 💬 💭 🗯️ 👑 💍 👓 🕶️ 🎩 👟'
    ),
  },
  {
    key: 'symbols',
    icon: FavoriteIcon,
    emoji: list(
      '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 ✨ ⚡ ✅ ❌ ❗ ❓ ‼️ ⁉️ ⚠️ 🚫 ⛔ 🔞 🆕 🆒 🆗 🆙 🔝 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ ➡️ ⬅️ ⬆️ ⬇️ ↩️ 🔁 ▶️ ⏸️'
    ),
  },
] as const

export type EmojiCategory = (typeof EMOJI_CATEGORIES)[number]['key']
