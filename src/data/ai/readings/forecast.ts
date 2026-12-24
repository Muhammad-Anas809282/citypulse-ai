import type { CitySignal, District } from '@/domain/city'
import type { DistrictRisk } from '@/domain/intelligence'
import type { Report } from '@/domain/types'
import { http } from '../../live/http'
import { forecastRisk } from '../forecast'
import type { Answer } from './answer'

type AskForecast = (districts: District[], reports: Report[], signals: CitySignal[]) => Answer<DistrictRisk[]>

const onServer: AskForecast = async () => (await http.get<{ risks: DistrictRisk[] }>('/ai/forecast')).risks

/** Where the next day will be hardest. */
export const askForecast: AskForecast = import.meta.env.VITE_DATA_MODE === 'live' ? onServer : forecastRisk
