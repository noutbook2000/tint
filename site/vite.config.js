import { readFile, writeFile } from 'node:fs/promises';
import { defineConfig } from 'vite';

// Both headers let the browser use several cores for encryption.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

const near = (path) => new URL(path, import.meta.url);
const isAddress = (x) => x === null || /^0x[0-9a-fA-F]{40}$/.test(x);

/** Helps deploy.html on this computer: hands it the compiled contracts and writes down where they landed. */
const deployHelper = (mode) => ({
  name: 'deploy-helper',
  apply: 'serve',
  // Writing an address down must not reload the page: the wallet may be waiting for the second signature.
  handleHotUpdate: ({ file }) => (/deployments(\.local)?\.json$/.test(file) ? [] : undefined),
  configureServer(server) {
    server.middlewares.use('/deploy-data', async (req, res) => {
      try {
        // Only our own page may write.
        if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'same-origin') {
          let body = '';
          for await (const part of req) body += part;
          const { pot, dollars } = JSON.parse(body);
          if (!isAddress(pot) || !isAddress(dollars)) throw new Error('Not an address');
          const file = near(mode === 'hardhat' ? './src/deployments.local.json' : './src/deployments.json');
          const all = JSON.parse(await readFile(file, 'utf8'));
          Object.assign(mode === 'hardhat' ? all : all['97'], { pot, dollars });
          await writeFile(file, `${JSON.stringify(all, null, 2)}\n`);
          res.end('{}');
          return;
        }
        const code = async (name) => JSON.parse(await readFile(near(`../artifacts/contracts/${name}.sol/${name}.json`), 'utf8')).bytecode;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ pot: await code('Pot'), dollars: await code('TestDollars') }));
      } catch (e) {
        res.statusCode = 500;
        res.end(String(e.message));
      }
    });
  },
});

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [deployHelper(mode)],
  build: { target: 'es2022', rollupOptions: { input: ['index.html', 'round.html'] } },
  optimizeDeps: { exclude: ['@zama-fhe/sdk', '@fhevm/sdk'] },
  worker: { format: 'es' },
  server: { port: 4173, strictPort: true, headers },
  preview: { port: 4174, headers },
}));
