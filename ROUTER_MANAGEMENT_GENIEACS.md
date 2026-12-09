# STAR COMMUNICATION Router Management — GenieACS / TR-069

This change adds an owner-scoped Router Management API to the existing STAR-COMMUNICATION95 backend.

## Deployment architecture

GenieACS requires separate CWMP, NBI, File Server, and optionally UI services. Customer routers must reach the CWMP endpoint. Keep NBI private: GenieACS documents NBI as unauthenticated by design and loopback-bound by default.

Recommended layout:
- Keep the existing STAR API on its current Render service.
- Deploy GenieACS as a separate Docker-based service only after confirming the chosen Render networking and public hostname can deliver router CWMP traffic over HTTPS. If Render cannot expose the required CWMP listener, use a small VPS for the CWMP-facing service.
- Use an external MongoDB database for GenieACS persistence.
- Keep NBI private (private networking or a private authenticated proxy); STAR API connects using GENIEACS_NBI_URL.
- Publish only the CWMP endpoint to routers. Do not publish NBI or the GenieACS UI without access controls.
- Configure a stable ACS hostname, TLS, and periodic Inform on each supported router.

## STAR API Render environment variables

- GENIEACS_NBI_URL — private URL for GenieACS NBI, e.g. http://genieacs-nbi.internal:7557
- GENIEACS_NBI_TOKEN — optional Bearer token accepted by a private reverse proxy in front of NBI
- GENIEACS_NBI_USERNAME and GENIEACS_NBI_PASSWORD — optional Basic Auth credentials for that private proxy

Never set GENIEACS_NBI_URL to a public unauthenticated NBI endpoint.

## API

All endpoints require a valid STAR owner JWT:
- GET /api/router-management/status
- GET /api/router-management/devices
- POST /api/router-management/devices/link body: { "acsDeviceId": "...", "customerId": "SC001" }
- DELETE /api/router-management/devices/:id/link
- GET /api/router-management/devices/:id/summary
- POST /api/router-management/devices/:id/actions/reboot
- POST /api/router-management/devices/:id/actions/refresh
- POST /api/router-management/devices/:id/wifi body: { "ssid": "...", "password": "...", "band": "2.4" }

Mappings are company-owner scoped in MongoDB collection router_devices. Wi-Fi passwords are never returned by this API.

## Compatibility and safety

TR-069 is not universally enabled on consumer routers. Each exact model and firmware must support CWMP and be configured with the ACS URL, periodic Inform, and connection-request settings. Parameter names differ by vendor and firmware. Initial Wi-Fi writes use common TR-181 paths and must be verified per model before production. PPPoE changes, WAN disable, factory reset, and bulk operations remain disabled until vendor-specific parameter maps and rollback safeguards are added.

## Implementation boundary

This commit provides the secure, company-scoped backend adapter and deployment contract. It does not claim routers are online or controllable until GenieACS is deployed, NBI is privately connected, and routers are provisioned to report to ACS.
