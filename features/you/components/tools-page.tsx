import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import styles from '@/components/layout/page.module.css'
import { TOOLS, sortTools } from '../tools-domain'
import { LinkRows } from './you-page'

/** `used` holds the addresses of the tools with records in them; empty shows one plain list. */
export function ToolsPage({ used }: { used: ReadonlySet<string> }) {
  const { inUse, others } = sortTools(TOOLS, used)
  const parts = [{ id: 'in-use', heading: 'In use', tools: inUse }, { id: 'others', heading: inUse.length ? 'Other tools' : 'All tools', tools: others }]
  return (
    <div className={styles.page}>
      <Link href="/you" className={styles.subtleLink}><ArrowLeft size={14} aria-hidden="true" /> You</Link>
      <header className={styles.hero}><div><h1>More tools</h1><p className={styles.heroCopy}>Open one to start using it. There is nothing to set up.</p></div></header>
      {parts.filter((part) => part.tools.length).map((part) => (
        <section key={part.id} className={styles.panel} aria-labelledby={`${part.id}-heading`}>
          <div className={styles.sectionHeader}><h2 id={`${part.id}-heading`}>{part.heading}</h2></div>
          <LinkRows rows={part.tools} />
        </section>
      ))}
    </div>
  )
}
