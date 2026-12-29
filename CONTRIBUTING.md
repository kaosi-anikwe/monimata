# Contributing to MoniMata

Thank you for helping. Bug reports and ideas are welcome as [issues](https://github.com/kaosi-anikwe/monimata/issues). For a security problem, follow [SECURITY.md](SECURITY.md) instead.

## Never share real financial details

This repository is public, and its history keeps everything. That goes for code, tests, comments, screenshots, issues and pull requests.

- **No real alerts, receipts or statements,** yours or anyone's, even with parts covered.
- **No real names, phone numbers, account numbers, references or email addresses.** Make them up, in the bank's own format and at the same length: `ADA OBI`, `8030001234`, `ada@example.com`.
- **No passwords, keys or `.env` files.**

If a bank's alert isn't read properly, open an issue that names the bank and describes the alert in made-up details.

If something real gets in, write to support@monimata.ng straight away. Deleting it in a new commit isn't enough.

## Before you write code

**We can't merge code from outside the team yet.** The [contributor agreement](docs/contributor-agreement.md) is a draft, and our lawyer has to check it first. Until then, issues are the best way to help.

After that, open an issue before any big change, so nobody's work is wasted.

## Sending a change

1. Set it up with the [API's guide](apps/api/README.md) or the [app's guide](apps/mobile/README.md). Signing in needs our auth service, which isn't public.
2. Keep each pull request to one thing, and say what you checked.
3. Run the checks for the part you changed. They run on the pull request too.
4. Start each new source file with the two licence lines. The commit hook adds them, or run `python3 scripts/licence_headers.py --fix`.
5. Agree to the contributor agreement the first time, in the way it describes.

Your own version of MoniMata needs its own name and logo: see [TRADEMARKS.md](TRADEMARKS.md).
