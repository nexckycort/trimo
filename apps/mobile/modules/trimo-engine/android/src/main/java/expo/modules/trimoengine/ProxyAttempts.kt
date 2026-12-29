package expo.modules.trimoengine

internal class ProxyAttempts {
  enum class Action { RETRY, REJECT, IGNORE }

  private var fast = true

  fun accepts(fastest: Boolean) = fast == fastest

  fun failed(fastest: Boolean): Action {
    if (!accepts(fastest)) return Action.IGNORE
    if (!fastest) return Action.REJECT
    fast = false
    return Action.RETRY
  }
}
