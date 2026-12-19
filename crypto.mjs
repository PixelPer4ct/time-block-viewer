const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
export async function importKey(text) {
  const raw = decode(text)
  if (raw.length !== 32) throw Error()
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
}
export async function openBlock(key, id, payload) {
  const bytes = decode(payload)
  const data = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: new TextEncoder().encode(id)
  }, key, bytes.slice(12))
  return JSON.parse(new TextDecoder().decode(data))
}
