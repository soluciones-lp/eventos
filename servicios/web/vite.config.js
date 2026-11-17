import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, Vite cumple el papel de Nginx: /api/<servicio>/... → http://<host>:<puerto>/<servicio>/...
// (igual que infra/nginx/entradasya.conf). payments y notifications no aparecen porque son internos.
const SERVICES = { auth: 3001, events: 3002, orders: 3003, tickets: 3005, checkin: 3007 };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const host = env.DEV_SERVICES_HOST || 'localhost';

  const proxy = Object.fromEntries(
    Object.entries(SERVICES).map(([name, port]) => [
      `/api/${name}`,
      {
        target: `http://${host}:${port}`,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    ]),
  );

  return {
    plugins: [react()],
    server: { port: 5173, proxy },
  };
});
