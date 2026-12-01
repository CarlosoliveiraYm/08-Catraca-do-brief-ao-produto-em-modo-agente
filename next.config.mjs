/** @type {import('next').NextConfig} */
const nextConfig = {
  // pg e pg-boss são usados só no servidor; não devem ser empacotados pelo bundler.
  serverExternalPackages: ["pg", "pg-boss"],
};

export default nextConfig;
