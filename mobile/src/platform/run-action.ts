import { RedirectSignal } from './next-navigation'

/** A file the person picked on the phone. */
export type PickedFile = { name: string; size: number; text: () => Promise<string> }
export type ActionFields = Record<string, string | readonly string[] | PickedFile>
export type ActionResult = { path: string; notice: string | null }

const isFile = (value: ActionFields[string]): value is PickedFile => typeof value === 'object' && 'text' in value
/** Actions check for a `File`. React Native's own File can't be read as text, so it gets the picked file's parts. */
const asFile = ({ name, size, text }: PickedFile): File => Object.create(File.prototype, { name: { value: name }, size: { value: size }, text: { value: text } }) as File

/** The part of FormData that actions read. React Native's own FormData has no `get`. */
class Fields {
  private readonly values: Map<string, Array<string | File>>
  constructor(fields: ActionFields) {
    this.values = new Map(Object.entries(fields).map(([name, value]) => [name, typeof value === 'string' ? [value] : isFile(value) ? [asFile(value)] : [...value]]))
  }
  get(name: string): string | File | null { return this.values.get(name)?.[0] ?? null }
  getAll(name: string): Array<string | File> { return [...(this.values.get(name) ?? [])] }
  has(name: string): boolean { return this.values.has(name) }
}

/** Runs one of the website's actions on the phone. Anything but its closing redirect is a real failure and is thrown. */
export async function runAction(action: (form: FormData) => Promise<unknown>, fields: ActionFields): Promise<ActionResult> {
  try {
    await action(new Fields(fields) as unknown as FormData)
  } catch (error) {
    if (!(error instanceof RedirectSignal)) throw error
    const [withQuery] = error.url.split('#')
    const [path, query = ''] = withQuery.split('?')
    return { path, notice: new URLSearchParams(query).get('notice') }
  }
  throw new Error('The action finished without a result.')
}
