# Contributing

Thank you for considering contributing to Babysitter Connect.

## Code of Conduct

This project and everyone participating in it is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code.

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

By contributing, you agree that your contributions will be licensed under the same MIT License.

## Developer Certificate of Origin (DCO)

To protect the project and its users, every contribution must be signed off to certify that you have the right to submit it under the MIT License. This is the same approach used by the Linux Kernel and many other open source projects.

### How to sign off

Add a `Signed-off-by` line to your commit message:

```
Fix login rate limiting edge case

Signed-off-by: Your Name <your.email@example.com>
```

Git makes this easy:

```bash
git commit -s -m "Your commit message"
```

### What it means

By signing off, you certify that:

1. The contribution was created in whole or in part by you and you have the right to submit it under the MIT License.
2. The contribution is based on previous work that is covered by an appropriate license.
3. The contribution was not submitted to you by someone else without proper authorization.
4. You will not assert any patent rights related to the contribution against the project.

## How to contribute

1. Fork the repository.
2. Create a branch: `git checkout -b my-feature-branch`
3. Make your changes.
4. Run the tests: `pnpm test`
5. Run the type checker: `pnpm check`
6. Commit with a signed-off message: `git commit -s -m "Description of changes"`
7. Push to your fork and submit a pull request.

## Pull request guidelines

- Write clear, descriptive commit messages.
- Include tests for new features.
- Fix failing tests before submitting.
- Keep pull requests focused — one feature or fix per PR.
- Reference any related issues.
- Update documentation if needed.

## Development setup

```bash
# Install dependencies
pnpm install

# Set up environment variables (copy and configure)
cp .env.example .env

# Start development server
pnpm dev
```

## Questions?

Open a discussion on GitHub if you have questions about contributing.
