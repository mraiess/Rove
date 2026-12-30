# MCP connection

MCP means Model Context Protocol. No MCP server or external connection is configured for this project. The rental desk and customer trip page operate independently of MCP.

## Proposed use

Use optional development tooling for reading the project's Markdown or querying synthetic staging records. Limit initial tools to named operations such as `get_requirements`, `list_sample_bookings` and `get_sample_booking`. Tool descriptions and structured inputs should state which environment they use. Exclude generic database queries, identity documents, raw customer photos and payment credentials.

## Connection checklist

1. Confirm the user-authorized client, server, environment and data scope.
2. Register the chosen server in that client's project-scoped configuration after reviewing the server's capabilities and transport.
3. For remote access, use the server's supported authentication with a scoped credential in a secret store. Grant read-only access to synthetic records. Avoid credentials in repository configuration.
4. Inspect the advertised tools and call a read-only sample. Test denied cross-tenant reads and revoked credentials.
5. Record the approved server, access scope, owner and removal steps here. Remove the connection from the client and revoke its credential when retired.

Any staff-facing MCP capability needs a separate review of roles, audit, response fields and safeguards on tool actions.
