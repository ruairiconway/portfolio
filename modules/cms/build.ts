/**
 * Assembles the Sveltia CMS config from the .ts files in cms/. Each file
 * default-exports its part of the config, using the typed helpers in ./define.ts.
 *
 * - Every file except shared fields is a piece of the Sveltia config
 *   (defineCms). They're deep-merged, config.ts first. Lists of named items
 *   (collections, singletons, files, fields) are merged by `name`, so several
 *   files can add to one collection.
 * - Files in cms/fields/ and cms/components/partials/ each define one shared
 *   field (defineField), imported wherever it's used. They're read here too, so
 *   the generated types can name them (seo.ts -> SeoField). Partials are fields
 *   rendered by a matching component (app/components/partials/CmsImage.vue).
 */
import { readdirSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { createJiti } from 'jiti'

export const SOURCE_DIR = 'cms'
const SHARED_FIELD_DIRS = ['fields', 'components/partials']

export type Obj = Record<string, unknown>

export const isObject = (value: unknown): value is Obj =>
   typeof value === 'object' && value !== null && !Array.isArray(value)

const isNamed = (value: unknown): value is Obj & { name: string } =>
   isObject(value) && typeof value.name === 'string'

/** "fields/seo.ts" -> "seo" */
export const fileStem = (file: string) => basename(file).replace(/\.ts$/, '')

function merge(base: unknown, next: unknown): unknown {
   if (Array.isArray(base) && Array.isArray(next)) {
      // Only lists of named items are merged; any other list is replaced.
      if (!base.every(isNamed) || !next.every(isNamed)) return next
      const result = [...base]
      for (const item of next) {
         const index = result.findIndex((existing) => existing.name === item.name)
         if (index === -1) result.push(item)
         else result[index] = merge(result[index], item) as Obj & { name: string }
      }
      return result
   }
   if (isObject(base) && isObject(next)) {
      const result: Obj = { ...base }
      for (const [key, value] of Object.entries(next)) {
         result[key] = key in base ? merge(base[key], value) : value
      }
      return result
   }
   return next
}

function listSourceFiles(dir: string): string[] {
   return readdirSync(dir, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts'))
      .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'))
      .sort()
}

// No caching, so each build reads the files as they are now (dev restarts
// re-run it after every change).
const jiti = createJiti(import.meta.url, { moduleCache: false, fsCache: false })

/** A file's default export, as a copy. */
function loadDefault(dir: string, file: string): Obj {
   let data: unknown
   try {
      data = ((jiti(join(dir, file)) ?? {}) as Record<string, unknown>).default
   } catch (error) {
      throw new Error(`${SOURCE_DIR}/${file}: ${(error as Error).message}`)
   }
   if (!isObject(data)) throw new Error(`${SOURCE_DIR}/${file} must default-export an object (defineCms or defineField)`)
   try {
      // A copy, so merging never changes a shared import.
      return structuredClone(data)
   } catch {
      throw new Error(`${SOURCE_DIR}/${file} must export plain data: no functions or class instances`)
   }
}

function checkComplete(config: Obj): void {
   for (const key of ['collections', 'singletons'] as const) {
      const items = config[key]
      if (!Array.isArray(items)) continue
      for (const item of items) {
         if (isNamed(item) && !item.fields && !item.files) {
            throw new Error(
               `"${item.name}" is listed in ${SOURCE_DIR}/config.ts ${key} but no file in ${SOURCE_DIR}/ defines its fields`,
            )
         }
      }
   }
}

export interface CmsBuild {
   /** The full Sveltia CMS config. */
   config: Obj
   /** Shared fields from cms/fields/ and cms/components/partials/, by file (e.g. "fields/seo.ts"). */
   fields: Map<string, Obj>
}

export function buildCms(sourceDir: string): CmsBuild {
   const files = listSourceFiles(sourceDir)
   const isField = (file: string) => SHARED_FIELD_DIRS.some((dir) => file.startsWith(`${dir}/`))

   // config.ts first so it sets the base config and sidebar order.
   const partials = files.filter((file) => !isField(file))
   partials.sort((a, b) => Number(b === 'config.ts') - Number(a === 'config.ts'))

   let config: Obj = {}
   for (const file of partials) config = merge(config, loadDefault(sourceDir, file)) as Obj

   const fields = new Map<string, Obj>()
   for (const file of files.filter(isField)) fields.set(file, loadDefault(sourceDir, file))

   checkComplete(config)
   return { config, fields }
}
