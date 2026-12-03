import Compression
import Foundation

enum ZipError: Error {
  case invalid
  case unsupported
  case checksum
}

struct ZipEntryInfo {
  let name: String
  let flags: Int
  let method: Int
  let crc: UInt32
  let compressedSize: UInt64
  let size: UInt64
  let localOffset: UInt64
}

// Media is already compressed, so entries are stored; sizes are known up front and only the CRC is patched in.
final class ZipWriter {
  private static let chunkSize = 1 << 20
  private static let max32: UInt64 = 0xFFFF_FFFF

  private let handle: FileHandle
  private let dosTime: Int
  private let dosDate: Int
  private var offset: UInt64 = 0
  private var central = Data()
  private var count = 0

  init(url: URL, date: Date = Date()) throws {
    guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw ZipError.invalid }
    handle = try FileHandle(forWritingTo: url)
    let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
    dosTime = (parts.hour ?? 0) << 11 | (parts.minute ?? 0) << 5 | (parts.second ?? 0) / 2
    dosDate = max((parts.year ?? 1980) - 1980, 0) << 9 | (parts.month ?? 1) << 5 | (parts.day ?? 1)
  }

  deinit {
    try? handle.close()
  }

  func add(name: String, from source: URL, onChunk: (Int) throws -> Void) throws {
    let size = (try FileManager.default.attributesOfItem(atPath: source.path)[.size] as? NSNumber)?.uint64Value ?? 0
    let nameBytes = Data(name.utf8)
    let large = size >= Self.max32
    let localOffset = offset

    var header = Data()
    header.appendLE(UInt32(0x0403_4B50))
    header.appendLE(UInt16(large ? 45 : 20))
    header.appendLE(UInt16(0x0800))
    header.appendLE(UInt16(0))
    header.appendLE(UInt16(dosTime))
    header.appendLE(UInt16(dosDate))
    header.appendLE(UInt32(0))
    header.appendLE(UInt32(large ? Self.max32 : size))
    header.appendLE(UInt32(large ? Self.max32 : size))
    header.appendLE(UInt16(nameBytes.count))
    header.appendLE(UInt16(large ? 20 : 0))
    header.append(nameBytes)
    if large {
      header.appendLE(UInt16(1))
      header.appendLE(UInt16(16))
      header.appendLE(size)
      header.appendLE(size)
    }
    try write(header)

    var crc = CRC32()
    var copied: UInt64 = 0
    let input = try FileHandle(forReadingFrom: source)
    defer { try? input.close() }
    while true {
      let read = try autoreleasepool { () -> Int in
        guard let chunk = try input.read(upToCount: Self.chunkSize), !chunk.isEmpty else { return 0 }
        crc.update(chunk)
        try write(chunk)
        return chunk.count
      }
      if read == 0 { break }
      copied += UInt64(read)
      try onChunk(read)
    }
    guard copied == size else { throw ZipError.invalid }

    var checksum = Data()
    checksum.appendLE(crc.value)
    try handle.seek(toOffset: localOffset + 14)
    try handle.write(contentsOf: checksum)
    try handle.seek(toOffset: offset)

    appendCentral(name: nameBytes, size: size, crc: crc.value, localOffset: localOffset)
  }

  func finish() throws {
    let centralOffset = offset
    let centralSize = UInt64(central.count)
    try write(central)
    var end = Data()
    let large = count >= 0xFFFF || centralOffset >= Self.max32 || centralSize >= Self.max32
    if large {
      let recordOffset = offset
      end.appendLE(UInt32(0x0606_4B50))
      end.appendLE(UInt64(44))
      end.appendLE(UInt16(45))
      end.appendLE(UInt16(45))
      end.appendLE(UInt32(0))
      end.appendLE(UInt32(0))
      end.appendLE(UInt64(count))
      end.appendLE(UInt64(count))
      end.appendLE(centralSize)
      end.appendLE(centralOffset)
      end.appendLE(UInt32(0x0706_4B50))
      end.appendLE(UInt32(0))
      end.appendLE(recordOffset)
      end.appendLE(UInt32(1))
    }
    end.appendLE(UInt32(0x0605_4B50))
    end.appendLE(UInt16(0))
    end.appendLE(UInt16(0))
    end.appendLE(UInt16(min(count, 0xFFFF)))
    end.appendLE(UInt16(min(count, 0xFFFF)))
    end.appendLE(UInt32(min(centralSize, Self.max32)))
    end.appendLE(UInt32(min(centralOffset, Self.max32)))
    end.appendLE(UInt16(0))
    try write(end)
    try handle.synchronize()
  }

  private func appendCentral(name: Data, size: UInt64, crc: UInt32, localOffset: UInt64) {
    var extra = Data()
    if size >= Self.max32 {
      extra.appendLE(size)
      extra.appendLE(size)
    }
    if localOffset >= Self.max32 {
      extra.appendLE(localOffset)
    }
    var zip64 = Data()
    if !extra.isEmpty {
      zip64.appendLE(UInt16(1))
      zip64.appendLE(UInt16(extra.count))
      zip64.append(extra)
    }
    central.appendLE(UInt32(0x0201_4B50))
    central.appendLE(UInt16(45))
    central.appendLE(UInt16(zip64.isEmpty ? 20 : 45))
    central.appendLE(UInt16(0x0800))
    central.appendLE(UInt16(0))
    central.appendLE(UInt16(dosTime))
    central.appendLE(UInt16(dosDate))
    central.appendLE(crc)
    central.appendLE(UInt32(min(size, Self.max32)))
    central.appendLE(UInt32(min(size, Self.max32)))
    central.appendLE(UInt16(name.count))
    central.appendLE(UInt16(zip64.count))
    central.appendLE(UInt16(0))
    central.appendLE(UInt16(0))
    central.appendLE(UInt16(0))
    central.appendLE(UInt32(0))
    central.appendLE(UInt32(min(localOffset, Self.max32)))
    central.append(name)
    central.append(zip64)
    count += 1
  }

  private func write(_ data: Data) throws {
    try handle.write(contentsOf: data)
    offset += UInt64(data.count)
  }
}

