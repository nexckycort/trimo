# 17. Projects reference gallery media

## Decision

On Android, a video or photo picked from the gallery is not copied. The asset's `uri` is the photo picker's `content://` address, and the app keeps read access to it with `takePersistableUriPermission`. No storage permission is requested.

Media is still copied into `<documents>/media` when there is nothing stable to point at: items that live only in the cloud, pickers other than the system one, recordings, voice-overs, reversed clips, cutouts, stickers, imported `.trimo` files and media shared from another app, whose access ends with the activity that received it. Projects made before this change keep their copies.

iOS still copies every pick.

## Why

A copy doubles the space of every imported video: a minute of 4K is about 350 MB. Copies were by far the largest thing the app stored.

## Consequences

- Deleting a video from the gallery leaves a hole in the projects that use it. The editor checks its gallery media when a project opens and whenever the app comes back to the foreground, names the affected clip, and blocks the export until it is replaced. While its proxy exists, the preview keeps playing it.
- The app never deletes gallery media: `deleteMediaFiles` skips `content://` addresses, and the engine only reads them.
- Android keeps at most 5,000 of these grants per app and drops the oldest. The orphan sweep releases those no project uses.
- Reinstalling the app or moving to another phone loses the grants. Sharing a project as `.trimo` still packs the originals.
