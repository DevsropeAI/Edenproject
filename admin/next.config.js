/** @type {import('next').NextConfig} */
module.exports = {
  experimental: {serverActions: {bodySizeLimit: '16mb'}},
  allowedDevOrigins: ['192.168.1.5'],
};
