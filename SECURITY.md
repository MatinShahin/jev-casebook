# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Report them privately through GitHub's **Security → Report a vulnerability** on this repository, or contact the maintainer, [Matin Shahin](https://github.com/MatinShahin).

Include what you found, how to reproduce it, and its impact. You can expect an acknowledgement within a few days.

## Scope

In scope: the web app, the local relay server (`server.js`) and the scripts in this repository, for example key exposure, cross-site scripting through case inputs or model output, or path traversal in the server.

Out of scope: OpenRouter's and TypeSafe's own services, and the behaviour of the Jev model itself.

## Handling of API keys

- The app sends your OpenRouter key only to OpenRouter, or to the local server running on your own machine.
- The key is stored only if you tick **Remember**, and then only in your browser's local storage.
- The local server binds to `127.0.0.1` and never writes keys to disk.
