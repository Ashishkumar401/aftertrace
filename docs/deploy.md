# Hosting Aftertrace

The React build and Express API share one origin. The public service uses a separate persistent MongoDB database. Neither the demo server nor the Windows launcher is used on the host.

1. Push the extracted folder contents to a GitHub repository. Check that package.json and render.yaml are at the repository root. Exclude .env, data, node_modules and dist.
2. Provision a dedicated MongoDB Atlas database user limited to readWrite on aftertrace. Set the URI database name to aftertrace. Do not put credentials in source, chat or screenshots.
3. Create a [Render Blueprint](https://dashboard.render.com/blueprints) from that repository. Review the free plan before applying. Set MONGODB_URI in the secret prompt. Authorize the service's outbound IP ranges in the Atlas access list. Redeploy after configuring access if needed.
4. Confirm /healthz returns {"ok":true} and the public URL loads via HTTPS. The cookie requires HTTPS in production.
5. Register a unique username, create an incident, record a mitigation, change status, sign out and sign in again. Verify a different account cannot see it. Repeat after a redeploy.
6. Add the verified URL to README.md. Do not submit before completing and documenting the Code0 work.

For other Node hosts use Node 24, npm ci --include=dev, npm run build, then npm start with NODE_ENV=production and MONGODB_URI. Supply PORT if the platform does not. Only enable proxy trust when the reverse proxy topology has been verified.

For an evaluation workspace only. Registration is open and rate limiting is per process. Do not store sensitive production incident data. Remove test accounts at the database level after evaluation. Configure invite controls and monitoring before wider use.
