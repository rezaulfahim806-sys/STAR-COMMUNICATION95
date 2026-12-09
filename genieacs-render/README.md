# GenieACS on Render Free — proof of concept only

This isolated Docker service is a **temporary test deployment**, separate from the existing STAR API. It exposes only:
- `/cwmp`: public TR-069 CWMP endpoint for test routers.
- `/nbi/*`: NBI API protected by a long random Bearer token.
- `/health`: simple container health response.

GenieACS NBI itself remains bound to loopback and is never exposed without the token-checking reverse proxy. The GenieACS UI and firmware file server are intentionally omitted from this first test.

## Render service settings

Create a **new** Render Web Service from this same repository:
- Name: `star-genieacs-test`
- Runtime: Docker
- Branch: `feature/genieacs-render-free-poc` (after this PR is merged, use `main`)
- Dockerfile Path: `genieacs-render/Dockerfile`
- Plan: Free
- Health Check Path: `/health`

Do not change or replace the existing `star-communication-api` service.

## Required environment variables

Set these in the new Render service's Environment page. Never put the values in GitHub or send them in chat.

- `GENIEACS_MONGODB_CONNECTION_URL`: a dedicated persistent MongoDB database URI for GenieACS (for example a dedicated database on an external MongoDB Atlas cluster). Do not use Render Free Postgres or Free Key Value as GenieACS's MongoDB replacement.
- `GENIEACS_NBI_TOKEN`: a randomly generated secret with at least 40 characters, using only A-Z, a-z, 0-9, underscore, or hyphen.

Render supplies `PORT` automatically.

## After deploy

The public ACS URL will be:
`https://YOUR-GENIEACS-SERVICE.onrender.com/cwmp`

The STAR API's environment variables must then be set:
- `GENIEACS_NBI_URL=https://YOUR-GENIEACS-SERVICE.onrender.com/nbi`
- `GENIEACS_NBI_TOKEN` = exactly the same token set on the GenieACS test service.

Only after the new service deploys and the STAR API environment is updated should the Dashboard ACS status be tested.

## Important Free-tier limits

- Free web services sleep after 15 minutes without inbound traffic and take about a minute to wake.
- Free services have ephemeral local filesystems and no persistent disks.
- The GenieACS database must therefore be external and persistent.
- The NBI token protects the public NBI proxy, but the service is still a public test endpoint.
- Use only a spare test router, not customer production routers, until CWMP, database persistence, device compatibility, and security are verified.
- Router model/firmware must support and have TR-069 enabled. A model name alone does not guarantee support.

This setup is not production-ready and must not be used for mass router control or firmware rollout.
