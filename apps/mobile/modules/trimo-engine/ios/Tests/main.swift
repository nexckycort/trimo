import CoreImage
import Foundation

struct MaskSample: Decodable {
  let x: Int
  let y: Int
  let kept: Double
}

struct MaskCase: Decodable {
  let name: String
  let width: Int
  let height: Int
  let mask: TimelineMask
  let samples: [MaskSample]
}

let cases = try JSONDecoder().decode([MaskCase].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
let context = CIContext(options: [.workingColorSpace: NSNull(), .workingFormat: CIFormat.RGBAf])
var failures: [String] = []

func check(_ name: String, _ image: CIImage, _ test: MaskCase, at point: (MaskSample) -> CGPoint) {
  let width = Int(image.extent.width)
  let height = Int(image.extent.height)
  var pixels = [Float](repeating: 0, count: width * height * 4)
  context.render(
    image,
    toBitmap: &pixels,
    rowBytes: width * 16,
    bounds: CGRect(x: 0, y: 0, width: width, height: height),
    format: .RGBAf,
    colorSpace: nil
  )
  for sample in test.samples {
    let at = point(sample)
    let kept = Double(pixels[((height - 1 - Int(at.y)) * width + Int(at.x)) * 4])
    if abs(kept - sample.kept) > 0.02 {
      failures.append("\(name) (\(sample.x), \(sample.y)): \(kept) instead of \(sample.kept)")
    }
  }
}

for test in cases {
  let size = CGSize(width: test.width, height: test.height)
  let white = CIImage(color: .white).cropped(to: CGRect(origin: .zero, size: size))
  guard let filter = MaskFilter(test.mask, size: size) else {
    failures.append("\(test.name): the kernel does not compile")
    continue
  }
  check(test.name, filter.apply(to: white), test) {
    CGPoint(x: $0.x, y: test.height - 1 - $0.y)
  }
  let quarterTurn = CGAffineTransform(rotationAngle: .pi / 2).concatenating(CGAffineTransform(translationX: size.height, y: 0))
  check("\(test.name), turned", filter.apply(to: white.transformed(by: quarterTurn), placement: quarterTurn), test) {
    CGPoint(x: $0.y, y: $0.x)
  }
}

failures.forEach { print($0) }
print("\(cases.count) masks, \(failures.count) failures")
exit(failures.isEmpty ? 0 : 1)
