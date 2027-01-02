# FSUGG

A community-maintained **EA SPORTS FC 27 Web App userscript**, based on FSU. Adds SBC, transfer, evolution and pack-interface enhancements through Tampermonkey.

[简体中文](./README.md) · [Install](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js) · [Changelog](./CHANGELOG.md) · [Releases](https://github.com/st4allen/fsugg/releases) · [Issues](https://github.com/st4allen/fsugg/issues)

[![CI](https://github.com/st4allen/fsugg/actions/workflows/ci.yml/badge.svg)](https://github.com/st4allen/fsugg/actions/workflows/ci.yml)

## Features

- **SBCs**: rating completion, puzzle-inventory solving, points solving and recent shortcuts, basic/Daily Upgrade quick completion.
- **Player protection**: locks and exclusions, current-squad exclusion, independent standard/points rating caps.
- **Transfers**: list prices, low-price form filling, direct quick auctions and successful-listing price notifications.
- **Packs**: full-name, quantity and tradeability filtering, with selection preserved across sorting/reloads; enabled by default.
- **Auto opening**: choose an owned pack and quantity, route items automatically, stop on capacity/errors, and summarize player ratings and destinations.
- **Evolution and UI**: compatibility fixes, dialog lifecycle handling and unified settings.

## Quick install

1. Install [Tampermonkey](https://www.tampermonkey.net/) and follow its instructions to enable userscripts.
2. Disable other FSU variants. Open **[Install FSUGG](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.user.js)**, review the name, publisher and permissions, then confirm.
3. Reload the [EA Web App](https://www.ea.com/ea-sports-fc/ultimate-team/web-app/) and check the loading notification and configuration.

> The install link is served over the jsDelivr CDN and becomes available after the first stable release syncs to the `cdn` branch. If unavailable, download the installer from [GitHub Releases](https://github.com/st4allen/fsugg/releases); the Pages site is a fallback mirror. Old FSU settings do not migrate automatically: retain backups and recheck locks/exclusions.

See the [installation guide](./docs/installation-guide.md) for migration and troubleshooting. Tampermonkey checks [update metadata](https://cdn.jsdelivr.net/gh/st4allen/fsugg@cdn/stable/fsugg.meta.js). Only release tags sync to the CDN stable channel; merging a PR does not immediately update installed scripts.

## Status and risks

Current stable release: **27.1.1**. The beta pre-release channel is only for follow-up validation and is not shipped with the stable channel.

- **Not affiliated with EA, FUT.GG, FUTBIN or other providers.** No promise of protection from account penalties.
- Auctions, player moves and SBC submissions affect real assets. Review your selection and settings; do not trade or submit solely for debugging.
- EA changes and third-party data/dependency failures can break features. Complex solving is not guaranteed globally optimal; unknown prices must not be treated as zero.
- Broad network permissions, including `@connect *`, remain. This is not a least-privilege-audited version.

See [third-party services and privacy](./docs/installation-guide.md#第三方服务与隐私) for details.

## Documentation

The detailed guides are currently maintained in Chinese; code identifiers and commands are unchanged.

| Guide | Contents |
|---|---|
| [Documentation index](./docs/index.md) | User, contributor and maintainer entry points |
| [Installation](./docs/installation-guide.md) | Installation, updates, migration and troubleshooting |
| [Usage](./docs/user-guide.md) | SBC settings, shortcuts, transfers and packs |
| [Contributing and development](./docs/contributing-guide.md) | Local setup, validation, issues, PRs and review |
| [How to release](./docs/release-guide.md) | Pages setup, versions, tags, verification and rollback |
| [Cloudflare mirror](./docs/cloudflare-pages-guide.md) | Same-version deployment and update-source boundaries |
| [Development handoff](./docs/development-guide.md) | Architecture, debugging lessons and AI onboarding |
| [Coins-loss investigation](./docs/analysis/27.1.3-coins-loss-investigation.md) | Source-level audit of coins/player-card paths and remaining gaps |

## Contributing

Bug reports, tests, translations and focused compatibility fixes are welcome. Read the [contribution guide](./docs/contributing-guide.md) and provide sanitized reproduction steps. Never publish cookies, tokens or account details.

AI entry point: [AGENTS.md](./AGENTS.md). Skills: [development/debugging](./.agents/skills/fsugg-develop-debug/SKILL.md) · [inventory SBC operations](./.agents/skills/fsugg-sbc-inventory/SKILL.md).

## Credits and license

Based on **FSU by Futcd_kcka**, with attribution preserved under the [MIT License](./LICENSE). Thanks to the original author and contributors. FSUGG maintenance and updates are independent of upstream FSU. Third-party services, brands and data remain subject to their owners' rights.