final class ZipReader {
  private static let chunkSize = 1 << 20
  private static let max32: UInt64 = 0xFFFF_FFFF

  let entries: [ZipEntryInfo]
  private let handle: FileHandle

  init(url: URL) throws {
    handle = try FileHandle(forReadingFrom: url)
    let length = try handle.seekToEnd()
    let tailLength = min(length, 22 + 0xFFFF)
    try handle.seek(toOffset: length - tailLength)
    let tail = ByteReader(try handle.read(upToCount: Int(tailLength)) ?? Data())
    guard let end = tail.lastIndex(of: 0x0605_4B50, minimumLength: 22) else { throw ZipError.invalid }

    var count = UInt64(try tail.u16(end + 10))
    var centralSize = try tail.u32(end + 12)
    var centralOffset = try tail.u32(end + 16)
    if count == 0xFFFF || centralSize == Self.max32 || centralOffset == Self.max32 {
      guard try tail.u32(end - 20) == 0x0706_4B50 else { throw ZipError.invalid }
      let recordOffset = try tail.u64(end - 12)
      guard recordOffset < length else { throw ZipError.invalid }
      try handle.seek(toOffset: recordOffset)
      let record = ByteReader(try handle.read(upToCount: 56) ?? Data())
      guard try record.u32(0) == 0x0606_4B50 else { throw ZipError.invalid }
      count = try record.u64(32)
      centralSize = try record.u64(40)
      centralOffset = try record.u64(48)
    }
    guard centralOffset <= length, centralSize <= length - centralOffset, centralSize < 1 << 26 else {
      throw ZipError.invalid
    }
    try handle.seek(toOffset: centralOffset)
    let central = ByteReader(try handle.read(upToCount: Int(centralSize)) ?? Data())
    entries = try Self.parseCentral(central, count: count)
  }

  deinit {
    try? handle.close()
  }

  func extract(_ entry: ZipEntryInfo, to url: URL, onChunk: (Int) throws -> Void) throws {
    guard entry.flags & 1 == 0 else { throw ZipError.unsupported }
    try handle.seek(toOffset: entry.localOffset)
    let local = ByteReader(try handle.read(upToCount: 30) ?? Data())
    guard try local.u32(0) == 0x0403_4B50 else { throw ZipError.invalid }
    try handle.seek(toOffset: entry.localOffset + 30 + UInt64(try local.u16(26)) + UInt64(try local.u16(28)))

    guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw ZipError.invalid }
    let output = try FileHandle(forWritingTo: url)
    defer { try? output.close() }
    var crc = CRC32()
    var produced: UInt64 = 0
    let expected = entry.size
    let sink = { (data: Data) throws in
      produced += UInt64(data.count)
      guard produced <= expected else { throw ZipError.checksum }
      crc.update(data)
      try output.write(contentsOf: data)
    }

