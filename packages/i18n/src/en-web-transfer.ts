export const enWebTransfer = {
  transfer: {
    receive: 'Receive from phone',
    send: 'Send to phone',
    connectPhone: 'Connect to PC',
    receiveHint:
      'Open the project on your phone, choose Share, then Connect to PC.',
    sendHint: 'On your phone’s home screen, open Connect to PC.',
    codeLabel: 'Phone code',
    connect: 'Connect',
    connecting: 'Connecting to your phone…',
    preparing: 'Preparing the project…',
    cancel: 'Cancel',
    close: 'Close',
    retry: 'Retry',
    sendAnyway: 'Send anyway',
    cancelSend: 'Cancel',
    updatePhone: 'Update Trimo on the phone before transferring this project.',
    busy: 'The phone is already receiving another project. Try again shortly.',
    sent: 'The project is on your phone. Trimo is preparing its previews there.',
    progress: (bytes: string, total: string) => `${bytes} of ${total}`,
    progressLabel: 'Transfer progress',
    wrongCode:
      'That code is not correct. Check the code on your phone and try again.',
    locked:
      'Too many incorrect attempts. Reopen the screen on your phone to get a new code.',
    unreachable:
      'Check that both devices are on the same Wi-Fi. Guest and public networks often block devices from seeing each other. You can use a .trimo file instead.',
    permissionDenied:
      'Allow local network access for this site in Chrome: open the site settings from the address bar, set Local network access to Allow, then try again.',
    nothingOffered: 'Open the project on your phone and choose Connect to PC.',
    tooOld:
      'The phone app is too old to transfer projects. Update Trimo on your phone and try again.',
    noSpacePhone:
      'There is not enough free space on the phone for this project.',
    undecodable: (count: number, codec: string) =>
      count === 1
        ? `1 clip uses ${codec}, which this phone cannot play.`
        : `${count} clips use ${codec}, which this phone cannot play.`,
    interrupted:
      'The transfer was interrupted. Try again to resume where it stopped.',
    badCode: 'Enter the 16-character code shown on your phone.',
  },
}
