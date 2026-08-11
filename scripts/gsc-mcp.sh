#!/usr/bin/env sh
# Launcher for the Search Console MCP server (`gsc` in .mcp.json).
#
# The server wants GSC_CREDENTIALS_PATH — a path to a service-account key file.
# That is fine on a laptop, where the file downloaded from Google Cloud stays
# put. It does not work in Claude Code on the web: the container is rebuilt
# from the repo each session and reclaimed afterwards, so there is no file to
# point at, and the key must not live in the repo.
#
# So this accepts the key as an environment variable instead — which the web
# environment can hold, and which never touches the working tree — and
# materialises it at 0600 in a temp directory for the server to read.
#
# Set exactly one of:
#   GSC_CREDENTIALS_PATH       absolute path to the key file (laptop)
#   GSC_SERVICE_ACCOUNT_JSON   the key file's contents (web environment)
#   GSC_SERVICE_ACCOUNT_B64    the same, base64-encoded, if a settings UI
#                              mangles quotes or newlines
#
# An explicit GSC_CREDENTIALS_PATH always wins, so a laptop setup is untouched.
#
# Nothing here may write to stdout: stdout is the MCP JSON-RPC channel and one
# stray line desynchronises the protocol. Diagnostics go to stderr.

set -e

if [ -z "$GSC_CREDENTIALS_PATH" ]; then
  json=""
  if [ -n "$GSC_SERVICE_ACCOUNT_JSON" ]; then
    json=$GSC_SERVICE_ACCOUNT_JSON
  elif [ -n "$GSC_SERVICE_ACCOUNT_B64" ]; then
    json=$(printf '%s' "$GSC_SERVICE_ACCOUNT_B64" | base64 -d 2>/dev/null) || {
      echo "gsc-mcp: GSC_SERVICE_ACCOUNT_B64 is not valid base64" >&2
      json=""
    }
  fi

  if [ -n "$json" ]; then
    dir="${TMPDIR:-/tmp}/gsc-mcp-$(id -u)"
    mkdir -p "$dir"
    chmod 700 "$dir"
    file="$dir/service_account.json"
    # umask before the redirect: the file must never exist world-readable, not
    # even for the instant between creation and a later chmod.
    (umask 077; printf '%s' "$json" > "$file")
    GSC_CREDENTIALS_PATH=$file
    export GSC_CREDENTIALS_PATH
  fi
fi

# Without a credential the server still starts and answers every tool with a
# readable error, which is a better failure than a dead MCP connection.
exec uvx mcp-search-console "$@"
