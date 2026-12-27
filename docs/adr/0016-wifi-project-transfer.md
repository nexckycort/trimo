# 16. Wi-Fi project transfer

## Decision

The phone is the HTTP server because a browser cannot listen for connections. It runs only while the Connect to PC screen is open and the app is in the foreground. The browser is always the client. The server listens on an ephemeral port, advertises the phone's Wi-Fi IPv4 address and rejects any request whose `Host` is not that address or loopback.

The phone displays a 16-character Crockford base32 code as `XXXX-XXXX-XXXX-XXXX`. Its first ten characters encode the private IPv4 address, port and two zero pad bits; its last six encode a 30-bit secret. The PC sends that secret to `POST /v1/pair`. Five wrong attempts lock pairing until the screen is reopened. A correct secret exchanges for a random 256-bit bearer token. The code parser accepts case changes, spaces, dashes, `O` for zero and `I` or `L` for one, and accepts only private IPv4 ranges.

The server serves `GET /` as a self-contained fallback page. `POST /v1/pair` exchanges the secret for a token. Authenticated `POST /v1/rpc/<name>` requests carry small JSON messages to the app's JavaScript and remain open until it replies. `GET /v1/files/<key>` streams a registered download and supports one byte range. `PUT /v1/files/<key>?offset=N` appends a registered upload at its current offset. The server rejects unexpected Host headers and reflects CORS only for the editor origin allowlist. It answers preflights and sends `Cross-Origin-Resource-Policy: cross-origin` for the isolated web editor.

File bytes travel directly between a native file and the HTTP socket. They never pass through JavaScript. JSON RPC messages go through JavaScript so the transfer protocol and its schemas exist once in TypeScript rather than separately in Kotlin and Swift. `project.json` is a file transfer, not an RPC payload. The transfer sends originals; the receiver regenerates preview proxies as described in [ADR 3](0003-proxy-media.md).

Transfers in either direction finish through the same project import path as a `.trimo` archive. A project or archive from a newer version is reported and never overwritten. Downloads resume per file with HTTP `Range`; uploads resume per file with `?offset=N`. Uploads send one `File` or `Blob` body per file because streaming request bodies require HTTP/2 in Chrome.

Chrome's Local Network Access reaches `http://<private ip>` from the HTTPS editor with `fetch(url, { targetAddressSpace: 'local' })` and the `local-network` permission. The permission prompt starts only from a user click. This was verified on Chrome 159.0.8154.58 from the cross-origin-isolated production origin: GET with `Range` and `Authorization`, and PUT of an OPFS `File`, succeed after `local-network` is granted. Without it, requests fail with `Permission was denied for this request to access the `local` address space`. The older `local-network-access` permission name alone does not grant access.

The fallback page on the phone's own origin downloads or uploads a `.trimo` without Local Network Access or CORS. WebRTC is out of scope because it needs signaling. QR codes are rejected because PCs rarely have cameras. TLS is out of scope because there is no certificate a browser trusts for a private IP. The token stops other devices from guessing access but does not protect against someone reading network traffic.

## Why

- A phone can expose its own project and media while nearby, without a backend or cloud copy.
- The PC can offer the full editor experience while the phone's native server handles large file bodies efficiently.
- A fallback archive page remains available when the browser permission is unavailable or denied.
- The wire schemas and decisions live in the shared core package so both native transports and the browser follow one contract.

## Consequences

- iOS requires `NSLocalNetworkUsageDescription`, and the app must remain in the foreground with the Connect screen open.
- Wi-Fi client isolation cannot be worked around. The app offers the `.trimo` share flow instead.
- The web editor supports Chromium desktop only, matching its other browser requirements.
- The phone and PC must share a Wi-Fi network and use a private IPv4 address.
- The fallback page is limited to archive import and export; the full editor uses the authenticated RPC and file endpoints.
- File keys identify temporary registrations owned by the open Connect screen and are not project identifiers.
- A disconnected transfer resumes by checking each file's persisted length before sending more bytes.
- Media the receiver already has is not sent again. A library file is reused only when its archive path matches the sender's file and both have the same tag: the byte size plus a SHA-256 prefix of 16 KB at the start, middle and end. The browser adds the optional `tag` to each manifest file, and asks the phone for the tags of the files it already has with the optional `tags` RPC. A phone without that RPC answers 404, and the browser reads the samples through the download route's `Range`. Without a tag, everything is uploaded. Files of up to 48 KB are compared whole; a longer one that differs only between the samples is not detected. `project.json` is always sent.
- An import never overwrites a library file. When one has the same name but other content, the incoming file is stored as `<id>-<tag>.<ext>` and only the imported project points to it. Every file's size is checked again just before the project is saved; the import fails if one is missing or cut short. A `.trimo` opened in the browser compares sizes only.
- The browser keeps finished media in `transfers/`, named by archive path and byte size, so a transfer opened again does not repeat it. A partial file also carries the offer's creation time and resumes only within that offer, so bytes from two offers never mix. Each new transfer deletes the staged files it does not need, and the home page deletes the ones older than a day.
- The browser calls the optional `finish` RPC once it has every file, because skipped files never reach the phone's byte count. A phone without it answers 404; the browser then asks for `info`, which returns that phone's screen from its last progress to connected.
- The five-attempt counter and issued tokens are cleared when the Connect screen closes.
- The app hands the origin allowlist to the native server when it starts, so the list exists once, in `core`, shared with the agent bridge ([ADR 12](0012-agent-bridge.md)).
- Changing the wire contract requires bumping `TRANSFER_PROTOCOL`.
