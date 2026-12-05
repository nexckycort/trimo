;(function (global) {
  var now = function () {
    return global.nativePerformanceNow ? global.nativePerformanceNow() : Date.now()
  }
  var define = global.__d
  var started = now()
  var self = {}
  var total = {}
  var stack = []
  var count = 0
  var dumped = 0
  var log = function (message) {
    if (global.nativeLoggingHook) global.nativeLoggingHook('TRIMOPROF ' + message, 1)
  }
  var dump = function (label) {
    var ids = Object.keys(self).sort(function (a, b) {
      return self[b] - self[a]
    })
    log(label + ' at=' + Math.round(now() - started) + 'ms modules=' + count)
    for (var i = 0; i < ids.length && i < 60; i += 6)
      log(
        label +
          ' ' +
          ids
            .slice(i, i + 6)
            .map(function (id) {
              return id + ':' + self[id].toFixed(1) + '/' + total[id].toFixed(1)
            })
            .join(' ')
      )
  }
  global.__trimoProfileDump = dump
  global.__d = function (factory, id, deps) {
    var wrapped = function () {
      var begin = now()
      stack.push(0)
      try {
        return factory.apply(this, arguments)
      } finally {
        var elapsed = now() - begin
        var children = stack.pop()
        self[id] = elapsed - children
        total[id] = elapsed
        count++
        if (stack.length) stack[stack.length - 1] += elapsed
        if (!stack.length && dumped < 3 && now() - started > [400, 1500, 6000][dumped]) {
          dumped++
          dump('dump' + dumped)
        }
      }
    }
    return define(wrapped, id, deps)
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
