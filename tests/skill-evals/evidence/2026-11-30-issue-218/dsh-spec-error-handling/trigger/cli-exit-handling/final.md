The skill clearly applies: invalid configuration and an unavailable checker are expected CLI failures represented by stable exit codes, and the test contract should assert those exact machine-readable statuses rather than relying on stdout text. This directly falls within its scope for exit statuses and expected-failure tests.

SELECT: dsh-spec-error-handling