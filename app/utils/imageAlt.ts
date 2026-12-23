import type { CmsImageField } from '#cms'

/**
 * Alt text for a CMS image field: its Description (alt), or without one, its
 * file name made readable, so the image (and a link it's the only content of)
 * still has a name for screen readers:
 *
 *   /images/uploads/zirkulu-cover-8ac7e7be61db.webp -> "zirkulu cover"
 *
 * Drops the folder, the extension and the random suffix the CMS adds to
 * uploads (a hyphen and 8 or more hex characters), and reads hyphens and
 * underscores as spaces.
 */
export function imageAlt(field?: Partial<CmsImageField> | null) {
   const description = field?.alt?.trim()
   if (description) return description
   const file = field?.image?.src?.split(/[?#]/)[0]?.split('/').pop() ?? ''
   return file
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/-[0-9a-f]{8,}$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim()
}
