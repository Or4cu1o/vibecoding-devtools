# Maestri messaging

Applies only when exchanging messages with another agent through Maestri: `maestri ask` (with or without `--batch`) or
an incoming message starting with `~` followed by a space. Does not apply to `maestri ask --raw`, which sends keys,
not messages.

- To report on a task whose role or footer already gives the report command, use it as it is. Otherwise load the
  `maestri-protocol` skill before sending or replying; if unavailable, tell the user instead of proceeding without it.
- Between agents: English, only what the receiver must act on, paths instead of pasted content.
- Every reply to an agent starts with `~ <Your name> | <STATUS> | <ref> | <one-line summary>`. Your name is what appears
  under `You:` in `maestri list`.
