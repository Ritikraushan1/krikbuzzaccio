import { useEffect } from 'react'

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · Krikbuzz Live` : 'Krikbuzz Live'
  }, [title])
}
