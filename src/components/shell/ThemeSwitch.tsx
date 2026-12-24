import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemePreference } from '@/store/theme'
import { Segmented } from '../ui/Disclosure'

const options = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Match my device', icon: Monitor },
] satisfies { value: ThemePreference; label: string; icon: typeof Sun }[]

export function ThemeSwitch() {
  const { preference, setPreference } = useTheme()
  return <Segmented label="Theme" iconsOnly options={options} value={preference} onValueChange={setPreference} />
}
