import type { Material } from './data'

const documents = ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt']
const presentations = ['ppt', 'pptx', 'odp', 'key']
const images = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'tif', 'tiff', 'avif', 'bmp']

export const materialFormats: Record<Material['type'], readonly string[]> = {
  slides: ['pdf', ...presentations],
  photo: images,
  guide: documents,
  other: [...documents, ...presentations, ...images, 'xls', 'xlsx', 'ods', 'csv', 'zip', 'mp3', 'wav', 'm4a', 'mp4', 'mov', 'webm'],
}

export const maxMaterialBytes = 10 * 1024 * 1024
export const maxMaterialBatchBytes = 20 * 1024 * 1024

export function acceptsMaterialFile(type: Material['type'], name: string) {
  return materialFormats[type].some(extension => name.toLowerCase().endsWith(`.${extension}`))
}

export function fileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') reject(new Error('Could not read the material file.'))
      else resolve(reader.result.slice(reader.result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the material file.'))
    reader.onabort = () => reject(new Error('Material file reading was interrupted.'))
    reader.readAsDataURL(file)
  })
}

async function localMaterialDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('eventkadt-materials', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('files')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function saveLocalMaterialFiles(files: ReadonlyMap<string, File>, removedIds: string[] = []) {
  if (!files.size && !removedIds.length) return
  const db = await localMaterialDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('files', 'readwrite')
      const store = tx.objectStore('files')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? new Error('Could not save material files in this browser.'))
      for (const [id, file] of files) store.put(file, id)
      for (const id of removedIds) store.delete(id)
    })
  } finally { db.close() }
}

export async function readLocalMaterialFile(id: string): Promise<Blob> {
  const db = await localMaterialDatabase()
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const request = db.transaction('files').objectStore('files').get(id)
      request.onsuccess = () => {
        if (request.result instanceof Blob) resolve(request.result)
        else reject(new Error('This file is not available in this browser.'))
      }
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}
