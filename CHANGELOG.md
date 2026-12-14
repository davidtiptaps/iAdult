# Changelog

Plain-language notes for each release.

## [Unreleased]

- Added four environments (dev, test, staging, prod) with a safety check that stops dev and test from touching real data.
- Added a repeatable demo-data script and a release script skeleton.
- The server now serves the app and the API from one address, keeps everything in one data folder, and only listens on this laptop (Tailscale is the way in).
- Added automatic nightly backups with checksums, a restore command that refuses unsafe restores, and a doctor check.
- Added Windows scripts (verify, optional auto-start), Linux service and Docker files, and setup, backup, Tailscale and migration guides.
- Fixed the Start iAdult Server window when pnpm is not installed.
