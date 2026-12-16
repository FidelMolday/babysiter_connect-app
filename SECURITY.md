# Security Policy

## Supported Versions

Only the latest commit on the `main` branch receives security updates.

## Reporting a Vulnerability

This application handles user authentication, payments (Stripe), and personal data including information about children. Security is taken seriously.

**Do not report security vulnerabilities via public GitHub issues.**

Instead, please report them directly to the repository owner:

- Open a draft security advisory on GitHub: https://github.com/dhecaptain/babysitter-connect/security/advisories
- If the issue is time-sensitive, contact the maintainer directly through their GitHub profile

You should receive a response within 48 hours. If you don't, follow up.

## What to include

- A clear description of the vulnerability
- Steps to reproduce (proof of concept is helpful)
- The potential impact
- Any suggested fix (if you have one)

## Scope

The following are in scope:

- Authentication and session management flaws
- Payment/billing vulnerabilities
- Data exposure (PII, children's information)
- Authorization bypasses
- Injection vulnerabilities (SQL, XSS, etc.)
- Race conditions affecting bookings or payments

## Out of scope

- Reports about missing security headers on personal development instances
- Rate limiting on non-authentication endpoints (already tracked)
- Theoretical attacks without a practical reproduction

## Disclosure Policy

We follow coordinated disclosure:

1. Reporter submits vulnerability
2. Maintainer confirms and assesses within 48 hours
3. Fix is developed and tested
4. Fix is deployed
5. Public disclosure after 30 days or by mutual agreement

## Recognition

We will acknowledge security researchers who report valid vulnerabilities in the commit message of the fix (unless anonymity is requested).

## Legal Safe Harbor

Research conducted in accordance with this policy is considered authorized and will not result in legal action. You are permitted to test against your own deployment of this open-source software.
