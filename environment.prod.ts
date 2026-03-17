// environment.prod.ts  (production — Docker)
export const environment = {
  production: true,
  apiUrl: '/api/v1',      // nginx reverse-proxies to backend:3000
  wsUrl:  '',             // same origin when behind nginx
};
