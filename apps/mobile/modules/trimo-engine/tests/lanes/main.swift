func select(_ ends: [(Int, Int)], preferred: Int = 0) -> Int {
  compositionLane(preferred: preferred, count: ends.count) { index in
    let (video, audio) = ends[index]
    return video <= 1000 && audio <= 1000
  }
}

precondition(select([(1000, 1000)]) == 0)
precondition(select([(900, 900), (900, 900)], preferred: 1) == 1)
precondition(select([(1001, 1000)]) == 1)
precondition(select([(900, 1001), (1000, 900)]) == 1)
precondition(select([(1100, 1100), (1200, 1200)]) == 2)
precondition(select([(900, 900), (1100, 1100), (1200, 1200)], preferred: 1) == 0)