    switch entry.method {
    case 0:
      try readCompressed(entry, onChunk: onChunk, consume: sink)
    case 8:
      let filter = try OutputFilter(.decompress, using: .zlib) { data in
        if let data { try sink(data) }
      }
      try readCompressed(entry, onChunk: onChunk) { try filter.write($0) }
      try filter.finalize()
    default:
      throw ZipError.unsupported
    }
    guard produced == entry.size, crc.value == entry.crc else { throw ZipError.checksum }
  }

  private func readCompressed(_ entry: ZipEntryInfo, onChunk: (Int) throws -> Void, consume: (Data) throws -> Void) throws {
    var remaining = entry.compressedSize
    while remaining > 0 {
      let read = try autoreleasepool { () -> Int in
        guard let chunk = try handle.read(upToCount: Int(min(remaining, UInt64(Self.chunkSize)))), !chunk.isEmpty else {
          throw ZipError.invalid
        }
        try consume(chunk)
        return chunk.count
      }
      remaining -= UInt64(read)
      try onChunk(read)
    }
  }

  private static func parseCentral(_ central: ByteReader, count: UInt64) throws -> [ZipEntryInfo] {
    var entries: [ZipEntryInfo] = []
    var position = 0
    while UInt64(entries.count) < count {
      guard try central.u32(position) == 0x0201_4B50 else { throw ZipError.invalid }
      let nameLength = try central.u16(position + 28)
      let extraLength = try central.u16(position + 30)
      let commentLength = try central.u16(position + 32)
      let nameBytes = try central.bytes(position + 46, nameLength)
      var compressedSize = try central.u32(position + 20)
      var size = try central.u32(position + 24)
      var localOffset = try central.u32(position + 42)

      var extra = position + 46 + nameLength
      let extraEnd = extra + extraLength
      while extra + 4 <= extraEnd {
        let id = try central.u16(extra)
        let length = try central.u16(extra + 2)
        if id == 1 {
          var field = extra + 4
          if size == max32 { size = try central.u64(field); field += 8 }
          if compressedSize == max32 { compressedSize = try central.u64(field); field += 8 }
          if localOffset == max32 { localOffset = try central.u64(field) }
        }
        extra += 4 + length
      }

      entries.append(ZipEntryInfo(
        name: String(decoding: nameBytes, as: UTF8.self),
        flags: try central.u16(position + 8),
        method: try central.u16(position + 10),
        crc: UInt32(try central.u32(position + 16)),
        compressedSize: compressedSize,
        size: size,
        localOffset: localOffset
      ))
      position = extraEnd + commentLength
    }
    return entries
  }
}

struct CRC32 {
  private static let table: [UInt32] = (0 ..< 256).map { index in
    (0 ..< 8).reduce(UInt32(index)) { crc, _ in crc & 1 == 1 ? 0xEDB8_8320 ^ (crc >> 1) : crc >> 1 }
  }

  private(set) var value: UInt32 = 0

  mutating func update(_ data: Data) {
    var crc = ~value
    Self.table.withUnsafeBufferPointer { table in
      data.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
        for byte in bytes {
          crc = table[Int((crc ^ UInt32(byte)) & 0xFF)] ^ (crc >> 8)
        }
      }
    }
    value = ~crc
  }
}

private struct ByteReader {
  let data: Data

  init(_ data: Data) {
    self.data = data
  }

  func u16(_ at: Int) throws -> Int {
    Int(try value(at, 2))
  }

  func u32(_ at: Int) throws -> UInt64 {
    try value(at, 4)
  }

  func u64(_ at: Int) throws -> UInt64 {
    try value(at, 8)
  }

  func bytes(_ at: Int, _ length: Int) throws -> Data {
    guard at >= 0, length >= 0, at + length <= data.count else { throw ZipError.invalid }
    return data.subdata(in: (data.startIndex + at) ..< (data.startIndex + at + length))
  }

  func lastIndex(of signature: UInt32, minimumLength: Int) -> Int? {
    stride(from: data.count - minimumLength, through: 0, by: -1).first { (try? u32($0)) == UInt64(signature) }
  }

  private func value(_ at: Int, _ length: Int) throws -> UInt64 {
    guard at >= 0, at + length <= data.count else { throw ZipError.invalid }
    return (0 ..< length).reduce(UInt64(0)) { result, index in
      result | UInt64(data[data.startIndex + at + index]) << (8 * index)
    }
  }
}

private extension Data {
  mutating func appendLE<T: FixedWidthInteger>(_ value: T) {
    Swift.withUnsafeBytes(of: value.littleEndian) { append(contentsOf: $0) }
  }
}
