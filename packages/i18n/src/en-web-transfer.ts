export const enWebTransfer = {
  transfer: {
    receive: 'Receive from phone',
    send: 'Send to phone',
    connectPhone: 'Connect to PC',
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
      `${count} clips use ${codec}, which this phone cannot play.`,
    interrupted:
      'The transfer was interrupted. Try again to resume where it stopped.',
    badCode: 'Enter the 16-character code shown on your phone.',
  },
}
