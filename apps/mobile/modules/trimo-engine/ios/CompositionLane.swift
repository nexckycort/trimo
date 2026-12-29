func compositionLane(preferred: Int, count: Int, available: (Int) -> Bool) -> Int {
  if available(preferred) { return preferred }
  return (0..<count).first(where: available) ?? count
}
