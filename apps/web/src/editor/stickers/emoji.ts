import { EMOJI_CATEGORIES } from '@trimo/core'
import FavoriteIcon from '~icons/material-symbols/favorite'
import FlightIcon from '~icons/material-symbols/flight'
import LightbulbIcon from '~icons/material-symbols/lightbulb'
import MoodIcon from '~icons/material-symbols/mood'
import PetsIcon from '~icons/material-symbols/pets'
import RestaurantIcon from '~icons/material-symbols/restaurant'
import SportsSoccerIcon from '~icons/material-symbols/sports-soccer'
import WavingHandIcon from '~icons/material-symbols/waving-hand'

const icons = {
  smileys: MoodIcon,
  people: WavingHandIcon,
  animals: PetsIcon,
  food: RestaurantIcon,
  activities: SportsSoccerIcon,
  travel: FlightIcon,
  objects: LightbulbIcon,
  symbols: FavoriteIcon,
}
export const categories = EMOJI_CATEGORIES.map((category) => ({
  ...category,
  icon: icons[category.key],
}))
