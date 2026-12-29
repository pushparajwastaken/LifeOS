'use client'

import { Copy } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import g from '../groups.module.css'

/** The invitation address with a copy button. Without clipboard access the address is selected, ready to copy by hand. */
export function CopyLink({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Link copied.')
    } catch {
      input.current?.focus()
      input.current?.select()
      setMessage('The browser did not allow copying. The link is selected, so copy it from there.')
    }
  }

  return (
    <>
      <div className={g.link}>
        <Input ref={input} readOnly value={url} aria-label="Invitation link" onFocus={(event) => event.target.select()} />
        <Button type="button" onClick={copy}><Copy aria-hidden="true" /> Copy link</Button>
      </div>
      <p role="status">{message}</p>
    </>
  )
}
