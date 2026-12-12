/** @type {import('next').NextConfig} */
const nextConfig = {
  // The engine (src/domain, src/costing, src/analysis, src/ingest) is plain
  // NodeNext TypeScript: it runs under tsx in the CLI scripts and must therefore
  // carry explicit `.js` import specifiers. Webpack resolves specifiers
  // literally, so teach it the same mapping the TypeScript compiler uses rather
  // than keeping two import styles in one codebase.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};
export default nextConfig;
