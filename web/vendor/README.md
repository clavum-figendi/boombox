# Vendored fflate

`fflate.js` is the unmodified `package/esm/browser.js` from **fflate 0.8.2**.
`fflate-LICENSE.txt` is the tarball's unmodified MIT license.

Source: https://registry.npmjs.org/fflate/-/fflate-0.8.2.tgz

npm tarball integrity (SHA-512, base64):
`cPJU47OaAoCbg0pBvzsgpTPhmhqI5eJjh/JIu8tPj5q+T7iLvW/JAYUqmE7KOB4R1ZyEhzBaIQpQpardBF5z8A==`

The share codec imports only synchronous gzip encoding and chunked Gunzip; it
uses no network requests, workers, CompressionStream or DecompressionStream.
It checks CRC32 and uncompressed length independently and uses this pinned
Gunzip implementation's final DEFLATE bit position to reject trailing data.
