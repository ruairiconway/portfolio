/**
 * Generates TypeScript types from the CMS field definitions in cms/, as the
 * `#cms` module:
 *
 *   import type { SeoField, PagesEntry } from '#cms'
 *
 * - <Name>Field for each shared field in cms/fields/ and cms/components/partials/
 *   (seo.ts -> SeoField, CmsImage.ts -> CmsImageField).
 * - <Name>Entry for each folder collection: one entry's data (pages -> PagesEntry).
 * - <Collection><File>File for each file in a files collection
 *   (navigation/header -> NavigationHeaderFile).
 * - <Name>Singleton for each singleton (site -> SiteSingleton).
 *
 * These describe the data as the CMS saves it. For data read with
 * queryCollection(), Nuxt Content's own types match these (its schemas are
 * generated from the same fields, see ./schema.ts) plus fields it adds, like `path`.
 *
 * Sveltia widgets map to the type of the value they save, except `image`,
 * which is transformed at build time (./transform.ts) into a CmsImage
 * ({ src, width, height }) to render with <CmsImage>. A Markdown file's own
 * `body` is left out of entry types, since Nuxt Content provides it.
 * Fields with `required: false`, and booleans (which can be absent), are optional.
 */
import { fileStem, isObject, type CmsBuild, type Obj } from './build'

const toPascal = (value: string) =>
   value.replace(/(^|[-_\s]+)([a-zA-Z0-9])/g, (_match, _separator, char: string) => char.toUpperCase())

const isIdentifier = (value: string) => /^[A-Za-z_$][\w$]*$/.test(value)

const comment = (field: Obj, pad: string) => {
   const text = [field.label, field.hint].filter((part) => typeof part === 'string' && part).join(' — ')
   return text ? `${pad}/** ${String(text).replace(/\*\//g, '*\\/')} */\n` : ''
}

// Shared field definitions (as JSON) -> type names ("SeoField"), so fields that
// use them refer to the named types instead of repeating them.
let sharedFieldTypes = new Map<string, string>()

function objectType(fields: unknown, depth: number): string {
   if (!Array.isArray(fields) || !fields.length) return 'Record<string, unknown>'
   const pad = '  '.repeat(depth + 1)
   const lines = fields.filter(isObject).map((field) => {
      const name = String(field.name)
      const key = isIdentifier(name) ? name : JSON.stringify(name)
      // Matches ./schema.ts: anything that can be absent from saved data is optional.
      const optional =
         field.required === false || field.default !== undefined || field.widget === 'boolean' || field.widget === 'hidden'
      const type = sharedFieldTypes.get(JSON.stringify(field)) ?? fieldType(field, depth + 1)
      return `${comment(field, pad)}${pad}${key}${optional ? '?' : ''}: ${type}`
   })
   return `{\n${lines.join('\n')}\n${'  '.repeat(depth)}}`
}

function variantsType(types: unknown, typeKey: string, depth: number): string {
   if (!Array.isArray(types) || !types.length) return 'never'
   return types
      .filter(isObject)
      .map((variant) => {
         const fields = [{ name: typeKey, widget: 'select', options: [variant.name] }, ...((variant.fields as Obj[]) ?? [])]
         return objectType(fields, depth)
      })
      .join(' | ')
}

function fieldType(field: Obj, depth: number): string {
   const multiple = field.multiple === true
   const many = (type: string) => (multiple ? `Array<${type}>` : type)

   switch (field.widget ?? 'string') {
      case 'boolean':
         return 'boolean'
      case 'number':
         return 'number'
      case 'select': {
         const values = Array.isArray(field.options)
            ? field.options.map((option) => (isObject(option) ? option.value : option))
            : []
         return many(values.length ? values.map((value) => JSON.stringify(value)).join(' | ') : 'string')
      }
      case 'image':
         return many('CmsImage')
      case 'file':
      case 'relation':
         return many('string')
      case 'keyvalue':
         return 'Record<string, string>'
      case 'hidden':
         return 'unknown'
      case 'object':
         return field.types
            ? variantsType(field.types, String(field.typeKey ?? 'type'), depth)
            : objectType(field.fields, depth)
      case 'list':
         if (field.types) return `Array<${variantsType(field.types, String(field.typeKey ?? 'type'), depth)}>`
         if (field.fields) return `Array<${objectType(field.fields, depth)}>`
         if (isObject(field.field)) return `Array<${fieldType(field.field, depth)}>`
         return 'string[]'
      default:
         // string, text, markdown, richtext, datetime, color, code, map, uuid, compute
         return 'string'
   }
}

/** "fields/seo.ts" -> "SeoField", "components/partials/CmsImage.ts" -> "CmsImageField" */
const fieldTypeName = (file: string) => `${toPascal(fileStem(file))}Field`

export function generateTypes({ config, fields }: CmsBuild): string {
   // Registered before anything is written, so shared fields can refer to each other.
   sharedFieldTypes = new Map(
      [...fields].map(([file, field]) => [JSON.stringify(field), fieldTypeName(file)]),
   )

   const out: string[] = [
      '// GENERATED by modules/cms from cms/. Do not edit; change the files in cms/ instead.',
      '// Import with: import type { PagesEntry } from \'#cms\'',
      '',
      "declare module '#cms' {",
      '  /** An image field, with its dimensions read at build time. Render with <CmsImage>. */',
      '  export interface CmsImage {',
      '    /** Site-relative path (/images/uploads/…) or URL */',
      '    src: string',
      '    /** Intrinsic width in px. Absent for external URLs or unreadable files. */',
      '    width?: number',
      '    /** Intrinsic height in px. Absent for external URLs or unreadable files. */',
      '    height?: number',
      '  }',
      '',
   ]

   for (const [file, field] of fields) {
      const typeName = fieldTypeName(file)
      out.push(
         `  /** ${field.label ?? file}. Fields: cms/${file} */`,
         `  export type ${typeName} = ${fieldType(field, 1)}`,
         '',
      )
   }

   const describe = (item: Obj) => {
      const where = item.folder ? ` Saved in ${item.folder}/.` : item.file ? ` Saved in ${item.file}.` : ''
      return `${item.label ?? item.name}.${where}`
   }

   for (const collection of Array.isArray(config.collections) ? config.collections.filter(isObject) : []) {
      const name = toPascal(String(collection.name))
      if (Array.isArray(collection.fields)) {
         // A frontmatter collection's `body` is the file's own Markdown body, which Nuxt Content provides.
         const fileBody = (field: Obj) => collection.format === 'frontmatter' && field.name === 'body'
         const entryFields = collection.fields.filter((field) => !(isObject(field) && fileBody(field)))
         out.push(`  /** One entry of ${describe(collection)} */`, `  export interface ${name}Entry ${objectType(entryFields, 1)}`, '')
      }
      for (const file of Array.isArray(collection.files) ? collection.files.filter(isObject) : []) {
         out.push(
            `  /** ${describe(file)} (${collection.label ?? collection.name}) */`,
            `  export interface ${name}${toPascal(String(file.name))}File ${objectType(file.fields, 1)}`,
            '',
         )
      }
   }

   for (const singleton of Array.isArray(config.singletons) ? config.singletons.filter(isObject) : []) {
      out.push(
         `  /** ${describe(singleton)} */`,
         `  export interface ${toPascal(String(singleton.name))}Singleton ${objectType(singleton.fields, 1)}`,
         '',
      )
   }

   out.push('}', '')
   return out.join('\n')
}
