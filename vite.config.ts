import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

// Serves api/staff.ts at /api/staff during `npm run dev`, the way Vercel serves it in production.
function staffApiDev(): Plugin {
  return {
    name: 'staff-api-dev',
    configureServer(server) {
      Object.assign(process.env, loadEnv(server.config.mode, process.cwd(), ''));
      server.middlewares.use('/api/staff', async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const { handle } = await server.ssrLoadModule('/api/staff.ts');
        const response: Response = await handle(
          new Request(`http://localhost${req.originalUrl}`, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: chunks.length ? Buffer.concat(chunks) : undefined,
          }),
        );
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), staffApiDev()],
  define: {
    // Lets an error report say which deployment it came from.
    __APP_RELEASE__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? ''),
    __APP_ENVIRONMENT__: JSON.stringify(process.env.VERCEL_ENV ?? 'local'),
  },
  build: {
    // Sentry reads these to show our own code in error reports. The repository is public, so they reveal nothing new.
    sourcemap: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3001,
  },
});
