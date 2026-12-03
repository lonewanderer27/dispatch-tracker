// One comma-separated list kept in one URL param (for example ?company=a,b). Only that param is
// changed; every other param, including Refine's, stays as it is.
import { useSearchParams } from 'react-router'
import { readList, writeList } from '@/shared/url/urlParams'

/** `accept` decides which values the URL may hold; anything else is dropped on read. */
export function useUrlIdList(
  name: string,
  accept: (value: string) => boolean,
): [string[], (values: string[]) => void] {
  const [params, setParams] = useSearchParams()
  const values = readList(params, name, accept)
  const setValues = (next: string[]) => {
    setParams((previous) => writeList(new URLSearchParams(previous), name, next))
  }
  return [values, setValues]
}
