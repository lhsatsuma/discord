# Dashboard backend guidance

- Use the PHP and Composer versions declared by the repository and CI.
- Keep dependency changes intentional and commit the matching `composer.lock`.
- Do not install tools or run remote shell scripts as part of routine code changes.
- Preserve existing Laravel conventions and keep credentials in environment variables.