# Contributing to GCP DevKit

Thank you for helping. Bug reports, small fixes and clearer texts are all welcome.

- **Found a problem?** Open an [issue](https://github.com/mohitkale/gcp-devkit/issues) with what you did, what you expected and what happened.
- **A larger change?** Open an issue first, so that nobody does work that does not fit.
- **A security problem?** Read [SECURITY.md](SECURITY.md) first.

## Run the tests

You need Node.js 22 or later.

```bash
node tests/run.js            # the hooks and examples
node tests/post-tool-use.js  # the reminder hook
node tests/content.js        # the texts
node tests/cost-check.js     # the cost check
node tests/skills.js         # the skill format
```

No test needs a Google Cloud project.

GitHub runs the checks again on every pull request.

## Rules

- Never use a real project id, service account or key in a test, an issue or a pull request.
- Skills read first, and ask before a change.
- Say in the pull request what you tested, and what you did not test.

By contributing, you agree that your work is published under the [MIT license](LICENSE).
