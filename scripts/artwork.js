import { crc32 } from 'node:zlib'
import sharp from 'sharp'

// Preserve the original pixels and palette. Remove editor history, comments,
// EXIF and other ancillary chunks before an image can enter the public repo.
export async function publicPng(bytes) {
  const png = Buffer.from(bytes)
  if (png.length > 8_000_000 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('Expected PNG artwork')
  }
  const parts = [png.subarray(0, 8)]
  let done = false
  for (let i = 8; i < png.length;) {
    const end = i + 12 + png.readUInt32BE(i)
    const type = png.toString('latin1', i + 4, i + 8)
    if (done || end > png.length || png.readUInt32BE(end - 4) !== crc32(png.subarray(i + 4, end - 4))) {
      throw new Error('Invalid PNG chunk')
    }
    if (['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'sRGB', 'cHRM'].includes(type)) {
      parts.push(png.subarray(i, end))
    }
    done = type === 'IEND'
    i = end
  }
  if (!done) throw new Error('Incomplete artwork')
  const result = Buffer.concat(parts)
  const decode = data => sharp(data, { limitInputPixels: 8000000, failOn: 'warning' })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { data, info } = await decode(result)
  if (info.width < 2 || info.height < 2 || !data.equals((await decode(png)).data)) {
    throw new Error('Invalid or changed image pixels')
  }
  return result
}
