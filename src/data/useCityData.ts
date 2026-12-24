import { useEffect, useState } from 'react'
import { cityData, type CityDataSource } from './source'

type Loadable<T> = { data: T; status: 'ready' } | { data: undefined; status: 'loading' | 'error' }

/** Reads from the data source. `query` must be a stable reference (declare it outside the component). */
export function useCityData<T>(query: (source: CityDataSource) => Promise<T>): Loadable<T> {
  const [state, setState] = useState<Loadable<T>>({ data: undefined, status: 'loading' })
  useEffect(() => {
    let active = true
    query(cityData).then(
      (data) => active && setState({ data, status: 'ready' }),
      () => active && setState({ data: undefined, status: 'error' }),
    )
    return () => {
      active = false
    }
  }, [query])
  return state
}
