# 17. Projects reference gallery media

## Decision

On Android, a video or photo picked from the gallery is not copied. The asset's `uri` is the photo picker's `content://` address, and the app keeps read access to it with `takePersistableUriPermission`. No storage permission is requested.

Media is still copied into `<documents>/media` when there is nothing stable to point at: items that live only in the cloud, pickers other than the system one, recordings, voice-overs, reversed clips, cutouts, stickers, imported `.trimo` files and media shared from another app, whose access ends with the activity that received it. Projects made before this change keep their copies.

On iOS, a picked video is referenced as `ph://<local identifier>` and played from the original in the photo library, so later edits in Photos don't change the project. The app asks for photo library access after the first video is picked, never before. It copies the pick when access is denied, when limited access leaves that video out, and when the video is edited in Photos or lives only in iCloud. Photos are always copied: they are small, and the app shows them straight from their file.

Photos ties the right to read a library file to the `AVURLAsset` it hands out. `GalleryMedia` keeps those assets for the life of the process, and every reader goes through `openMediaURL`.

## Why

A copy doubles the space of every imported video: a minute of 4K is about 350 MB. Copies were by far the largest thing the app stored.

## Consequences

- Deleting a video from the gallery leaves a hole in the projects that use it. The editor checks its gallery media when a project opens and whenever the app comes back to the foreground, names the affected clip, and blocks the export until it is replaced. While its proxy exists, the preview keeps playing it. Without one, the preview plays the rest of the project: a missing clip is black for as long as it lasted, a missing overlay or sound is left out, and the timeline and the template slots mark it as not available.
- The app never deletes gallery media: `deleteMediaFiles` skips `content://` and `ph://` addresses, and the engine only reads them.
- Android keeps at most 5,000 of these grants per app and drops the oldest. The orphan sweep releases those no project uses.
- iOS may move a referenced original to iCloud to free space. The engine downloads it again when it needs it; without a connection it is reported as unavailable.
- Reinstalling the app or moving to another phone loses the grants. Sharing a project as `.trimo` still packs the originals.
