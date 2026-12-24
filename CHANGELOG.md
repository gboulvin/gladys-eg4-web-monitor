# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-16

### Added

- First version of the EG4 Web Monitor integration, created from the Gladys JavaScript template.
- EG4 / Luxpower hybrid inverter device (solar, battery, grid, home consumption, temperature), read locally over Modbus TCP or through the EG4 cloud portal, with the "prefer the local connection" choice and a cloud fallback shown as a degraded badge.
- Scene triggers `battery_low`, `grid_status_changed` and `inverter_fault`, scene action `refresh_inverter` and the `inverter_status` dashboard widget.
- A "Test the connection" button in the configuration.
- Real descriptions and texts in English, French, German and Spanish.
- Cover image and documentation (en, fr, de, es).

### Changed

- The SDK `@gladysassistant/integration-sdk` is at its latest version (0.16.1).

### Removed

- The demonstration devices, weather provider, scene entries and widget of the template.

[Unreleased]: https://github.com/gboulvin/gladys-eg4-web-monitor/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-eg4-web-monitor/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-eg4-web-monitor/releases/tag/v1.1.0
