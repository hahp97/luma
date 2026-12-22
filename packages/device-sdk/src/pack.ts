import { parseConfig, type StudioConfig } from './studio'

export function parsePack(input: unknown) {
  const data = input as { format: string; version: number; author: string; scenes: unknown[] }
  if (
    data?.format !== 'luma.collection' ||
    data.version !== 1 ||
    typeof data.author !== 'string' ||
    data.author.length > 80 ||
    !Array.isArray(data.scenes) ||
    !data.scenes.length ||
    data.scenes.length > 24
  )
    throw Error('Invalid collection')
  const scenes = data.scenes.map(parseConfig)
  if (new Set(scenes.map((c) => c.name)).size !== scenes.length) throw Error('Duplicate names')
  return { author: data.author, scenes }
}
export function collectionFile(author: string, scenes: StudioConfig[]) {
  const pack = { format: 'luma.collection', version: 1, author: author.trim(), scenes }
  parsePack(pack)
  return JSON.stringify(pack, null, 2)
}
