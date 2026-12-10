# SmartStudio AI — REST API Reference (`/api/v1`)

Interactive Swagger UI is served at `GET /api/docs`.

## Endpoints Summary

- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/session`, `POST /auth/forgot-password`, `GET /auth/me`
- **Studios**: `GET /studios/me`, `PATCH /studios/me`, `GET /studios/me/team`, `POST /studios/me/team`, `DELETE /studios/me/team/:memberId`
- **Events**: `GET /events`, `POST /events`, `GET /events/:id`, `PATCH /events/:id`, `DELETE /events/:id`, `POST /events/:id/duplicate`, `POST /events/:id/qr`, `GET /events/:id/qr-poster`, `GET /events/:id/stats`
- **Photos**: `GET /events/:id/photos`, `POST /events/:id/photos/upload`, `POST /events/:id/photos/upload-zip`, `POST /events/:id/photos/upload-chunk`, `PATCH /events/:id/photos/bulk`, `POST /events/:id/photos/reindex`
- **People**: `GET /events/:id/people`, `POST /events/:id/people/cluster`, `PATCH /events/:id/people/:clusterId`, `POST /events/:id/people/merge`, `POST /events/:id/people/:clusterId/split`
- **Albums**: `GET /events/:id/albums`, `POST /events/:id/albums`, `POST /events/:id/albums/auto-suggest`, `PATCH /events/:id/albums/:albumId`, `GET /events/:id/albums/:albumId/pdf`
- **Client Portal**: `POST /portal/access`, `POST /portal/match`, `GET /portal/gallery/:eventId`, `GET /portal/favourites/:eventId`, `POST /portal/favourites`, `POST /portal/like/:photoId`, `POST /portal/download`, `POST /portal/share`, `GET /portal/share/:token`, `POST /portal/takedown`
- **Billing**: `GET /billing/plans`, `GET /billing/summary`, `POST /billing/checkout`, `POST /billing/webhooks/:provider`, `GET /billing/invoices/:paymentId/pdf`
- **Admin**: `GET /admin/analytics`, `GET /admin/studios`, `PATCH /admin/studios/:id/status`, `DELETE /admin/studios/:id`, `POST /admin/studios/:id/impersonate`, `GET /admin/plans`, `POST /admin/plans`, `GET /admin/logs`, `GET /admin/users`, `GET /admin/takedowns`, `GET /admin/settings`, `PATCH /admin/settings`
