`dsh-spec-error-handling` clearly applies because this is a silent-failure review: a catch that discards all temporary-file cleanup failures could conceal an unexpected cleanup error or, if its scope includes the batch commit, falsely report a failed commit as successful. The handler should tolerate only explicitly safe cleanup failures and surface everything else.

SELECT: dsh-spec-error-handling