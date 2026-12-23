/**
 * Typed helpers for the files in cms/. Each file default-exports one of these,
 * so your editor checks every option against Sveltia CMS's own types (from
 * @sveltia/cms) and autocompletes them.
 *
 *   defineCms()    a piece of the Sveltia config: cms/config.ts, and any file
 *                  adding collections or singletons (cms/pages/…, cms/app.ts)
 *   defineField()  a shared field: cms/fields/<name>.ts or
 *                  cms/components/partials/<Name>.ts. Import it where it's used.
 *
 * The helpers only add types: they return what they're given.
 */
import type {
   CmsConfig,
   CollectionFile,
   EntryCollection,
   FileCollection,
   StandardField,
   VariableFieldType,
} from '@sveltia/cms'

// Sveltia's own `Field` type also allows custom widgets, typed as any widget
// name with any options, which would let every typo through. These types allow
// only the built-in widgets, at every depth (fields inside objects and lists),
// so a misspelt option or widget name is an error.
type Strict<T> = {
   [K in keyof T]: K extends 'fields'
      ? CmsField[]
      : K extends 'field'
         ? CmsField
         : K extends 'types'
            ? CmsVariableType[]
            : K extends 'files'
               ? CmsFile[]
               : T[K]
}

/** A field with one of Sveltia's built-in widgets. */
export type CmsField = StandardField extends infer F ? (F extends unknown ? Strict<F> : never) : never
type CmsVariableType = Strict<VariableFieldType>
type CmsFile = Strict<CollectionFile>

/** An item that's merged with others of the same `name`, so every other option is optional. */
type Named<T> = T extends unknown ? Partial<Strict<T>> & { name: string } : never

/**
 * A piece of the Sveltia config. The pieces are deep-merged (cms/config.ts
 * first), with collections, singletons, files and fields merged by `name`, so
 * several files can add to one collection.
 */
export interface CmsPartial extends Omit<Partial<CmsConfig>, 'collections' | 'singletons'> {
   collections?: Named<EntryCollection | FileCollection>[]
   singletons?: Named<CollectionFile>[]
}

export const defineCms = (config: CmsPartial): CmsPartial => config

export const defineField = <T extends CmsField>(field: T): T => field
