// Versions 3-L and 5-L both use one error-correction block.

function multiply(a: number, b: number) {
  let result = 0
  for (let i = 7; i >= 0; i -= 1) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d)
    result ^= ((b >>> i) & 1) * a
  }
  return result
}

function reedSolomon(data: number[], eccCodewords: number) {
  let divisor = [1]
  let root = 1
  for (let i = 0; i < eccCodewords; i += 1) {
    const next = new Array(divisor.length + 1).fill(0)
    for (let j = 0; j < divisor.length; j += 1) {
      next[j] ^= divisor[j]
      next[j + 1] ^= multiply(divisor[j], root)
    }
    divisor = next
    root = multiply(root, 2)
  }
  const remainder = [...data, ...new Array(eccCodewords).fill(0)]
  for (let i = 0; i < data.length; i += 1) {
    const factor = remainder[i]
    if (factor !== 0) for (let j = 0; j < divisor.length; j += 1) remainder[i + j] ^= multiply(divisor[j], factor)
  }
  return remainder.slice(data.length)
}

function appendBits(bits: number[], value: number, count: number) {
  for (let i = count - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1)
}

function formatBits() {
  const data = 0b01000 // Error correction L, mask 0.
  let remainder = data << 10
  for (let i = 14; i >= 10; i -= 1) if ((remainder >>> i) & 1) remainder ^= 0x537 << (i - 10)
  return ((data << 10) | remainder) ^ 0x5412
}

export function makeQrMatrix(value: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(value)]
  if (bytes.length > 106) return null
  const [size, dataCodewords, eccCodewords] = bytes.length <= 53 ? [29, 55, 15] : [37, 108, 26]
  const bits: number[] = []
  appendBits(bits, 0b0100, 4)
  appendBits(bits, bytes.length, 8)
  bytes.forEach((byte) => appendBits(bits, byte, 8))
  appendBits(bits, 0, Math.min(4, dataCodewords * 8 - bits.length))
  while (bits.length % 8) bits.push(0)
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0))
  for (let pad = 0; data.length < dataCodewords; pad += 1) data.push(pad % 2 === 0 ? 0xec : 0x11)
  const codewords = [...data, ...reedSolomon(data, eccCodewords)]
  const matrix = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) { matrix[y][x] = dark; reserved[y][x] = true }
  }

  const finder = (cx: number, cy: number) => {
    for (let dy = -1; dy <= 7; dy += 1) for (let dx = -1; dx <= 7; dx += 1) {
      const x = cx + dx, y = cy + dy
      const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6
      const dark = inside && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4))
      setFunction(x, y, dark)
    }
  }
  finder(0, 0); finder(size - 7, 0); finder(0, size - 7)

  for (let i = 8; i < size - 8; i += 1) {
    setFunction(6, i, i % 2 === 0)
    setFunction(i, 6, i % 2 === 0)
  }
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    setFunction(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
  }

  const format = formatBits()
  for (let i = 0; i <= 5; i += 1) setFunction(8, i, ((format >>> i) & 1) !== 0)
  setFunction(8, 7, ((format >>> 6) & 1) !== 0)
  setFunction(8, 8, ((format >>> 7) & 1) !== 0)
  setFunction(7, 8, ((format >>> 8) & 1) !== 0)
  for (let i = 9; i < 15; i += 1) setFunction(14 - i, 8, ((format >>> i) & 1) !== 0)
  for (let i = 0; i < 8; i += 1) setFunction(size - 1 - i, 8, ((format >>> i) & 1) !== 0)
  for (let i = 8; i < 15; i += 1) setFunction(8, size - 15 + i, ((format >>> i) & 1) !== 0)
  setFunction(8, size - 8, true)

  const stream = codewords.flatMap((byte) => Array.from({ length: 8 }, (_, i) => ((byte >>> (7 - i)) & 1) !== 0))
  let bitIndex = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert += 1) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert
      for (let j = 0; j < 2; j += 1) {
        const x = right - j
        if (!reserved[y][x]) {
          const raw = bitIndex < stream.length ? stream[bitIndex] : false
          matrix[y][x] = raw !== ((x + y) % 2 === 0)
          bitIndex += 1
        }
      }
    }
  }
  return matrix
}
